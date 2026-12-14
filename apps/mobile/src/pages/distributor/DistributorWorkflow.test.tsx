/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import { AppRoutes } from '../../routes/AppRoutes.js';
import { apiClient } from '../../lib/api-client.js';
import { protectedRouteReason } from '../../ota/update-guards.js';
vi.mock('../../lib/api-client.js', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
let account = 'actor-a';
vi.mock('../../auth/AuthContext.js', () => ({
  useAuth: () => ({ status: 'authenticated', user: { id: account, roles: ['DISTRIBUTOR'] } }),
}));
vi.mock('../../shell/AuthenticatedShell.js', () => ({ AuthenticatedShell: () => <Outlet /> }));

const position = {
  actualSoldQuantity: 2,
  returnedQuantity: 1,
  approvedAwaitingReceiptQuantity: 2,
  pendingRequestedQuantity: 3,
  remainingWithDistributor: 9,
  availableForActualSale: 7,
  availableForNewReturn: 4,
};
const measures = {
  sourceCount: 1,
  shippedQuantity: 12,
  attestedReceivedQuantity: 12,
  saleReturn: position,
};
const card = {
  styleId: 'tee',
  cardKey: 'tee:SALE_RETURN',
  styleNumber: 'TS-01',
  styleName: 'River tee',
  purchaseMode: 'SALE_RETURN',
  primaryImage: null,
  sizes: [
    { sizeId: 'kid', sizeCode: '4Y', sizeLabel: '4 years', active: true },
    { sizeId: 'adult', sizeCode: 'XXL', sizeLabel: 'Extra large', active: true },
  ],
  cells: { kid: measures, adult: measures },
  total: measures,
};
const store = {
  storeKey: 'S:north',
  mapped: true,
  name: 'North shop',
  code: 'NS',
  styles: [card],
  distributor: { id: 'dist', name: 'D', code: 'D' },
};
const line = {
  id: 'line',
  erveDispatch: { id: 'dispatch', erveDispatchNumber: 'ED-01' },
  sizeCode: '4Y',
  sizeLabel: '4 years',
  styleId: 'tee',
  styleNumber: 'TS-01',
  styleName: 'River tee',
  primaryImage: null,
  quantitySold: 2,
  requestedQuantity: 2,
  approvedQuantity: null,
  receivedQuantity: null,
  saleOrderNumber: 'SO-01',
  store: { storeKey: 'S:north', name: 'North shop', code: 'NS' },
};
const sale = {
  id: 'sale-1',
  reportDate: '2025-05-10',
  lines: [line],
  submittedBy: { id: 'u', name: 'Staff' },
  distributor: store.distributor,
};
const submitted = {
  ...sale,
  id: 'return-1',
  returnNumber: 'DR-01',
  returnDate: '2025-05-10',
  returnReason: 'Season end',
  status: 'SUBMITTED',
  version: 3,
};
const wrap = (data: unknown) => ({ data: { data } });
const page = (items: unknown[], nextCursor: string | null = null) => ({
  items,
  pageInfo: { limit: 10, hasMore: !!nextCursor, nextCursor },
});
let root: Root;
let client: QueryClient;
let router: ReturnType<typeof createMemoryRouter>;
let stock = 4;
let currentReturn = submitted;
beforeEach(() => {
  account = 'actor-a';
  stock = 4;
  currentReturn = submitted;
  vi.resetAllMocks();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.querySelector('#root')!);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    const p = config?.params ?? {};
    if (url.endsWith('/availability'))
      return wrap({
        ...p,
        asOfDate: p.date,
        availableForSale: stock,
        availableForReturn: Math.max(stock - 1, 0),
        eligibleSourceCount: 2,
        excluded: { receivedAfterDateUnits: 2, unverifiedReceiptUnits: 0 },
      });
    if (url === '/retail-store-inventory')
      return wrap(page(p.storeKey && p.storeKey !== store.storeKey ? [] : [store]));
    if (url === '/distributor-returns/return-1') return wrap(currentReturn);
    if (url === '/distributor-returns')
      return wrap(page([currentReturn], p.cursor ? null : 'next-ret'));
    throw Error('Unexpected read ' + url);
  });
});
afterEach(() => {
  act(() => root.unmount());
  router.dispose();
  client.clear();
  document.body.innerHTML = '';
});
function draw() {
  root.render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
async function open(path: string) {
  router = createMemoryRouter([{ path: '*', element: <AppRoutes /> }], { initialEntries: [path] });
  await act(async () => draw());
}
const button = (label: string) =>
  [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === label);
async function click(label: string) {
  await vi.waitFor(() => expect(button(label)).toBeDefined());
  await act(async () => button(label)!.click());
}
function field(label: string) {
  return [
    ...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input,select,textarea',
    ),
  ].find(
    (el) =>
      el.getAttribute('aria-label') === label || el.labels?.[0]?.textContent?.startsWith(label),
  );
}
async function enter(label: string, value: string) {
  await vi.waitFor(() => expect(field(label)).toBeDefined());
  const el = field(label)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
    el.dispatchEvent(
      new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
  });
}
const target = '/distributor/sales?storeKey=S%3Anorth&styleId=tee';
it('checks date-specific size stock, reviews once, and replays an ambiguous sale even after availability falls to zero', async () => {
  await open(target);
  await enter('Size', 'kid');
  await enter('Quantity', '1.5');
  await vi.waitFor(() => expect(button('Review sale')?.disabled).toBe(true));
  await enter('Quantity', '5');
  expect(button('Review sale')?.disabled).toBe(true);
  await enter('Quantity', '2');
  await click('Review sale');
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(document.querySelector('[data-transaction-dirty="true"]')).toBeTruthy();
  vi.mocked(apiClient.post)
    .mockImplementationOnce(async () => {
      stock = 0;
      throw new Error('network lost');
    })
    .mockResolvedValueOnce(wrap({ replayed: true, salesReport: sale }));
  await act(async () => {
    button('Submit sale')!.click();
    button('Submit sale')!.click();
  });
  await vi.waitFor(() => expect(button('Retry exact request')).toBeDefined());
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  await act(async () => {
    await client.invalidateQueries();
  });
  await click('Retry exact request');
  await vi.waitFor(() => expect(document.body.textContent).toContain('sale-1'));
  const calls = vi.mocked(apiClient.post).mock.calls;
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0]?.[1]).toMatchObject({
    sizeId: 'kid',
    styleId: 'tee',
    storeKey: 'S:north',
    quantity: 2,
  });
  expect(document.querySelector('[data-transaction-dirty="true"]')).toBeNull();
  stock = 3;
  await click('Report another size');
  expect(field('Size')?.value).toBe('');
  expect(field('Quantity')?.value).toBe('');
  expect(button('Review sale')?.disabled).toBe(true);
  await enter('Size', 'adult');
  await enter('Quantity', '1');
  await vi.waitFor(() => expect(button('Review sale')?.disabled).toBe(false));
  await click('Review sale');
  vi.mocked(apiClient.post).mockResolvedValueOnce(
    wrap({ replayed: false, salesReport: { ...sale, id: 'sale-2' } }),
  );
  await click('Submit sale');
  await vi.waitFor(() => expect(document.body.textContent).toContain('sale-2'));
  expect(calls[2]?.[1]).toMatchObject({
    sizeId: 'adult',
    quantity: 1,
    reportDate: (calls[0]?.[1] as { reportDate: string }).reportDate,
  });
  expect(calls[2]?.[2]?.headers).not.toEqual(calls[0]?.[2]?.headers);
});
it('requires a return reason, uses available-for-return, and submits a corrected rejected draft under a fresh key', async () => {
  await open(target.replace('/sales', '/returns'));
  await enter('Size', 'kid');
  await enter('Quantity', '3');
  expect(button('Review return')?.disabled).toBe(true);
  await enter('Return reason', 'Season end');
  await enter('Quantity', '4');
  expect(button('Review return')?.disabled).toBe(true);
  await enter('Quantity', '3');
  await click('Review return');
  const err = new AxiosError('stock changed');
  err.response = {
    status: 400,
    data: { error: { code: 'BAD_REQUEST', message: 'Stock changed' } },
  } as AxiosError['response'];
  vi.mocked(apiClient.post)
    .mockRejectedValueOnce(err)
    .mockResolvedValueOnce(wrap({ replayed: false, distributorReturn: submitted }));
  await click('Submit return');
  await vi.waitFor(() => expect(field('Quantity')?.value).toBe('3'));
  await enter('Quantity', '1');
  await click('Review return');
  await click('Submit return');
  await vi.waitFor(() => expect(document.body.textContent).toContain('DR-01'));
  const [first, second] = vi.mocked(apiClient.post).mock.calls;
  expect(second?.[0]).toBe('/retail-store-inventory/store-fifo/returns');
  expect(second?.[1]).toMatchObject({ sizeId: 'kid', quantity: 1, returnReason: 'Season end' });
  expect(second?.[2]?.headers).not.toEqual(first?.[2]?.headers);
});
it('sends history status with its cursor and recovers a stale cancellation without submitting the new version', async () => {
  await open('/distributor/history?tab=returns');
  await enter('Return status', 'SUBMITTED');
  await click('Load more');
  expect(
    vi
      .mocked(apiClient.get)
      .mock.calls.some(
        ([url, c]) =>
          url === '/distributor-returns' &&
          c?.params.status === 'SUBMITTED' &&
          c?.params.cursor === 'next-ret',
      ),
  ).toBe(true);
  await act(async () => {
    await router.navigate('/distributor/history/returns/return-1');
  });
  await click('Cancel return');
  expect(apiClient.post).not.toHaveBeenCalled();
  currentReturn = { ...submitted, status: 'APPROVED', version: 4 };
  const err = new AxiosError('changed');
  err.response = {
    status: 409,
    data: { error: { code: 'STALE_VERSION' } },
  } as AxiosError['response'];
  vi.mocked(apiClient.post).mockRejectedValueOnce(err);
  await click('Confirm cancellation');
  await vi.waitFor(() => expect(document.body.textContent).toMatch(/approved/i));
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  expect(vi.mocked(apiClient.post).mock.calls[0]?.slice(0, 2)).toEqual([
    '/distributor-returns/return-1/cancel',
    { expectedVersion: 3 },
  ]);
  expect(button('Cancel return')).toBeUndefined();
});
it('protects both entry routes against OTA reload', async () => {
  await open('/dashboard');
  expect(protectedRouteReason('/distributor/sales')).toBeTruthy();
  expect(protectedRouteReason('/distributor/returns')).toBeTruthy();
});

it('loads sources on request and starts a separate inventory query for the next account', async () => {
  const inventory = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => {
    if (url === '/retail-store-inventory/sources') return wrap(page([]));
    if (account === 'actor-b') return wrap(page([]));
    return inventory(url, config);
  });
  await open('/distributor/inventory?storeKey=S%3Anorth');
  await vi.waitFor(() => expect(document.body.textContent).toContain('River tee'));
  expect(document.body.textContent).toContain('Available for sale 7');
  expect(document.body.textContent).toContain('Available for new return 4');
  expect(vi.mocked(apiClient.get).mock.calls.some(([url]) => url.endsWith('/sources'))).toBe(false);
  await click('Stock sources');
  expect(vi.mocked(apiClient.get).mock.calls.some(([url, config]) =>
    url.endsWith('/sources') && config?.params.storeKey === 'S:north' && config?.params.styleId === 'tee',
  )).toBe(true);
  account = 'actor-b';
  await act(async () => { await router.navigate('/distributor/inventory?storeKey=S%3Anorth'); });
  await vi.waitFor(() => expect(document.body.textContent).toContain('No matching inventory'));
  expect(document.body.textContent).not.toContain('River tee');
});

it('keeps previously loaded inventory hidden when an offline retry follows an access denial', async () => {
  await open('/distributor/inventory?storeKey=S%3Anorth');
  await vi.waitFor(() => expect(document.body.textContent).toContain('River tee'));
  const denied = new AxiosError('Access revoked');
  denied.response = { status: 403 } as AxiosError['response'];
  vi.mocked(apiClient.get).mockRejectedValue(denied);
  await click('Refresh');
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('River tee'));
  vi.mocked(apiClient.get).mockRejectedValue(new AxiosError('Offline'));
  await click('Retry');
  await vi.waitFor(() => expect(button('Retry')?.disabled).toBe(false));
  expect(document.body.textContent).not.toContain('River tee');
});
