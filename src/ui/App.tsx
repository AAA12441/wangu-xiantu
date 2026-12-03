import React, { useEffect } from 'react';
import { useS } from '../store';
import { Title, Create } from './Title';
import { GameScreen } from './Game';
import { save } from '../game';

export default function App() {
  const screen = useS(s => s.screen), toasts = useS(s => s.toasts);
  useEffect(() => { const h = () => { const g = useS.getState().g; if (g && !g.dead) save(g); }; document.addEventListener('visibilitychange', h); window.addEventListener('pagehide', h); const t = setInterval(h, 20000); return () => { clearInterval(t); document.removeEventListener('visibilitychange', h); window.removeEventListener('pagehide', h); }; }, []);
  return (
    <div className="app">
      {screen === 'title' && <Title />}
      {screen === 'create' && <Create />}
      {screen === 'game' && <GameScreen />}
      <div className="toasts">{toasts.map(t => <div key={t.id}>{t.s}</div>)}</div>
    </div>
  );
}
