import { type SVGProps, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@erve/primitives';
import { useAuth } from '../auth/AuthContext.js';
import { ThemeModeSelector } from '../theme/ThemeModeSelector.js';
import { PoweredByPinnacleBranding } from '../branding/PoweredByPinnacleBranding.js';
import { OtaStatusSection } from '../ota/OtaStatusSection.js';
import { BiometricLoginSection } from './BiometricLoginSection.js';
import { inFlightWrites } from '../ota/inflight-writes.js';

function PersonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </svg>
  );
}

function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

const ICON_BUTTON_CLASS =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors ' +
  'hover:bg-surface-muted focus-visible:outline-hidden focus-visible:ring-[length:var(--erp-focus-ring-width)] ' +
  'focus-visible:ring-[var(--erp-focus-ring)] focus-visible:ring-offset-[var(--erp-focus-ring-offset)]';

/**
 * Top-right account trigger for the mobile authenticated shell. Opens a
 * bottom sheet (not the small anchored popover `ThemeModeControl` uses on
 * desktop — poor touch UX stacked inside another sheet) containing the
 * signed-in user's identity, theme selection, and log out.
 */
export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const loggingOut = useRef(false);
  const writes = useSyncExternalStore(
    listener => inFlightWrites.subscribe(listener),
    () => inFlightWrites.count(),
  );
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setConfirmLogout(false); }}>
      <DialogTrigger asChild>
        <button type="button" aria-label="Account menu" className={ICON_BUTTON_CLASS}>
          <PersonIcon className="h-6 w-6" />
        </button>
      </DialogTrigger>
      <DialogContent variant="bottom-sheet" aria-describedby={undefined}>
        <div className="flex items-center justify-between gap-4">
          <DialogTitle>Account</DialogTitle>
          <DialogClose asChild>
            <button type="button" aria-label="Close" className={ICON_BUTTON_CLASS}>
              <CloseIcon className="h-5 w-5" />
            </button>
          </DialogClose>
        </div>

        <div className="mt-1">
          <p className="text-sm font-medium text-foreground">{user.name}</p>
          <p className="text-xs text-muted-foreground">{user.roles.join(', ')}</p>
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Theme
          </div>
          <ThemeModeSelector />
        </div>

        <BiometricLoginSection />

        <OtaStatusSection />

        <div className="mt-5 border-t border-border pt-4">
          {writes > 0 && <p role="status">Wait for the transaction to finish before logging out.</p>}
          {confirmLogout && <p role="alert">Logging out discards unsaved entry. An unconfirmed transaction may already appear in History.</p>}
          <Button
            variant="secondary"
            width="fill"
            disabled={writes > 0}
            onClick={async () => {
              if (loggingOut.current || inFlightWrites.count() > 0) return;
              if (!confirmLogout && document.querySelector('[data-focused-transaction] [data-transaction-dirty="true"]')) {
                setConfirmLogout(true);
                return;
              }
              loggingOut.current = true;
              setOpen(false);
              setConfirmLogout(false);
              try {
                await logout();
                navigate('/login');
              } finally {
                loggingOut.current = false;
              }
            }}
          >
            {confirmLogout ? 'Confirm logout' : 'Log out'}
          </Button>
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <PoweredByPinnacleBranding className="justify-center" />
        </div>
      </DialogContent>
    </Dialog>
  );
}

AccountMenu.displayName = 'AccountMenu';
