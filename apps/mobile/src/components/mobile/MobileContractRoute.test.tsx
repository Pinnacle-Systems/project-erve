/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('../../lib/api-client.js', () => ({ apiClient: { get: vi.fn() } }));
import { apiClient } from '../../lib/api-client.js';
import { MobileContractRoute } from './MobileContractRoute.js';
import { QaQueuePage } from '../../pages/qa/QaQueuePage.js';
import { MemoryRouter } from 'react-router-dom';
const host = document.createElement('div');
document.body.append(host);
let root = createRoot(host);
afterEach(() => {
  act(() => root.unmount());
  root = createRoot(host);
  vi.resetAllMocks();
});
async function render(children = <p>Scoped quality results</p>) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MobileContractRoute contract="qualityWork">
          {children}
        </MobileContractRoute>
      </QueryClientProvider>,
    ),
  );
}
it('fails closed against older APIs rather than showing unfiltered results', async () => {
  vi.mocked(apiClient.get).mockRejectedValue(new Error('404'));
  await render();
  await vi.waitFor(() => expect(host.textContent).toContain('API update required'));
  expect(host.textContent).not.toContain('Scoped quality results');
});
it('requires the full enhanced read contract before mounting the workflow', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({
    data: {
      data: {
        qualityWork: {
          version: 1,
          formCode: true,
          activityId: true,
          style: true,
          readOnlyVisibility: true,
        },
      },
    },
  });
  await render();
  await vi.waitFor(() => expect(host.textContent).toContain('Scoped quality results'));
});
it('rejects partial capability claims', async () => {
 vi.mocked(apiClient.get).mockResolvedValue({data:{data:{qualityWork:{version:1,formCode:true,activityId:false,style:true,readOnlyVisibility:true}}}});
 await render();await vi.waitFor(()=>expect(host.textContent).toContain('API update required'));
 expect(host.textContent).not.toContain('Scoped quality results');
});
it('checks compatibility again before a mounted queue refresh after server rollback', async () => {
 let supported=true;
 vi.mocked(apiClient.get).mockImplementation(async url=>{
  if(url==='/job-orders/mobile-capabilities') {
   if(!supported)throw new Error('old API 404');
   return {data:{data:{qualityWork:{version:1,formCode:true,activityId:true,style:true,readOnlyVisibility:true}}}};
  }
  return {data:{data:{items:[],pageInfo:{hasMore:false,nextCursor:null,limit:25}}}};
 });
 await render(<MemoryRouter><QaQueuePage/></MemoryRouter>);
 await vi.waitFor(()=>expect(host.textContent).toContain('No Quality activities'));
 supported=false;
 await act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent==='Refresh')!.click());
 await vi.waitFor(()=>expect(host.textContent).toContain('API update required'));
 expect(vi.mocked(apiClient.get).mock.calls.filter(call=>call[0]==='/job-orders/quality-work')).toHaveLength(1);
});
