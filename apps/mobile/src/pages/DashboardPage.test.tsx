/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AuthUser, Role } from '@erve/types';
import { DashboardPage } from './DashboardPage.js';
vi.mock('../lib/api-client.js', () => ({ apiClient: { get: vi.fn() } }));
import { apiClient } from '../lib/api-client.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
async function render(roles: Role[]) {
  const user: AuthUser = {
    id: 'u',
    name: 'Mobile User',
    email: 'u@test.local',
    mobile: null,
    roles,
  };
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  await act(async () =>
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <DashboardPage user={user} />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  );
  const links = [...node.querySelectorAll('a')].map((a) => ({
    text: a.textContent,
    href: a.getAttribute('href'),
  }));
  const text = node.textContent;
  act(() => root.unmount());
  node.remove();
  return { links, text };
}
describe('compact authorized home', () => {
  it('offers all four Factory contexts without totals computed from partial pages', async () => {
    const { links } = await render(['FACTORY_USER']);
    expect(links.map((l) => l.href)).toEqual([
      '/factory-tasks',
      '/factory-tasks?section=production',
      '/factory-tasks?section=prepared',
      '/factory-tasks?section=quality',
    ]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });
  it('offers server-searchable QA activities and reinspection', async () => {
    const { links } = await render(['QA_USER']);
    expect(links.map((l) => l.href)).toEqual([
      '/qa?search=PP%20Sample',
      '/qa?search=SIZE%20SET%20%2F%20PRE-PRODUCTION%20REPORT',
      '/qa?search=Inline',
      '/qa?search=Final',
      '/factory-rework',
    ]);
  });
  it('keeps Merchandisers out of forbidden QA discovery', async () => {
    const { links } = await render(['MERCHANDISER']);
    expect(links.every((l) => l.href?.startsWith('/job-orders'))).toBe(true);
    expect(apiClient.get).not.toHaveBeenCalled();
  });
  it('uses a supported delayed filter for administrator exceptions', async () => {
    const { links } = await render(['ADMIN']);
    expect(links.map((l) => l.href)).toContain('/job-orders?delayed=true');
    expect(links.map((l) => l.href)).toContain('/qa');
  });
  it('shows explicit scope and no inactive links for deferred roles', async () => {
    for (const role of ['ACCOUNTANT', 'SENIOR_MANAGEMENT', 'DISTRIBUTOR'] as const) {
      const { links, text } = await render([role]);
      expect(links).toEqual([]);
      expect(text).toContain('web application');
    }
  });
});
