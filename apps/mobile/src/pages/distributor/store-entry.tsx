import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { createId } from '@erve/shared';
import type {
  ApiSuccessResponse,
  DistributorReturnView,
  DistributorSalesReportView,
  RetailStoreInventoryStoreIdentity,
  RetailStoreInventoryStyleCard,
  StoreFifoAction,
  StoreFifoAvailability,
  StoreFifoReturnSubmitInput,
  StoreFifoSalesSubmitInput,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';
import { actionClass, control, entryPath, fifoPath, layout, panel, read } from './inventory.js';

type Result = { replayed: boolean } & (
  { salesReport: DistributorSalesReportView } | { distributorReturn: DistributorReturnView }
);
type Request = { key: string; body: StoreFifoSalesSubmitInput | StoreFifoReturnSubmitInput };

function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
function validDate(date: string) {
  const parsed = new Date(date + 'T00:00:00Z');
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === date &&
    date <= today()
  );
}

export function StoreEntry({
  account,
  action,
  store,
  card,
}: {
  account: string;
  action: StoreFifoAction;
  store: RetailStoreInventoryStoreIdentity;
  card: RetailStoreInventoryStyleCard;
}) {
  const sale = action === 'SALE';
  const title = sale ? 'Report Sales' : 'Request Return';
  const [sizeId, setSize] = useState('');
  const [date, setDate] = useState(today);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [review, setReview] = useState<Request | null>(null);
  const [ambiguous, setAmbiguous] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const requestLock = useRef(false);
  const confirmed = useRef(false);
  const client = useQueryClient();
  const size = card.sizes.find((item) => item.sizeId === sizeId);
  const dateOk = validDate(date);
  const scope = { storeKey: store.storeKey, styleId: card.styleId, sizeId, date };
  const availability = useQuery({
    queryKey: ['distributor', account, 'availability', scope],
    enabled: !!size && dateOk && !result,
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
    queryFn: async ({ signal }) => {
      const current = await read<StoreFifoAvailability>(fifoPath + '/availability', scope, signal);
      if (
        current.storeKey !== scope.storeKey ||
        current.styleId !== scope.styleId ||
        current.sizeId !== scope.sizeId ||
        current.asOfDate !== scope.date
      )
        throw new Error('Availability context mismatch');
      return current;
    },
  });
  const stock =
    availability.isSuccess && !availability.isFetching
      ? sale
        ? availability.data.availableForSale
        : availability.data.availableForReturn
      : null;
  const units = Number(quantity);
  const whole =
    /^\d+$/.test(quantity) && Number.isSafeInteger(units) && units > 0 && units <= 1_000_000;
  const ready =
    !!size && dateOk && stock !== null && whole && units <= stock && (sale || !!reason.trim());
  const dirty =
    !result && (!!sizeId || date !== today() || !!quantity || !!reason || !!remarks || !!review);
  const history = '/distributor/history?tab=' + (sale ? 'sales' : 'returns');

  async function submit(request: Request) {
    if (requestLock.current || confirmed.current || (!ambiguous && !ready)) return;
    requestLock.current = true;
    setPending(true);
    setError('');
    try {
      const response = await apiClient.post<ApiSuccessResponse<Result>>(
        fifoPath + (sale ? '/sales-reports' : '/returns'),
        request.body,
        { headers: { 'Idempotency-Key': request.key } },
      );
      const saved = response.data.data;
      if (
        !saved ||
        (sale
          ? !('salesReport' in saved) || !saved.salesReport?.id
          : !('distributorReturn' in saved) || !saved.distributorReturn?.id)
      ) {
        throw new Error('Missing confirmed transaction');
      }
      confirmed.current = true;
      setResult(saved);
      setReview(null);
      setAmbiguous(false);
      void client.invalidateQueries({ queryKey: ['distributor', account], refetchType: 'none' });
    } catch (caught) {
      const status = isAxiosError(caught) ? caught.response?.status : undefined;
      if (ambiguous || !status || status >= 500 || status === 408) {
        setAmbiguous(true);
        setError(
          'The server result could not be confirmed. Retry this exact request before entering another transaction.',
        );
      } else {
        setReview(null);
        setError(
          isAxiosError(caught)
            ? (caught.response?.data?.error?.message ??
                'Submission was rejected. Review the available stock and try again.')
            : 'Submission was rejected.',
        );
        void availability.refetch();
      }
    } finally {
      requestLock.current = false;
      setPending(false);
    }
  }

  if (result) {
    const record = 'salesReport' in result ? result.salesReport : result.distributorReturn;
    return (
      <main className={layout}>
        <section className={panel} role="status">
          <h1 className="text-xl font-semibold">
            {sale ? 'Sale recorded' : 'Return request submitted'}
          </h1>
          <p>
            {'returnNumber' in record
              ? record.returnNumber + ' · ' + record.status
              : 'Sales report reference ' + record.id}
          </p>
          <p>
            {store.name} · {card.styleNumber} · {size?.sizeCode}
          </p>
          {result.replayed && <p>The server confirmed the previously recorded transaction.</p>}
          {!sale && <p>Physical receipt and credit-note completion are separate steps.</p>}
          <h2 className="font-semibold">Source allocation</h2>
          <ul>
            {record.lines.map((line) => (
              <li key={line.id}>
                {line.erveDispatch.erveDispatchNumber} ·{' '}
                {'quantitySold' in line ? line.quantitySold : line.requestedQuantity} units
              </li>
            ))}
          </ul>
        </section>
        <div className="flex flex-wrap gap-2">
          <button
            className={actionClass}
            onClick={() => {
              setSize('');
              setQuantity('');
              setReview(null);
              setResult(null);
              setError('');
              confirmed.current = false;
              client.removeQueries({ queryKey: ['distributor', account, 'availability'] });
            }}
          >
            {sale ? 'Report another size' : 'Request another size'}
          </button>
          <Link className={actionClass} to={entryPath(action, store.storeKey)}>
            Choose another style
          </Link>
          <Link className={actionClass} to={history}>
            View transaction history
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className={layout} data-transaction-dirty={dirty ? 'true' : 'false'}>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p>
        {store.name} · {card.styleNumber} · {card.styleName}
      </p>
      {!sale && (
        <p className="text-sm">
          This submits a return request. Physical receipt and credit-note completion are separate
          steps.
        </p>
      )}
      {review ? (
        <section className={panel}>
          <h2 className="font-semibold">{sale ? 'Review sale' : 'Review return'}</h2>
          <p>
            {date} · {size?.sizeCode} · {quantity} units
          </p>
          {!sale && <p>Return reason: {reason}</p>}
          {remarks && <p>Remarks: {remarks}</p>}
          <p className="text-sm">Source allocation is determined by the server at submission.</p>
          {!ambiguous && stock !== null && units > stock && (
            <p role="alert">Availability changed. Edit the quantity to continue.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {!ambiguous && (
              <button className={actionClass} disabled={pending} onClick={() => setReview(null)}>
                Edit entry
              </button>
            )}
            <button
              className={actionClass}
              disabled={pending || (!ambiguous && !ready)}
              onClick={() => void submit(review)}
            >
              {pending
                ? 'Submitting…'
                : ambiguous
                  ? 'Retry exact request'
                  : sale
                    ? 'Submit sale'
                    : 'Submit return'}
            </button>
          </div>
        </section>
      ) : (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (!ready) return;
            const base = {
              storeKey: store.storeKey,
              styleId: card.styleId,
              sizeId,
              quantity: units,
              remarks: remarks.trim() || null,
            };
            setError('');
            setReview({
              key: createId(),
              body: sale
                ? { ...base, reportDate: date }
                : { ...base, returnDate: date, returnReason: reason.trim() },
            });
          }}
        >
          <label className="grid gap-1">
            Size
            <select
              className={control}
              value={sizeId}
              onChange={(event) => setSize(event.target.value)}
            >
              <option value="">Choose size</option>
              {card.sizes.map((item) => (
                <option key={item.sizeId} value={item.sizeId}>
                  {item.sizeCode} · {item.sizeLabel}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            {sale ? 'Sale date' : 'Return date'}
            <input
              className={control}
              type="date"
              value={date}
              max={today()}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          {!dateOk && <p role="alert">Enter a valid date no later than today.</p>}
          {size && dateOk && (
            <div className="text-sm">
              {availability.isFetching && <p role="status">Checking availability…</p>}
              {stock !== null && (
                <p>
                  {sale ? 'Available for sale' : 'Available for new return'}: {stock}
                </p>
              )}
              {availability.data && availability.data.excluded.receivedAfterDateUnits > 0 && (
                <p>Stock received after this date is excluded.</p>
              )}
              {availability.data && availability.data.excluded.unverifiedReceiptUnits > 0 && (
                <p>Stock without verified receipt dates is excluded.</p>
              )}
              {availability.isError && <p role="alert">Availability could not be verified.</p>}
              <button
                type="button"
                className={actionClass}
                disabled={availability.isFetching}
                onClick={() => void availability.refetch()}
              >
                Refresh availability
              </button>
            </div>
          )}
          <label className="grid gap-1">
            Quantity
            <input
              className={control}
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          {quantity && !whole && <p role="alert">Enter a whole quantity from 1 to 1,000,000.</p>}
          {whole && stock !== null && units > stock && (
            <p role="alert">Only {stock} units available for this date.</p>
          )}
          {!sale && (
            <label className="grid gap-1">
              Return reason
              <textarea
                className={control}
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          )}
          <label className="grid gap-1">
            Remarks (optional)
            <textarea
              className={control}
              maxLength={1000}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
            />
          </label>
          <button className={actionClass} disabled={!ready}>
            {sale ? 'Review sale' : 'Review return'}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
