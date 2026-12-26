import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startCore } from './core';
import { App } from './ui/App';
import './ui/styles/theme.css';

startCore();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
