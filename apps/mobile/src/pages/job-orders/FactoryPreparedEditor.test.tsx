/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { JobOrderDetail } from '@erve/types';
vi.mock('../../lib/api-client.js', () => ({ apiClient: { post: vi.fn(), get: vi.fn() } }));
import { apiClient } from '../../lib/api-client.js';
import { FactoryPreparedEditor } from './FactoryPreparedEditor.js';
let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
const fixture = () =>
  ({
    id: 'job',
    jobOrderNumber: 'JO-1',
    version: 7,
    status: 'IN_PRODUCTION',
    preparedQuantityEntry: { available: true },
    lines: [
      {
        id: 'line',
        styleId: 'style-A',
        styleNumber: 'ST-A',
        styleName: 'Shirt',
        primaryImage: null,
        sizes: [
          {
            id: 'line-small',
            sizeId: 'master-S',
            sizeLabel: 'S',
            orderedQuantity: 20,
            preparedQuantity: 8,
          },
          {
            id: 'line-large',
            sizeId: 'master-L',
            sizeLabel: 'L',
            orderedQuantity: 30,
            preparedQuantity: 12,
          },
        ],
      },
    ],
    qualityActivities: [
      {
        executionMultiplicity: 'BATCHED',
        coverageTarget: 'PREPARED_QUANTITY',
        coverage: {
          preparedQuantityAuthoritative: true,
          availableBySize: [
            { jobOrderLineSizeId: 'line-small', allocatedQuantity: 5 },
            { jobOrderLineSizeId: 'line-large', allocatedQuantity: 10 },
          ],
        },
      },
    ],
  }) as unknown as JobOrderDetail;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.resetAllMocks();
});
async function render(job = fixture()) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <FactoryPreparedEditor job={job} canEdit />
      </QueryClientProvider>,
    ),
  );
}
function input(label: string) {
  return container.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
}
function change(label: string, value: string) {
  const field = input(label);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
function button(text: string) {
  return [...container.querySelectorAll('button')].find((x) => x.textContent === text)!;
}
it('shows one Style, per-size saved/ordered/commitments and unequal cumulative plans', async () => {
  await render();
  expect(container.querySelectorAll('h3')).toHaveLength(1);
  expect(input('Prepared S').inputMode).toBe('numeric');
  await act(async () => change('Prepared S', '15'));
  expect(input('Prepared L').value).toBe('12');
  expect(container.textContent).toContain('New total27');
  expect(container.textContent).toContain('Change+7');
  expect(container.textContent).toContain('Remaining23');
  expect(container.textContent).toContain('Final QA committed 5');
});
it('rejects blanks, non-integers, cap and commitment floor without clamping', async () => {
  await render();
  for (const value of ['', '1.5', '21', '4']) {
    await act(async () => change('Prepared S', value));
    expect(input('Prepared S').value).toBe(value);
    expect(button('Review quantities').disabled).toBe(true);
  }
  expect(apiClient.post).not.toHaveBeenCalled();
});
it('sets the actual selected Style sizes, saves unequal values once and rebases only after success', async () => {
  await render();
  await act(async () => {
    change('Set all ST-A', '14');
  });
  await act(async () => button('Apply to all sizes').click());
  expect(input('Prepared S').value).toBe('14');
  expect(input('Prepared L').value).toBe('14');
  await act(async () => change('Prepared L', '16'));
  await act(async () => button('Review quantities').click());
  let resolve!: (value: unknown) => void;
  vi.mocked(apiClient.post).mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  await act(async () => {
    button('Save prepared quantities').click();
    button('Save prepared quantities').click();
  });
  expect(apiClient.post).toHaveBeenCalledOnce();
  expect(apiClient.post).toHaveBeenCalledWith(
    '/job-orders/job/actions/update-prepared-quantity',
    {
      expectedVersion: 7,
      sizes: [
        { jobOrderLineSizeId: 'line-small', preparedQuantity: 14 },
        { jobOrderLineSizeId: 'line-large', preparedQuantity: 16 },
      ],
    },
    expect.objectContaining({ headers: { 'Idempotency-Key': expect.any(String) } }),
  );
  expect(container.textContent).not.toContain('Prepared quantities saved');
  const updated = fixture();
  updated.version = 8;
  updated.lines[0]!.sizes[0]!.preparedQuantity = 14;
  updated.lines[0]!.sizes[1]!.preparedQuantity = 16;
  await act(async () => resolve({ data: { data: updated } }));
  await vi.waitFor(() => expect(container.textContent).toContain('Prepared quantities saved'));
  expect(
    container.querySelector('[data-transaction-dirty]')?.getAttribute('data-transaction-dirty'),
  ).toBe('false');
});
it('preserves failed input and retries the identical version, body and idempotency key', async () => {
  vi.mocked(apiClient.post)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ data: { data: fixture() } });
  await render();
  await act(async () => change('Prepared S', '11'));
  await act(async () => button('Review quantities').click());
  await act(async () => button('Save prepared quantities').click());
  await vi.waitFor(() => expect(container.textContent).toContain('Retry safely'));
  expect(input('Prepared S').value).toBe('11');
  await act(async () => button('Retry safely').click());
  expect(vi.mocked(apiClient.post).mock.calls[1]).toEqual(vi.mocked(apiClient.post).mock.calls[0]);
});
it('reviews edits made after a failure instead of retrying an older quantity draft', async () => {
  vi.mocked(apiClient.post).mockRejectedValue(new Error('offline'));
  await render();
  await act(async () => change('Prepared S', '11'));
  await act(async () => button('Review quantities').click());
  await act(async () => button('Save prepared quantities').click());
  await vi.waitFor(() => expect(container.textContent).toContain('Retry safely'));
  await act(async () => change('Prepared S', '13'));
  expect(container.textContent).not.toContain('Retry safely');
  await act(async () => button('Review quantities').click());
  await act(async () => button('Save prepared quantities').click());
  expect(vi.mocked(apiClient.post).mock.calls[1]?.[1]).toMatchObject({
    sizes: [
      { jobOrderLineSizeId: 'line-small', preparedQuantity: 13 },
      { jobOrderLineSizeId: 'line-large', preparedQuantity: 12 },
    ],
  });
  expect(vi.mocked(apiClient.post).mock.calls[1]?.[2]).not.toEqual(
    vi.mocked(apiClient.post).mock.calls[0]?.[2],
  );
});
it('treats a numerically unchanged integer as clean', async () => {
  await render();
  await act(async () => change('Prepared S', '08'));
  expect(
    container.querySelector('[data-transaction-dirty]')?.getAttribute('data-transaction-dirty'),
  ).toBe('false');
  expect(button('Review quantities').disabled).toBe(true);
});
it('does not overwrite a stale draft and requires explicit recovery after authoritative refresh', async () => {
  const error = new AxiosError('stale');
  error.response = {
    data: { error: { code: 'STALE_VERSION', message: 'Changed' } },
    status: 409,
  } as AxiosError['response'];
  vi.mocked(apiClient.post).mockRejectedValue(error);
  const fresh = fixture();
  fresh.version = 8;
  fresh.lines[0]!.sizes[0]!.preparedQuantity = 16;
  vi.mocked(apiClient.get).mockResolvedValue({ data: { data: fresh } });
  await render();
  await act(async () => change('Prepared S', '11'));
  await act(async () => button('Review quantities').click());
  await act(async () => button('Save prepared quantities').click());
  await vi.waitFor(() => expect(container.textContent).toContain('Refresh saved values'));
  await act(async () => button('Refresh saved values').click());
  expect(input('Prepared S').value).toBe('11');
  expect(button('Review quantities').disabled).toBe(true);
  await act(async () => button('Discard draft and use refreshed values').click());
  expect(input('Prepared S').value).toBe('16');
});
it('does not invent a Final QA commitment when the response lacks authoritative per-size data', async () => {
  const value = fixture();
  value.qualityActivities = [];
  await render(value);
  expect(container.textContent).toContain('Final QA commitments unavailable');
  expect(container.textContent).not.toContain('Final QA committed 0');
});
it('uses same-version refreshed commitment data after a successful save', async () => {
  const initial = fixture();
  const saved = fixture();
  saved.version = 8;
  saved.lines[0]!.sizes[0]!.preparedQuantity = 14;
  vi.mocked(apiClient.post).mockResolvedValue({ data: { data: saved } });
  await render(initial);
  await act(async () => change('Prepared S', '14'));
  await act(async () => button('Review quantities').click());
  await act(async () => button('Save prepared quantities').click());
  await vi.waitFor(() => expect(container.textContent).toContain('Prepared quantities saved'));
  const updated = structuredClone(saved);
  updated.qualityActivities[0]!.coverage!.availableBySize![0]!.allocatedQuantity = 14;
  await render(updated);
  await act(async () => change('Prepared S', '13'));
  expect(container.textContent).toContain('Minimum 14 committed to Final QA');
  expect(button('Review quantities').disabled).toBe(true);
});
