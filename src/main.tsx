import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { APP_NAME, APP_TAGLINE } from './config/app';
import App from './App.tsx';
import './index.css';

document.title = `${APP_NAME} — ${APP_TAGLINE}`;

if (import.meta.env.PROD) {
  registerSW({ immediate: true });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Ensure dev previews never serve stale bundles from a previously registered dev service worker
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      void reg.unregister();
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
