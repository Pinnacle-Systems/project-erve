/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
vi.mock('../../auth/AuthContext.js', () => ({ useAuth: () => ({ user: { roles: ['QA_USER'] } }) }));
vi.mock('../../lib/api-client.js', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
import { apiClient } from '../../lib/api-client.js';
import { QualityActivityPage } from './QualityActivityPage.js';
it('opens the selected pinned activity without creating an execution', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.mocked(apiClient.get).mockResolvedValue({
    data: {
      data: {
        id: 'job',
        jobOrderNumber: 'JO-1',
        factory: { name: 'Factory' },
        lines: [],
        qualityActivities: [
          { processFlowVersionStageId: 'other', name: 'Unrelated' },
          {
            processFlowVersionStageId: 'chosen',
            name: 'Renamed report',
            status: 'AVAILABLE',
            eligible: true,
            execution: null,
            executionHistory: [],
            executionMultiplicity: 'SINGLE',
            qualityForm: { code: 'CUSTOM', executionScope: 'JOB_ORDER' },
            qualityFormVersion: { versionNumber: 8 },
          },
        ],
      },
    },
  });
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={['/quality-work/job/chosen']}>
            <Routes>
              <Route
                path="/quality-work/:jobOrderId/:activityId"
                element={<QualityActivityPage />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
    await vi.waitFor(() => expect(node.textContent).toContain('Renamed report'));
    expect(node.textContent).not.toContain('Unrelated');
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(node.textContent).toContain('Start inspection');
    let resolveStart!: (value: unknown) => void;
    vi.mocked(apiClient.post).mockImplementation(() => new Promise(done => { resolveStart=done; }));
    const start = [...node.querySelectorAll('button')].find(button => button.textContent === 'Start inspection')!;
    await act(async () => { start.click(); start.click(); });
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith('/job-orders/job/quality-activities/chosen/executions', {});
    await act(async () => resolveStart({data:{data:{id:'created-execution',ppSample:null}}}));
  } finally {
    act(() => root.unmount());
    node.remove();
  }
});
