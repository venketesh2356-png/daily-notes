import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import {
  ChunkErrorBoundary,
  LazyViewFallback,
} from './components/ui/LazyBoundary';
import './index.css';

// eslint-disable-next-line react-refresh/only-export-components
const App = lazy(() => import('./App.tsx'));
// eslint-disable-next-line react-refresh/only-export-components
const PublicSharePage = lazy(() => import('./pages/PublicSharePage.tsx'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  !(window as { Capacitor?: unknown }).Capacitor
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore service worker registration errors
    });
  });
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

const shareMatch = /^\/s\/([a-f0-9]{16,48})\/?$/i.exec(window.location.pathname);

createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <ChunkErrorBoundary>
      <Suspense fallback={<LazyViewFallback fullScreen />}>
        {shareMatch ? (
          <PublicSharePage token={shareMatch[1].toLowerCase()} />
        ) : (
          <App />
        )}
      </Suspense>
    </ChunkErrorBoundary>
    <Toaster
      position="bottom-right"
      // Stay above the bottom menu on phones.
      containerClassName="max-md:!bottom-[calc(5rem+env(safe-area-inset-bottom))] !top-[calc(1rem+env(safe-area-inset-top))]"
      toastOptions={{
        duration: 3000,
        style: {
          fontSize: '12px',
          borderRadius: '10px',
        },
      }}
    />
  </QueryClientProvider>
);
