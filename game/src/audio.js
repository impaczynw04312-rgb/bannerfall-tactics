// audio.js — synthesized WebAudio cues: UI ticks, footsteps, steel, bow, tome,
// healing chimes, level-up fanfare, phase banners and victory/defeat stings.
// No audio files, no network. M toggles mute.
let ctx = null;
let muted = false;
function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.1, delay = 0, freq = 1800) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}
export const sfx = {
  get muted() { return muted; },
  toggleMute() { muted = !muted; return muted; },
  unlock() { ac(); },
  select() { tone(660, 0.07, 'triangle', 0.08); tone(880, 0.06, 'triangle', 0.06, 0, 0.04); },
  cursor() { tone(520, 0.04, 'square', 0.03); },
  step() { noise(0.05, 0.05, 0, 700); },
  cancel() { tone(330, 0.09, 'triangle', 0.07, -120); },
  confirm() { tone(523, 0.09, 'triangle', 0.1); tone(784, 0.12, 'triangle', 0.1, 0, 0.07); },
  sword() { noise(0.16, 0.16, 0, 3200); tone(1400, 0.12, 'sawtooth', 0.04, -900); },
  lance() { noise(0.14, 0.13, 0, 2400); tone(900, 0.14, 'sawtooth', 0.04, -500); },
  axe() { noise(0.2, 0.18, 0, 1100); tone(180, 0.18, 'square', 0.07, -90); },
  bow() { tone(1200, 0.16, 'sine', 0.09, -800); noise(0.1, 0.06, 0.02, 4000); },
  tome() { tone(440, 0.28, 'sine', 0.11, 660); tone(880, 0.3, 'triangle', 0.08, 440, 0.05); noise(0.25, 0.07, 0, 2000); },
  heal() { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.22, 'sine', 0.09, 0, i * 0.09)); },
  hurt() { tone(220, 0.16, 'square', 0.08, -110); noise(0.12, 0.1, 0, 900); },
  crit() { tone(1568, 0.3, 'sawtooth', 0.1, -700); noise(0.3, 0.18, 0, 3600); },
  miss() { noise(0.14, 0.07, 0, 2800); },
  death() { tone(392, 0.4, 'triangle', 0.11, -260); tone(196, 0.55, 'triangle', 0.1, -80, 0.12); },
  levelup() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.26, 'triangle', 0.11, 0, i * 0.1)); },
  coin() { tone(988, 0.09, 'square', 0.06); tone(1319, 0.16, 'square', 0.06, 0, 0.07); },
  phasePlayer() { tone(440, 0.14, 'triangle', 0.1); tone(587, 0.2, 'triangle', 0.1, 0, 0.1); },
  phaseEnemy() { tone(233, 0.2, 'sawtooth', 0.07); tone(175, 0.28, 'sawtooth', 0.07, 0, 0.13); },
  victory() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.34, 'triangle', 0.12, 0, i * 0.14)); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.42, 'triangle', 0.11, 0, i * 0.22)); },
  art() { tone(784, 0.2, 'sawtooth', 0.06, 784); noise(0.22, 0.1, 0, 2600); },
  poison() { tone(520, 0.3, 'sine', 0.09, -320); noise(0.24, 0.06, 0, 1500); },
  burn() { noise(0.34, 0.13, 0, 900); tone(196, 0.3, 'sawtooth', 0.06, 140); },
  enrage() { tone(147, 0.5, 'sawtooth', 0.13, 220); tone(220, 0.5, 'sawtooth', 0.1, 330, 0.08); noise(0.45, 0.12, 0, 700); },
  novaWarn() { [880, 880, 1175].forEach((f, i) => tone(f, 0.14, 'square', 0.07, 0, i * 0.16)); },
  novaBoom() { noise(0.65, 0.24, 0, 380); tone(73, 0.65, 'sine', 0.2, -30); tone(146, 0.5, 'sawtooth', 0.08, -80, 0.03); },
  forge() { tone(1568, 0.16, 'square', 0.07); tone(2093, 0.22, 'square', 0.06, 0, 0.09); noise(0.1, 0.08, 0, 4200); },
  chest() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, 0, i * 0.08)); },
  deploy() { tone(392, 0.14, 'triangle', 0.1); tone(523, 0.14, 'triangle', 0.1, 0, 0.1); tone(659, 0.24, 'triangle', 0.11, 0, 0.2); },
};
