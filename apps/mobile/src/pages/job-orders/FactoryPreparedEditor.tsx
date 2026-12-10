import { useEffect, useRef, useState } from 'react';
import type { JobOrderDetail } from '@erve/types';
import { getFactoryWorkflow } from '@erve/shared';
import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import {
  factoryErrorCode,
  factoryErrorMessage,
  useFactoryAction,
  useFactorySnapshot,
} from './factory-action.js';

type Draft = { version: number; saved: Record<string, number>; values: Record<string, string> };
const integer = (value: string) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value));

export function FactoryPreparedEditor({ job, canEdit }: { job: JobOrderDetail; canEdit: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [current, setSavedJob] = useFactorySnapshot(job);
  const [bulk, setBulk] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const reviewPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (review) {
      reviewPanel.current?.scrollIntoView?.({ block: 'start' });
      reviewPanel.current?.focus({ preventScroll: true });
    }
  }, [review]);
  const [notice, setNotice] = useState('');
  const [refreshed, setRefreshed] = useState(false);
  const sizes = current.lines.flatMap((line) => line.sizes);
  const canPrepare =
    canEdit &&
    getFactoryWorkflow({
      ...current,
      stages: current.stages ?? [],
      qualityActivities: current.qualityActivities ?? [],
    }).canPrepare;
  const action = useFactoryAction(job.id, 'update-prepared-quantity', (updated) => {
    setSavedJob(updated);
    setDraft(null);
    setReview(false);
    setRefreshed(false);
    setNotice('Prepared quantities saved.');
  });
  const finalCoverage = current.qualityActivities.find(
    (activity) =>
      activity.executionMultiplicity === 'BATCHED' &&
      activity.coverageTarget === 'PREPARED_QUANTITY',
  )?.coverage;
  const commitment = (sizeId: string) =>
    finalCoverage?.preparedQuantityAuthoritative
      ? finalCoverage.availableBySize?.find((size) => size.jobOrderLineSizeId === sizeId)
          ?.allocatedQuantity
      : undefined;
  const value = (size: (typeof sizes)[number]) =>
    draft?.values[size.id] ?? String(size.preparedQuantity);
  const dirty = sizes.some(
    (size) => !integer(value(size)) || Number(value(size)) !== size.preparedQuantity,
  );
  const conflict =
    !!draft &&
    (draft.version !== current.version || factoryErrorCode(action.error) === 'STALE_VERSION');
  const invalid = sizes.some(
    (size) =>
      !integer(value(size)) ||
      Number(value(size)) > size.orderedQuantity ||
      Number(value(size)) < (commitment(size.id) ?? 0),
  );
  const newTotal = sizes.reduce(
    (sum, size) => sum + (integer(value(size)) ? Number(value(size)) : 0),
    0,
  );
  const savedTotal = sizes.reduce(
    (sum, size) => sum + (draft?.saved[size.id] ?? size.preparedQuantity),
    0,
  );
  const ordered = sizes.reduce((sum, size) => sum + size.orderedQuantity, 0);
  const edit = (changes: Record<string, string>) => {
    if (action.isError && !conflict) action.reset();
    setNotice('');
    setReview(false);
    setDraft((previous) => ({
      version: previous?.version ?? current.version,
      saved:
        previous?.saved ??
        Object.fromEntries(sizes.map((size) => [size.id, size.preparedQuantity])),
      values: {
        ...(previous?.values ??
          Object.fromEntries(sizes.map((size) => [size.id, String(size.preparedQuantity)]))),
        ...changes,
      },
    }));
  };
  const refresh = async () => {
    try {
      setSavedJob(await action.refresh());
      setRefreshed(true);
      setReview(false);
      setNotice('Saved values refreshed. Your draft is retained for comparison.');
    } catch {
      setNotice('Refresh failed. Your draft is retained. Try again.');
    }
  };
  return (
    <section
      id="prepared"
      tabIndex={-1}
      data-transaction-dirty={dirty || Object.values(bulk).some(Boolean) ? 'true' : 'false'}
      className="space-y-3 rounded-xl border border-border bg-surface p-4"
    >
      <h2 className="font-semibold">Prepared quantities</h2>
      <p className="text-sm text-muted-foreground">
        New quantities are cumulative units ready for Final QA.
      </p>
      {!canPrepare && (
        <p className="text-sm">
          Entry is not available.{' '}
          {current.preparedQuantityEntry?.associatedProductionActivity?.name
            ? `Start ${current.preparedQuantityEntry.associatedProductionActivity.name} first.`
            : 'Review production eligibility.'}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {conflict && (
        <p role="alert" className="text-sm text-danger">
          This draft uses version {draft?.version}; the Job Order has changed. Refresh saved values,
          compare, then explicitly discard the draft before entering a new plan.
        </p>
      )}
      {current.lines.map((line) => (
        <div key={line.id} className="space-y-3 border-t border-border pt-3">
          <div className="flex items-center gap-3">
            <MobileStyleThumbnail
              styleId={line.styleId}
              image={line.primaryImage}
              label={line.styleNumber}
            />
            <div>
              <h3 className="font-semibold">{line.styleNumber}</h3>
              <p className="text-xs text-muted-foreground">{line.styleName}</p>
            </div>
          </div>
          {canPrepare && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-xs">
                Set all sizes
                <input
                  aria-label={`Set all ${line.styleNumber}`}
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3"
                  inputMode="numeric"
                  type="text"
                  value={bulk[line.id] ?? ''}
                  disabled={action.isPending || conflict}
                  onChange={(event) =>
                    setBulk((previous) => ({ ...previous, [line.id]: event.target.value }))
                  }
                />
              </label>
              <button
                className="min-h-11 rounded-lg border border-border px-3 text-xs"
                disabled={action.isPending || conflict || !integer(bulk[line.id] ?? '')}
                onClick={() => {
                  edit(Object.fromEntries(line.sizes.map((size) => [size.id, bulk[line.id]!])));
                  setBulk((previous) => ({ ...previous, [line.id]: '' }));
                }}
              >
                Apply to all sizes
              </button>
            </div>
          )}
          {line.sizes.map((size) => {
            const raw = value(size);
            const floor = commitment(size.id);
            const error = !integer(raw)
              ? 'Enter a whole number.'
              : Number(raw) > size.orderedQuantity
                ? `Maximum ${size.orderedQuantity}.`
                : floor !== undefined && Number(raw) < floor
                  ? `Minimum ${floor} committed to Final QA.`
                  : '';
            return (
              <div key={size.id} className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong>{size.sizeLabel}</strong>
                  <span className="text-xs text-muted-foreground">
                    Ordered {size.orderedQuantity} · Saved{' '}
                    {draft?.saved[size.id] ?? size.preparedQuantity}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {floor === undefined
                    ? 'Final QA commitments unavailable; checked on save.'
                    : `Final QA committed ${floor}`}
                </p>
                {conflict && (
                  <p className="text-xs">Current saved quantity {size.preparedQuantity}</p>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <button
                    aria-label={`Decrease ${size.sizeLabel}`}
                    className="min-h-11 min-w-11 rounded-lg border border-border"
                    disabled={
                      !canPrepare ||
                      action.isPending ||
                      conflict ||
                      !integer(raw) ||
                      Number(raw) <= 0
                    }
                    onClick={() => edit({ [size.id]: String(Number(raw) - 1) })}
                  >
                    −
                  </button>
                  <label className="min-w-0 flex-1 text-xs">
                    New cumulative
                    <input
                      aria-label={`Prepared ${size.sizeLabel}`}
                      aria-invalid={!!error}
                      inputMode="numeric"
                      type="text"
                      pattern="[0-9]*"
                      className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-right text-lg"
                      value={raw}
                      disabled={!canPrepare || action.isPending || conflict}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => edit({ [size.id]: event.target.value })}
                    />
                  </label>
                  <button
                    aria-label={`Increase ${size.sizeLabel}`}
                    className="min-h-11 min-w-11 rounded-lg border border-border"
                    disabled={!canPrepare || action.isPending || conflict || !integer(raw)}
                    onClick={() => edit({ [size.id]: String(Number(raw) + 1) })}
                  >
                    +
                  </button>
                </div>
                {error && (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {action.isError && (
        <div role="alert" className="space-y-2 text-sm">
          <p>{factoryErrorMessage(action.error)}</p>
          {!conflict && (
            <button
              className="min-h-11 rounded-lg border border-border px-3"
              disabled={action.isPending}
              onClick={action.retry}
            >
              Retry safely
            </button>
          )}
        </div>
      )}
      {(conflict || action.isError) && (
        <button
          className="min-h-11 rounded-lg border border-border px-3 text-sm"
          disabled={action.isPending}
          onClick={() => void refresh()}
        >
          Refresh saved values
        </button>
      )}
      {refreshed && draft && (
        <button
          className="min-h-11 rounded-lg border border-danger px-3 text-sm"
          onClick={() => {
            setDraft(null);
            setBulk({});
            action.reset();
            setRefreshed(false);
            setNotice('Draft discarded. Review refreshed quantities before editing.');
          }}
        >
          Discard draft and use refreshed values
        </button>
      )}
      {canPrepare && review && (
        <div
          ref={reviewPanel}
          tabIndex={-1}
          className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-3 text-sm"
          role="region"
          aria-label="Review cumulative quantities"
        >
          <p className="font-semibold">Review cumulative quantities</p>
          {sizes.map((size) => (
            <p key={size.id}>
              {size.sizeLabel}: {draft?.saved[size.id] ?? size.preparedQuantity} → {value(size)} ·
              Remaining {size.orderedQuantity - Number(value(size))}
            </p>
          ))}
        </div>
      )}
      {canPrepare && (
        <div
          className="sticky bottom-0 space-y-3 border-t border-border bg-surface py-3"
          style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
        >
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">New total</dt>
              <dd className="font-semibold">{invalid ? 'Check input' : newTotal}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Change</dt>
              <dd className="font-semibold">
                {invalid ? '—' : `${newTotal - savedTotal >= 0 ? '+' : ''}${newTotal - savedTotal}`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Remaining</dt>
              <dd className="font-semibold">{invalid ? '—' : ordered - newTotal}</dd>
            </div>
          </dl>

          <button
            className="min-h-12 w-full rounded-lg bg-primary px-3 font-medium text-primary-foreground disabled:opacity-50"
            disabled={!dirty || invalid || conflict || action.isPending}
            onClick={() =>
              review
                ? action.submit({
                    expectedVersion: draft!.version,
                    sizes: sizes.map((size) => ({
                      jobOrderLineSizeId: size.id,
                      preparedQuantity: Number(value(size)),
                    })),
                  })
                : setReview(true)
            }
          >
            {action.isPending
              ? 'Saving…'
              : review
                ? 'Save prepared quantities'
                : 'Review quantities'}
          </button>
        </div>
      )}
    </section>
  );
}
