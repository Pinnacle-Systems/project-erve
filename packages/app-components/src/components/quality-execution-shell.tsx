import { PageHeader } from './page-header.js';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@erve/primitives';

export const qualityExecutionControlClass =
  'h-control w-full rounded-control border border-[var(--erp-form-field-border)] bg-surface-raised px-[var(--erp-control-padding-x)] text-control text-foreground outline-hidden focus:border-[var(--erp-form-field-focus-border)] focus:ring-[length:var(--erp-focus-ring-width)] focus:ring-[var(--erp-focus-ring)] disabled:opacity-[var(--erp-disabled-opacity)]';
export const qualityExecutionTextAreaClass = `${qualityExecutionControlClass} min-h-24 py-2`;

export interface QualityExecutionPageShellProps extends HTMLAttributes<HTMLElement> {
  jobOrderId: string;
  jobOrderNumber: string;
  onNavigateBack?(): void;
  /** Optional page-level actions (e.g. PDF Print/Download) shown alongside the back link. */
  actions?: ReactNode;
}

export function QualityExecutionPageShell({
  jobOrderId,
  jobOrderNumber,
  onNavigateBack,
  actions,
  children,
  className,
  ...props
}: QualityExecutionPageShellProps) {
  return (
    <main
      className={cn('min-h-full min-w-0 bg-background', className)}
      data-quality-execution-shell="true"
      {...props}
    >
      <div className="w-full min-w-0 space-y-4">
        <nav
          aria-label="Quality execution navigation"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <a
            href={`/job-orders/${jobOrderId}`}
            onClick={
              onNavigateBack
                ? (event) => {
                    if (
                      event.button !== 0 ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    onNavigateBack();
                  }
                : undefined
            }
            aria-label={`Back to Job Order ${jobOrderNumber}`}
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control px-1 py-2 text-sm font-semibold text-foreground/80 transition hover:text-foreground hover:underline hover:underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--erp-focus-ring)]"
          >
            <span aria-hidden="true" className="shrink-0 text-base leading-none">
              ←
            </span>
            <span className="min-w-0 truncate">Job Order {jobOrderNumber}</span>
          </a>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </nav>
        {children}
      </div>
    </main>
  );
}

export interface QualityExecutionHeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: ReactNode;
  formName: ReactNode;
  versionNumber?: number | string;
  attemptNumber: number;
  status: ReactNode;
  context?: ReactNode;
  compact?: boolean;
  identity?: ReactNode;
  batchNumber?: number;
  /** Optional identity visual (e.g. a Primary Style Image) rendered left of the title block — same slot convention as PageHeader. Opt-in — omitted by every existing caller, so it changes nothing for them. */
  leadingVisual?: ReactNode;
}

export function QualityExecutionHeader({
  title,
  formName,
  versionNumber,
  attemptNumber,
  status,
  context,
  leadingVisual,
  identity,
  compact,
  batchNumber,
  className,
  ...props
}: QualityExecutionHeaderProps) {
  return (
    <header
      className={cn('flex items-start gap-3', className)}
      data-quality-execution-header="true"
      {...props}
    >
      {compact && typeof title === 'string' ? (
        <PageHeader
          className="w-full border-0 bg-transparent px-0 py-0"
          density="compact"
          wrapActions
          leadingVisual={leadingVisual}
          title={title}
          details={
            <div className="mt-1 space-y-1 text-sm text-muted-foreground">
              <p>
                {formName}
                {versionNumber === undefined ? null : ` v${versionNumber}`} · Attempt{' '}
                {attemptNumber} · <span className="font-medium text-foreground">{status}</span>
                {batchNumber === undefined ? null : ` · Physical batch ${batchNumber}`}
              </p>
              {identity ? <div className="flex flex-wrap gap-x-4 gap-y-1">{identity}</div> : null}
              {context}
            </div>
          }
        />
      ) : (
        <>
          {leadingVisual && <div className="shrink-0">{leadingVisual}</div>}
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
            <p className="text-sm text-muted-foreground">
              {formName}
              {versionNumber === undefined ? null : ` v${versionNumber}`} · Attempt {attemptNumber}{' '}
              · <span className="font-medium text-foreground">{status}</span>
            </p>
            {context ? <div className="text-sm text-muted-foreground">{context}</div> : null}
          </div>
        </>
      )}
    </header>
  );
}

export interface QualityExecutionSectionProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  collapsible?: boolean;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}

export function QualityExecutionSection({
  collapsible,
  title,
  description,
  actions,
  children,
  className,
  ...props
}: QualityExecutionSectionProps) {
  if (collapsible)
    return (
      <details
        open
        className={cn(
          'min-w-0 rounded-card border border-border bg-surface p-3 shadow-card',
          className,
        )}
        data-quality-execution-section="true"
        {...props}
      >
        <summary className="cursor-pointer py-1 text-lg font-semibold">{title}</summary>
        {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
        <div className="mt-3 space-y-3">{children}</div>
      </details>
    );
  return (
    <section
      className={cn(
        'space-y-4 rounded-card border border-border bg-surface p-3 shadow-card sm:p-4',
        className,
      )}
      data-quality-execution-section="true"
      {...props}
    >
      {title || description || actions ? (
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-3">
          <div className="space-y-1">
            {title ? <h2 className="text-lg font-semibold text-foreground">{title}</h2> : null}
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export interface QualityExecutionActionsProps extends HTMLAttributes<HTMLElement> {
  message?: ReactNode;
}

export function QualityExecutionActions({
  message,
  children,
  className,
  ...props
}: QualityExecutionActionsProps) {
  return (
    <footer
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4',
        className,
      )}
      data-quality-execution-actions="true"
      {...props}
    >
      <div>{message}</div>
      <div className="flex flex-wrap justify-end gap-3">{children}</div>
    </footer>
  );
}
