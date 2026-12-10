import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  JobOrderDetail,
  QualityCoverageView,
  UpdatePreparedQuantityInput,
  QaReworkTaskView,
  QualityExecutionView,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { canViewQaExecution } from '@erve/shared';
import {
  FinalBatchAllocationForm,
  NOT_RECORDED_LABEL,
  getJobOrderOperationalPresentation,
  isHistoricalImportJobOrder,
} from '@erve/app-components';

interface MutationVariables {
  body: object;
  key: string;
}

function mutationMessage(error: unknown): string {
  if (!isAxiosError<ApiErrorResponse>(error))
    return 'The request did not complete. You can safely retry it.';
  const code = error.response?.data.error.code;
  if (code === 'STALE_VERSION')
    return 'This task changed on another device. Reload it before continuing.';
  if (code === 'FORBIDDEN')
    return 'Your factory permission was removed or this task belongs to another factory.';
  if (code === 'VALIDATION_ERROR') return error.response!.data.error.message;
  if (code === 'UNAUTHORIZED') return 'Your session expired or was revoked. Sign in again.';
  if (!error.response)
    return 'The result is unknown because the connection was interrupted. Retry is safe.';
  return error.response.data.error.message;
}

// User-facing labels only — "rework" is deliberately avoided here since
// physical correction happens offline at the Factory; QA never performs it.
// The underlying QaReworkTask entity/statuses are unchanged (NEW-AUTH-003).
const REWORK_STATUS_LABELS: Record<QaReworkTaskView['status'], string> = {
  REWORK_REQUIRED: 'Correction required',
  ACKNOWLEDGED: 'Acknowledged',
  READY_FOR_REINSPECTION: 'Ready for reinspection',
  REINSPECTED: 'Reinspected',
};

function finalBatchStartError(error: unknown): string {
  if (!isAxiosError<ApiErrorResponse>(error))
    return 'Unable to create the Final batch. Review its size allocation and try again.';
  const response = error.response?.data.error;
  return response?.message ?? 'Unable to create the Final batch. Review its size allocation.';
}

function useTaskMutation(id: string, path: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, key }: MutationVariables) =>
      (
        await apiClient.post<ApiSuccessResponse<JobOrderDetail>>(path, body, {
          headers: { 'Idempotency-Key': key },
        })
      ).data.data,
    onSuccess: (updated) => {
      queryClient.setQueryData(['factory-task', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['factory-tasks'] });
    },
  });
}

export function FactoryTaskDetailPage() {
  const { user } = useAuth();
  const { id = '' } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [prepared, setPrepared] = useState<Record<string, string>>({});
  const [acknowledgedRevision, setAcknowledgedRevision] = useState('');
  const [reworkNotes, setReworkNotes] = useState<Record<string, string>>({});
  const [qualityStartContexts, setQualityStartContexts] = useState<
    Record<string, { sizeId: string; quantity: string }>
  >({});
  const [qualityBatchAllocations, setQualityBatchAllocations] = useState<
    Record<string, Record<string, string>>
  >({});
  const [qualityBatchErrors, setQualityBatchErrors] = useState<Record<string, string>>({});
  const qualityStartBatchPendingRef = useRef(false);
  const task = useQuery({
    queryKey: ['factory-task', id],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<JobOrderDetail>>(`/job-orders/${id}`)).data.data,
  });
  useEffect(() => {
    if (!task.data || !hash) return;
    const target = document.getElementById(hash.slice(1));
    target?.scrollIntoView?.({ block: 'start' });
    target?.focus({ preventScroll: true });
  }, [task.data, hash]);
  const startQuality = useMutation({
    mutationFn: async ({ activityId, body }: { activityId: string; body?: object }) =>
      (
        await apiClient.post<ApiSuccessResponse<QualityExecutionView>>(
          `/job-orders/${id}/quality-activities/${activityId}/executions`,
          body ?? {},
        )
      ).data.data,
    onSuccess: (execution) =>
      navigate(
        execution.ppSample ? `/qa/${execution.jobOrderId}` : `/quality-executions/${execution.id}`,
      ),
    onError: (error, variables) => {
      if (!Object.prototype.hasOwnProperty.call(variables.body ?? {}, 'allocations')) return;
      qualityStartBatchPendingRef.current = false;
      setQualityBatchErrors((current) => ({
        ...current,
        [variables.activityId]: finalBatchStartError(error),
      }));
    },
  });

  const updateFinalBatchAllocation = (activityId: string, sizeId: string, quantity: string) => {
    setQualityBatchAllocations((current) => ({
      ...current,
      [activityId]: { ...current[activityId], [sizeId]: quantity },
    }));
    setQualityBatchErrors((current) => {
      if (!current[activityId]) return current;
      const next = { ...current };
      delete next[activityId];
      return next;
    });
  };

  const startQualityBatch = (activityId: string, coverage: QualityCoverageView | null) => {
    if (qualityStartBatchPendingRef.current || startQuality.isPending) return;
    const values = qualityBatchAllocations[activityId] ?? {};
    const allocations = (coverage?.availableBySize ?? []).flatMap((size) => {
      const quantity = Number(values[size.jobOrderLineSizeId] || 0);
      return quantity > 0 ? [{ jobOrderLineSizeId: size.jobOrderLineSizeId, quantity }] : [];
    });
    const invalid = allocations.some((allocation) => {
      const capacity = coverage?.availableBySize?.find(
        (size) => size.jobOrderLineSizeId === allocation.jobOrderLineSizeId,
      )?.availableQuantity;
      return (
        !Number.isInteger(allocation.quantity) || capacity == null || allocation.quantity > capacity
      );
    });
    if (!allocations.length || invalid) {
      setQualityBatchErrors((current) => ({
        ...current,
        [activityId]: !allocations.length
          ? 'Allocate at least one prepared unit to this Final batch.'
          : 'Each batch allocation must be a whole number within the available size quantity.',
      }));
      return;
    }
    setQualityBatchErrors((current) => {
      if (!current[activityId]) return current;
      const next = { ...current };
      delete next[activityId];
      return next;
    });
    qualityStartBatchPendingRef.current = true;
    startQuality.mutate({
      activityId,
      body: { allocations },
    });
  };

  const confirm = useTaskMutation(id, `/job-orders/${id}/actions/confirm`);
  const completeStage = useTaskMutation(id, `/job-orders/${id}/actions/complete-stage`);
  const startStage = useTaskMutation(id, `/job-orders/${id}/actions/start-stage`);
  const savePrepared = useTaskMutation(id, `/job-orders/${id}/actions/update-prepared-quantity`);
  const rework = useMutation({
    mutationFn: async ({
      task: item,
      action,
      notes,
    }: {
      task: QaReworkTaskView;
      action: 'acknowledge' | 'ready' | 'notes';
      notes: string;
    }) => {
      const config = {
        headers: { 'Idempotency-Key': `mobile:rework:${action}:${item.id}:${item.version}` },
      };
      const body = { expectedVersion: item.version, notes: notes.trim() || null };
      return action === 'notes'
        ? apiClient.patch(`/qa/rework/${item.id}/notes`, body, config)
        : apiClient.post(`/qa/rework/${item.id}/${action}`, body, config);
    },
    onSuccess: () => {
      void task.refetch();
      void queryClient.invalidateQueries({ queryKey: ['factory-rework'] });
    },
  });
  const job = task.data;
  const nextStage = job?.stages.find((stage) => stage.status !== 'COMPLETED');
  const productionQualityGateLocked = Boolean(
    job?.qualityActivities.some(
      (activity) => activity.executionMode === 'SEQUENTIAL_GATE' && activity.status !== 'COMPLETED',
    ),
  );
  const sizes = useMemo(
    () =>
      job?.lines.flatMap((line) =>
        line.sizes.map((size) => ({ ...size, style: `${line.styleNumber} ${line.styleName}` })),
      ) ?? [],
    [job],
  );
  const activeMutation = [confirm, startStage, completeStage, savePrepared].find(
    (entry) => entry.isError,
  );
  const canFactoryAcknowledge = Boolean(user?.roles.includes('FACTORY_USER'));
  // NEW-AUTH-003: there is no ERVE-managed Factory rework lifecycle — physical
  // rework happens offline, and QA (not Factory) acknowledges/readies it here
  // once told the correction is done. FACTORY_USER keeps read-only visibility
  // into reworkTasks below (rendered regardless of this flag).
  const canPerformQaRework = Boolean(
    user?.roles.some((role) => role === 'ADMIN' || role === 'QA_USER'),
  );
  // This page renders under both /job-orders/:id and /factory-tasks/:id
  // (FACTORY_USER), but /quality-executions/:id excludes FACTORY_USER — see
  // QA_EXECUTION_VIEW_ROLES. Gates the new attempt-history navigation so a
  // Factory User never gets a dead-end link into a route they can't open.
  const canViewQaExecutionDetail = Boolean(user && canViewQaExecution(user));

  if (task.isLoading)
    return (
      <main
        className="flex h-full min-h-0 items-center justify-center overflow-hidden bg-background p-5"
        role="status"
      >
        Loading task…
      </main>
    );
  if (task.isError || !job)
    return (
      <main
        className="flex h-full min-h-0 flex-col items-center justify-center gap-4 overflow-hidden bg-background p-5 text-center"
        role="alert"
      >
        <p>{mutationMessage(task.error)}</p>
        <button
          className="min-h-11 rounded-md bg-primary px-5 text-primary-foreground"
          onClick={() => void task.refetch()}
        >
          Try again
        </button>
      </main>
    );

  const preparedBody: UpdatePreparedQuantityInput = {
    expectedVersion: job.version,
    sizes: sizes.map((size) => ({
      jobOrderLineSizeId: size.id,
      preparedQuantity: Number(prepared[size.id] ?? size.preparedQuantity),
    })),
  };
  const acknowledgementKey = `${job.id}:${job.version}:${job.disclaimerRevision}`;
  const acknowledgeDisclaimer = acknowledgedRevision === acknowledgementKey;
  const operationalPresentation = getJobOrderOperationalPresentation(job.operationalState);

  return (
    <main className="min-h-full space-y-4 bg-background px-4 py-5">
      <Link
        to={user?.roles.includes('FACTORY_USER') ? '/factory-tasks' : '/job-orders'}
        className="inline-flex min-h-11 items-center text-[var(--erp-text-link)]"
      >
        ← {user?.roles.includes('FACTORY_USER') ? 'My tasks' : 'Active job orders'}
      </Link>
      <section className="rounded-xl border border-border bg-surface p-4">
        <div className="mb-3 flex items-center gap-3">
          {job.primaryStyle?.consistent && (
            <>
              <MobileStyleThumbnail
                styleId={job.primaryStyle.style.id}
                image={job.primaryStyle.style.primaryImage}
                label={job.primaryStyle.style.styleNumber}
              />
              <span className="text-sm">{job.primaryStyle.style.styleNumber}</span>
            </>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{job.factory.name}</p>
        <h1 className="text-2xl font-semibold">{job.jobOrderNumber}</h1>
        <div className="mt-3 border-l-2 border-primary pl-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {operationalPresentation.heading}
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <span className="font-semibold">{operationalPresentation.name}</span>
            {operationalPresentation.stateLabel && (
              <span className="text-sm">{operationalPresentation.stateLabel}</span>
            )}
            {job.isDelayed && (
              <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs text-warning">
                Delayed
              </span>
            )}
          </div>
          {operationalPresentation.secondaryLanes.map((lane) => (
            <p key={lane.domain} className="mt-1 text-sm text-muted-foreground">
              <span className="font-medium">{lane.heading}:</span>{' '}
              {lane.name === lane.heading ? '' : `${lane.name} `}
              <span className="font-medium text-foreground">{lane.stateLabel}</span>
            </p>
          ))}
        </div>
        <p className="mt-1 text-sm">
          {isHistoricalImportJobOrder(job)
            ? `Prepared: ${NOT_RECORDED_LABEL} (historical) · Ordered ${job.orderedQuantityTotal}`
            : `Prepared ${job.preparedQuantityTotal} of ${job.orderedQuantityTotal}`}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Lifecycle: {job.operationalState.lifecycleContext.label} · Version {job.version}
        </p>
      </section>

      {job.reworkTasks.length > 0 && (
        <section className="rounded-xl border border-border bg-surface p-4">
          <h2 className="font-semibold">Reinspection Handoff</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Physical correction happens offline at the factory. Each entry is tied to its original
            QA size form and inspection cycle.
          </p>
          <div className="mt-3 space-y-4">
            {job.reworkTasks.map((item) => {
              const notes = reworkNotes[item.id] ?? item.factoryNotes ?? '';
              const open = item.status !== 'REINSPECTED';
              return (
                <article key={item.id} className="rounded-lg border border-border p-3">
                  <p className="font-medium">
                    {item.styleNumber} {item.styleName} · Size {item.sizeLabel}
                  </p>
                  <p className="mt-1 text-sm">
                    Quantity {item.assignedQuantity} · correction cycle {item.attemptNumber} ·{' '}
                    {REWORK_STATUS_LABELS[item.status]}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {item.defectCategory?.replaceAll('_', ' ') ?? 'Defect'} ·{' '}
                    {item.otherDefectDetails ?? item.defectNotes ?? 'No defect details'}
                  </p>
                  <p className="mt-1 text-sm">QA remarks: {item.qaRemarks ?? 'Not recorded'}</p>
                  <p className="mt-1 text-sm">
                    QA evidence:{' '}
                    {item.qaEvidence.map((evidence) => evidence.fileName).join(', ') ||
                      'None attached'}
                  </p>
                  {open && canPerformQaRework && (
                    <>
                      <label className="mt-3 block text-sm font-medium">
                        Correction notes
                        <textarea
                          className="mt-1 min-h-24 w-full rounded-md border border-border bg-background p-3 font-normal"
                          maxLength={1000}
                          value={notes}
                          onChange={(event) =>
                            setReworkNotes((current) => ({
                              ...current,
                              [item.id]: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <button
                        className="mt-2 min-h-12 w-full rounded-lg border border-border px-4"
                        disabled={rework.isPending}
                        onClick={() => rework.mutate({ task: item, action: 'notes', notes })}
                      >
                        Save notes
                      </button>
                      {item.status === 'REWORK_REQUIRED' && (
                        <button
                          className="mt-2 min-h-12 w-full rounded-lg bg-primary px-4 text-primary-foreground"
                          disabled={rework.isPending}
                          onClick={() =>
                            rework.mutate({ task: item, action: 'acknowledge', notes })
                          }
                        >
                          Acknowledge Correction
                        </button>
                      )}
                      {item.status === 'ACKNOWLEDGED' && (
                        <button
                          className="mt-2 min-h-12 w-full rounded-lg bg-primary px-4 text-primary-foreground"
                          disabled={rework.isPending}
                          onClick={() => rework.mutate({ task: item, action: 'ready', notes })}
                        >
                          Mark Ready for Reinspection
                        </button>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {activeMutation?.isError && (
        <section className="rounded-lg border border-danger/40 bg-surface p-4" role="alert">
          <p>{mutationMessage(activeMutation.error)}</p>
          <div className="mt-3 flex gap-2">
            {activeMutation.variables && (
              <button
                className="min-h-11 rounded-md bg-primary px-5 text-primary-foreground"
                onClick={() => activeMutation.mutate(activeMutation.variables!)}
              >
                Retry safely
              </button>
            )}
            <button
              className="min-h-11 rounded-md border border-border px-5"
              onClick={() => void task.refetch()}
            >
              Reload
            </button>
          </div>
        </section>
      )}

      {job.status === 'SENT_TO_FACTORY' && (
        <section className="rounded-xl border border-border bg-surface p-4">
          <h2 className="font-semibold">Factory commercial terms / disclaimer</h2>
          {job.disclaimerText ? (
            <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted/30 p-3 text-sm font-sans">
              {job.disclaimerText}
            </pre>
          ) : (
            <p className="mt-2 text-sm text-danger">
              No disclaimer is available. Contact the merchandiser.
            </p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            Review the style, size quantities, total quantity, unit price, and process flow before
            confirming.
          </p>
          {canFactoryAcknowledge && (
            <label className="mt-4 flex min-h-12 items-center gap-3 text-sm font-medium">
              <input
                className="size-5"
                type="checkbox"
                checked={acknowledgeDisclaimer}
                onChange={(event) =>
                  setAcknowledgedRevision(event.target.checked ? acknowledgementKey : '')
                }
              />
              I have read and acknowledge the Job Order commercial terms and disclaimer.
            </label>
          )}
          {canFactoryAcknowledge && (
            <button
              className="min-h-12 w-full rounded-lg bg-primary px-5 font-medium text-primary-foreground"
              disabled={
                confirm.isPending ||
                !canFactoryAcknowledge ||
                !acknowledgeDisclaimer ||
                !job.disclaimerText
              }
              onClick={() =>
                confirm.mutate({
                  body: {
                    expectedVersion: job.version,
                    expectedDisclaimerRevision: job.disclaimerRevision,
                    acknowledgeDisclaimer: true,
                  },
                  key: `${id}:confirm:${job.version}`,
                })
              }
            >
              {confirm.isPending ? 'Confirming…' : 'Confirm job order'}
            </button>
          )}
        </section>
      )}

      <section
        id="production"
        tabIndex={-1}
        className="rounded-xl border border-border bg-surface p-4"
      >
        <h2 className="font-semibold">Production stages</h2>
        <ol className="mt-3 space-y-3">
          {job.stages.map((stage) => (
            <li
              key={stage.id}
              className="flex min-h-11 items-center justify-between gap-3 border-b border-border pb-3 last:border-0"
            >
              <span>
                {stage.stageSequence}. {stage.stageNameSnapshot}
              </span>
              <span className="text-xs">{stage.status.replaceAll('_', ' ')}</span>
            </li>
          ))}
        </ol>
        {productionQualityGateLocked && job.factoryConfirmationStatus === 'CONFIRMED' && (
          <p>Production locked pending pre-production QA</p>
        )}
        {nextStage &&
          !productionQualityGateLocked &&
          ['CONFIRMED_BY_FACTORY', 'IN_PRODUCTION'].includes(job.status) && (
            <div className="mt-3 space-y-2">
              {nextStage.status === 'NOT_STARTED' && (
                <button
                  className="min-h-12 w-full rounded-lg border border-border px-5"
                  disabled={startStage.isPending}
                  onClick={() =>
                    startStage.mutate({
                      body: { expectedVersion: job.version, stageStatusId: nextStage.id },
                      key: `${id}:start-stage:${nextStage.id}:${job.version}`,
                    })
                  }
                >
                  Start {nextStage.stageNameSnapshot}
                </button>
              )}
              {nextStage.status === 'IN_PROGRESS' && (
                <button
                  className="mt-3 min-h-12 w-full rounded-lg bg-primary px-5 text-primary-foreground"
                  disabled={completeStage.isPending}
                  onClick={() =>
                    completeStage.mutate({
                      body: { expectedVersion: job.version, stageStatusId: nextStage.id },
                      key: `${id}:stage:${nextStage.id}:${job.version}`,
                    })
                  }
                >
                  {completeStage.isPending
                    ? 'Completing…'
                    : `Complete ${nextStage.stageNameSnapshot}`}
                </button>
              )}
            </div>
          )}
      </section>

      {job.qualityActivities.length > 0 && (
        <section
          id="quality"
          tabIndex={-1}
          className="space-y-3 rounded-xl border border-border bg-surface p-4"
        >
          <h2 className="font-semibold">Quality activities</h2>
          {job.qualityActivities.map((activity) => (
            <article
              key={activity.processFlowVersionStageId}
              id={`quality-${activity.processFlowVersionStageId}`}
              tabIndex={-1}
              className="rounded border border-border p-3"
            >
              <h3 className="font-medium">{activity.name}</h3>
              <p>
                {activity.qualityForm.name} v{activity.qualityFormVersion.versionNumber} ·{' '}
                {activity.status.replaceAll('_', ' ')}
              </p>
              {activity.coverage && (
                <div className="text-sm">
                  <p>
                    Prepared{' '}
                    {activity.coverage.preparedQuantityAuthoritative
                      ? activity.coverage.preparedQuantity
                      : 'Not yet recorded'}{' '}
                    · Inspected{' '}
                    {activity.coverage.inspectedPhysicalCoverage ??
                      activity.coverage.inspectedQuantity}{' '}
                    · Unresolved{' '}
                    {activity.coverage.remainingQuantity ?? 'Pending prepared quantity'}
                  </p>
                  <p>
                    Coverage {activity.coverage.state} · Passed {activity.coverage.passedBatches} ·
                    Failed {activity.coverage.failedBatches}
                  </p>
                </div>
              )}
              {activity.status === 'MISSED' && <p>Not performed during Sewing</p>}
              {/* ISS-050: Final Inspection's history mixes attempts from every physical
                  batch together — its batch/attempt navigation lives on the execution
                  detail page instead, so this list covers the non-batched checkpoints.
                  This page renders under BOTH /job-orders/:id (ADMIN/MERCHANDISER/QA_USER)
                  and /factory-tasks/:id (FACTORY_USER) — but /quality-executions/:id
                  excludes FACTORY_USER (AppRoutes.tsx, QA_EXECUTION_VIEW_ROLES). A Factory
                  User still sees every recorded attempt, just never as a dead-end link. */}
              {activity.executionMultiplicity !== 'BATCHED' &&
                activity.executionHistory.map((cycle) => {
                  const label =
                    activity.qualityForm.executionScope === 'SIZE'
                      ? `Cycle ${cycle.attemptNumber}: ${cycle.sampleSizeCode ?? cycle.sampleSizeLabel ?? 'Size'} · Qty ${cycle.sampleQuantity} · ${cycle.status === 'DRAFT' ? 'IN PROGRESS' : cycle.outcome}`
                      : `Attempt ${cycle.attemptNumber}: ${cycle.status === 'DRAFT' ? 'IN PROGRESS' : cycle.outcome}`;
                  return activity.qualityForm.executionScope !== 'SIZE' &&
                    canViewQaExecutionDetail ? (
                    <button
                      key={cycle.id}
                      type="button"
                      className="block w-full rounded border border-border p-2 text-left text-sm"
                      onClick={() => navigate(`/quality-executions/${cycle.id}`)}
                    >
                      {label}
                    </button>
                  ) : (
                    <p key={cycle.id} className="text-sm">
                      {label}
                    </p>
                  );
                })}
              {/* ISS-048 correction: when every physical Final batch was
                  cancelled before any inspection work started, `execution`
                  is null and nothing below renders — there would be no way
                  in to the history selector at all. historyEntryExecutionId
                  only exists for exactly that case and is deliberately a
                  distinct, read-only history entry, never "Continue"/"View
                  Inspection" for an actionable record. Same role gate as
                  that button — never broadened to FACTORY_USER. */}
              {!activity.execution &&
                activity.historyEntryExecutionId &&
                canViewQaExecutionDetail && (
                  <button
                    type="button"
                    className="mt-2 min-h-11 rounded border border-border px-4 text-sm"
                    onClick={() =>
                      navigate(`/quality-executions/${activity.historyEntryExecutionId}`)
                    }
                  >
                    View cancelled batch history
                  </button>
                )}
              {/* KNOWN PRE-EXISTING GAP (found while fixing the new history navigation
                  above, not corrected here — it's a materially different, two-sided
                  problem): this button has no role gate at all. For JOB_ORDER scope it
                  targets /quality-executions/:id (QA_EXECUTION_VIEW_ROLES — excludes
                  FACTORY_USER) exactly like the rows above; for SIZE scope it targets
                  /qa/:id, which is gated by the separate QA_ROUTE_ROLES (ADMIN/QA_USER/
                  MERCHANDISER — excludes FACTORY_USER *and* SENIOR_MANAGEMENT, unlike
                  QA_EXECUTION_VIEW_ROLES). Reusing canViewQaExecution here would be
                  wrong for the SIZE-scope case. Flagged for a follow-up, not fixed in
                  this PR. */}
              {activity.execution ? (
                <div>
                  <button
                    className="mt-2 min-h-11 rounded bg-primary px-4 text-primary-foreground"
                    onClick={() =>
                      navigate(
                        activity.qualityForm.executionScope === 'SIZE'
                          ? `/qa/${job.id}`
                          : `/quality-executions/${activity.execution!.id}`,
                      )
                    }
                  >
                    {activity.status === 'COMPLETED' || activity.status === 'FAILED'
                      ? 'View Inspection'
                      : 'Continue Inspection'}
                  </button>
                  {activity.status === 'FAILED' &&
                    activity.eligible &&
                    activity.qualityForm.executionScope === 'SIZE' &&
                    user?.roles.some((role) => role === 'ADMIN' || role === 'QA_USER') && (
                      <div className="mt-2 space-y-2">
                        <p>New PP Sample required</p>
                        <select
                          aria-label="New PP Sample size"
                          value={
                            qualityStartContexts[activity.processFlowVersionStageId]?.sizeId ?? ''
                          }
                          onChange={(event) =>
                            setQualityStartContexts((current) => ({
                              ...current,
                              [activity.processFlowVersionStageId]: {
                                sizeId: event.target.value,
                                quantity:
                                  current[activity.processFlowVersionStageId]?.quantity ?? '',
                              },
                            }))
                          }
                        >
                          <option value="">Select one size</option>
                          {sizes.map((size) => (
                            <option key={size.id} value={size.id}>
                              {size.style} · {size.sizeLabel}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="New PP Sample quantity"
                          type="number"
                          min="1"
                          value={
                            qualityStartContexts[activity.processFlowVersionStageId]?.quantity ?? ''
                          }
                          onChange={(event) =>
                            setQualityStartContexts((current) => ({
                              ...current,
                              [activity.processFlowVersionStageId]: {
                                sizeId: current[activity.processFlowVersionStageId]?.sizeId ?? '',
                                quantity: event.target.value,
                              },
                            }))
                          }
                        />
                        <button
                          className="min-h-11 rounded bg-primary px-4 text-primary-foreground"
                          disabled={startQuality.isPending}
                          onClick={() => {
                            const context =
                              qualityStartContexts[activity.processFlowVersionStageId];
                            startQuality.mutate({
                              activityId: activity.processFlowVersionStageId,
                              body: {
                                sampleJobOrderLineSizeId: context?.sizeId,
                                sampleQuantity: Number(context?.quantity),
                              },
                            });
                          }}
                        >
                          Start New PP Sample
                        </button>
                      </div>
                    )}
                  {activity.executionMultiplicity === 'BATCHED' &&
                    activity.execution.status === 'FINALIZED' &&
                    !activity.coverage?.complete && (
                      <div className="mt-2 space-y-3">
                        <FinalBatchAllocationForm
                          coverage={activity.coverage!}
                          values={qualityBatchAllocations[activity.processFlowVersionStageId] ?? {}}
                          onChange={(sizeId, value) =>
                            updateFinalBatchAllocation(
                              activity.processFlowVersionStageId,
                              sizeId,
                              value,
                            )
                          }
                          error={qualityBatchErrors[activity.processFlowVersionStageId]}
                          disabled={startQuality.isPending}
                        />
                        <button
                          className="min-h-11 rounded bg-primary px-4 text-primary-foreground"
                          disabled={startQuality.isPending}
                          onClick={() =>
                            startQualityBatch(activity.processFlowVersionStageId, activity.coverage)
                          }
                        >
                          {startQuality.isPending ? 'Starting…' : 'Start Next Batch'}
                        </button>
                      </div>
                    )}
                </div>
              ) : activity.status === 'AVAILABLE' &&
                user?.roles.some((role) => role === 'ADMIN' || role === 'QA_USER') ? (
                <div className="mt-2 space-y-2">
                  {activity.qualityForm.executionScope === 'SIZE' && (
                    <>
                      <label className="block">
                        Sample Size
                        <select
                          value={
                            qualityStartContexts[activity.processFlowVersionStageId]?.sizeId ?? ''
                          }
                          onChange={(event) =>
                            setQualityStartContexts((current) => ({
                              ...current,
                              [activity.processFlowVersionStageId]: {
                                sizeId: event.target.value,
                                quantity:
                                  current[activity.processFlowVersionStageId]?.quantity ?? '',
                              },
                            }))
                          }
                        >
                          <option value="">Select one size</option>
                          {sizes.map((size) => (
                            <option key={size.id} value={size.id}>
                              {size.style} · {size.sizeLabel}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  {activity.qualityForm.executionScope === 'SIZE' && (
                    <label className="block">
                      Sample Quantity
                      <input
                        type="number"
                        min="1"
                        value={
                          qualityStartContexts[activity.processFlowVersionStageId]?.quantity ?? ''
                        }
                        onChange={(event) =>
                          setQualityStartContexts((current) => ({
                            ...current,
                            [activity.processFlowVersionStageId]: {
                              sizeId: current[activity.processFlowVersionStageId]?.sizeId ?? '',
                              quantity: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                  )}
                  {activity.executionMultiplicity === 'BATCHED' && (
                    <FinalBatchAllocationForm
                      coverage={activity.coverage!}
                      values={qualityBatchAllocations[activity.processFlowVersionStageId] ?? {}}
                      onChange={(sizeId, value) =>
                        updateFinalBatchAllocation(
                          activity.processFlowVersionStageId,
                          sizeId,
                          value,
                        )
                      }
                      error={qualityBatchErrors[activity.processFlowVersionStageId]}
                      disabled={startQuality.isPending}
                    />
                  )}
                  <button
                    className="min-h-11 rounded bg-primary px-4 text-primary-foreground"
                    disabled={startQuality.isPending}
                    onClick={() => {
                      const context = qualityStartContexts[activity.processFlowVersionStageId];
                      if (activity.executionMultiplicity === 'BATCHED') {
                        startQualityBatch(activity.processFlowVersionStageId, activity.coverage);
                        return;
                      }
                      startQuality.mutate({
                        activityId: activity.processFlowVersionStageId,
                        body:
                          activity.qualityForm.executionScope === 'SIZE'
                            ? {
                                sampleJobOrderLineSizeId: context?.sizeId,
                                sampleQuantity: Number(context?.quantity),
                              }
                            : {},
                      });
                    }}
                  >
                    {startQuality.isPending ? 'Starting…' : 'Start Inspection'}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </section>
      )}

      <section
        id="prepared"
        tabIndex={-1}
        className="rounded-xl border border-border bg-surface p-4"
      >
        <h2 className="font-semibold">Final quantities ready for QA</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter the cumulative quantity currently ready for Final QA. You can increase it as more
          goods become ready at the configured production activity.
        </p>
        <div className="mt-3 space-y-3">
          {sizes.map((size) => (
            <label
              key={size.id}
              className="flex min-h-14 items-center justify-between gap-4 rounded-lg border border-border p-3"
            >
              <span>
                <span className="block font-medium">{size.style}</span>
                <span className="text-sm text-muted-foreground">
                  Garment size {size.sizeLabel} · job quantity {size.orderedQuantity}
                </span>
              </span>
              <input
                className="min-h-12 w-24 rounded-md border border-border bg-background px-3 text-right text-lg"
                aria-label={`Final quantity ready for QA, ${size.style}, garment size ${size.sizeLabel}`}
                type="number"
                min={0}
                max={size.orderedQuantity}
                disabled={
                  !(job.preparedQuantityEntry?.available ?? job.status === 'PRODUCTION_COMPLETE')
                }
                value={prepared[size.id] ?? String(size.preparedQuantity)}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) =>
                  setPrepared((current) => ({
                    ...current,
                    [size.id]: event.target.value,
                  }))
                }
              />
            </label>
          ))}
        </div>
        {(job.preparedQuantityEntry?.available ?? job.status === 'PRODUCTION_COMPLETE') && (
          <button
            className="mt-4 min-h-12 w-full rounded-lg bg-primary px-5 text-primary-foreground"
            disabled={savePrepared.isPending}
            onClick={() =>
              savePrepared.mutate({ body: preparedBody, key: `${id}:prepared:${job.version}` })
            }
          >
            {savePrepared.isPending ? 'Saving…' : 'Submit final quantities to QA'}
          </button>
        )}
        {job.status === 'READY_FOR_QA' && (
          <p className="mt-3 rounded-md bg-primary/10 p-3 text-sm">
            Production is complete and ready for QA.
          </p>
        )}
      </section>
    </main>
  );
}
