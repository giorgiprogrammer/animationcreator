import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ed } from './state/editor';
import './styles.css';

ed.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
