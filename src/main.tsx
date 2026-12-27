import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import { disableAppZoom } from './utils/disableZoom';
import { ensureCanvasAppleTouchIcon } from './utils/generateTouchIcon';

// Prevent zooming in while allowing zooming out
disableAppZoom();

// Generate crisp 180x180 PNG apple-touch-icon on Pure OLED Black (#000000)
ensureCanvasAppleTouchIcon();

// Register lightweight offline shell service worker
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
