import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import App from './App.tsx';
import { initGlobalPWAInstallListeners, markOfflineReady } from './hooks/usePWAInstall';
import './index.css';

initGlobalPWAInstallListeners();

if (import.meta.env.PROD) {
  const hadController =
    'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);

  const reloadOnceForUpdate = () => {
    try {
      const key = 'arenax_sw_upgraded_v5';
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  if ('serviceWorker' in navigator && hadController) {
    navigator.serviceWorker.addEventListener('controllerchange', reloadOnceForUpdate);
  }

  registerSW({
    immediate: true,
    onOfflineReady() {
      markOfflineReady();
    },
    onNeedRefresh() {
      reloadOnceForUpdate();
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registration.update().catch(() => {
          // Ignore update errors when offline
        });
      }
    },
  });
} else if ('serviceWorker' in navigator) {
  // In Vite dev preview, clear any previously cached dev-sw/workbox caches so live edits appear immediately
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((reg) => {
      reg.unregister().catch(() => {});
    });
  });
  if ('caches' in window) {
    caches.keys().then((keys) => {
      keys.forEach((k) => {
        caches.delete(k).catch(() => {});
      });
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
