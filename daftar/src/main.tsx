import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';
import { logger } from '@/lib/logger';

window.addEventListener('unhandledrejection', (e) => logger.error('خطای مدیریت‌نشده', e.reason));
window.addEventListener('error', (e) => logger.error('خطای اجرای برنامه', e.error ?? e.message));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// offline support: register the service worker in production builds
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch((e) => logger.warn('ثبت سرویس‌ورکر ناموفق بود', e));
}
