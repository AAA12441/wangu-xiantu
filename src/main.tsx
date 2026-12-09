import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/style.css';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// 调试钩子：仅当地址带 ?debug 时挂到 window，供浏览器自动化测试直接触发战斗等场景
if (new URLSearchParams(location.search).has('debug')) {
  void Promise.all([import('./ui/store'), import('./engine/encounter')]).then(([s, enc]) => {
    (window as unknown as Record<string, unknown>).__wgxt = { store: s.useStore, act: s.act, startBattle: enc.startBattle };
  });
}
