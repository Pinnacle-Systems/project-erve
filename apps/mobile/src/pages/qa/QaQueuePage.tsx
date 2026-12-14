import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  PaginatedResponse,
  QualityWorkItem,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';
import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import { useMobileReadCheck } from '../../components/mobile/MobileContractRoute.js';
import {canStartQualityWork,qualityDraft} from './quality-work-actions.js';
import { MobileTransactionCard } from '../../components/mobile/MobileTransactionCard.js';

type QualityWorkFilter =
  'AVAILABLE' | 'IN_PROGRESS' | 'FAILED' | 'MISSED' | 'COMPLETED' | 'RECONCILIATION_CONFLICT';

const QUALITY_FILTERS: QualityWorkFilter[] = [
  'AVAILABLE',
  'IN_PROGRESS',
  'FAILED',
  'MISSED',
  'COMPLETED',
  'RECONCILIATION_CONFLICT',
];

function errorMessage(error: unknown) {
  if (!isAxiosError<ApiErrorResponse>(error)) return error instanceof Error && error.message.startsWith('API ') ? error.message : 'QA work is temporarily unavailable.';
  if (!error.response) return 'You appear to be offline. Pull to refresh or try again.';
  return error.response.data?.error?.message ?? 'Unable to confirm the response. Try again.';
}

export function QaQueuePage({ readOnly = false }: { readOnly?: boolean }) {
  const checkContract = useMobileReadCheck();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedFilter = searchParams.get('filter');
  const filter = QUALITY_FILTERS.includes(requestedFilter as QualityWorkFilter)
    ? (requestedFilter as QualityWorkFilter)
    : '';
  const search = searchParams.get('search') ?? '';
  const formCode = searchParams.get('formCode') ?? '';
  const activityId = searchParams.get('activityId') ?? '';
  const endpoint = readOnly ? '/job-orders/quality-visibility' : '/job-orders/quality-work';

  // GET /job-orders/quality-work is cursor-paginated and server-filtered
  // (QW1) — status/conflict/factory/search are all applied by the server,
  // never by fetching one unpaginated array and filtering it here, which is
  // exactly what let the old take-100 window silently hide eligible work.
  const query = useInfiniteQuery({
    queryKey: ['process-flow-quality-work', endpoint, filter, search, formCode, activityId],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      await checkContract(signal);
      const response = (
        await apiClient.get<ApiSuccessResponse<PaginatedResponse<QualityWorkItem>>>(endpoint, {
          signal,
          params: {
            formCode: formCode || undefined,
            activityId: activityId || undefined,
            status: filter && filter !== 'RECONCILIATION_CONFLICT' ? filter : undefined,
            conflict: filter === 'RECONCILIATION_CONFLICT' ? 'true' : undefined,
            search: search.trim() || undefined,
            limit: 25,
            cursor: pageParam,
          },
        })
      ).data.data;
      if (response.items.some(item =>
        (formCode && item.activity.qualityForm.code !== formCode.trim()) ||
        (activityId && item.activity.processFlowVersionStageId !== activityId.trim())))
        throw new Error('API compatibility error. The server did not apply the selected pinned identity.');
      return response;
    },
    getNextPageParam: (lastPage) =>
      lastPage.pageInfo.hasMore && lastPage.pageInfo.nextCursor
        ? lastPage.pageInfo.nextCursor
        : undefined,
  });
  const qualityWork = useMemo(
    () => query.isError && (isAxiosError(query.error)
      ? [401,403].includes(query.error.response?.status??0)
      : query.error instanceof Error && query.error.message.startsWith('API '))
      ? [] : query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data, query.isError, query.error],
  );

  return (
    <main className="min-h-full space-y-4 bg-background px-4 py-5">
      <div>
        <h1 className="text-2xl font-semibold">QA Work</h1>
        <p className="text-sm text-muted-foreground">
          Pinned quality activities, current work and recorded inspections.
        </p>
      </div>
      <input
        className="min-h-12 w-full rounded-md border border-border bg-surface px-4"
        placeholder="Job order, activity or factory"
        aria-label="Search QA work"
        value={search}
        onChange={(event) =>
          setSearchParams(
            (previous) => {
              const next = new URLSearchParams(previous);
              if (event.target.value) next.set('search', event.target.value);
              else next.delete('search');
              return next;
            },
            { replace: true },
          )
        }
      />
      <select
        className="min-h-12 w-full rounded-md border border-border bg-surface px-3"
        aria-label="QA status"
        value={filter}
        onChange={(event) => {
          const nextFilter = event.target.value as QualityWorkFilter | '';
          setSearchParams(
            (previous) => {
              const next = new URLSearchParams(previous);
              if (nextFilter) next.set('filter', nextFilter);
              else next.delete('filter');
              return next;
            },
            { replace: true },
          );
        }}
      >
        <option value="">All statuses</option>
        <option value="AVAILABLE">Available</option>
        <option value="IN_PROGRESS">In progress</option>
        <option value="FAILED">Failed / retry required</option>
        <option value="MISSED">Missed</option>
        <option value="COMPLETED">Completed</option>
        <option value="RECONCILIATION_CONFLICT">Reconciliation conflict</option>
      </select>
      {formCode && (
        <p className="text-sm">
          Pinned form code: <strong>{formCode}</strong>
        </p>
      )}
      {activityId && (
        <p className="break-all text-xs text-muted-foreground">Selected activity: {activityId}</p>
      )}
      <button
        className="min-h-11 rounded-md border border-border px-4"
        onClick={() => void query.refetch()}
        disabled={query.isFetching}
      >
        {query.isFetching && !query.isFetchingNextPage ? 'Refreshing…' : 'Refresh'}
      </button>
      {query.isLoading && <p role="status">Loading QA work…</p>}
      {query.isError && (
        <section role="alert" className="rounded-lg border border-danger/40 bg-surface p-4">
          <p>{errorMessage(query.error)}</p>
          <button
            className="mt-3 min-h-11 rounded-md bg-primary px-4 text-primary-foreground"
            onClick={() =>
              void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())
            }
          >
            Try again
          </button>
        </section>
      )}
      {!query.isLoading && !query.isError && qualityWork.length === 0 && !query.hasNextPage && (
        <p className="rounded-lg border border-border bg-surface p-5">
          No Quality activities match this view.
        </p>
      )}
      <div className="space-y-3">
        {qualityWork.map((item) => {
          const coverage = item.activity.coverage;
          const conflict = coverage?.reconciliationConflict === true;
          return (
            <MobileTransactionCard
              key={`${item.jobOrderId}:${item.activity.processFlowVersionStageId}`}
              to={`/quality-work/${item.jobOrderId}/${item.activity.processFlowVersionStageId}`}
            >
              {item.primaryStyle?.consistent ? (
                <div className="mb-3 flex items-center gap-3">
                  <MobileStyleThumbnail
                    styleId={item.primaryStyle.style.id}
                    image={item.primaryStyle.style.primaryImage}
                    label={item.primaryStyle.style.styleNumber}
                  />
                  <span className="text-sm">{item.primaryStyle.style.styleNumber}</span>
                </div>
              ) : <p className="mb-2 text-sm text-muted-foreground">Style identity unavailable</p>}
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-semibold">{item.jobOrderNumber}</p>
                  <p className="text-sm text-muted-foreground">{item.activity.name}</p>
                </div>
                <span className="max-w-full text-xs [overflow-wrap:normal]">
                  {conflict ? 'Reconciliation conflict' : item.activity.status.replaceAll('_', ' ')}
                </span>
              </div>
              <p className="mt-2 text-sm">{item.factory.name}</p>
              <p className="mt-2 text-sm font-medium text-[var(--erp-text-link)]">
                {readOnly
                  ? 'Review quality status'
                  : qualityDraft(item.activity)
                    ? 'Review saved draft'
                    : item.activity.execution
                      ? item.activity.status === 'FAILED'
                        ? 'Review failed attempt'
                        : 'Review recorded inspection'
                      : canStartQualityWork(item.activity)
                        ? 'Review and start activity'
                        : 'View activity status'}
              </p>
              {item.activity.status === 'FAILED' && <p className="mt-2 text-sm">Retry required</p>}
              {item.activity.status === 'MISSED' && (
                <p className="mt-2 text-sm">Not performed during its Production activity</p>
              )}
              {coverage && (
                <p className="mt-2 text-sm">
                  Coverage {coverage.inspectedPhysicalCoverage ?? coverage.inspectedQuantity} /{' '}
                  {coverage.preparedQuantityAuthoritative ? coverage.preparedQuantity : '—'}
                </p>
              )}
            </MobileTransactionCard>
          );
        })}
      </div>
      {query.hasNextPage && (
        <button
          className="min-h-11 w-full rounded-md border border-border px-4"
          onClick={() => void query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
        >
          {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
      {query.isFetchNextPageError && (
        <p className="text-sm text-danger" role="alert">
          Unable to load more QA work. Try again.
        </p>
      )}
    </main>
  );
}
