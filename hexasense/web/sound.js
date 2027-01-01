// Every sound is synthesised. Browsers keep it silent until the first click or key press.
let ctx = null, out, noise;
export function wake() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();
  out = ctx.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const live = () => ctx && ctx.state === "running";
export function tone(from, to, secs, type = "sine", vol = 0.1, delay = 0) {
  if (!live()) return;
  const o = ctx.createOscillator(), a = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + secs);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.0008, t + secs);
  o.connect(a).connect(out); o.start(t); o.stop(t + secs);
}
export function hiss(secs, from, to, vol, { type = "lowpass", q = 0.8, delay = 0 } = {}) {
  if (!live()) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain(), t = ctx.currentTime + delay;
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + secs);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.0008, t + secs);
  s.connect(f).connect(a).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + secs);
}
const click = (delay, pitch = 2600, vol = 0.12) => hiss(0.035, pitch, pitch * 0.6, vol, { type: "bandpass", q: 3, delay });
export const sfx = {
  pistol() { hiss(0.2, 5200, 260, 0.5); tone(190, 46, 0.16, "triangle", 0.4); click(0.05); click(0.1, 1900); },
  rapid() { hiss(0.12, 4200, 420, 0.34); tone(230, 62, 0.1, "triangle", 0.28); click(0.045, 3200, 0.06); },
  spread() { hiss(0.42, 3600, 130, 0.75); tone(130, 32, 0.34, "triangle", 0.6); click(0.3, 1500, 0.3); click(0.42, 2100, 0.3); },
  rockets() { hiss(0.9, 900, 3000, 0.3, { type: "bandpass", q: 0.7 }); hiss(0.25, 2600, 200, 0.5); tone(90, 34, 0.4, "triangle", 0.5); click(0.42, 1300, 0.2); click(0.56, 1900, 0.25); },
  mega() { tone(1700, 90, 0.5, "sawtooth", 0.16); tone(120, 28, 0.7, "triangle", 0.6); hiss(0.6, 7000, 150, 0.5); },
  beam() { tone(1320, 1250, 0.09, "sawtooth", 0.028); tone(330, 318, 0.09, "square", 0.022); hiss(0.09, 5200, 4700, 0.04, { type: "bandpass", q: 4 }); },
  overheat() { hiss(1.1, 6000, 900, 0.24, { type: "highpass" }); tone(620, 130, 0.6, "square", 0.07); },
  hit() { tone(1900, 1250, 0.05, "square", 0.05); hiss(0.05, 5000, 2200, 0.1, { type: "bandpass", q: 2 }); },
  boom(big = 1) { hiss(0.5 * big + 0.2, 1800, 60, 0.55 * big); tone(110, 26, 0.45 * big, "triangle", 0.5 * big); },
  hurt() { tone(180, 44, 0.45, "sawtooth", 0.2); hiss(0.3, 1400, 200, 0.35); },
  charge() { tone(520, 1560, 0.16, "triangle", 0.1); }, dry() { click(0, 1700, 0.16); },
  tune(notes, vol = 0.09) { notes.forEach((f, i) => { tone(f, f, 0.2, "triangle", vol, i * 0.075); tone(f * 2, f * 2, 0.12, "sine", vol * 0.4, i * 0.075); }); },
};
