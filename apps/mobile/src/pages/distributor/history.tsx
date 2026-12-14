import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ApiSuccessResponse,
  DistributorReturnStatus,
  DistributorReturnView,
  DistributorSalesReportView,
  PaginatedResponse,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';
import { MobileState } from '../../components/mobile/MobileState.js';
import { actionClass, control, layout, panel, read, PageControls } from './inventory.js';

type RecordView = DistributorReturnView | DistributorSalesReportView;
const statuses: Record<DistributorReturnStatus, string> = {
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
};
const endpoint = (returns: boolean) =>
  returns ? '/distributor-returns' : '/distributor-sales-reports';
const history = '/distributor/history';

function RecordSummary({ record, detail = false }: { record: RecordView; detail?: boolean }) {
  const returnRecord = 'returnNumber' in record ? record : null;
  const identity = returnRecord?.returnNumber ?? 'Sales report reference ' + record.id;
  const date = 'reportDate' in record ? record.reportDate : record.returnDate;
  const groups = new Map<string, { label: string; quantity: number }>();
  for (const line of record.lines) {
    const storeName = line.store?.name ?? 'Store identity unavailable';
    const key = JSON.stringify([line.store?.storeKey, line.styleId, line.sizeId ?? line.sizeCode]);
    const current = groups.get(key);
    const quantity = 'quantitySold' in line ? line.quantitySold : line.requestedQuantity;
    if (current) current.quantity += quantity;
    else
      groups.set(key, {
        label: storeName + ' · ' + line.styleNumber + ' · ' + line.sizeCode,
        quantity,
      });
  }
  return (
    <>
      {detail ? (
        <h1 className="break-all text-xl font-semibold">{identity}</h1>
      ) : (
        <h2 className="break-all font-semibold">{identity}</h2>
      )}
      <p>
        {date.slice(0, 10)}
        {returnRecord && ' · ' + statuses[returnRecord.status]}
      </p>
      <ul>
        {Array.from(groups, ([key, item]) => (
          <li key={key}>
            {item.label} · {item.quantity} units
          </li>
        ))}
      </ul>
      {detail && (
        <>
          {returnRecord && (
            <>
              <p>Return reason: {returnRecord.returnReason}</p>
              {returnRecord.rejectionReason && (
                <p>Rejection reason: {returnRecord.rejectionReason}</p>
              )}
              {returnRecord.approvalRemarks && (
                <p>Approval remarks: {returnRecord.approvalRemarks}</p>
              )}
            </>
          )}
          {record.remarks && <p>Remarks: {record.remarks}</p>}
          <h2 className="font-semibold">Source allocation</h2>
          <ul className="space-y-2">
            {record.lines.map((line) => (
              <li key={line.id} className="rounded-lg border border-border p-2">
                <p>
                  {line.erveDispatch.erveDispatchNumber} · {line.saleOrderNumber}
                </p>
                <p>
                  {line.styleNumber} · {line.styleName} · {line.sizeCode}
                </p>
                {'quantitySold' in line ? (
                  <p>Sold {line.quantitySold}</p>
                ) : (
                  <p>
                    Requested {line.requestedQuantity} · Approved {line.approvedQuantity ?? '—'} ·
                    Received {line.receivedQuantity ?? '—'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export function TransactionHistory({ account }: { account: string }) {
  const [params, setParams] = useSearchParams();
  const returns = params.get('tab') === 'returns';
  const status = returns ? params.get('status') || '' : '';
  const query = useInfiniteQuery({
    queryKey: ['distributor', account, 'history', returns, status],
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      read<PaginatedResponse<RecordView>>(
        endpoint(returns),
        { status: status || undefined, cursor: pageParam ?? undefined },
        signal,
      ),
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
  });
  const items = query.isSuccess ? query.data.pages.flatMap((page) => page.items) : [];
  return (
    <main className={layout}>
      <h1 className="text-xl font-semibold">Transaction History</h1>
      <div className="flex gap-2" aria-label="Transaction type">
        <Link
          className={actionClass}
          aria-current={!returns ? 'page' : undefined}
          to={history + '?tab=sales'}
        >
          Sales
        </Link>
        <Link
          className={actionClass}
          aria-current={returns ? 'page' : undefined}
          to={history + '?tab=returns'}
        >
          Returns
        </Link>
      </div>
      {returns && (
        <label className="grid gap-1">
          Return status
          <select
            className={control}
            value={status}
            onChange={(event) =>
              setParams(
                event.target.value
                  ? { tab: 'returns', status: event.target.value }
                  : { tab: 'returns' },
              )
            }
          >
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {query.isPending && (
        <MobileState title="Loading history" kind="loading">
          Checking authorized transactions.
        </MobileState>
      )}
      {query.isError && (
        <MobileState title="Unable to load history" kind="error">
          Retry the history request.
        </MobileState>
      )}
      {query.isSuccess && !items.length && (
        <MobileState title={returns ? 'No returns found' : 'No sales found'}>
          Transactions matching this view will appear here.
        </MobileState>
      )}
      {items.map((record) => (
        <article className={panel} key={record.id}>
          <RecordSummary record={record} />
          <Link
            className={actionClass}
            to={
              history + '/' + (returns ? 'returns' : 'sales') + '/' + encodeURIComponent(record.id)
            }
          >
            View details
          </Link>
        </article>
      ))}
      <PageControls query={query} />
    </main>
  );
}

export function TransactionDetail({ account }: { account: string }) {
  const { kind, id = '' } = useParams();
  const returns = kind === 'returns';
  const queryClient = useQueryClient();
  const key = ['distributor', account, 'detail', kind, id];
  const path = endpoint(returns) + '/' + encodeURIComponent(id);
  const query = useQuery({
    queryKey: key,
    enabled: kind === 'sales' || returns,
    retry: false,
    queryFn: ({ signal }) => read<RecordView>(path, {}, signal),
  });
  const [version, setVersion] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const record = query.data;
  const allowed =
    query.isSuccess &&
    !query.isFetching &&
    record &&
    'status' in record &&
    record.status === 'SUBMITTED';

  async function cancel() {
    if (lock.current || version === null || !allowed || record.version !== version) return;
    lock.current = true;
    setPending(true);
    setMessage('');
    try {
      await apiClient.post<ApiSuccessResponse<DistributorReturnView>>(path + '/cancel', {
        expectedVersion: version,
      });
      setMessage('Cancellation confirmed by the server.');
    } catch {
      setMessage(
        'Cancellation could not be confirmed. Review the refreshed status and version before trying again.',
      );
    } finally {
      setVersion(null);
      await Promise.all([
        query.refetch(),
        queryClient.invalidateQueries({ queryKey: ['distributor', account, 'history'] }),
      ]);
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <main className={layout} data-transaction-dirty={version !== null ? 'true' : undefined}>
      <Link className={actionClass} to={history + '?tab=' + (returns ? 'returns' : 'sales')}>
        Back to History
      </Link>
      {!returns && kind !== 'sales' ? (
        <p role="alert">Unknown transaction type.</p>
      ) : query.isPending ? (
        <p role="status">Loading transaction…</p>
      ) : query.isError || !record ? (
        <p role="alert">Unable to verify this transaction.</p>
      ) : (
        <section className={panel}>
          <RecordSummary record={record} detail />
        </section>
      )}
      {message && <p role="status">{message}</p>}
      {allowed && version === null && (
        <button
          className={actionClass}
          disabled={pending}
          onClick={() => setVersion(record.version)}
        >
          Cancel return
        </button>
      )}
      {version !== null && (
        <section className={panel} role="group" aria-label="Confirm return cancellation">
          <p>Cancel this submitted return request?</p>
          {(!allowed || record.version !== version) && !pending && (
            <p role="alert">The return changed. Review its current status before continuing.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className={actionClass} disabled={pending} onClick={() => setVersion(null)}>
              Keep return
            </button>
            <button
              className={actionClass}
              disabled={pending || !allowed || record.version !== version}
              onClick={() => void cancel()}
            >
              Confirm cancellation
            </button>
          </div>
        </section>
      )}
      <button
        className={actionClass}
        disabled={pending || query.isFetching}
        onClick={() => void query.refetch()}
      >
        {query.isError ? 'Retry' : 'Refresh'}
      </button>
    </main>
  );
}
