import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  AssignedFactoryTaskSummary,
  PaginatedResponse,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';
import { MobileTransactionCard } from '../../components/mobile/MobileTransactionCard.js';
import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import { useMobileReadCheck } from '../../components/mobile/MobileContractRoute.js';

function message(error: unknown): string {
  if (!isAxiosError<ApiErrorResponse>(error)) return error instanceof Error && error.message.startsWith('API ') ? error.message : 'Tasks are temporarily unavailable.';
  switch (error.response?.data?.error?.code) {
    case 'FACTORY_MAPPING_REQUIRED':
      return 'Your account is not mapped to a factory. Contact an administrator.';
    case 'FACTORY_MAPPING_AMBIGUOUS':
      return 'Your legacy account has multiple factory mappings. Contact an administrator.';
    case 'FORBIDDEN':
      return 'You do not have permission to view factory tasks.';
    default:
      return typeof error.response?.data?.error?.message === 'string'
        ? error.response.data.error.message
        : 'You appear to be offline. Your session has not been ended.';
  }
}

export function FactoryTaskListPage() {
  const checkContract = useMobileReadCheck();
  const [params, setParams] = useSearchParams();
  const section = ['production', 'prepared', 'quality'].find(
    (value) => value === params.get('section'),
  );
  const view = ['confirmation', 'history'].includes(params.get('view') ?? '')
    ? params.get('view')!
    : 'active';
  const search = params.get('search') ?? '';
  const historyStatus = ['CLOSED', 'CANCELLED'].includes(params.get('status') ?? '')
    ? params.get('status')!
    : undefined;
  const change = (values: Record<string, string | undefined>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  const tasks = useInfiniteQuery({
    queryKey: ['factory-tasks', view, historyStatus, search],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      await checkContract(signal);
      const response = await apiClient.get<
        ApiSuccessResponse<PaginatedResponse<AssignedFactoryTaskSummary>>
      >('/job-orders/assigned-tasks', {
        signal,
        params: {
          search: search.trim() || undefined,
          limit: 50,
          cursor: pageParam,
          scope: view === 'history' ? 'HISTORY' : 'ACTIVE',
          status:
            view === 'confirmation'
              ? 'SENT_TO_FACTORY'
              : view === 'history'
                ? historyStatus
                : undefined,
        },
      });
      const result = response.data.data;
      if (result.items.some(item =>
        (view === 'history' ? !['CLOSED', 'CANCELLED'].includes(item.status) : ['CLOSED', 'CANCELLED'].includes(item.status)) ||
        (view === 'confirmation' && item.status !== 'SENT_TO_FACTORY') ||
        (view === 'history' && historyStatus && item.status !== historyStatus)))
        throw new Error('API compatibility error. The server did not apply the selected task scope.');
      return result;
    },
    getNextPageParam: (last) =>
      last.pageInfo.hasMore ? (last.pageInfo.nextCursor ?? undefined) : undefined,
  });
  const fatal = tasks.isError && (isAxiosError(tasks.error)
    ? [401, 403].includes(tasks.error.response?.status ?? 0)
    : tasks.error instanceof Error && tasks.error.message.startsWith('API '));
  const items = fatal ? [] : tasks.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <main className="min-h-full space-y-4 bg-background px-4 py-5">
      <header>
        <h1 className="text-xl font-semibold">
          {section === 'prepared'
            ? 'Prepared quantities'
            : section === 'production'
              ? 'Production'
              : section === 'quality'
                ? 'Quality status'
                : 'Assigned jobs'}
        </h1>
        <p className="text-sm text-muted-foreground">Your factory’s live Job Orders.</p>
      </header>
      <input
        className="min-h-11 w-full rounded-lg border border-border bg-surface px-3"
        aria-label="Search tasks"
        placeholder="Search Job Order number"
        value={search}
        onChange={(event) => change({ search: event.target.value })}
      />
      <div className="flex flex-wrap gap-2" aria-label="Work views">
        {(
          [
            ['active', 'Active'],
            ['confirmation', 'Awaiting confirmation'],
            ['history', 'History'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={view === key}
            className={`min-h-11 rounded-lg border px-3 text-sm ${view === key ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-surface'}`}
            onClick={() => change({ view: key === 'active' ? undefined : key, status: undefined })}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'history' && (
        <label className="flex items-center gap-3 text-sm">
          History status
          <select
            aria-label="History status"
            className="min-h-11 rounded-lg border border-border bg-surface px-3"
            value={historyStatus ?? ''}
            onChange={(event) => change({ status: event.target.value })}
          >
            <option value="">Completed and cancelled</option>
            <option value="CLOSED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>
      )}
      <button
        className="min-h-11 rounded-lg border border-border px-4 text-sm"
        onClick={() => void tasks.refetch()}
        disabled={tasks.isFetching}
      >
        {tasks.isFetching && !tasks.isPending ? 'Refreshing…' : 'Refresh'}
      </button>
      {tasks.isPending && <p role="status">Loading assigned tasks…</p>}
      {tasks.isError && (
        <section className="rounded-lg border border-danger/40 bg-surface p-4" role="alert">
          <p>{message(tasks.error)}</p>
          <button
            className="mt-3 min-h-11 rounded-lg bg-primary px-4 text-primary-foreground"
            onClick={() =>
              void (tasks.isFetchNextPageError ? tasks.fetchNextPage() : tasks.refetch())
            }
            disabled={tasks.isFetching}
          >
            {tasks.isFetchNextPageError ? 'Try loading more again' : 'Try again'}
          </button>
        </section>
      )}
      {!tasks.isPending && !tasks.isError && !items.length && (
        <p className="rounded-lg border border-border bg-surface p-4">
          No assigned tasks match this view.
        </p>
      )}
      <div className="space-y-3">
        {items.map((task) => {
          const style = task.primaryStyle?.consistent ? task.primaryStyle.style : null;
          return (
            <MobileTransactionCard
              key={task.id}
              to={`/factory-tasks/${task.id}${section ? `#${section}` : task.nextAction ? `#${task.nextAction.section}` : ''}`}
            >
              <div className="flex items-start gap-3">
                {style ? (
                  <MobileStyleThumbnail
                    styleId={style.id}
                    image={style.primaryImage}
                    label={style.styleNumber}
                  />
                ) : (
                  <span className="mobile-style-thumbnail text-xs">Style unavailable</span>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="break-words font-semibold">{task.jobOrderNumber}</p>
                  <p className="text-sm text-muted-foreground">
                    {style ? style.styleNumber : 'Style identity unavailable'}
                  </p>
                  <p className="text-sm">{task.operationalState.primaryDisplayState.label}</p>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">Ordered</dt>
                  <dd className="font-semibold">{task.orderedQuantityTotal}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Prepared</dt>
                  <dd className="font-semibold">{task.preparedQuantityTotal}</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
                <span className="text-muted-foreground">
                  {task.requiredDeliveryDate
                    ? `Due ${new Date(task.requiredDeliveryDate).toLocaleDateString('en-IN')}`
                    : task.factory.name}
                </span>
                <span className="font-medium text-primary">
                  {task.nextAction?.label ?? 'View status'} →
                </span>
                {task.isDelayed && <span className="text-warning">Delayed</span>}
              </div>
            </MobileTransactionCard>
          );
        })}
      </div>
      {tasks.hasNextPage && !tasks.isFetchNextPageError && (
        <button
          className="min-h-12 w-full rounded-lg border border-border bg-surface px-4"
          disabled={tasks.isFetching}
          onClick={() => void tasks.fetchNextPage()}
        >
          {tasks.isFetchingNextPage ? 'Loading more…' : 'Load more'}
        </button>
      )}
      {items.length > 0 && !tasks.hasNextPage && (
        <p className="text-center text-xs text-muted-foreground">End of matching work</p>
      )}
    </main>
  );
}
