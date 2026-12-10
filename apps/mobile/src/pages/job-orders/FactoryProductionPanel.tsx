import { useEffect, useState } from 'react';
import type { JobOrderDetail, JobOrderStage, Role } from '@erve/types';
import { canMutateJobOrderProduction, getFactoryWorkflow } from '@erve/shared';
import {
  factoryErrorCode,
  factoryErrorMessage,
  useFactoryAction,
  useFactorySnapshot,
} from './factory-action.js';

type Review = {
  mode: 'start' | 'complete' | 'undo';
  stage: JobOrderStage;
  version: number;
  text: string;
};
export function FactoryProductionPanel({ job, roles }: { job: JobOrderDetail; roles: Role[] }) {
  const [review, setReview] = useState<Review | null>(null);
  const [current, setFresh] = useFactorySnapshot(job);
  const [notice, setNotice] = useState('');
  const [checkedAt, setCheckedAt] = useState(() => Date.now());
  useEffect(() => {
    if (!roles.includes('MERCHANDISER') || roles.includes('ADMIN')) return;
    const timer = window.setInterval(() => setCheckedAt(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [roles]);
  const saved = (updated: JobOrderDetail) => {
    setFresh(updated);
    setReview(null);
    setNotice('Production action saved.');
  };
  const start = useFactoryAction(job.id, 'start-stage', saved);
  const complete = useFactoryAction(job.id, 'complete-stage', saved);
  const undo = useFactoryAction(job.id, 'undo-stage', saved);
  const action = review?.mode === 'complete' ? complete : review?.mode === 'undo' ? undo : start;
  const workflow = getFactoryWorkflow(current);
  const canAct = canMutateJobOrderProduction({ roles });
  const pending = start.isPending || complete.isPending || undo.isPending;
  const conflict =
    !!review &&
    (review.version !== current.version || factoryErrorCode(action.error) === 'STALE_VERSION');
  const eligibleUndo = (stage: JobOrderStage) => {
    if (
      current.historicalImport ||
      !['IN_PRODUCTION', 'PRODUCTION_COMPLETE'].includes(current.status) ||
      !stage.completedAt ||
      stage.status !== 'COMPLETED'
    )
      return false;
    if (
      !roles.includes('ADMIN') &&
      !(
        roles.includes('MERCHANDISER') &&
        checkedAt - new Date(stage.completedAt).getTime() <= 24 * 60 * 60 * 1000
      )
    )
      return false;
    const next = current.stages.find(
      (candidate) => candidate.stageSequence === stage.stageSequence + 1,
    );
    if (next && next.status !== 'NOT_STARTED') return false;
    const final = current.stages.at(-1)?.id === stage.id;
    return (
      !final ||
      !current.qualityActivities.some(
        (activity) =>
          activity.executionMultiplicity === 'BATCHED' &&
          activity.coverage?.batches.some((batch) => batch.disposition !== 'CANCELLED'),
      )
    );
  };
  const open = (mode: Review['mode'], stage: JobOrderStage) => {
    start.reset();
    complete.reset();
    undo.reset();
    setNotice('');
    setReview({ mode, stage, version: current.version, text: '' });
  };
  const submit = () => {
    if (!review || conflict || !reviewEligible) return;
    action.submit({
      expectedVersion: review.version,
      stageStatusId: review.stage.id,
      ...(review.mode === 'complete'
        ? { remarks: review.text.trim() || null }
        : review.mode === 'undo'
          ? { reason: review.text.trim() }
          : {}),
    });
  };
  const reviewEligible =
    !review ||
    (review.mode === 'undo'
      ? eligibleUndo(review.stage)
      : canAct &&
        workflow.nextStage?.id === review.stage.id &&
        (review.mode === 'start' ? workflow.canStart : workflow.canComplete));
  return (
    <section
      id="production"
      tabIndex={-1}
      data-transaction-dirty={review?.text ? 'true' : 'false'}
      className="space-y-3 rounded-xl border border-border bg-surface p-4"
    >
      <h2 className="font-semibold">Production stages</h2>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <ol className="space-y-3">
        {current.stages.map((stage) => {
          const active = workflow.nextStage?.id === stage.id;
          const available =
            ['CONFIRMED_BY_FACTORY', 'IN_PRODUCTION'].includes(current.status) &&
            !current.historicalImport;
          const label =
            stage.status === 'COMPLETED'
              ? 'Completed'
              : !available
                ? 'Not available'
                : !active
                  ? 'Locked · previous stage'
                  : workflow.gateLocked
                    ? 'Locked · pre-production QA'
                    : stage.status === 'IN_PROGRESS'
                      ? workflow.inlineLocked
                        ? 'In progress · completion locked by Inline QA'
                        : 'In progress'
                      : 'Ready to start';
          return (
            <li key={stage.id} className="space-y-2 border-l-2 border-border pl-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">
                  {stage.stageSequence}. {stage.stageNameSnapshot}
                </span>
                <span
                  className={
                    stage.status === 'COMPLETED' ? 'text-success' : 'text-muted-foreground'
                  }
                >
                  {label}
                </span>
              </div>
              {stage.remarks && (
                <details>
                  <summary className="min-h-11 cursor-pointer py-3 text-xs">Saved remarks</summary>
                  <p className="whitespace-pre-wrap break-words">{stage.remarks}</p>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                {canAct && active && workflow.canStart && (
                  <button
                    className="min-h-11 rounded-lg border border-primary px-3 text-primary"
                    disabled={pending || !!review}
                    onClick={() => open('start', stage)}
                  >
                    Start {stage.stageNameSnapshot}
                  </button>
                )}
                {canAct && active && workflow.canComplete && (
                  <button
                    className="min-h-11 rounded-lg bg-primary px-3 text-primary-foreground disabled:opacity-50"
                    disabled={pending || !!review}
                    onClick={() => open('complete', stage)}
                  >
                    Complete {stage.stageNameSnapshot}
                  </button>
                )}
                {eligibleUndo(stage) && (
                  <button
                    className="min-h-11 rounded-lg border border-border px-3"
                    disabled={pending || !!review}
                    onClick={() => open('undo', stage)}
                  >
                    Undo {stage.stageNameSnapshot}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {workflow.gateLocked && (
        <p className="text-sm">
          Production locked pending pre-production QA. PP Sample and PPM are independent gates.
        </p>
      )}
      {workflow.inlineLocked && (
        <p className="text-sm">
          Inline QA must pass before this stage can be completed. Production work can continue.
        </p>
      )}
      {review && (
        <div
          role="region"
          aria-label="Review stage action"
          className="space-y-3 rounded-lg border border-primary/40 p-3 text-sm"
        >
          <h3 className="font-semibold">
            {review.mode === 'start' ? 'Start' : review.mode === 'complete' ? 'Complete' : 'Undo'}{' '}
            {review.stage.stageNameSnapshot}?
          </h3>
          <p>
            {review.mode === 'undo'
              ? 'This reopens the completed stage. A reason is required; downstream production and Final QA restrictions are checked on save.'
              : 'Review the current stage before confirming. The server checks dependencies and QA gates again.'}
          </p>
          {review.mode !== 'start' && (
            <label className="block">
              {review.mode === 'undo' ? 'Undo reason (required)' : 'Completion remarks (optional)'}
              <textarea
                className="mt-1 min-h-20 w-full rounded-lg border border-border bg-background p-3"
                value={review.text}
                disabled={pending}
                onChange={(event) => {
                  if (action.isError && !conflict) action.reset();
                  setReview({ ...review, text: event.target.value });
                }}
              />
            </label>
          )}
          {action.isError && <p role="alert">{factoryErrorMessage(action.error)}</p>}
          {(conflict || !reviewEligible) && (
            <p role="alert">
              The reviewed version changed. Refresh, then discard this action and review the current
              stage.
            </p>
          )}
          {(action.isError || conflict || !reviewEligible) && (
            <button
              className="min-h-11 rounded-lg border border-border px-3"
              disabled={pending}
              onClick={() =>
                void action
                  .refresh()
                  .then(setFresh)
                  .catch(() => setNotice('Refresh failed. Your remarks are retained.'))
              }
            >
              Refresh stage state
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className="min-h-11 rounded-lg border border-border px-3"
              disabled={pending}
              onClick={() => {
                setReview(null);
                start.reset();
                complete.reset();
                undo.reset();
              }}
            >
              Cancel action
            </button>
            <button
              className="min-h-11 rounded-lg bg-primary px-3 text-primary-foreground disabled:opacity-50"
              disabled={
                pending ||
                conflict ||
                !reviewEligible ||
                (review.mode === 'undo' && !review.text.trim())
              }
              onClick={submit}
            >
              {pending
                ? 'Saving…'
                : review.mode === 'start'
                  ? 'Confirm start'
                  : review.mode === 'complete'
                    ? 'Confirm completion'
                    : 'Confirm undo'}
            </button>
          </div>
          {action.isError && !conflict && (
            <button
              className="min-h-11 rounded-lg border border-border px-3"
              disabled={pending || !reviewEligible}
              onClick={() => {
                if (reviewEligible) action.retry();
              }}
            >
              Retry safely
            </button>
          )}
        </div>
      )}
    </section>
  );
}
