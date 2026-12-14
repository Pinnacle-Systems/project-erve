import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import {
  ImageViewerDialog,
  QualityExecutionForm,
  QualityExecutionPageShell,
} from '@erve/app-components';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  QualityExecutionPayload,
  QualityExecutionValidationError,
  QualityExecutionView,
  FinalQualityBatchView,
  JobOrderDetail,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';

import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import { useAuth } from '../../auth/AuthContext.js';

export function QualityExecutionPage() {
  const { executionId = '' } = useParams();
  return <Execution key={executionId} executionId={executionId} />;
}
function Execution({ executionId }: { executionId: string }) {
  const { user } = useAuth();
  const canMutate = Boolean(user?.roles.some((role) => role === 'QA_USER' || role === 'ADMIN'));
  const [attachment, setAttachment] = useState<{ id: string; name: string } | null>(null);
  const [stale, setStale] = useState(false);
  const navigate = useNavigate();
  const client = useQueryClient();
  const [message, setMessage] = useState('');
  const [validationErrors, setValidationErrors] = useState<QualityExecutionValidationError[]>([]);
  const [batchSwitchPending, setBatchSwitchPending] = useState(false);
  const [batchSwitchError, setBatchSwitchError] = useState('');
  const query = useQuery({
    queryKey: ['quality-execution', executionId],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<QualityExecutionView>>(
          `/quality-executions/${executionId}`,
        )
      ).data.data,
  });
  // ISS-050: non-batched (PPM/Inline) attempt history has no field of its own
  // on QualityExecutionView — reuse the Job Order detail response (already
  // authorized, already computes executionHistory) rather than add a new
  // backend endpoint or projection.
  const jobOrder = useQuery({
    queryKey: ['job-order', query.data?.jobOrderId],
    enabled: Boolean(query.data?.jobOrderId),
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<JobOrderDetail>>(
          `/job-orders/${query.data!.jobOrderId}`,
        )
      ).data.data,
    retry: false,
  });
  const activity =
    !jobOrder.isError && jobOrder.data?.id === query.data?.jobOrderId
      ? jobOrder.data?.qualityActivities?.find(
          (activity) => activity.processFlowVersionStageId === query.data?.processFlowActivityId,
        )
      : undefined;
  const mutation = useMutation({
    onMutate: () => client.getQueryCache().find({ queryKey: ['quality-execution', executionId], exact: true }),
    mutationFn: async ({
      payload,
      finalize,
    }: {
      payload: QualityExecutionPayload;
      finalize: boolean;
    }) =>
      (
        await apiClient.request<ApiSuccessResponse<QualityExecutionView>>({
          method: finalize ? 'post' : 'put',
          url: `/quality-executions/${executionId}${finalize ? '/finalize' : ''}`,
          data: payload,
        })
      ).data.data,
    onSuccess: (data, _variables, originalQuery) => {
      if (!originalQuery || originalQuery !== client.getQueryCache().find({ queryKey: ['quality-execution', executionId], exact: true })) return;
      client.setQueryData(['quality-execution', executionId], data);
      setMessage('');
      setValidationErrors([]);
    },
    onError: async (error, _variables, originalQuery) => {
      if (!originalQuery || originalQuery !== client.getQueryCache().find({ queryKey: ['quality-execution', executionId], exact: true })) return;
      const api = isAxiosError<ApiErrorResponse>(error) ? error.response?.data?.error : undefined;
      const details = api?.details as { validationErrors?: QualityExecutionValidationError[] };
      setValidationErrors(Array.isArray(details?.validationErrors) ? details.validationErrors : []);
      setMessage(
        api?.code === 'STALE_VERSION'
          ? 'A newer inspection version was reported. Review the saved responses before continuing.'
          : (api?.message ?? 'Unable to save inspection.'),
      );
      if (api?.code === 'STALE_VERSION') {
        setStale(true);
        await query.refetch();
      }
    },
  });
  const upload = async (componentId: string, requirementKey: string, file: File) => {
    const body = new FormData();
    body.append('image', file);
    body.append('componentId', componentId);
    body.append('requirementKey', requirementKey);
    await apiClient.post(`/quality-executions/${executionId}/attachments`, body);
    await query.refetch();
  };
  const removeAttachment = async (attachmentId: string) => {
    await apiClient.delete(`/quality-executions/attachments/${attachmentId}`);
    await query.refetch();
  };
  const selectAttempt = (nextExecutionId: string) => {
    if (nextExecutionId === executionId) return;
    setBatchSwitchError('');
    navigate(`/quality-executions/${nextExecutionId}`);
  };
  // Correction (post-review): a failed batch lookup must never leave the
  // user silently stuck, and must never navigate — staying on the
  // previously displayed execution with a visible, actionable reason is the
  // only safe outcome here.
  const selectBatch = async (batchId: string) => {
    if (batchId === query.data?.finalBatch?.id) return;
    setBatchSwitchPending(true);
    setBatchSwitchError('');
    try {
      const batch = (
        await apiClient.get<ApiSuccessResponse<FinalQualityBatchView>>(
          `/quality-executions/final-batches/${batchId}`,
        )
      ).data.data;
      const latestAttempt = [...batch.attempts].sort(
        (left, right) => right.attemptNumber - left.attemptNumber,
      )[0];
      if (!latestAttempt) {
        setBatchSwitchError('This batch has no recorded inspection attempts to open.');
        return;
      }
      navigate(`/quality-executions/${latestAttempt.id}`);
    } catch (error) {
      const api = isAxiosError<ApiErrorResponse>(error) ? error.response?.data?.error : undefined;
      setBatchSwitchError(
        api?.message ??
          (error instanceof Error
            ? error.message
            : 'Unable to load the selected batch. Try again.'),
      );
    } finally {
      setBatchSwitchPending(false);
    }
  };
  const batchMutation = useMutation({
    mutationFn: async ({
      action,
      reason,
    }: {
      action: 'reinspect' | 'cancel' | 'permanently-reject';
      reason?: string;
    }) => {
      const batchId = query.data?.finalBatch?.id;
      if (!batchId) throw new Error('This inspection is not linked to a Final batch.');
      return (
        await apiClient.post<ApiSuccessResponse<QualityExecutionView | FinalQualityBatchView>>(
          `/quality-executions/final-batches/${batchId}/${action}`,
          reason ? { reason } : undefined,
        )
      ).data.data;
    },
    onSuccess: async (_data, variables) => {
      setMessage('');
      await client.invalidateQueries({ queryKey: ['job-order', query.data?.jobOrderId] });
      if (variables.action !== 'permanently-reject') return;
      await query.refetch();
    },
    onError: (error) => {
      const api = isAxiosError<ApiErrorResponse>(error) ? error.response?.data?.error : undefined;
      setMessage(
        api?.message ?? (error instanceof Error ? error.message : 'Unable to update batch.'),
      );
    },
  });
  if (query.isLoading)
    return (
      <main className="p-4" role="status">
        Loading inspection…
      </main>
    );
  if (
    !query.data ||
    (isAxiosError(query.error) && [401, 403, 404].includes(query.error.response?.status ?? 0))
  )
    return (
      <main className="p-4" role="alert">
        Unable to load inspection. <button onClick={() => void query.refetch()}>Retry</button>
      </main>
    );
  return (
    <QualityExecutionPageShell
      onNavigateBack={() => navigate(`/job-orders/${query.data!.jobOrderId}`)}
      jobOrderId={query.data.jobOrderId}
      jobOrderNumber={query.data.jobOrderNumber}
    >
      {query.isRefetchError && (
        <p role="alert">
          Refresh failed. Your current input is retained.{' '}
          <button onClick={() => void query.refetch()}>Retry refresh</button>
        </p>
      )}
      {query.data.ppSample ? (
        <section className="space-y-3 rounded-card border border-border bg-surface p-4">
          <h1 className="text-xl font-semibold">{query.data.activityName}</h1>
          <p>
            Attempt {query.data.attemptNumber} · {query.data.status} · Size{' '}
            {query.data.ppSample.sizeLabel ?? query.data.ppSample.sizeCode} · Sample quantity{' '}
            {query.data.ppSample.sampleQuantity}
          </p>
          {query.data.ppSample.sessionId && query.data.ppSample.formId ? (
            <Link
              className="text-[var(--erp-text-link)] underline"
              to={`/qa/${query.data.jobOrderId}?${new URLSearchParams({ sessionId: query.data.ppSample.sessionId, formId: query.data.ppSample.formId })}`}
            >
              Open PP Sample checklist
            </Link>
          ) : (
            <p role="status">The linked PP Sample checklist is unavailable.</p>
          )}
        </section>
      ) : (
        <>
        {canMutate && !jobOrder.isSuccess && (
          <p role="status">Verifying Job Order status before enabling edits.{' '}
            {jobOrder.isError && <button onClick={() => void jobOrder.refetch()}>Retry</button>}
          </p>
        )}
        <QualityExecutionForm
          key={query.data.id}
          leadingVisual={
            query.data.primaryStyle.consistent ? (
              <MobileStyleThumbnail
                styleId={query.data.primaryStyle.style.id}
                image={query.data.primaryStyle.style.primaryImage}
                label={query.data.primaryStyle.style.styleNumber}
              />
            ) : undefined
          }
          onViewAttachment={(id, name) => setAttachment({ id, name })}
          mobile
          canMutate={canMutate && jobOrder.isSuccess && jobOrder.data.id === query.data.jobOrderId && Boolean(jobOrder.data.status) && jobOrder.data.status !== 'CANCELLED'}
          stale={stale}
          onRecover={async () => {
            const refreshed = await query.refetch();
            if (refreshed.isError) {
              setMessage('Refresh failed. Your draft is retained.');
              return;
            }
            setMessage('');
            setValidationErrors([]);
            setStale(false);
            return refreshed.data;
          }}
          execution={query.data}
          busy={mutation.isPending || batchMutation.isPending}
          error={message}
          validationErrors={validationErrors}
          onSave={(payload) =>
            mutation.mutateAsync({ payload, finalize: false })
          }
          onFinalize={(payload) =>
            mutation.mutateAsync({ payload, finalize: true })
          }
          onUpload={upload}
          onRemoveAttachment={removeAttachment}
          attemptHistory={activity?.executionHistory}
          availableBySize={activity?.coverage?.availableBySize}
          onSelectAttempt={selectAttempt}
          onSelectBatch={(batchId) => void selectBatch(batchId)}
          batchSwitchPending={batchSwitchPending}
          batchSwitchError={batchSwitchError}
          onStartReinspection={() =>
            batchMutation.mutateAsync({action:'reinspect'}).then(saved=> {
              if ('qualityForm' in saved) return () => navigate(`/quality-executions/${saved.id}`);
            })
          }
          onCancelBatch={(reason) =>
            batchMutation.mutateAsync({action:'cancel',reason}).then(()=>()=>navigate(`/job-orders/${query.data!.jobOrderId}`))
          }
          onPermanentlyReject={(reason) =>
            batchMutation
              .mutateAsync({ action: 'permanently-reject', reason })
              .then(() => undefined)
          }
        />
        </>
      )}
      {attachment && (
        <AttachmentViewer
          key={attachment.id}
          attachment={attachment}
          close={() => setAttachment(null)}
        />
      )}
    </QualityExecutionPageShell>
  );
}

function AttachmentViewer({
  attachment,
  close,
}: {
  attachment: { id: string; name: string };
  close: () => void;
}) {
  const [image, setImage] = useState<{ src: string | null; loading: boolean }>({
    src: null,
    loading: true,
  });
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    void apiClient
      .get<Blob>(`/quality-executions/attachments/${attachment.id}/content`, {
        responseType: 'blob',
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(data);
        setImage({ src: objectUrl, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setImage({ src: null, loading: false });
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id]);
  return (
    <ImageViewerDialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={attachment.name}
      images={[{ ...image, alt: attachment.name }]}
    />
  );
}
