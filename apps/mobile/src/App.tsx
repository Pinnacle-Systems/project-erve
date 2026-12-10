import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@erve/theme';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.js';
import { queryClient } from './lib/query-client.js';
import { AppRoutes } from './routes/AppRoutes.js';
import { ThemeDocumentMeta } from './theme/ThemeDocumentMeta.js';
import { NativeThemeSurfaces } from './theme/NativeThemeSurfaces.js';
import { OtaProvider } from './ota/OtaProvider.js';

// A single data router owns history and supplies transaction transition blocking.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <OtaProvider>
        <AppRoutes />
      </OtaProvider>
    ),
  },
]);

export function App() {
  return (
    // No `colorMode` prop: ThemeProvider runs uncontrolled, defaulting to
    // the persisted preference (or "system") — see packages/theme's
    // getStoredThemePreference(). Mirrors apps/web/src/App.tsx; do not
    // reintroduce a controlled prop here without also removing the
    // user-facing selector (shell/AccountMenu.js's ThemeModeSelector).
    <ThemeProvider theme="default" density="touch">
      <ThemeDocumentMeta />
      <NativeThemeSurfaces />
      <div className="app-viewport">
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </QueryClientProvider>
      </div>
    </ThemeProvider>
  );
}
