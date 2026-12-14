import { useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ApiSuccessResponse, JobOrderDetail, QualityExecutionView } from '@erve/types';
import { FinalBatchAllocationForm } from '@erve/app-components';
import { apiClient } from '../../lib/api-client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import { factoryErrorMessage } from '../job-orders/factory-action.js';
import {canStartQualityWork,qualityDraft,qualityExecutionPath} from './quality-work-actions.js';

export function QualityActivityPage() {
  const { jobOrderId = '', activityId = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sizeId, setSizeId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [issue, setIssue] = useState('');
  const pending = useRef(false);
  const query = useQuery({
    queryKey: ['quality-activity', jobOrderId, activityId],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<JobOrderDetail>>(`/job-orders/${jobOrderId}`)).data
        .data,
  });
  const job = query.data;
  const activity = job?.qualityActivities.find(
    (value) => value.processFlowVersionStageId === activityId,
  );
  const canOperate = Boolean(user?.roles.some((role) => role === 'ADMIN' || role === 'QA_USER'));
  const open = (execution: Pick<QualityExecutionView, 'id' | 'ppSample'>) =>
    navigate(execution.ppSample?.sessionId && execution.ppSample.formId
      ? `/qa/${jobOrderId}?sessionId=${encodeURIComponent(execution.ppSample.sessionId)}&formId=${encodeURIComponent(execution.ppSample.formId)}`
      : `/quality-executions/${execution.id}`);
  const start = useMutation({
    mutationFn: async (body: object) =>
      (
        await apiClient.post<ApiSuccessResponse<QualityExecutionView>>(
          `/job-orders/${jobOrderId}/quality-activities/${activityId}/executions`,
          body,
        )
      ).data.data,
    onSuccess: (execution) => {
      flushSync(() => {
        setSizeId('');
        setQuantity('');
        setAllocations({});
      });
      open(execution);
    },
    onError: (error) => setIssue(factoryErrorMessage(error)),
    onSettled: () => {
      pending.current = false;
    },
  });
  if (!job || (query.isError && isAxiosError(query.error) && [401,403,404].includes(query.error.response?.status??0)))
    return (
      <main className="space-y-3 p-4" role={query.isError ? 'alert' : 'status'}>
        {query.isError ? 'Unable to load the selected activity.' : 'Loading selected activity…'}
        {query.isError && (
          <button className="min-h-11 border px-3" onClick={() => void query.refetch()}>
            Try again
          </button>
        )}
      </main>
    );
  if (!activity)
    return (
      <main className="p-4" role="alert">
        This pinned activity is not available on the selected Job Order.
      </main>
    );
  const sample = activity.qualityForm.executionScope === 'SIZE';
  const batched = activity.executionMultiplicity === 'BATCHED';
  const sizes = job.lines.flatMap((line) => line.sizes);
  const draftExecution=qualityDraft(activity);
  const shownExecution=draftExecution??activity.execution;
  const canStart=canOperate&&job.status!=='CANCELLED'&&canStartQualityWork(activity);
  const submit = () => {
    if (pending.current || !canStart) return;
    let body: object = {};
    if (sample) {
      if (
        !sizes.some((size) => size.id === sizeId) ||
        !/^\d+$/.test(quantity) ||
        Number(quantity) < 1 ||
        Number(quantity) > 2147483647
      ) {
        setIssue('Select an applicable size and enter a positive whole sample quantity.');
        return;
      }
      body = { sampleJobOrderLineSizeId: sizeId, sampleQuantity: Number(quantity) };
    }
    if (batched) {
      const values = (activity.coverage?.availableBySize ?? []).map((size) => ({
        jobOrderLineSizeId: size.jobOrderLineSizeId,
        quantity: Number(allocations[size.jobOrderLineSizeId] || 0),
      }));
      if (
        !activity.coverage?.preparedQuantityAuthoritative ||
        !values.some((value) => value.quantity > 0) ||
        values.some(
          (value) =>
            !Number.isInteger(value.quantity) ||
            value.quantity < 0 ||
            value.quantity >
              (activity.coverage?.availableBySize?.find(
                (size) => size.jobOrderLineSizeId === value.jobOrderLineSizeId,
              )?.availableQuantity ?? 0),
        )
      ) {
        setIssue('Allocate whole units within the authoritative available quantities.');
        return;
      }
      body = { allocations: values.filter((value) => value.quantity > 0) };
    }
    setIssue('');
    pending.current = true;
    start.mutate(body);
  };
  const dirty = !!sizeId || !!quantity || Object.values(allocations).some(Boolean);
  return (
    <main className="space-y-4 bg-background p-4" data-transaction-dirty={dirty ? 'true' : 'false'}>
      <Link className="inline-flex min-h-11 items-center text-[var(--erp-text-link)]" to="/qa">
        ← Quality work
      </Link>
      <section className="space-y-2 rounded-xl border border-border bg-surface p-4">
        <p className="text-sm">
          {job.jobOrderNumber} · {job.factory.name}
        </p>
        {job.primaryStyle?.consistent && (
          <div className="flex items-center gap-3">
            <MobileStyleThumbnail
              styleId={job.primaryStyle.style.id}
              image={job.primaryStyle.style.primaryImage}
              label={job.primaryStyle.style.styleNumber}
            />
            <span>{job.primaryStyle.style.styleNumber}</span>
          </div>
        )}
        <h1 className="text-xl font-semibold">{activity.name}</h1>
        <p className="text-sm">
          {activity.qualityForm.code} · pinned version {activity.qualityFormVersion.versionNumber}
        </p>
        <p className="text-sm">{activity.status.replaceAll('_', ' ')}</p>
        {activity.coverage?.reconciliationConflict && (
          <p role="alert">
            Reconciliation conflict. Review authoritative coverage before continuing.
          </p>
        )}
      </section>
      {query.isError && (
        <p role="alert">Refresh failed. Your selected activity and input are retained.</p>
      )}
      {shownExecution && <Link className="flex min-h-12 items-center rounded-lg border border-border bg-surface px-4 text-[var(--erp-text-link)]" to={qualityExecutionPath(jobOrderId,activity,shownExecution.id)}>{job.status==='CANCELLED'?'Review locked inspection history':shownExecution.status==='DRAFT'?'Resume saved draft':activity.status==='FAILED'?'Review failed attempt':'Review finalized execution'}</Link>}
      {activity.historyEntryExecutionId && <Link className="flex min-h-11 items-center text-sm text-[var(--erp-text-link)]" to={qualityExecutionPath(jobOrderId,activity,activity.historyEntryExecutionId)}>Review batch and cancellation history</Link>}
      {canStart ? (
        <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <h2 className="font-semibold">
            {activity.qualityForm.code === 'PPM' ? 'Pre-production meeting' : activity.execution ? 'Start permitted subsequent inspection' : 'Start inspection'}
          </h2>
          {sample && (
            <>
              <label className="block text-sm">
                Sample size
                <select
                  aria-label="Sample size"
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3"
                  value={sizeId}
                  disabled={start.isPending}
                  onChange={(event) => setSizeId(event.target.value)}
                >
                  <option value="">Select an applicable size</option>
                  {sizes.map((size) => (
                    <option key={size.id} value={size.id}>
                      {size.sizeLabel}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Sample quantity
                <input
                  aria-label="Sample quantity"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3"
                  value={quantity}
                  disabled={start.isPending}
                  onChange={(event) => setQuantity(event.target.value)}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Size and sample quantity become locked when the server starts this inspection.
              </p>
            </>
          )}
          {batched && activity.coverage && (
            <FinalBatchAllocationForm
              coverage={activity.coverage}
              values={allocations}
              onChange={(id, value) => setAllocations((current) => ({ ...current, [id]: value }))}
              disabled={start.isPending}
            />
          )}
          <button
            className="min-h-12 w-full rounded-lg bg-primary px-3 text-primary-foreground disabled:opacity-50"
            disabled={start.isPending || start.isError}
            onClick={submit}
          >
            {start.isPending ? 'Starting…' : activity.qualityForm.code === 'PPM' ? 'Start PPM' : 'Start inspection'}
          </button>
        </section>
      ) : (
        !activity.execution && (
          <p className="rounded-lg border border-border p-4 text-sm">
            {canOperate
              ? 'This activity is locked or unavailable. Review its production and QA prerequisites.'
              : 'Read-only quality visibility. Execution actions require an authorized QA operator.'}
          </p>
        )
      )}
      {issue && (
        <p role="alert" className="text-sm text-danger">
          {issue}
        </p>
      )}
      {start.isError && (
        <button
          className="min-h-11 rounded-lg border border-border px-4"
          onClick={() =>
            void query.refetch().then((result) => {
              if (!result.isError) {
                start.reset();
                setIssue(
                  'Authoritative activity refreshed. Resume its existing draft or review the start inputs.',
                );
              }
            })
          }
        >
          Check for an existing draft before retrying
        </button>
      )}
      {activity.executionHistory.length > 0 && (
        <details className="rounded-lg border border-border bg-surface p-4">
          <summary className="min-h-11 cursor-pointer">Recorded inspection history</summary>
          <div className="space-y-2">
            {activity.executionHistory.map((execution) => (
              <Link
                key={execution.id}
                className="flex min-h-11 items-center text-sm text-[var(--erp-text-link)]"
                to={qualityExecutionPath(jobOrderId, activity, execution.id)}
              >
                Batch {execution.batchNumber} ? Attempt {execution.attemptNumber} · {execution.status} {execution.outcome ?? ''}
              </Link>
            ))}
          </div>
        </details>
      )}
    </main>
  );
}
