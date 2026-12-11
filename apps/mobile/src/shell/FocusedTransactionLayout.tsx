import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { ConfirmDialog } from '@erve/app-components';
import { DirtyFieldTracker } from '../ota/update-guards.js';
import { inFlightWrites } from '../ota/inflight-writes.js';

/** Retains transaction state while links, programmatic switches or history navigation are reviewed. */
export function FocusedTransactionLayout({ children }: { children: ReactNode }) {
  const tracker = useRef<DirtyFieldTracker | null>(null);
  const writes = useSyncExternalStore(
    (listener) => inFlightWrites.subscribe(listener),
    () => inFlightWrites.count(),
  );
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search) &&
      (Boolean(tracker.current?.blockingReason()) || inFlightWrites.count() > 0),
  );
  useEffect(() => {
    const fields = new DirtyFieldTracker();
    tracker.current = fields;
    const stop = fields.start();
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (fields.blockingReason() || inFlightWrites.count() > 0) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      stop();
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, []);
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-focused-transaction>
      {children}
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave this transaction?"
        description={
          writes > 0
            ? 'Wait for the save or evidence upload to finish before leaving.'
            : 'Changes entered on this screen may not be saved.'
        }
        confirmLabel="Leave"
        cancelLabel="Stay"
        loading={writes > 0}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset();
        }}
        onConfirm={() => {
          if (writes === 0 && blocker.state === 'blocked') blocker.proceed();
        }}
      />
    </div>
  );
}
