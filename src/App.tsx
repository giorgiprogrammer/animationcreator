import { useEffect } from 'react';
import { ExportModal } from './components/ExportModal';
import { HelpModal, Tour } from './components/help/Help';
import { Inspector } from './components/inspector/Inspector';
import { LayersPanel } from './components/LayersPanel';
import { MoviePlayer } from './components/MoviePlayer';
import { Stage } from './components/stage/Stage';
import { Timeline } from './components/timeline/Timeline';
import { Toast } from './components/Toast';
import { Toolbar } from './components/Toolbar';
import { PaletteList } from './components/stage/Palette';
import { useKeyboard } from './hooks/useKeyboard';
import { ed } from './state/editor';
import { useEd } from './state/hooks';

export default function App() {
  useKeyboard();
  const showLayers = useEd(() => ed.ui.showLayers);
  const showInsp = useEd(() => ed.ui.showInsp);

  // collapse the side panels into drawers when the window becomes narrow
  useEffect(() => {
    const mq = matchMedia('(max-width: 820px)');
    const onChange = () => {
      if (!mq.matches) return;
      ed.ui.showLayers = false;
      ed.ui.showInsp = false;
      ed.changed();
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div id="app" className={(showLayers ? '' : 'hide-layers ') + (showInsp ? '' : 'hide-insp')}>
      <Toolbar />
      <PaletteList />
      <main id="main">
        {showLayers && <LayersPanel />}
        <Stage />
        {showInsp && <Inspector />}
      </main>
      <Timeline />
      <ExportModal />
      <HelpModal />
      <Tour />
      <MoviePlayer />
      <Toast />
    </div>
  );
}
