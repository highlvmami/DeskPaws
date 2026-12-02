import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/700.css';
import './styles.css';
import './i18n';
import { App } from './App';
import { uiLog } from './bridge';

window.addEventListener('error', (e) => uiLog('error', e.message, e.error));
window.addEventListener('unhandledrejection', (e) =>
  uiLog('error', 'Unhandled rejection', e.reason),
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
