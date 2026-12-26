import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { requestPersistentStorage } from './db/db';
import { registerServiceWorker } from './pwa/serviceWorker';
import './styles/theme.css';

void requestPersistentStorage();
// Offline copy only in the built app (in development it would cache stale code).
if (import.meta.env.PROD) registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
