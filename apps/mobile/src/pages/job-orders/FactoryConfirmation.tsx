import { useState } from 'react';
import type { JobOrderDetail } from '@erve/types';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@erve/primitives';
import { factoryErrorMessage, useFactoryAction, useFactorySnapshot } from './factory-action.js';

export function FactoryConfirmation({
  job,
  canConfirm: roleCanConfirm,
}: {
  job: JobOrderDetail;
  canConfirm: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState('');
  const [current, setFresh] = useFactorySnapshot(job);
  const [refreshError, setRefreshError] = useState('');
  const action = useFactoryAction(job.id, 'confirm', (updated) => {
    setFresh(updated);
    setOpen(false);
    setAcknowledged('');
  });
  const canConfirm = roleCanConfirm && current.factoryActionEligibility?.confirm !== false;
  const revisionKey = `${current.id}:${current.version}:${current.disclaimerRevision}`;
  const confirmed = action.isSuccess && current.factoryConfirmationStatus === 'CONFIRMED';
  if (confirmed)
    return (
      <p role="status" className="rounded-lg border border-border bg-surface p-3 text-sm">
        Factory confirmation saved.
      </p>
    );
  if (current.status !== 'SENT_TO_FACTORY' || current.historicalImport) return null;
  const refresh = async () => {
    try {
      setFresh(await action.refresh());
      setAcknowledged('');
      action.reset();
      setRefreshError('');
    } catch {
      setRefreshError('Terms could not be refreshed. Try again.');
    }
  };
  return (
    <section
      id="confirmation"
      tabIndex={-1}
      className="rounded-xl border border-border bg-surface p-4"
    >
      <h2 className="font-semibold">Factory confirmation</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Review the style, size quantities and commercial terms before confirming.
      </p>
      {!canConfirm ? (
        <p className="mt-2 text-sm">Awaiting acknowledgement by the assigned Factory.</p>
      ) : (
        <button
          className="mt-3 min-h-12 w-full rounded-lg bg-primary px-3 text-primary-foreground disabled:opacity-50"
          onClick={() => setOpen(true)}
        >
          Review commercial terms
        </button>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!action.isPending) setOpen(value);
        }}
      >
        <DialogContent
          variant="bottom-sheet"
          className="max-h-[85dvh] overflow-y-auto"
          onEscapeKeyDown={(event) => {
            if (action.isPending) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (action.isPending) event.preventDefault();
          }}
        >
          <div
            data-transaction-dirty={acknowledged === revisionKey ? 'true' : 'false'}
            className="space-y-4"
          >
            <DialogTitle>Review commercial terms</DialogTitle>
            <DialogDescription>
              {current.jobOrderNumber} · Revision {current.disclaimerRevision}
            </DialogDescription>
            <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
              {current.lines.map((line) => (
                <div key={line.id}>
                  <strong>{line.styleNumber}</strong>
                  <p>{line.styleName}</p>
                  <p>
                    {line.sizes
                      .map((size) => `${size.sizeLabel}: ${size.orderedQuantity}`)
                      .join(' · ')}
                  </p>
                </div>
              ))}
              <p>Ordered quantity: {current.orderedQuantityTotal}</p>
              <p>Unit price: ₹{current.unitPrice.toLocaleString('en-IN')}</p>
              <p>
                Process: {current.processFlowVersion.processFlow.name} v
                {current.processFlowVersion.versionNumber}
              </p>
              <p>
                Required delivery:{' '}
                {current.requiredDeliveryDate
                  ? new Date(current.requiredDeliveryDate).toLocaleDateString('en-IN')
                  : 'Not specified'}
              </p>
            </div>
            <div className="whitespace-pre-wrap break-words rounded-lg bg-muted/30 p-3 text-sm">
              {current.disclaimerText || 'No disclaimer is available. Contact the merchandiser.'}
            </div>
            <label className="flex min-h-12 items-start gap-3 text-sm">
              <input
                className="mt-1 size-5 shrink-0"
                type="checkbox"
                checked={acknowledged === revisionKey}
                disabled={action.isPending || !current.disclaimerText}
                onChange={(event) => setAcknowledged(event.target.checked ? revisionKey : '')}
              />
              I have read and acknowledge the Job Order commercial terms and disclaimer.
            </label>
            {action.isError && (
              <div role="alert" className="space-y-2 text-sm">
                <p>{factoryErrorMessage(action.error)}</p>
                <button
                  className="min-h-11 rounded-lg border border-border px-3"
                  onClick={() => void refresh()}
                >
                  Refresh terms
                </button>
              </div>
            )}
            {refreshError && (
              <p role="alert" className="text-sm text-danger">
                {refreshError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className="min-h-11 flex-1 rounded-lg border border-border px-3"
                disabled={action.isPending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
              <button
                className="min-h-12 flex-1 rounded-lg bg-primary px-3 text-primary-foreground disabled:opacity-50"
                disabled={
                  action.isPending ||
                  acknowledged !== revisionKey ||
                  !current.disclaimerText ||
                  !canConfirm
                }
                onClick={() =>
                  action.submit({
                    expectedVersion: current.version,
                    expectedDisclaimerRevision: current.disclaimerRevision,
                    acknowledgeDisclaimer: true,
                  })
                }
              >
                {action.isPending ? 'Confirming…' : 'Confirm job order'}
              </button>
            </div>
            {action.isError && acknowledged === revisionKey && (
              <button
                className="min-h-11 w-full rounded-lg border border-border px-3 text-sm"
                disabled={action.isPending}
                onClick={action.retry}
              >
                Retry safely
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
