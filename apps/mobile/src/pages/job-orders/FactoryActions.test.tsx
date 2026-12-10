/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import type { JobOrderDetail, Role } from '@erve/types';
vi.mock('../../lib/api-client.js', () => ({ apiClient: { post: vi.fn(), get: vi.fn() } }));
import { apiClient } from '../../lib/api-client.js';
import { FactoryConfirmation } from './FactoryConfirmation.js';
import { FactoryProductionPanel } from './FactoryProductionPanel.js';
import { factoryErrorCode, factoryErrorMessage } from './factory-action.js';
let root: Root;
let container: HTMLDivElement;
const fixture = () =>
  ({
    id: 'job',
    jobOrderNumber: 'JO-1',
    version: 7,
    status: 'SENT_TO_FACTORY',
    factoryConfirmationStatus: 'PENDING',
    disclaimerRevision: 3,
    disclaimerText: 'Current commercial terms',
    unitPrice: 450,
    orderedQuantityTotal: 50,
    preparedQuantityTotal: 0,
    lines: [
      {
        id: 'line',
        styleId: 'style',
        styleNumber: 'ST-101',
        styleName: 'Shirt',
        primaryImage: null,
        sizes: [{ id: 'size-S', sizeLabel: 'S', orderedQuantity: 50 }],
      },
    ],
    processFlowVersion: { processFlow: { name: 'Production' }, versionNumber: 1 },
    qualityActivities: [],
    stages: [
      {
        id: 'cut',
        processFlowVersionStageId: 'flow-cut',
        stageSequence: 3,
        stageNameSnapshot: 'Cutting',
        status: 'NOT_STARTED',
      },
    ],
  }) as unknown as JobOrderDetail;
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
async function render(
  kind: 'confirm' | 'stage',
  job = fixture(),
  roles: Role[] = ['FACTORY_USER'],
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        {kind === 'confirm' ? (
          <FactoryConfirmation job={job} canConfirm={roles.includes('FACTORY_USER')} />
        ) : (
          <FactoryProductionPanel job={job} roles={roles} />
        )}
      </QueryClientProvider>,
    ),
  );
}
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((x) => x.textContent === text)!;
function change(field: HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
it('reviews current terms, requires acknowledgement, and confirms only once after the backend responds', async () => {
  await render('confirm');
  await act(async () => button('Review commercial terms').click());
  expect(document.body.textContent).toContain('Current commercial terms');
  expect(button('Confirm job order').disabled).toBe(true);
  await act(async () =>
    (document.querySelector('input[type="checkbox"]') as HTMLInputElement).click(),
  );
  let resolve!: (value: unknown) => void;
  vi.mocked(apiClient.post).mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  await act(async () => {
    button('Confirm job order').click();
    button('Confirm job order').click();
  });
  expect(apiClient.post).toHaveBeenCalledOnce();
  expect(apiClient.post).toHaveBeenCalledWith(
    '/job-orders/job/actions/confirm',
    { expectedVersion: 7, expectedDisclaimerRevision: 3, acknowledgeDisclaimer: true },
    expect.any(Object),
  );
  expect(document.body.textContent).not.toContain('Factory confirmation saved');
  await act(async () =>
    resolve({
      data: {
        data: {
          ...fixture(),
          status: 'CONFIRMED_BY_FACTORY',
          factoryConfirmationStatus: 'CONFIRMED',
          version: 8,
        },
      },
    }),
  );
  await vi.waitFor(() => expect(document.body.textContent).toContain('Factory confirmation saved'));
});
it('refreshes changed terms and invalidates the previous acknowledgement', async () => {
  const error = new AxiosError('changed');
  error.response = {
    status: 409,
    data: { error: { code: 'STALE_VERSION', message: 'Changed' } },
  } as AxiosError['response'];
  vi.mocked(apiClient.post).mockRejectedValue(error);
  vi.mocked(apiClient.get).mockResolvedValue({
    data: {
      data: { ...fixture(), version: 8, disclaimerRevision: 4, disclaimerText: 'New terms' },
    },
  });
  await render('confirm');
  await act(async () => button('Review commercial terms').click());
  await act(async () =>
    (document.querySelector('input[type="checkbox"]') as HTMLInputElement).click(),
  );
  await act(async () => button('Confirm job order').click());
  await vi.waitFor(() => expect(document.body.textContent).toContain('Refresh terms'));
  await act(async () => button('Refresh terms').click());
  expect(document.body.textContent).toContain('New terms');
  expect((document.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBe(
    false,
  );
  expect(button('Confirm job order').disabled).toBe(true);
});
it('preserves stage remarks and submits the reviewed stage/version once', async () => {
  const job = fixture();
  job.status = 'IN_PRODUCTION';
  job.stages[0]!.status = 'IN_PROGRESS';
  await render('stage', job);
  await act(async () => button('Complete Cutting').click());
  await act(async () => change(document.querySelector('textarea')!, 'Cutting checked'));
  vi.mocked(apiClient.post).mockRejectedValue(new Error('offline'));
  await act(async () => {
    button('Confirm completion').click();
    button('Confirm completion').click();
  });
  await vi.waitFor(() => expect(document.body.textContent).toContain('Retry safely'));
  expect(apiClient.post).toHaveBeenCalledOnce();
  expect(apiClient.post).toHaveBeenCalledWith(
    '/job-orders/job/actions/complete-stage',
    { expectedVersion: 7, stageStatusId: 'cut', remarks: 'Cutting checked' },
    expect.any(Object),
  );
  expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Cutting checked');
});
it('keeps Factory Undo forbidden, requires an authorized undo reason and respects the time window', async () => {
  const job = fixture();
  job.status = 'IN_PRODUCTION';
  job.stages[0]!.status = 'COMPLETED';
  job.stages[0]!.completedAt = new Date().toISOString();
  await render('stage', job);
  expect(document.body.textContent).not.toContain('Undo Cutting');
  await render('stage', job, ['ADMIN']);
  await act(async () => button('Undo Cutting').click());
  expect(button('Confirm undo').disabled).toBe(true);
  await act(async () => change(document.querySelector('textarea')!, 'Completion recorded early'));
  vi.mocked(apiClient.post).mockResolvedValue({ data: { data: job } });
  await act(async () => button('Confirm undo').click());
  expect(apiClient.post).toHaveBeenCalledWith(
    '/job-orders/job/actions/undo-stage',
    { expectedVersion: 7, stageStatusId: 'cut', reason: 'Completion recorded early' },
    expect.any(Object),
  );
  job.stages[0]!.completedAt = '2020-01-01T00:00:00Z';
  await render('stage', job, ['MERCHANDISER']);
  expect(document.body.textContent).not.toContain('Undo Cutting');
});
it('never gives QA-only users production mutation controls', async () => {
  const job = fixture();
  job.status = 'CONFIRMED_BY_FACTORY';
  await render('stage', job, ['QA_USER']);
  expect(document.body.textContent).not.toContain('Start Cutting');
});
it('handles gateway HTML and empty error bodies without losing the form', () => {
  for (const data of ['<html>Gateway error</html>', undefined]) {
    const error = new AxiosError('gateway');
    error.response = { status: 502, data } as AxiosError['response'];
    expect(factoryErrorCode(error)).toBeUndefined();
    expect(factoryErrorMessage(error)).toContain('Your input is retained');
  }
});
it('accepts same-version authoritative Inline QA updates after a local action', async () => {
  const value = fixture();
  value.status = 'CONFIRMED_BY_FACTORY';
  const inProgress = {
    ...value,
    version: 8,
    status: 'IN_PRODUCTION',
    stages: value.stages.map((stage) => ({ ...stage, status: 'IN_PROGRESS' })),
  } as JobOrderDetail;
  const inline = {
    processFlowVersionStageId: 'inline',
    executionMode: 'IN_PROCESS',
    executionMultiplicity: 'SINGLE',
    availabilityPolicy: 'WHILE_ASSOCIATED_ACTIVITY_ACTIVE',
    associatedProductionActivity: { id: 'flow-cut' },
    execution: { status: 'FINALIZED', outcome: 'FAIL' },
  } as unknown as JobOrderDetail['qualityActivities'][number];
  inProgress.qualityActivities = [inline];
  vi.mocked(apiClient.post).mockResolvedValue({ data: { data: inProgress } });
  await render('stage', value);
  await act(async () => button('Start Cutting').click());
  await act(async () => button('Confirm start').click());
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain('completion locked by Inline QA'),
  );
  const updated = {
    ...inProgress,
    qualityActivities: [{ ...inline, execution: { ...inline.execution!, outcome: 'PASS' } }],
  } as JobOrderDetail;
  await render('stage', updated);
  expect(document.body.textContent).toContain('Complete Cutting');
});
it('rechecks live prerequisites before confirming an already open review', async () => {
  const value = fixture();
  value.status = 'CONFIRMED_BY_FACTORY';
  await render('stage', value);
  await act(async () => button('Start Cutting').click());
  await render('stage', {
    ...value,
    factoryActionEligibility: { confirm: false, production: false },
  });
  expect(button('Confirm start').disabled).toBe(true);
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('explains the actual stale disclaimer revision response and requires refreshed terms', async () => {
  const error = new AxiosError('changed');
  error.response = {
    status: 409,
    data: {
      error: {
        code: 'STALE_DISCLAIMER_REVISION',
        message: 'The disclaimer changed since it was loaded',
      },
    },
  } as AxiosError['response'];
  vi.mocked(apiClient.post).mockRejectedValue(error);
  await render('confirm');
  await act(async () => button('Review commercial terms').click());
  await act(async () =>
    (document.querySelector('input[type="checkbox"]') as HTMLInputElement).click(),
  );
  await act(async () => button('Confirm job order').click());
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain(
      'Commercial terms changed. Refresh and acknowledge the current revision.',
    ),
  );
});

it('does not replay older completion remarks after the user edits a failed action', async () => {
  const job = fixture();
  job.status = 'IN_PRODUCTION';
  job.stages[0]!.status = 'IN_PROGRESS';
  await render('stage', job);
  await act(async () => button('Complete Cutting').click());
  vi.mocked(apiClient.post).mockRejectedValue(new Error('offline'));
  await act(async () => change(document.querySelector('textarea')!, 'First draft'));
  await act(async () => button('Confirm completion').click());
  await vi.waitFor(() => expect(document.body.textContent).toContain('Retry safely'));
  await act(async () => change(document.querySelector('textarea')!, 'Revised draft'));
  expect(document.body.textContent).not.toContain('Retry safely');
  await act(async () => button('Confirm completion').click());
  expect(vi.mocked(apiClient.post).mock.calls[1]?.[1]).toMatchObject({ remarks: 'Revised draft' });
});
