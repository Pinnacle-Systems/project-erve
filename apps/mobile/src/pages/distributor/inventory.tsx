import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import type {
  ApiSuccessResponse,
  RetailStoreInventoryResponse,
  RetailStoreInventorySourcesResponse,
  RetailStoreInventoryStyleCard,
  StoreFifoAction,
} from '@erve/types';
import { apiClient } from '../../lib/api-client.js';
import { MobileState } from '../../components/mobile/MobileState.js';
import { MobileStyleThumbnail } from '../../components/mobile/MobileStyleThumbnail.js';
import { StoreEntry } from './store-entry.js';

export const inventoryPath = '/retail-store-inventory';
export const fifoPath = inventoryPath + '/store-fifo';
export const control =
  'min-h-11 max-w-full rounded-lg border border-border bg-surface px-3 py-2 text-foreground';
export const actionClass = control + ' inline-flex items-center font-medium disabled:opacity-50';
export const panel = 'mobile-transaction-card space-y-3';
export const layout = 'min-w-0 space-y-4 bg-background p-4 text-foreground';

export async function read<T>(path: string, params: object, signal: AbortSignal) {
  return (await apiClient.get<ApiSuccessResponse<T>>(path, { params, signal })).data.data;
}

export function PageControls({
  query,
}: {
  query: {
    isFetching: boolean;
    isError: boolean;
    hasNextPage: boolean;
    refetch: () => unknown;
    fetchNextPage: () => unknown;
  };
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        className={actionClass}
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {query.isError ? 'Retry' : 'Refresh'}
      </button>
      {query.hasNextPage && !query.isError && (
        <button
          className={actionClass}
          disabled={query.isFetching}
          onClick={() => void query.fetchNextPage()}
        >
          Load more
        </button>
      )}
    </div>
  );
}

function StyleIdentity({ card }: { card: RetailStoreInventoryStyleCard }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <MobileStyleThumbnail
        styleId={card.styleId}
        image={card.primaryImage}
        label={card.styleNumber}
      />
      <div className="min-w-0">
        <h2 className="font-semibold">{card.styleNumber}</h2>
        <p>{card.styleName}</p>
      </div>
    </div>
  );
}

function Sources({
  account,
  storeKey,
  card,
}: {
  account: string;
  storeKey: string;
  card: RetailStoreInventoryStyleCard;
}) {
  const query = useInfiniteQuery({
    queryKey: ['distributor', account, 'sources', storeKey, card.cardKey],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      read<RetailStoreInventorySourcesResponse>(
        inventoryPath + '/sources',
        {
          storeKey,
          styleId: card.styleId,
          purchaseMode: card.purchaseMode,
          cursor: pageParam ?? undefined,
        },
        signal,
      ),
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
  });
  const items = query.isSuccess ? query.data.pages.flatMap((page) => page.items) : [];
  return (
    <div className="space-y-2">
      {query.isPending && <p role="status">Loading stock sources…</p>}
      {query.isError && <p role="alert">Unable to load stock sources.</p>}
      {query.isSuccess && !items.length && <p>No sources recorded.</p>}
      <ul className="space-y-2">
        {items.map((source) => (
          <li key={source.erveDispatchId + ':' + source.saleOrderLineId}>
            {source.erveDispatchNumber} · {source.sizeCode}
            <br />
            Received {source.receipt.receivedQuantity ?? 'not recorded'} ·{' '}
            {source.receipt.receivedAt?.slice(0, 10) ?? 'No receipt date'}
          </li>
        ))}
      </ul>
      <PageControls query={query} />
    </div>
  );
}

function InventoryCard({
  card,
  storeKey,
  account,
  canEnter,
}: {
  card: RetailStoreInventoryStyleCard;
  storeKey: string;
  account: string;
  canEnter: boolean;
}) {
  const [sources, setSources] = useState(false);
  const saleReturn = card.purchaseMode === 'SALE_RETURN';
  return (
    <article className={panel}>
      <StyleIdentity card={card} />
      <p className="text-sm">
        {saleReturn ? 'Sale-or-Return position' : 'Outright · shipment and receipt only'}
      </p>
      <div className="space-y-2">
        {card.sizes.map((size) => {
          const cell = card.cells[size.sizeId];
          const position = saleReturn ? cell?.saleReturn : null;
          return (
            <section key={size.sizeId} className="rounded-lg border border-border p-2 text-sm">
              <h3 className="font-semibold">
                {size.sizeCode}
                {!size.active && ' · Inactive size'}
              </h3>
              <p>Received {cell?.attestedReceivedQuantity ?? 'not recorded'}</p>
              {position && (
                <>
                  <p>
                    Sold {position.actualSoldQuantity} · Returned {position.returnedQuantity} ·
                    Remaining {position.remainingWithDistributor}
                  </p>
                  <p>
                    Available for sale {position.availableForActualSale} · Available for new return{' '}
                    {position.availableForNewReturn}
                  </p>
                </>
              )}
            </section>
          );
        })}
      </div>
      {canEnter && saleReturn && storeKey.startsWith('S:') && (
        <div className="flex flex-wrap gap-2">
          <Link className={actionClass} to={entryPath('SALE', storeKey, card.styleId)}>
            Report Sales
          </Link>
          <Link className={actionClass} to={entryPath('RETURN', storeKey, card.styleId)}>
            Request Return
          </Link>
        </div>
      )}
      <button className={actionClass} aria-expanded={sources} onClick={() => setSources(!sources)}>
        Stock sources
      </button>
      {sources && <Sources account={account} storeKey={storeKey} card={card} />}
    </article>
  );
}

export function entryPath(action: StoreFifoAction, storeKey?: string, styleId?: string) {
  const params = new URLSearchParams();
  if (storeKey) params.set('storeKey', storeKey);
  if (styleId) params.set('styleId', styleId);
  return (
    '/distributor/' + (action === 'SALE' ? 'sales' : 'returns') + (params.size ? '?' + params : '')
  );
}

export function StoreInventory({
  account,
  action,
  canEnter,
}: {
  account: string;
  action?: StoreFifoAction;
  canEnter: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const storeKey = params.get('storeKey') || '';
  const styleId = params.get('styleId') || '';
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const query = useInfiniteQuery({
    queryKey: ['distributor', account, 'inventory', action ?? '', storeKey, search],
    refetchOnWindowFocus: !styleId,
    refetchOnReconnect: !styleId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      read<RetailStoreInventoryResponse>(
        inventoryPath,
        {
          storeKey: storeKey || undefined,
          style: search || undefined,
          purchaseMode: action ? 'SALE_RETURN' : undefined,
          cursor: pageParam ?? undefined,
        },
        signal,
      ),
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
  });
  const stores = query.isSuccess ? query.data.pages.flatMap((page) => page.items) : [];
  const selected = stores.find((store) => store.storeKey === storeKey);
  const title =
    action === 'SALE' ? 'Report Sales' : action === 'RETURN' ? 'Request Return' : 'Store Inventory';
  const target =
    selected?.mapped &&
    selected.styles.find((card) => card.styleId === styleId && card.purchaseMode === 'SALE_RETURN');
  if (action && target && selected)
    return (
      <StoreEntry
        key={storeKey + ':' + styleId}
        account={account}
        action={action}
        store={selected}
        card={target}
      />
    );
  return (
    <main className={layout}>
      <h1 className="text-xl font-semibold">{title}</h1>
      {selected ? (
        <div className="flex flex-wrap items-center gap-2">
          <strong>{selected.name}</strong>
          <button
            className={actionClass}
            onClick={() => {
              setSearch('');
              setText('');
              setParams({});
            }}
          >
            Change Store
          </button>
        </div>
      ) : (
        <p>Select a Retail Store.</p>
      )}
      {storeKey && !styleId && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(text.trim());
          }}
        >
          <input
            className={control}
            aria-label="Search styles"
            placeholder="Style number or name"
            maxLength={100}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button className={actionClass}>Search</button>
        </form>
      )}
      {query.isPending && (
        <MobileState title="Loading inventory" kind="loading">
          Checking authorized Store inventory.
        </MobileState>
      )}
      {query.isError && (
        <MobileState title="Unable to load inventory" kind="error">
          Retry the inventory request.
        </MobileState>
      )}
      {query.isSuccess &&
        (!stores.length || (action && !storeKey && !stores.some((store) => store.mapped))) && (
          <MobileState title={storeKey ? 'No matching inventory' : 'No eligible Store inventory'}>
            Stock appears here when it is available for your account.
          </MobileState>
        )}
      {!storeKey &&
        stores
          .filter((store) => !action || store.mapped)
          .map((store) => (
            <Link
              className={actionClass + ' w-full'}
              key={store.storeKey}
              to={'?' + new URLSearchParams({ storeKey: store.storeKey })}
            >
              {store.name}
              {store.code && ' · ' + store.code}
            </Link>
          ))}
      {selected?.styles.map((card) =>
        action ? (
          <article className={panel} key={card.cardKey}>
            <StyleIdentity card={card} />
            <Link className={actionClass} to={entryPath(action, selected.storeKey, card.styleId)}>
              Choose {card.styleNumber}
            </Link>
          </article>
        ) : (
          <InventoryCard
            key={card.cardKey}
            card={card}
            storeKey={selected.storeKey}
            account={account}
            canEnter={canEnter}
          />
        ),
      )}
      {styleId && query.isSuccess && !target && (
        <MobileState title="Style unavailable" kind="locked">
          Choose an authorized Sale-or-Return style.
        </MobileState>
      )}
      <PageControls query={query} />
    </main>
  );
}
