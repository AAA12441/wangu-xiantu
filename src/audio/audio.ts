// 音频：全部由 Web Audio 实时合成（无外部音频文件）。包含 UI/战斗/突破/装备音效、五声音阶生成式配乐与环境音。
let ctx: AudioContext | null = null, musicGain: GainNode, sfxGain: GainNode, timer = 0, mode = 'none';
export const vol = { music: 0.5, sfx: 0.7, musicOn: true, sfxOn: true };
function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) { try { const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; ctx = new AC(); musicGain = ctx.createGain(); sfxGain = ctx.createGain(); musicGain.connect(ctx.destination); sfxGain.connect(ctx.destination); } catch { return null; } }
  if (ctx.state === 'suspended') void ctx.resume(); applyVol(); return ctx;
}
export function applyVol() { if (!ctx) return; musicGain.gain.value = vol.musicOn ? vol.music * 0.22 : 0; sfxGain.gain.value = vol.sfxOn ? vol.sfx * 0.5 : 0; }
function tone(f: number, d: number, type: OscillatorType, out: GainNode, v = 1, slide = 0, at = 0) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
}
function noise(d: number, v = 0.6, at = 0, lp = 0) {
  const c = ctx!, b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * d)), c.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 2;
  const s = c.createBufferSource(), g = c.createGain(); g.gain.value = v; s.buffer = b;
  if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; s.connect(f); f.connect(g); } else s.connect(g);
  g.connect(sfxGain); s.start(c.currentTime + at);
}
export type Sfx = 'click' | 'deny' | 'hit' | 'crit' | 'skill' | 'thunder' | 'heal' | 'miss' | 'gain' | 'break' | 'fail' | 'equip' | 'coin' | 'step' | 'sword' | 'fire' | 'ice' | 'shield' | 'open' | 'bell' | 'death' | 'victory';
export function sfx(n: Sfx) {
  if (!vol.sfxOn || !ac()) return;
  switch (n) {
    case 'click': tone(880, 0.05, 'sine', sfxGain, 0.25); break;
    case 'deny': tone(180, 0.12, 'square', sfxGain, 0.2, 0.7); break;
    case 'hit': noise(0.12, 0.5); tone(160, 0.12, 'square', sfxGain, 0.3, 0.5); break;
    case 'crit': noise(0.2, 0.8); tone(240, 0.2, 'sawtooth', sfxGain, 0.4, 0.3); break;
    case 'skill': tone(520, 0.25, 'triangle', sfxGain, 0.4, 2); break;
    case 'sword': noise(0.08, 0.4); tone(1400, 0.12, 'sawtooth', sfxGain, 0.18, 0.4); break;
    case 'fire': noise(0.35, 0.6, 0, 900); tone(140, 0.3, 'sawtooth', sfxGain, 0.2, 0.6); break;
    case 'ice': tone(1800, 0.15, 'triangle', sfxGain, 0.25, 0.6); tone(2400, 0.2, 'sine', sfxGain, 0.15, 0.5, 0.05); break;
    case 'thunder': noise(0.7, 1, 0, 1400); tone(90, 0.6, 'sawtooth', sfxGain, 0.5, 0.4); break;
    case 'shield': tone(330, 0.3, 'sine', sfxGain, 0.3, 1.5); tone(495, 0.3, 'sine', sfxGain, 0.2, 1.5, 0.05); break;
    case 'heal': tone(660, 0.2, 'sine', sfxGain, 0.3, 1.5); tone(880, 0.25, 'sine', sfxGain, 0.2, 1.3, 0.1); break;
    case 'miss': tone(300, 0.1, 'sine', sfxGain, 0.2, 1.6); break;
    case 'gain': [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'triangle', sfxGain, 0.3, 0, i * 0.07)); break;
    case 'coin': tone(1320, 0.08, 'square', sfxGain, 0.15); tone(1760, 0.12, 'square', sfxGain, 0.12, 0, 0.06); break;
    case 'equip': noise(0.06, 0.3); tone(440, 0.1, 'triangle', sfxGain, 0.3, 1.4); tone(660, 0.14, 'triangle', sfxGain, 0.25, 0, 0.08); break;
    case 'open': tone(392, 0.12, 'triangle', sfxGain, 0.25, 1.3); break;
    case 'step': noise(0.04, 0.15, 0, 600); break;
    case 'bell': tone(196, 1.6, 'sine', sfxGain, 0.5); tone(392, 1.2, 'sine', sfxGain, 0.2); tone(588, 0.8, 'sine', sfxGain, 0.1); break;
    case 'break': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 'triangle', sfxGain, 0.4, 0, i * 0.12)); tone(131, 1.4, 'sine', sfxGain, 0.4); break;
    case 'victory': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', sfxGain, 0.35, 0, i * 0.1)); break;
    case 'fail': tone(220, 0.5, 'sawtooth', sfxGain, 0.3, 0.5); break;
    case 'death': tone(165, 1.2, 'sawtooth', sfxGain, 0.3, 0.4); tone(110, 1.6, 'sine', sfxGain, 0.4, 0.6, 0.2); break;
  }
}
const PENTA = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784];
export type Bgm = 'none' | 'calm' | 'world' | 'sect' | 'city' | 'wild' | 'star' | 'battle' | 'boss' | 'trib';
/** 生成式配乐：按场景切换速度、音区与音色；附带环境音（风声/远雷） */
export function bgm(m: Bgm) {
  if (m === mode) return; mode = m; clearInterval(timer); if (m === 'none' || !vol.musicOn || !ac()) return;
  const cfg: Record<string, [number, number, OscillatorType]> = { calm: [900, 0.5, 'sine'], world: [700, 0.6, 'triangle'], sect: [800, 0.75, 'triangle'], city: [520, 1, 'triangle'], wild: [1000, 0.45, 'sine'], star: [1100, 0.4, 'sine'], battle: [300, 1, 'triangle'], boss: [240, 0.8, 'sawtooth'], trib: [260, 0.7, 'sawtooth'] };
  const [iv, base, type] = cfg[m] || cfg.calm; let i = Math.floor(Math.random() * 5), beat = 0;
  timer = window.setInterval(() => {
    if (!ctx || document.hidden || !vol.musicOn) return; beat++;
    i = Math.max(0, Math.min(PENTA.length - 1, i + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
    tone(PENTA[i] * base, iv / 400, type, musicGain, 0.5);
    if (Math.random() < 0.3) tone(PENTA[Math.max(0, i - 2)] * base / 2, iv / 250, 'sine', musicGain, 0.4);
    if (beat % 8 === 0) tone(PENTA[0] * base / 4, iv / 120, 'sine', musicGain, 0.35); // 低音持续音
    // 环境音：野外风声、天劫远雷
    if ((m === 'wild' || m === 'world' || m === 'star') && Math.random() < 0.08) { const c = ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), a = b.getChannelData(0); for (let k = 0; k < a.length; k++) a[k] = (Math.random() * 2 - 1) * Math.sin(Math.PI * k / a.length) ** 2; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 400 + Math.random() * 300; g.gain.value = 0.5; s.buffer = b; s.connect(f); f.connect(g); g.connect(musicGain); s.start(); }
    if (m === 'trib' && Math.random() < 0.12) { tone(60, 1.2, 'sawtooth', musicGain, 0.5, 0.5); }
  }, iv);
}
export function setAudio(o: { musicOn: boolean; sfxOn: boolean; music: number; sfx: number }) { const was = vol.musicOn; Object.assign(vol, o); applyVol(); if (!vol.musicOn) { clearInterval(timer); mode = 'none'; } else if (!was) mode = 'none'; }
