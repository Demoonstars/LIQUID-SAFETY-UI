import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/ui.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Контейнер #root не найден в index.html.');
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Офлайн-кэш необязателен и не должен мешать работе платформы
    });
  });
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
