/** @vitest-environment jsdom */
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import {
  apiClient,
  configureRefreshCredentialProvider,
  getStoredToken,
  setStoredToken,
} from '@erve/client';
import type { AuthUser } from '@erve/types';
import { AuthProvider, useAuth } from './AuthContext.js';
import { AUTH_EXPIRED_EVENT } from '../lib/api-client.js';
import { queryClient } from '../lib/query-client.js';

const TEST_USER: AuthUser = {
  id: 'user-1',
  email: 'driver@test.local',
  mobile: null,
  name: 'Test Driver',
  roles: ['DISTRIBUTOR'],
};

const FACTORY_TASKS_KEY = ['factory-tasks', 'active', undefined, ''];

function ok<T>(config: InternalAxiosRequestConfig, data: T): AxiosResponse<T> {
  return { data, status: 200, statusText: 'OK', headers: {}, config };
}

function unauthorized(config: InternalAxiosRequestConfig): never {
  throw new AxiosError('Unauthorized', AxiosError.ERR_BAD_REQUEST, config, undefined, {
    data: { success: false },
    status: 401,
    statusText: 'Unauthorized',
    headers: {},
    config,
  });
}

let container: HTMLDivElement;
let root: Root;
let originalAdapter: typeof apiClient.defaults.adapter;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  originalAdapter = apiClient.defaults.adapter;
  sessionStorage.clear();
  localStorage.clear();
  configureRefreshCredentialProvider(null);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  queryClient.clear();
  apiClient.defaults.adapter = originalAdapter;
  sessionStorage.clear();
  localStorage.clear();
  configureRefreshCredentialProvider(null);
  vi.restoreAllMocks();
});

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

type CapturedAuth = ReturnType<typeof useAuth>;

function Probe({ onAuth }: { onAuth: (value: CapturedAuth) => void }) {
  const auth = useAuth();
  useEffect(() => {
    onAuth(auth);
  }, [auth, onAuth]);
  return null;
}

async function renderAuth(): Promise<{ latest: () => CapturedAuth }> {
  let captured: CapturedAuth | undefined;

  act(() => {
    root.render(
      <AuthProvider>
        <Probe onAuth={(value) => (captured = value)} />
      </AuthProvider>,
    );
  });
  await act(async () => {
    await flushMicrotasks();
  });

  return {
    latest: () => {
      if (!captured) {
        throw new Error('AuthContext value was never captured');
      }
      return captured;
    },
  };
}

describe('mobile AuthContext — startup with no access token', () => {
  it('returns to login without an API call when no native refresh credential exists', async () => {
    configureRefreshCredentialProvider({
      get: vi.fn(async () => null),
      set: vi.fn(async () => {}),
      clear: vi.fn(async () => {}),
    });
    apiClient.defaults.adapter = vi.fn(async () => {
      throw new Error('The API must not be called without a credential');
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(latest().status).toBe('unauthenticated');
    expect(latest().user).toBeNull();
    expect(apiClient.defaults.adapter).not.toHaveBeenCalled();
  });

  it('clears an unreadable native credential and returns to login', async () => {
    const provider = {
      get: vi.fn(async () => {
        throw new Error('Keystore decryption failed');
      }),
      set: vi.fn(async () => {}),
      clear: vi.fn(async () => {}),
    };
    configureRefreshCredentialProvider(provider);
    apiClient.defaults.adapter = vi.fn(async () => {
      throw new Error('The API must not be called with an unreadable credential');
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(latest().status).toBe('unauthenticated');
    expect(provider.clear).toHaveBeenCalledTimes(1);
    expect(apiClient.defaults.adapter).not.toHaveBeenCalled();
  });

  it('clears a malformed native credential rejected with 400 and returns to login', async () => {
    const provider = {
      get: vi.fn(async () => 'malformed-refresh'),
      set: vi.fn(async () => {}),
      clear: vi.fn(async () => {}),
    };
    configureRefreshCredentialProvider(provider);
    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Bad request', AxiosError.ERR_BAD_REQUEST, config, undefined, {
        data: { success: false, error: { code: 'VALIDATION_ERROR' } },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config,
      });
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(latest().status).toBe('unauthenticated');
    expect(provider.clear).toHaveBeenCalledTimes(1);
  });

  it('retains a native credential and offers retry for a server failure', async () => {
    const provider = {
      get: vi.fn(async () => 'native-refresh'),
      set: vi.fn(async () => {}),
      clear: vi.fn(async () => {}),
    };
    configureRefreshCredentialProvider(provider);
    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Server error', AxiosError.ERR_BAD_RESPONSE, config, undefined, {
        data: { success: false },
        status: 500,
        statusText: 'Server Error',
        headers: {},
        config,
      });
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(latest().status).toBe('unavailable');
    expect(provider.clear).not.toHaveBeenCalled();
  });

  it('restores the session when retry succeeds after a network failure', async () => {
    const provider = {
      get: vi.fn(async () => 'native-refresh'),
      set: vi.fn(async () => {}),
      clear: vi.fn(async () => {}),
    };
    configureRefreshCredentialProvider(provider);
    let refreshCalls = 0;
    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/mobile/refresh') {
        refreshCalls += 1;
        if (refreshCalls === 1) {
          throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
        }
        return ok(config, {
          success: true,
          data: { accessToken: 'restored-access', refreshToken: 'rotated-refresh' },
        });
      }
      if (config.url === '/auth/me') {
        expect(config.headers.Authorization).toBe('Bearer restored-access');
        return ok(config, { success: true, data: TEST_USER });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();
    expect(latest().status).toBe('unavailable');
    expect(provider.clear).not.toHaveBeenCalled();

    await act(async () => {
      latest().retrySession();
      await flushMicrotasks();
    });

    expect(latest().status).toBe('authenticated');
    expect(latest().user).toEqual(TEST_USER);
    expect(provider.set).toHaveBeenCalledWith('rotated-refresh');
    expect(refreshCalls).toBe(2);
  });

  it('uses the persisted refresh session and restores the authenticated user', async () => {
    const calls: string[] = [];
    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      calls.push(config.url ?? '');
      if (config.url === '/auth/refresh') {
        return ok(config, { success: true, data: { accessToken: 'cold-start-token' } });
      }
      if (config.url === '/auth/me') {
        expect(config.headers.Authorization).toBe('Bearer cold-start-token');
        return ok(config, { success: true, data: TEST_USER });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(latest().status).toBe('authenticated');
    expect(latest().user).toEqual(TEST_USER);
    expect(calls).toEqual(['/auth/refresh', '/auth/me']);
  });

  it('keeps the session indeterminate on an offline cold start', async () => {
    apiClient.defaults.adapter = vi.fn(async () => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK);
    }) satisfies AxiosAdapter;
    const { latest } = await renderAuth();
    expect(latest().status).toBe('unavailable');
    expect(latest().user).toBeNull();
  });
});

describe('mobile AuthContext — startup with a valid access token in sessionStorage', () => {
  it('restores the token into the API client, calls /auth/me, and restores the user', async () => {
    setStoredToken('valid-token');
    let meCalls = 0;
    let authHeaderSeen: string | undefined;

    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        meCalls += 1;
        authHeaderSeen = config.headers.Authorization as string | undefined;
        return ok(config, { success: true, data: TEST_USER });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(meCalls).toBe(1);
    expect(authHeaderSeen).toBe('Bearer valid-token');
    expect(latest().status).toBe('authenticated');
    expect(latest().user).toEqual(TEST_USER);
  });
});

describe('mobile AuthContext — startup with an expired access token', () => {
  it('refreshes exactly once, stores the replacement token, and retries the failed request', async () => {
    setStoredToken('expired-token');
    let meCalls = 0;
    let refreshCalls = 0;

    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        meCalls += 1;
        if (meCalls === 1) {
          unauthorized(config);
        }
        expect(config.headers.Authorization).toBe('Bearer fresh-token');
        return ok(config, { success: true, data: TEST_USER });
      }
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        return ok(config, { success: true, data: { accessToken: 'fresh-token' } });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(refreshCalls).toBe(1);
    expect(meCalls).toBe(2);
    expect(getStoredToken()).toBe('fresh-token');
    expect(latest().status).toBe('authenticated');
    expect(latest().user).toEqual(TEST_USER);
  });
});

describe('mobile AuthContext — failed refresh', () => {
  it('does not loop, clears sessionStorage, and returns to login', async () => {
    setStoredToken('expired-token');
    let refreshCalls = 0;

    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        unauthorized(config);
      }
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        unauthorized(config);
      }
      throw new Error(`Unexpected request: ${config.url}`);
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();

    expect(refreshCalls).toBe(1);
    expect(latest().status).toBe('unauthenticated');
    expect(latest().user).toBeNull();
    expect(getStoredToken()).toBeNull();
  });
});

describe('mobile AuthContext — logout', () => {
  it('clears private cache as logout starts and ends the local session', async () => {
    setStoredToken('valid-token');
    let logoutCalls = 0;

    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        return ok(config, { success: true, data: TEST_USER });
      }
      if (config.url === '/auth/logout') {
        logoutCalls += 1;
        return ok(config, { success: true, data: {} });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    }) satisfies AxiosAdapter;

    const { latest } = await renderAuth();
    expect(latest().status).toBe('authenticated');
    queryClient.setQueryData(FACTORY_TASKS_KEY, ['factory-a-order']);

    await act(async () => {
      const logout = latest().logout();
      const cachedDuringLogout = queryClient.getQueryData(FACTORY_TASKS_KEY);
      await logout;
      expect(cachedDuringLogout).toBeUndefined();
    });

    expect(logoutCalls).toBe(1);
    expect(latest().status).toBe('unauthenticated');
    expect(latest().user).toBeNull();
    expect(getStoredToken()).toBeNull();
  });
});

describe('mobile AuthContext — private cache', () => {
  it('evicts one account’s data and cancels its query before accepting another login', async () => {
    setStoredToken('factory-a-token');
    const initialUser: AuthUser = { ...TEST_USER, roles: ['FACTORY_USER'] };
    const nextUser: AuthUser = { ...initialUser, id: 'user-2', email: 'other-factory@test.local' };
    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) =>
      ok(config, { success: true, data: initialUser }),
    ) satisfies AxiosAdapter;
    const { latest } = await renderAuth();
    expect(latest().user).toEqual(initialUser);

    queryClient.setQueryData(FACTORY_TASKS_KEY, ['factory-a-order']);
    let oldSignal: AbortSignal | undefined;
    let finishOldRequest!: (rows: string[]) => void;
    const oldRequest = queryClient
      .fetchQuery({
        queryKey: FACTORY_TASKS_KEY,
        queryFn: ({ signal }) => {
          oldSignal = signal;
          return new Promise<string[]>((resolve) => {
            finishOldRequest = resolve;
          });
        },
      })
      .catch(() => undefined);
    expect(oldSignal?.aborted).toBe(false);

    act(() => {
      latest().login('factory-b-token', nextUser);
    });
    finishOldRequest(['another-factory-a-order']);
    await oldRequest;

    expect(latest().user).toEqual(nextUser);
    expect(oldSignal?.aborted).toBe(true);
    expect(queryClient.getQueryData(FACTORY_TASKS_KEY)).toBeUndefined();
  });

  it('clears cached records synchronously when authorization expires', async () => {
    setStoredToken('valid-token');
    apiClient.defaults.adapter = vi.fn(async (config: InternalAxiosRequestConfig) =>
      ok(config, { success: true, data: TEST_USER }),
    ) satisfies AxiosAdapter;
    const { latest } = await renderAuth();
    expect(latest().status).toBe('authenticated');
    queryClient.setQueryData(FACTORY_TASKS_KEY, ['factory-a-order']);

    await act(async () => {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      const cachedDuringSignOut = queryClient.getQueryData(FACTORY_TASKS_KEY);
      await flushMicrotasks();
      expect(cachedDuringSignOut).toBeUndefined();
    });

    expect(latest().status).toBe('unauthenticated');
  });
});
