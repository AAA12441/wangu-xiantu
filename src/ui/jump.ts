// 助手/提示中的「前往」跳转：映射到具体页面或操作。
import type { Jump } from '../engine/advisor';
import { useStore, act } from './store';
import { setActivity, explore } from '../engine/actions';

export function doJump(j: Jump, arg?: string) {
  const st = useStore.getState();
  switch (j) {
    case 'cultivate': act(g => setActivity(g, { kind: 'cultivate' })); st.setTab('home'); return;
    case 'rest': act(g => setActivity(g, { kind: 'heal' })); st.setTab('home'); return;
    case 'explore': act(g => explore(g)); return;
    case 'map': st.setTab('world'); return;
    case 'sect': st.setTab('sect'); return;
    default: st.open(j, arg);
  }
}
