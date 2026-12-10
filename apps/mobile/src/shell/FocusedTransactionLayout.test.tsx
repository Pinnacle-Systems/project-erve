/** @vitest-environment jsdom */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FocusedTransactionLayout } from './FocusedTransactionLayout.js';
import { inFlightWrites } from '../ota/inflight-writes.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function Form() {
  const navigate = useNavigate();
  return (
    <FocusedTransactionLayout>
      <input aria-label="Quantity" />
      <button onClick={() => navigate('/other')}>Open inspection</button>
    </FocusedTransactionLayout>
  );
}
describe('focused route protection', () => {
  it('guards programmatic switches and history Back; Stay preserves the input', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const router = createMemoryRouter(
      [
        { path: '/edit', element: <Form /> },
        { path: '/other', element: <p>Other</p> },
      ],
      { initialEntries: ['/other', '/edit'], initialIndex: 1 },
    );
    try {
      await act(async () => root.render(<RouterProvider router={router} />));
      act(() => {
        const input = host.querySelector('input')!;
        input.value = '12';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      act(() => (host.querySelector('button') as HTMLButtonElement).click());
      expect(document.body.textContent).toContain('Leave this transaction?');
      act(() =>
        (
          [...document.querySelectorAll('button')].find(
            (b) => b.textContent === 'Stay',
          ) as HTMLButtonElement
        ).click(),
      );
      expect(router.state.location.pathname).toBe('/edit');
      expect(host.querySelector('input')?.value).toBe('12');
      await act(async () => {
        void router.navigate(-1);
      });
      expect(document.body.textContent).toContain('Leave this transaction?');
      act(() =>
        (
          [...document.querySelectorAll('button')].find(
            (b) => b.textContent === 'Leave',
          ) as HTMLButtonElement
        ).click(),
      );
      await vi.waitFor(() => expect(router.state.location.pathname).toBe('/other'));
    } finally {
      act(() => root.unmount());
      router.dispose();
      host.remove();
      vi.restoreAllMocks();
    }
  });
  it('holds navigation while an evidence write is on the wire', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const router = createMemoryRouter(
      [
        { path: '/edit', element: <Form /> },
        { path: '/other', element: <p>Other</p> },
      ],
      { initialEntries: ['/edit'] },
    );
    let token: number | undefined;
    try {
      await act(async () => root.render(<RouterProvider router={router} />));
      act(() => {
        token = inFlightWrites.begin();
      });
      act(() => (host.querySelector('button') as HTMLButtonElement).click());
      expect(router.state.location.pathname).toBe('/edit');
      expect(document.body.textContent).toContain('Wait for the save or evidence upload to finish');
    } finally {
      if (token !== undefined) act(() => inFlightWrites.end(token!));
      act(() => root.unmount());
      router.dispose();
      host.remove();
    }
  });
});
