/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
vi.mock('../../lib/api-client.js', () => ({ apiClient: { get: vi.fn() } }));
import { apiClient } from '../../lib/api-client.js';
import { FactoryTaskListPage } from './FactoryTaskListPage.js';
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.resetAllMocks();
});
const task = (id: number) => ({
  id: `job-${id}`,
  jobOrderNumber: `JO-${id}`,
  factory: { name: 'Factory' },
  status: 'IN_PRODUCTION',
  orderedQuantityTotal: 60,
  preparedQuantityTotal: 12,
  primaryStyle: {
    consistent: true,
    style: { id: 'style', styleNumber: 'ST-101', styleName: 'Shirt', primaryImage: null },
  },
  operationalState: { primaryDisplayState: { label: 'Sewing in progress' } },
  nextAction: { label: 'Complete Sewing', section: 'production' },
  actionRequired: true,
});
const page = (items: ReturnType<typeof task>[], cursor: string | null = null) => ({
  data: { data: { items, pageInfo: { limit: 50, hasMore: !!cursor, nextCursor: cursor } } },
});
async function render(path = '/factory-tasks') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <QueryClientProvider client={client}>
          <FactoryTaskListPage />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  );
  await vi.waitFor(() => expect(container.textContent).not.toContain('Loading assigned'));
}
const button = (label: string) =>
  [...container.querySelectorAll('button')].find((x) => x.textContent === label)!;
it('reaches record 51 through the server cursor and keeps contextual navigation', async () => {
  vi.mocked(apiClient.get)
    .mockResolvedValueOnce(
      page(
        Array.from({ length: 50 }, (_, i) => task(i + 1)),
        'job-50',
      ),
    )
    .mockResolvedValueOnce(page([task(51)]));
  await render('/factory-tasks?section=prepared');
  expect(apiClient.get).toHaveBeenCalledWith(
    '/job-orders/assigned-tasks',
    expect.objectContaining({ params: expect.objectContaining({ scope: 'ACTIVE', limit: 50 }) }),
  );
  await act(async () => button('Load more').click());
  await vi.waitFor(() => expect(container.textContent).toContain('JO-51'));
  expect(apiClient.get).toHaveBeenLastCalledWith(
    '/job-orders/assigned-tasks',
    expect.objectContaining({ params: expect.objectContaining({ cursor: 'job-50' }) }),
  );
  expect(container.querySelector('a[href="/factory-tasks/job-51#prepared"]')).not.toBeNull();
  expect(container.textContent).toContain('ST-101');
  expect(container.querySelector('[aria-label="ST-101: image unavailable"]')).not.toBeNull();
});
it('requests History on the server and does not retain active-page cards', async () => {
  vi.mocked(apiClient.get)
    .mockResolvedValueOnce(page([task(1)]))
    .mockResolvedValue(page([{...task(90),status:'CLOSED'}]));
  await render();
  await act(async () => button('History').click());
  await vi.waitFor(() => expect(container.textContent).toContain('JO-90'));
  expect(container.textContent).not.toContain('JO-1');
  expect(apiClient.get).toHaveBeenLastCalledWith(
    '/job-orders/assigned-tasks',
    expect.objectContaining({ params: expect.objectContaining({ scope: 'HISTORY' }) }),
  );
});
it('uses URL-backed server search and status filters', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(page([]));
  await render('/factory-tasks?view=confirmation&search=0042&section=quality');
  expect(apiClient.get).toHaveBeenCalledWith(
    '/job-orders/assigned-tasks',
    expect.objectContaining({
      params: expect.objectContaining({
        search: '0042',
        status: 'SENT_TO_FACTORY',
        scope: 'ACTIVE',
      }),
    }),
  );
  expect(container.textContent).toContain('No assigned tasks');
});
it('retains loaded cards on a page failure and retries the failed cursor', async () => {
  vi.mocked(apiClient.get)
    .mockResolvedValueOnce(page([task(1)], 'job-1'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(page([task(2)]));
  await render();
  await act(async () => button('Load more').click());
  await vi.waitFor(() => expect(container.textContent).toContain('Try loading more again'));
  expect(container.textContent).toContain('JO-1');
  await act(async () => button('Try loading more again').click());
  await vi.waitFor(() => expect(container.textContent).toContain('JO-2'));
});
it('ignores an outstanding old page after switching scope', async () => {
  let resolve!: (value: unknown) => void;
  vi.mocked(apiClient.get)
    .mockResolvedValueOnce(page([task(1)], 'job-1'))
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    )
    .mockResolvedValueOnce(page([{...task(90),status:'CLOSED'}]));
  await render();
  await act(async () => button('Load more').click());
  await act(async () => button('History').click());
  await vi.waitFor(() => expect(container.textContent).toContain('JO-90'));
  await act(async () => resolve(page([task(2)])));
  expect(container.textContent).toContain('JO-90');
  expect(container.textContent).not.toContain('JO-2');
  expect(container.textContent).not.toContain('JO-1');
});

it('rejects a server response that ignores the selected history scope', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(page([task(1)]));
  await render('/factory-tasks?view=history');
  await vi.waitFor(() => expect(container.textContent).toContain('API compatibility error'));
  expect(container.textContent).not.toContain('JO-1');
});
