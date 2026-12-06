import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { loadStoredAssets } from './core/assets';
import { ed } from './state/editor';
import './styles.css';

ed.start();
void loadStoredAssets([...ed.project.scenes, ...ed.project.symbols]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
