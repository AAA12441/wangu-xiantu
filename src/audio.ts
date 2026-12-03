// Web Audio 程序化音效与五声音阶生成式配乐（无外部音频素材）
let ctx: AudioContext | null = null, mg: GainNode, sg: GainNode, timer: any = 0, mode = 'none';
export const vol = { music: 0.5, sfx: 0.7, mute: false };
function ac() { if (!ctx) { try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); mg = ctx.createGain(); sg = ctx.createGain(); mg.connect(ctx.destination); sg.connect(ctx.destination); } catch { return null; } } if (ctx.state === 'suspended') ctx.resume(); applyVol(); return ctx; }
export function applyVol() { if (!ctx) return; mg.gain.value = vol.mute ? 0 : vol.music * 0.25; sg.gain.value = vol.mute ? 0 : vol.sfx * 0.5; }
function tone(f: number, d: number, type: OscillatorType, out: GainNode, v = 1, slide = 0, at = 0) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
}
function noise(d: number, v = 0.6, at = 0) { const c = ctx!, b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 2; const s = c.createBufferSource(), g = c.createGain(); g.gain.value = v; s.buffer = b; s.connect(g); g.connect(sg); s.start(c.currentTime + at); }
export function sfx(n: string) {
  if (!ac()) return;
  switch (n) {
    case 'click': tone(880, 0.06, 'sine', sg, 0.3); break;
    case 'hit': noise(0.12, 0.5); tone(160, 0.12, 'square', sg, 0.3, 0.5); break;
    case 'crit': noise(0.2, 0.8); tone(240, 0.2, 'sawtooth', sg, 0.4, 0.3); break;
    case 'skill': tone(520, 0.25, 'triangle', sg, 0.4, 2); break;
    case 'thunder': noise(0.7, 1); tone(90, 0.6, 'sawtooth', sg, 0.5, 0.4); break;
    case 'heal': tone(660, 0.2, 'sine', sg, 0.3, 1.5); break;
    case 'miss': tone(300, 0.1, 'sine', sg, 0.2, 1.6); break;
    case 'gain': [523, 659, 784].forEach((f, i) => tone(f, 0.25, 'triangle', sg, 0.35, 0, i * 0.08)); break;
    case 'break': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 'triangle', sg, 0.4, 0, i * 0.12)); break;
    case 'fail': tone(220, 0.5, 'sawtooth', sg, 0.3, 0.5); break;
    case 'cut': noise(0.3, 0.5); tone(1200, 0.15, 'square', sg, 0.15, 0.7, 0.1); break;
  }
}
const PENTA = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784];
export function bgm(m: string) {
  if (m === mode) return; mode = m; clearInterval(timer); if (m === 'none' || !ac()) return;
  const cfg: Record<string, [number, number, OscillatorType]> = { calm: [900, 0.5, 'sine'], world: [700, 0.6, 'triangle'], sect: [800, 0.75, 'triangle'], star: [1100, 0.4, 'sine'], battle: [300, 1, 'triangle'], boss: [240, 0.8, 'sawtooth'], trib: [260, 0.7, 'sawtooth'] };
  const [iv, base, type] = cfg[m] || cfg.calm; let i = Math.floor(Math.random() * 5);
  timer = setInterval(() => { if (!ctx || document.hidden) return; i = Math.max(0, Math.min(PENTA.length - 1, i + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)])); tone(PENTA[i] * base, iv / 400, type, mg, 0.5); if (Math.random() < 0.3) tone(PENTA[Math.max(0, i - 2)] * base / 2, iv / 250, 'sine', mg, 0.4); }, iv);
}
