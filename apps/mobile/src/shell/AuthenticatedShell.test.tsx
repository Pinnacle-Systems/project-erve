/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMemoryRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
} from 'react-router-dom';
import { type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { AuthUser } from '@erve/types';
import { apiClient, setStoredToken } from '@erve/client';
import { ThemeProvider } from '@erve/theme';
import { AuthProvider } from '../auth/AuthContext.js';
import { AuthenticatedShell } from './AuthenticatedShell.js';

const TEST_USER: AuthUser = {
  id: 'user-1',
  email: 'driver@test.local',
  mobile: null,
  name: 'Test Driver',
  roles: ['DISTRIBUTOR'],
};

function ok<T>(config: InternalAxiosRequestConfig, data: T): AxiosResponse<T> {
  return { data, status: 200, statusText: 'OK', headers: {}, config };
}

let container: HTMLDivElement;
let root: Root;
let originalAdapter: typeof apiClient.defaults.adapter;

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  originalAdapter = apiClient.defaults.adapter;
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  apiClient.defaults.adapter = originalAdapter;
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

/**
 * Two arbitrary child routes nested under the shell — standing in for
 * "any authenticated route" without depending on which real pages exist.
 * The account trigger must show up identically for both.
 */
async function renderShellAt(path: string): Promise<void> {
  setStoredToken('valid-token');
  apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    if (config.url === '/auth/me') {
      return ok(config, { success: true, data: TEST_USER });
    }
    throw new Error(`Unexpected request: ${config.url}`);
  }) satisfies AxiosAdapter;

  const router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<AuthenticatedShell />}>
        <Route path="/one" element={<div>Page One</div>} />
        <Route path="/two" element={<div>Page Two</div>} />
        <Route path="/factory-tasks/:id" element={<input aria-label="Quantity" />} />
      </Route>,
    ),
    { initialEntries: [path] },
  );
  act(() => {
    root.render(
      <ThemeProvider theme="default" density="comfortable">
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ThemeProvider>,
    );
  });
  await act(async () => {
    await flushMicrotasks();
  });
}

describe('AuthenticatedShell', () => {
  it('hides persistent navigation on transaction entry and protects edited fields on Back', async () => {
    await renderShellAt('/factory-tasks/job-1');
    expect(container.querySelector('nav')).toBeNull();
    expect(container.querySelector('a[aria-label="Back to assigned jobs"]')).not.toBeNull();
    const input = container.querySelector('input')!;
    act(() => input.dispatchEvent(new Event('input', { bubbles: true })));
    act(() => (container.querySelector('header a') as HTMLAnchorElement).click());
    expect(document.body.textContent).toContain('Leave this transaction?');
    act(() =>
      (
        [...document.querySelectorAll('button')].find(
          (button) => button.textContent === 'Stay',
        ) as HTMLButtonElement
      ).click(),
    );
    expect(container.querySelector('input')).not.toBeNull();
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
  it('renders the account trigger alongside routed page content on one authenticated route', async () => {
    await renderShellAt('/one');

    expect(container.textContent).toContain('Page One');
    expect(container.querySelector('button[aria-label="Account menu"]')).not.toBeNull();
  });

  it('renders the account trigger alongside routed page content on a different authenticated route', async () => {
    await renderShellAt('/two');

    expect(container.textContent).toContain('Page Two');
    expect(container.querySelector('button[aria-label="Account menu"]')).not.toBeNull();
  });

  it('owns one bounded content scroller beneath the fixed header', async () => {
    await renderShellAt('/one');

    const shell = container.firstElementChild as HTMLElement;
    const content = shell.querySelector('.mobile-content') as HTMLElement;
    expect(shell.className).toContain('h-full');
    expect(shell.className).toContain('overflow-hidden');
    expect(content.className).toContain('min-h-0');
    expect(content.className).toContain('overflow-y-auto');
  });
});
