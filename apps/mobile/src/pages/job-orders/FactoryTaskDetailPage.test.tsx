/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { JobOrderDetail, JobOrderStage } from '@erve/types';

const authState = vi.hoisted(() => ({ roles: ['FACTORY_USER'] }));

vi.mock('../../auth/AuthContext.js', () => ({
  useAuth: () => ({ user: { roles: authState.roles } }),
}));
vi.mock('../../lib/api-client.js', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

import { apiClient } from '../../lib/api-client.js';
import { FactoryTaskDetailPage } from './FactoryTaskDetailPage.js';

let container: HTMLDivElement;
let root: Root;

const stage = (
  id: string,
  name: string,
  sequence: number,
  status: JobOrderStage['status'],
): JobOrderStage => ({
  id,
  processFlowVersionStageId: `flow-${id}`,
  stageSequence: sequence,
  stageNameSnapshot: name,
  status,
  completedBy: null,
  completedAt: status === 'COMPLETED' ? '2026-08-20T10:00:00Z' : null,
  remarks: null,
  createdAt: '2026-08-19T10:00:00Z',
  updatedAt: '2026-08-20T10:00:00Z',
});

const stages = [
  stage('cutting', 'Cutting', 1, 'COMPLETED'),
  stage('printing', 'Printing', 2, 'IN_PROGRESS'),
  stage('sewing', 'Sewing', 3, 'NOT_STARTED'),
];

function job(overrides: Partial<JobOrderDetail> = {}): JobOrderDetail {
  return {
    id: 'job-1',
    jobOrderNumber: 'JO-001',
    status: 'IN_PRODUCTION',
    version: 1,
    sourceOrderSheetCount: 1,
    requiredDeliveryDate: null,
    deliveryDateLocked: false,
    factory: { id: 'factory-1', code: 'F1', name: 'Factory One' },
    unitPrice: 100,
    orderedQuantityTotal: 60,
    preparedQuantityTotal: 0,
    operationalState: {
      lifecycleContext: {
        code: 'IN_PRODUCTION',
        label: 'In Production',
        tone: 'info',
        activityId: null,
        activityName: null,
      },
      productionState: {
        code: 'IN_PROGRESS',
        label: 'Printing In Progress',
        tone: 'info',
        activityId: 'printing',
        activityName: 'Printing',
      },
      qualityState: null,
      primaryDisplayState: {
        code: 'IN_PROGRESS',
        label: 'Printing In Progress',
        tone: 'info',
        activityId: 'printing',
        activityName: 'Printing',
      },
    },
    factoryConfirmationStatus: 'CONFIRMED',
    seasonSnapshots: [],
    processFlowVersion: {
      id: 'flow-version-1',
      versionNumber: 1,
      status: 'ACTIVE',
      processFlow: { id: 'flow-1', code: 'DEFAULT', name: 'Default Flow' },
    },
    confirmedBy: null,
    confirmedAt: null,
    disclaimerText: 'Factory terms',
    disclaimerRevision: 1,
    acknowledgement: null,
    acknowledgements: [],
    productionStartedAt: '2026-08-20T10:00:00Z',
    productionCompletedAt: null,
    creator: { id: 'user-1', name: 'User', email: 'user@example.test' },
    lines: [],
    stages,
    qualityActivities: [],
    reworkTasks: [],
    createdAt: '2026-08-19T10:00:00Z',
    updatedAt: '2026-08-20T10:00:00Z',
    ...overrides,
  } as JobOrderDetail;
}

async function renderTask(value: JobOrderDetail) {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { success: true, data: value } });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/factory-tasks/job-1']}>
          <Routes>
            <Route path="/factory-tasks/:id" element={<FactoryTaskDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await vi.waitFor(() => expect(container.textContent).not.toContain('Loading task'));
}

beforeEach(() => {
  vi.mocked(apiClient.post).mockReset();
  vi.mocked(apiClient.get).mockReset();
  authState.roles = ['FACTORY_USER'];
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

const finalQualityActivity = () => ({
  processFlowVersionStageId: 'final-quality',
  sequence: 5,
  name: 'Final Inspection',
  status: 'AVAILABLE' as const,
  eligible: true,
  qualityForm: {
    id: 'final-form',
    code: 'FINAL',
    name: 'Final Inspection Report',
    executionScope: 'JOB_ORDER' as const,
  },
  qualityFormVersion: { id: 'final-version', versionNumber: 1 },
  executionMode: 'IN_PROCESS' as const,
  associatedProductionActivity: null,
  availabilityPolicy: 'AFTER_ASSOCIATED_ACTIVITY_COMPLETES' as const,
  progressThresholdPercent: null,
  gateSatisfactionRequirement: 'FINALIZED' as const,
  executionMultiplicity: 'BATCHED' as const,
  coverageTarget: 'PREPARED_QUANTITY' as const,
  coverage: {
    preparedQuantityAuthoritative: true,
    preparedQuantity: 20,
    inspectedQuantity: 0,
    remainingQuantity: 20,
    complete: false,
    reconciliationConflict: false,
    state: 'UNKNOWN' as const,
    passedBatches: 0,
    failedBatches: 0,
    hasFailedBatches: false,
    batches: [],
    availableBySize: [
      {
        jobOrderLineSizeId: 'line-size-m',
        sizeCode: 'M',
        sizeLabel: 'M',
        preparedQuantity: 20,
        allocatedQuantity: 0,
        availableQuantity: 20,
      },
    ],
  },
  execution: null,
  executionHistory: [],
});

function changeInput(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('FactoryTaskDetailPage production stages', () => {
  it('retains quantity and unrelated stage drafts when an authoritative refresh fails', async () => {
    const value = job({
      preparedQuantityEntry: {
        available: true,
        processFlowActivityId: 'final',
        associatedProductionActivity: null,
      },
      lines: [
        {
          id: 'line',
          styleId: 'style',
          styleNumber: 'ST-1',
          styleName: 'Shirt',
          primaryImage: null,
          orderedQuantityTotal: 20,
          preparedQuantityTotal: 5,
          status: 'IN_PRODUCTION',
          sizes: [
            {
              id: 'size-M',
              sizeId: 'master-M',
              sizeCode: 'M',
              sizeLabel: 'M',
              orderedQuantity: 20,
              preparedQuantity: 5,
              varianceQuantity: -15,
            },
          ],
        },
      ],
    });
    const error = new AxiosError('stale');
    error.response = {
      status: 409,
      data: { error: { code: 'STALE_VERSION', message: 'Changed' } },
    } as AxiosError['response'];
    vi.mocked(apiClient.post).mockRejectedValue(error);
    await renderTask(value);
    const click = (text: string) =>
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === text)!
        .click();
    await act(async () => click('Complete Printing'));
    await act(async () => {
      const field = container.querySelector('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field,
        'Retain unrelated stage remarks',
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      changeInput(container.querySelector('input[aria-label="Prepared M"]')!, '11');
    });
    await act(async () => click('Review quantities'));
    await act(async () => click('Save prepared quantities'));
    await vi.waitFor(() => expect(container.textContent).toContain('Refresh saved values'));
    vi.mocked(apiClient.get).mockRejectedValue(new Error('offline'));
    await act(async () => click('Refresh saved values'));
    await vi.waitFor(() => expect(container.textContent).toContain('Refresh failed'));
    expect(
      (container.querySelector('input[aria-label="Prepared M"]') as HTMLInputElement).value,
    ).toBe('11');
    expect(container.querySelector('textarea')!.value).toBe('Retain unrelated stage remarks');
  });
  it('does not show an Admin a Factory-only confirmation next action', async () => {
    authState.roles = ['ADMIN'];
    await renderTask(job({ status: 'SENT_TO_FACTORY', factoryConfirmationStatus: 'PENDING' }));
    expect(container.querySelector('a[href$="#confirmation"]')).toBeNull();
  });
  it('renders legible QA coverage separators without encoding artifacts', async () => {
    await renderTask(job({ qualityActivities: [finalQualityActivity()] }));

    expect(container.textContent).toContain('Coverage UNKNOWN · Passed 0 · Failed 0');
    expect(container.textContent).not.toContain('Â·');
  });

  it('validates a Final size allocation and starts only after correction', async () => {
    authState.roles = ['QA_USER'];
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { data: { id: 'execution-1', jobOrderId: 'job-1', ppSample: null } },
    });
    await renderTask(job({ qualityActivities: [finalQualityActivity()] }));
    const start = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Start Inspection',
    ) as HTMLButtonElement;
    const quantity = container.querySelector(
      'input[aria-label="Final batch quantity for size M"]',
    ) as HTMLInputElement;

    act(() => start.click());
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      'Allocate at least one prepared unit to this Final batch.',
    );

    await act(async () => changeInput(quantity, '12'));
    expect(container.textContent).not.toContain('Allocate at least one prepared unit');

    await act(async () => {
      start.click();
      start.click();
    });
    expect(apiClient.post).toHaveBeenCalledOnce();
    expect(apiClient.post).toHaveBeenCalledWith(
      '/job-orders/job-1/quality-activities/final-quality/executions',
      { allocations: [{ jobOrderLineSizeId: 'line-size-m', quantity: 12 }] },
    );
  });

  it('shows compact runtime stages and omits invented quantitative progress', async () => {
    await renderTask(job());

    expect(container.textContent).toContain('Production stages');
    expect(container.textContent).toContain('1. CuttingCompleted');
    expect(container.textContent).toContain('2. PrintingIn progress');
    expect(container.querySelector('ol')?.className).toContain('space-y-3');
    expect(container.textContent).not.toContain('30 / 60 completed');
    expect(container.textContent).not.toContain('50%');
    expect(container.textContent).not.toContain('Historical progress not captured');
    expect(container.textContent).not.toContain('Planned Production Flow');
    expect(container.textContent).not.toContain('Workflow sequence only');
    expect(container.textContent).not.toContain('completed quantity');
    expect(container.textContent).not.toContain('Save progress');
    expect(container.textContent).toContain('Complete Printing');
  });

  it("shows a historical import's prepared quantity as not recorded, and a live 0 as 0", async () => {
    authState.roles = ['ADMIN'];
    await renderTask(
      job({
        status: 'PRODUCTION_COMPLETE',
        stages: [],
        orderedQuantityTotal: 1008,
        preparedQuantityTotal: 0,
        historicalImport: {
          legacyReferenceNumber: 'EI25018',
          historicalBusinessDate: '2025-08-15',
          importedAt: '2026-09-24T00:00:00Z',
        },
      }),
    );
    expect(container.textContent).toContain('Prepared: Not recorded (historical) · Ordered 1008');
    expect(container.textContent).not.toContain('Prepared 0 of 1008');

    act(() => root.unmount());
    root = createRoot(container);
    await renderTask(
      job({ orderedQuantityTotal: 1008, preparedQuantityTotal: 0, historicalImport: null }),
    );
    expect(container.textContent).toContain('Prepared 0 of 1008');
  });

  it('shows only Start for a not-started Production stage', async () => {
    await renderTask(
      job({
        status: 'CONFIRMED_BY_FACTORY',
        stages: [stage('cutting', 'Cutting', 1, 'NOT_STARTED')],
      }),
    );

    expect(container.textContent).toContain('Start Cutting');
    expect(container.textContent).not.toContain('Complete Cutting');
    expect(container.textContent).not.toContain('completed quantity');
    expect(container.textContent).not.toContain('Save progress');
  });

  it('retains the pre-production Quality lock message with the original list', async () => {
    await renderTask(
      job({
        status: 'CONFIRMED_BY_FACTORY',
        qualityActivities: [
          {
            processFlowVersionStageId: 'quality-1',
            sequence: 1,
            name: 'Size Set / Pre-Production Report',
            status: 'AVAILABLE',
            eligible: true,
            qualityForm: {
              id: 'form-1',
              code: 'PP_REPORT',
              name: 'Size Set / Pre-Production Report',
              executionScope: 'JOB_ORDER',
            },
            qualityFormVersion: { id: 'form-version-1', versionNumber: 1 },
            executionMode: 'SEQUENTIAL_GATE',
            associatedProductionActivity: null,
            availabilityPolicy: 'SEQUENTIAL_PREDECESSOR_COMPLETED',
            progressThresholdPercent: null,
            gateSatisfactionRequirement: 'FINALIZED',
            executionMultiplicity: 'SINGLE',
            coverageTarget: null,
            coverage: null,
            execution: null,
            executionHistory: [],
          },
        ],
      }),
    );

    expect(container.textContent).toContain('Production stages');
    expect(container.textContent).toContain('Production locked pending pre-production QA');
    expect(container.textContent).not.toContain('30 / 60 completed');
    expect(container.textContent).not.toContain('50%');
  });
});

// NEW-AUTH-003: there is no ERVE-managed Factory rework lifecycle — QA (not
// Factory) acknowledges/readies rework in ERVE once the physical correction
// is confirmed offline. This page is shared by FACTORY_USER (/factory-tasks/:id)
// and ADMIN/MERCHANDISER/QA_USER (/job-orders/:id).
describe('FactoryTaskDetailPage rework', () => {
  const reworkTask = {
    id: 'rework-1',
    jobOrderId: 'job-1',
    jobOrderNumber: 'JO-001',
    jobOrderLineSizeId: 'line-size-m',
    styleId: 'style-1',
    styleNumber: 'ST-101',
    styleName: 'Oxford Shirt',
    primaryImage: null,
    sizeCode: 'M',
    sizeLabel: 'M',
    assignedQuantity: 4,
    attemptNumber: 1,
    status: 'REWORK_REQUIRED' as const,
    defectCategory: 'STITCHING' as const,
    otherDefectDetails: null,
    defectNotes: 'Loose cuff seam',
    qaRemarks: 'Repair the cuff and present all four units.',
    qaEvidence: [],
    requestedBy: { id: 'qa-1', name: 'QA Inspector', email: 'qa@test.local' },
    requestedAt: '2026-08-09T10:00:00Z',
    factoryNotes: null,
    acknowledgedBy: null,
    acknowledgedAt: null,
    readyBy: null,
    readyAt: null,
    reinspectedAt: null,
    version: 1,
    updatedAt: '2026-08-09T10:00:00Z',
  };

  it('lets QA_USER acknowledge the correction', async () => {
    authState.roles = ['QA_USER'];
    vi.mocked(apiClient.post).mockResolvedValue({ data: { success: true, data: {} } });
    await renderTask(job({ status: 'REWORK_REQUIRED', reworkTasks: [reworkTask] }));

    expect(container.textContent).toContain('Reinspection Handoff');
    expect(container.textContent).toContain('Loose cuff seam');
    const acknowledge = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Acknowledge Correction',
    ) as HTMLButtonElement;
    expect(acknowledge).toBeDefined();
    await act(async () => acknowledge.click());
    expect(apiClient.post).toHaveBeenCalledWith(
      '/qa/rework/rework-1/acknowledge',
      { expectedVersion: 1, notes: null },
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });

  it('shows FACTORY_USER read-only correction details with no reinspection-handoff controls', async () => {
    authState.roles = ['FACTORY_USER'];
    await renderTask(job({ status: 'REWORK_REQUIRED', reworkTasks: [reworkTask] }));

    expect(container.textContent).toContain('Reinspection Handoff');
    expect(container.textContent).toContain('Loose cuff seam');
    const buttonLabels = Array.from(container.querySelectorAll('button')).map((b) => b.textContent);
    expect(buttonLabels).not.toContain('Acknowledge Correction');
    expect(buttonLabels).not.toContain('Save notes');
    expect(buttonLabels).not.toContain('Mark Ready for Reinspection');
    expect(container.querySelector('textarea')).toBeNull();
  });
});

// ISS-050: mirrors the web JobOrderQualityTab fix — Inline QA's recorded
// attempts were previously invisible here too (gated to PP Sample/SIZE scope
// only), even though the same executionHistory data already existed.
describe('FactoryTaskDetailPage ISS-050 non-batched attempt history discoverability', () => {
  const inlineActivity = () => ({
    processFlowVersionStageId: 'inline-quality',
    sequence: 3,
    name: 'Inline Inspection',
    status: 'AVAILABLE' as const,
    eligible: true,
    qualityForm: {
      id: 'inline-form',
      code: 'INLINE',
      name: 'Inline Inspection Report',
      executionScope: 'JOB_ORDER' as const,
    },
    qualityFormVersion: { id: 'inline-version', versionNumber: 1 },
    executionMode: 'IN_PROCESS' as const,
    associatedProductionActivity: null,
    availabilityPolicy: 'WHILE_ASSOCIATED_ACTIVITY_ACTIVE' as const,
    progressThresholdPercent: null,
    gateSatisfactionRequirement: null,
    executionMultiplicity: 'SINGLE' as const,
    coverageTarget: null,
    coverage: null,
    execution: {
      id: 'exec-2',
      attemptNumber: 2,
      batchNumber: 1,
      inspectedQuantity: null,
      status: 'FINALIZED' as const,
      version: 1,
      outcome: 'PASS' as const,
      startedAt: '',
      finalizedAt: '',
    },
    executionHistory: [
      {
        id: 'exec-1',
        attemptNumber: 1,
        batchNumber: 1,
        inspectedQuantity: null,
        sampleJobOrderLineSizeId: null,
        sampleQuantity: null,
        sampleSizeCode: null,
        sampleSizeLabel: null,
        ppSampleSessionId: null,
        ppSampleFormId: null,
        status: 'FINALIZED' as const,
        outcome: 'FAIL' as const,
        startedBy: { id: 'u1', name: 'QA One', email: 'qa1@test.local' },
        finalizedBy: { id: 'u1', name: 'QA One', email: 'qa1@test.local' },
        startedAt: '',
        finalizedAt: '',
      },
      {
        id: 'exec-2',
        attemptNumber: 2,
        batchNumber: 1,
        inspectedQuantity: null,
        sampleJobOrderLineSizeId: null,
        sampleQuantity: null,
        sampleSizeCode: null,
        sampleSizeLabel: null,
        ppSampleSessionId: null,
        ppSampleFormId: null,
        status: 'FINALIZED' as const,
        outcome: 'PASS' as const,
        startedBy: { id: 'u1', name: 'QA One', email: 'qa1@test.local' },
        finalizedBy: { id: 'u1', name: 'QA One', email: 'qa1@test.local' },
        startedAt: '',
        finalizedAt: '',
      },
    ],
  });

  it('lists every recorded Inline QA attempt as a clickable row for a role authorized to open /quality-executions/:id', async () => {
    authState.roles = ['QA_USER'];
    await renderTask(job({ qualityActivities: [inlineActivity()] }));
    expect(container.textContent).toContain('Attempt 1');
    const attemptButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.startsWith('Attempt 1'),
    );
    expect(attemptButton).not.toBeUndefined();
  });

  it('also renders a clickable row for MERCHANDISER, authorized for /quality-executions/:id', async () => {
    authState.roles = ['MERCHANDISER'];
    await renderTask(job({ qualityActivities: [inlineActivity()] }));
    const attemptButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.startsWith('Attempt 1'),
    );
    expect(attemptButton).not.toBeUndefined();
  });

  it('also renders a clickable row for SENIOR_MANAGEMENT, authorized for /quality-executions/:id', async () => {
    authState.roles = ['SENIOR_MANAGEMENT'];
    await renderTask(job({ qualityActivities: [inlineActivity()] }));
    const attemptButton = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.startsWith('Attempt 1'),
    );
    expect(attemptButton).not.toBeUndefined();
  });

  // Correction 1 (post-review): this page renders under both /job-orders/:id
  // (ADMIN/MERCHANDISER/QA_USER) and /factory-tasks/:id (FACTORY_USER), but
  // the destination route /quality-executions/:id excludes FACTORY_USER
  // (QA_EXECUTION_VIEW_ROLES in AppRoutes.tsx). A Factory User must still see
  // every recorded attempt — just never as a dead-end link they can't open.
  it('shows FACTORY_USER the same attempt history as plain read-only text, with no dead-end navigation link', async () => {
    authState.roles = ['FACTORY_USER'];
    await renderTask(job({ qualityActivities: [inlineActivity()] }));
    expect(container.textContent).toContain('Attempt 1');
    expect(container.textContent).toContain('Attempt 2');
    const attemptButton = Array.from(container.querySelectorAll('button')).find(
      (button) =>
        button.textContent?.startsWith('Attempt 1') || button.textContent?.startsWith('Attempt 2'),
    );
    expect(attemptButton).toBeUndefined();
  });

  it('never renders PP Sample (SIZE scope) history rows as clickable — that navigation stays out of this PR', async () => {
    authState.roles = ['QA_USER'];
    await renderTask(
      job({
        qualityActivities: [
          {
            ...inlineActivity(),
            name: 'PP Sample',
            qualityForm: {
              id: 'pp-form',
              code: 'PP_SAMPLE',
              name: 'PP Sample Report',
              executionScope: 'SIZE' as const,
            },
          },
        ],
      }),
    );
    expect(container.textContent).toContain('Cycle 1');
    const button = Array.from(container.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Cycle 1'),
    );
    expect(button).toBeUndefined();
  });

  it('does not render the attempt-history list for a BATCHED checkpoint (Final Inspection uses its own batch navigation)', async () => {
    await renderTask(
      job({
        qualityActivities: [
          { ...finalQualityActivity(), executionHistory: [inlineActivity().executionHistory[0]!] },
        ],
      }),
    );
    expect(container.textContent).not.toContain('Attempt 1');
  });
});

// ISS-048 final correction: a Job Order whose every physical Final batch
// was cancelled before any inspection started has no active execution, so
// without a distinct entry point there would be no way in at all to the
// history selector on /quality-executions/:id.
describe('FactoryTaskDetailPage ISS-048 cancelled-only history entry point', () => {
  it('offers a distinct, read-only history entry point for an authorized role when every batch is cancelled', async () => {
    authState.roles = ['QA_USER'];
    await renderTask(
      job({
        qualityActivities: [
          {
            ...finalQualityActivity(),
            execution: null,
            historyEntryExecutionId: 'cancelled-exec-1',
          },
        ],
      }),
    );
    const button = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === 'View cancelled batch history',
    );
    expect(button).not.toBeUndefined();
  });

  it('does not offer the history entry point to an unauthorized FACTORY_USER', async () => {
    authState.roles = ['FACTORY_USER'];
    await renderTask(
      job({
        qualityActivities: [
          {
            ...finalQualityActivity(),
            execution: null,
            historyEntryExecutionId: 'cancelled-exec-1',
          },
        ],
      }),
    );
    const button = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === 'View cancelled batch history',
    );
    expect(button).toBeUndefined();
  });

  it('never shows the cancelled-history entry point while an active execution exists, even if one happens to be set', async () => {
    authState.roles = ['QA_USER'];
    await renderTask(
      job({
        qualityActivities: [
          {
            ...finalQualityActivity(),
            execution: {
              id: 'active-exec-1',
              attemptNumber: 1,
              batchNumber: 1,
              inspectedQuantity: null,
              status: 'FINALIZED' as const,
              version: 1,
              outcome: 'PASS' as const,
              startedAt: '',
              finalizedAt: '',
            },
            historyEntryExecutionId: 'cancelled-exec-1',
          },
        ],
      }),
    );
    const historyButton = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent === 'View cancelled batch history',
    );
    expect(historyButton).toBeUndefined();
    const viewButton = Array.from(container.querySelectorAll('button')).find(
      (item) =>
        item.textContent === 'View Inspection' || item.textContent === 'Continue Inspection',
    );
    expect(viewButton).not.toBeUndefined();
  });

  it('offers neither button when there is no execution and no history at all', async () => {
    authState.roles = ['QA_USER'];
    await renderTask(
      job({
        qualityActivities: [
          { ...finalQualityActivity(), execution: null, status: 'NOT_AVAILABLE', eligible: false },
        ],
      }),
    );
    const buttonLabels = Array.from(container.querySelectorAll('button')).map(
      (item) => item.textContent,
    );
    expect(buttonLabels).not.toContain('View cancelled batch history');
    expect(buttonLabels).not.toContain('View Inspection');
    expect(buttonLabels).not.toContain('Continue Inspection');
  });
});
