import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { toUserMessage } from '@/lib/errors';
import { isNativeShell } from '@/platform/env';

// Safety net: an action whose promise was not handled locally (e.g. a menu item calling a service)
// must never fail silently — show the Persian message (validation errors carry a user-safe text).
window.addEventListener('unhandledrejection', (e) => {
  e.preventDefault();
  toast.error(toUserMessage(e.reason));
});
window.addEventListener('error', (e) => logger.error('خطای اجرای برنامه', e.error ?? e.message));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// offline support: register the service worker in production builds
// (the desktop and Android apps already serve every file locally, so they need none)
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeShell) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch((e) => logger.warn('ثبت سرویس‌ورکر ناموفق بود', e));
}
