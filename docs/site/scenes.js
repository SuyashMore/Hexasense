// What each picture shows, as plain functions of time. The page plays them; tools/make_loops.py films them for the README.
import { mul, place, point, turnZ, camera, project, draw, recoil, limb, box } from "./wire.js";

export const INK = "#1b1d22", SOFT = "#8d9197", TRIGGER = "#ff5a1f", RUMBLE = "#7a4dff", RECOIL = "#0a84ff";
const TINT = { [TRIGGER]: "#ffc4ab", [RUMBLE]: "#d3c5ff", [RECOIL]: "#b5dbff" };
export const lit = (color, k = 1) => ({ fill: blend("#e9e9e6", TINT[color], k), line: blend(INK, color, k) });
const hexes = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
function blend(a, b, k) { const p = hexes(a), q = hexes(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * clamp(k)).toString(16).padStart(2, "0")).join(""); }
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, span = (t, a, b) => clamp((t - a) / (b - a));
const noise = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const alpha = (c, a) => `rgba(${hexes(c).join()},${clamp(a)})`;
const FONT = '"Outfit", "Avenir Next", "Segoe UI", system-ui, sans-serif';

export const HOLD = { shoulder_pan: 0, shoulder_lift: -8, elbow_flex: 38, wrist_flex: 51, wrist_roll: 0, gripper: 40 };  // the start position, a little higher
const LIFT = ["shoulder_lift", "elbow_flex", "wrist_flex"];

/** How far through its turn a joint is, `t` seconds after the shot: the wrist goes first, the shoulder follows, a hand brings both back. */
const START = [0.058, 0.03, 0.024];
export const thrown = (t, push = 0.15) => START.map(s => t < s ? 0 : ease((t - s) / push) * Math.exp(-Math.max(0, t - s - push) / 0.16));
/** Angles with the recoil of `kick` = { nose, back } added. */
export function kicked(angles, kick, t, push, larger = 1) {
  const turn = recoil(LIFT.map(j => angles[j]), kick.back / 1000, 0, kick.nose, 14), k = thrown(t, push), out = { ...angles };
  LIFT.forEach((j, i) => { out[j] += turn[i] * k[i] * larger; });
  return out;
}

// ---- pieces drawn over the picture ----
const size = g => [g.canvas.width, g.canvas.height], unitOf = g => Math.min(g.canvas.width, g.canvas.height * 1.25) / 900;
/** Force as strands between two points: loose and wandering at tight 0, one taut cord at tight 1. */
export function strands(g, cam, a, b, { tight = 0, t = 0, color = TRIGGER, count = 30, spread = 0.07, from = 0, to = 1, fade = 1, turns = 1.2, out = 0 }) {
  const [w, h] = size(g), d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), x = d.map(v => v / l), u = Math.abs(x[2]) < 0.9 ? [-x[1], x[0], 0] : [1, 0, 0], v = [x[1] * u[2] - x[2] * u[1], x[2] * u[0] - x[0] * u[2], x[0] * u[1] - x[1] * u[0]];
  const pa = project(cam, a, w, h), pb = project(cam, b, w, h), paint = g.createLinearGradient(...pa, ...pb);
  paint.addColorStop(0, alpha(color, fade)); paint.addColorStop(0.45, alpha(blend(color, "#9aa0a8", 0.6), 0.75 * fade)); paint.addColorStop(1, alpha("#9aa0a8", 0.12 * fade));
  g.strokeStyle = paint; g.lineWidth = unitOf(g) * lerp(1.1, 1.5, tight); g.lineJoin = "round";
  for (let i = 0; i < count; i++) {
    const n = noise(i), own = spread * (0.35 + 0.65 * noise(i + 50)) * (1 - tight * 0.94), a0 = i / count * 6.283 + n;
    g.beginPath();
    for (let k = 0; k <= 40; k++) {
      const s = lerp(from, to, k / 40), swell = Math.sin(Math.PI * Math.min(1, s * (out ? 0.5 : 1))) * own * (1 + out * s * 2), turn = a0 + s * 6.283 * turns * (0.6 + n * 0.6) - t * (1.4 + n), wave = (1 - tight) * Math.sin(s * 9 + t * 3 + n * 9) * 0.25 * own;
      const p = [0, 1, 2].map(j => a[j] + d[j] * s + u[j] * (Math.cos(turn) * swell + wave) + v[j] * (Math.sin(turn) * swell + wave)), q = project(cam, p, w, h);
      k ? g.lineTo(...q) : g.moveTo(...q);
    }
    g.stroke();
  }
}
function hexagon(g, x, y, r, turn = 0, squash = 1) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6, px = Math.cos(a) * r, py = Math.sin(a) * r * squash, c = Math.cos(turn), s = Math.sin(turn); g[i ? "lineTo" : "moveTo"](x + px * c - py * s, y + px * s + py * c); } g.closePath(); }
/** The moment something gives way: hexagons fly off. t in seconds since. */
export function shatter(g, cam, at, t, color, { count = 26, reach = 0.16, toward = [0, 0, 0] } = {}) {
  if (t < 0 || t > 0.9) return;
  const [w, h] = size(g), k = 1 - (1 - t / 0.9) ** 3, r = unitOf(g);
  for (let i = 0; i < count; i++) {
    const a = noise(i) * 6.283, b = Math.acos(2 * noise(i + 9) - 1), far = reach * (0.3 + 0.7 * noise(i + 20)) * k;
    const p = project(cam, [at[0] + (Math.sin(b) * Math.cos(a) + toward[0]) * far, at[1] + (Math.sin(b) * Math.sin(a) + toward[1]) * far, at[2] + (Math.cos(b) + toward[2]) * far - 0.05 * k * k], w, h);
    hexagon(g, ...p, r * (4 + 15 * noise(i + 33)) * (1 - k * 0.5), a + t * 5, 0.35 + 0.65 * Math.abs(Math.cos(t * 7 + i)));
    g.fillStyle = alpha(color, (1 - k) * (i % 3 ? 0.14 : 0.75)); g.strokeStyle = alpha(color, 1 - k); g.lineWidth = r * 1.3; g.fill(); g.stroke();
  }
}
/** A ring of little hexagons that swells outward. */
function halo(g, x, y, radius, t, color) {
  const r = unitOf(g);
  for (let ring = 0; ring < 4; ring++) for (let i = 0, n = 46 + ring * 6; i < n; i++) {
    const a = i / n * 6.283 + ring * 0.07, wave = 0.5 + 0.5 * Math.sin(a * 3 - t * 4 + ring), grow = clamp(t * 3 - ring * 0.25 - noise(i) * 0.4);
    hexagon(g, x + Math.cos(a) * (radius + ring * 17 * r), y + Math.sin(a) * (radius + ring * 17 * r), r * (2 + 4 * wave) * grow, a);
    g.strokeStyle = alpha(color[(i * 3 / n | 0) % 3], 0.25 + 0.6 * wave); g.lineWidth = r * 1.1; g.stroke();
  }
}
function word(g, text, show, y, tall, right = false) {  // right: kept to the right half, where a close-up leaves room
  if (show <= 0) return; const [w, h] = size(g); g.save(); let px = h * tall;
  g.textAlign = right ? "right" : "center"; g.textBaseline = "middle"; g.font = `600 ${px}px ${FONT}`; px *= Math.min(1, w * (right ? 0.42 : 0.9) / g.measureText(text).width); g.font = `600 ${px}px ${FONT}`;
  g.globalAlpha = show; g.fillStyle = INK; g.fillText(text, w * (right ? 0.97 : 0.5), h * y + (1 - show) * h * 0.04); g.restore();
}
function tag(g, cam, at, text, show, side = 1, up = 90) {
  if (show <= 0) return; const [w, h] = size(g), r = unitOf(g), p = project(cam, at, w, h); g.save(); g.globalAlpha = show; g.strokeStyle = g.fillStyle = INK; g.lineWidth = r * 1.2;
  const x = p[0] + side * 46 * r, y = p[1] - up * r; g.beginPath(); g.moveTo(...p); g.lineTo(x, y); g.lineTo(x + side * 22 * r, y); g.stroke(); g.beginPath(); g.arc(...p, 3.5 * r, 0, 7); g.fill();
  g.font = `500 ${Math.max(19 * r, 12 * (w / (g.canvas.clientWidth || w)))}px ${FONT}`; g.textBaseline = "middle"; g.textAlign = side > 0 ? "left" : "right"; g.fillText(text, x + side * 30 * r, y); g.restore();
}
function floor(g, cam, z = 0) {
  const [w, h] = size(g), r = unitOf(g); g.fillStyle = "rgba(27,29,34,.2)";
  for (let x = -14; x <= 22; x++) for (let y = -14; y <= 14; y++) { const d = Math.hypot(x - 4, y) / 18; if (d > 1) continue; const p = project(cam, [x * 0.035, y * 0.035, z], w, h); g.globalAlpha = (1 - d) ** 1.5; g.beginPath(); g.arc(...p, 1.15 * r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
const around = (at, far, az, el) => [at[0] + far * Math.cos(el) * Math.cos(az), at[1] + far * Math.cos(el) * Math.sin(az), at[2] + far * Math.sin(el)];
const aspect = g => g.canvas.width / g.canvas.height;

// ---- the film: one beat for each thing the arm does ----
export const BEATS = [
  { name: "Aim", from: 0, to: 2.6, note: "All six joints are read up to 100 times a second. Where the arm points, the gun points." },
  { name: "Resist", from: 2.6, to: 5.6, note: "The trigger's servo pushes against your finger, harder and harder, then lets go as the shot breaks." },
  { name: "Rapid fire", from: 5.6, to: 8.6, note: "A sub machine gun: the trigger's servo kicks your finger back on every bullet. Six a second, drawn larger here." },
  { name: "Rumble", from: 8.6, to: 10.8, note: "The wrist shakes by up to 4 degrees for beams, blasts and hits. It is drawn larger here." },
  { name: "Recoil", from: 10.8, to: 14, note: "Shoulder, elbow and wrist throw the gun's nose up and back, then go limp again." },
  { name: "HexaSense", from: 14, to: 16, note: "Five motors push back. The sixth, in the base, is only read." },
];
const SHOTS = [  // where the camera is, as [time, at x y z, distance-independent size, angle, height]
  [0, 0.12, 0, 0.13, 0.5, -1.0, 0.3], [2.3, 0.12, 0, 0.13, 0.48, -1.2, 0.26], [3.2, 0.22, 0, 0.07, 0.24, -1.15, 0.24], [5.2, 0.225, 0, 0.07, 0.22, -1.02, 0.2], [5.6, 0.225, 0, 0.07, 0.23, -1.05, 0.2],
  [6.2, 0.18, 0, 0.11, 0.31, -0.8, 0.3], [7.5, 0.18, 0, 0.11, 0.29, -0.95, 0.34], [8.3, 0.14, 0, 0.14, 0.42, -1.5, 0.12], [10.7, 0.14, 0, 0.14, 0.4, -1.4, 0.14], [11.5, 0.11, 0, 0.14, 0.54, -1.0, 0.24], [13, 0.12, 0, 0.13, 0.5, -1.0, 0.3]];
const BANG = [8.5, 9.25, 10.0], HEAVY = { nose: 12, back: 8 };
const BURST = { from: 5.6, held: 6.1, end: 8.1, long: 3, every: 1 / 6 };
/** Seconds since the last bullet of the burst, or null outside it. */
const bullet = t => t >= BURST.held && t < BURST.end ? (t - BURST.held) % BURST.every : null;
const finger = t => { const q = bullet(t); return q !== null ? 5 + 15 * (q < 0.05 ? ease(q / 0.05) : 1 - ease((q - 0.05) / 0.11)) : t < BURST.held ? lerp(40, 5, ease(span(t, BURST.from + 0.1, BURST.held))) : lerp(5, 40, ease(span(t, BURST.end, BURST.end + 0.3))); };
function burst(t) { const q = bullet(t), out = q === null ? { ...HOLD } : kicked(HOLD, { nose: 6, back: 2 }, q + 0.045, 0.05); out.gripper = finger(t); return out; }
function pose(t) {
  const aim = ease(span(t, 0, 0.3)) * (1 - ease(span(t, 2.2, 2.7))), a = { ...HOLD };
  a.shoulder_pan = aim * 26 * Math.sin(t * 2.5); a.shoulder_lift += aim * 7 * Math.sin(t * 5 + 1); a.wrist_flex += aim * 8 * Math.cos(t * 4);
  a.gripper = t < 5 ? lerp(40, 2, ease(span(t, 3, 4.75)) ** 1.4) : lerp(2, 40, ease(span(t, 5.1, 5.5)));
  const buzz = span(t, 5.9, 6.2) * (1 - span(t, 7.3, 7.7)); a.wrist_roll = buzz * 9 * Math.sin(t * 46);
  let out = a; for (const b of BANG) { if (t > b && t < b + 0.8) out = kicked(out, HEAVY, (t - b) * 0.75); const q = t - b; if (q > -0.18 && q < 0.25) out.gripper = lerp(40, 4, q < 0 ? ease(1 + q / 0.18) : 1 - ease(q / 0.25)); }
  return out;
}
export const LENGTH = 16;
export function film(g, arm, t) {
  t = ((t % LENGTH) + LENGTH) % LENGTH; const [w, h] = size(g); g.clearRect(0, 0, w, h);
  const beat = BEATS.find(b => t < b.to), show = ease(span(t, beat.from + 0.05, beat.from + 0.45)) * (1 - ease(span(t, beat.to - 0.3, beat.to))), real = t, rapid = beat.name === "Rapid fire";
  t = t < BURST.from ? t : rapid ? BURST.from : t - BURST.long;
  let i = SHOTS.findIndex(s => s[0] > t); if (i < 1) i = SHOTS.length - 1;
  const s = mix(SHOTS[i - 1], SHOTS[i], ease(span(t, SHOTS[i - 1][0], SHOTS[i][0]))), at = s.slice(1, 4), jolt = BANG.reduce((m, b) => m + (t > b ? Math.exp(-(t - b) * 9) : 0), 0);
  at[2] += s[4] * 0.1; const cam = camera({ eye: around(at, 1.5, s[5], s[6]), at: [at[0] + jolt * 0.006, at[1], at[2] - jolt * 0.004], up: [0, 0, 1], fov: true, tall: s[4] * 0.86, wide: s[4] * 1.16 }, aspect(g));
  const on = { gripper: [TRIGGER, span(t, 2.9, 3.2) * (1 - span(t, 5.2, 5.6))], wrist_roll: [RUMBLE, span(t, 5.8, 6.1) * (1 - span(t, 7.4, 7.8))] }, back = span(t, 8.2, 8.5) * (1 - span(t, 10.8, 11.1)), all = span(t, 11.2, 11.6) * (1 - span(t, 12.6, 13));
  for (const j of LIFT) on[j] = [RECOIL, Math.max(back, all)];
  on.gripper[1] = Math.max(on.gripper[1], all, rapid ? show * (bullet(real) === null ? 0.45 : 1 - bullet(real) * 3) : 0); on.wrist_roll[1] = Math.max(on.wrist_roll[1], all);
  const now = arm(rapid ? burst(real) : pose(t), j => on[j]?.[1] > 0 ? lit(...on[j]) : null), tip = now.finger;
  floor(g, cam);
  word(g, beat.name === "HexaSense" ? beat.name : beat.name.toUpperCase(), show, beat.name === "HexaSense" ? 0.14 : 0.19, { HexaSense: 0.17, Recoil: 0.25, Aim: 0.27 }[beat.name] || 0.22, beat.name === "Resist" || beat.name === "Rumble" || rapid);

  if (beat.name === "Aim") {  // the path the hand drew, and what it points at
    g.lineWidth = unitOf(g) * 1.6; for (let k = 0; k < 34; k++) { const q = t - k * 0.022; if (q < 0.05) break; const a = project(cam, arm(pose(q)).muzzle, w, h), b = project(cam, arm(pose(q - 0.022)).muzzle, w, h); g.strokeStyle = alpha(INK, (1 - k / 34) * show * 0.7); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  }
  if (beat.name === "Resist") {
    const tight = ease(span(t, 3.1, 4.6)), gone = span(t, 4.75, 4.9), end = [tip[0] + 0.2, 0.1, tip[2] + 0.13];
    strands(g, cam, tip, end, { tight, t, color: TRIGGER, from: gone, to: ease(span(t, 2.9, 3.5)), fade: 1 - gone, spread: 0.075, count: 44 });
  }
  if (rapid) {  // the trigger's own trace, a hexagon for every bullet, and a puff from the muzzle
    const q = bullet(real), r = unitOf(g), x0 = w * 0.67, x1 = w * 0.95, X = s => x1 - (real - s) / 1.5 * (x1 - x0), Y = v => h * (0.72 - v / 40 * 0.26); g.save(); g.globalAlpha = show;
    g.strokeStyle = "rgba(27,29,34,.2)"; g.lineWidth = r; g.beginPath(); g.moveTo(x0, Y(0)); g.lineTo(x1, Y(0)); g.stroke();
    g.strokeStyle = TRIGGER; g.lineWidth = 3.5 * r; g.lineJoin = "round"; g.beginPath(); for (let k = 0; k <= 180; k++) { const s = Math.max(BURST.from, real - 1.5 + k / 120); g.lineTo(X(s), Y(finger(s))); } g.stroke();
    for (let s = BURST.held; s <= Math.min(real, BURST.end - 0.01); s += BURST.every) if (real - s < 1.5) { const k = clamp((real - s) / 0.25); hexagon(g, X(s), Y(-4), r * (7 + 7 * (1 - k))); g.fillStyle = alpha(TRIGGER, 1 - 0.5 * k); g.fill(); }
    g.fillStyle = SOFT; g.font = `500 ${Math.max(19 * r, 12 * (w / (g.canvas.clientWidth || w)))}px ${FONT}`; g.textAlign = "left"; g.textBaseline = "top"; g.fillText("trigger position", x0, Y(-9)); g.restore();
    if (q !== null) { const k = q / BURST.every; strands(g, cam, now.muzzle, now.muzzle.map((v, i) => v + now.aim[i] * 0.08), { t: real * 3, color: RECOIL, from: Math.max(0, k * 1.6 - 0.6), to: 1 - (1 - k) ** 3, fade: (1 - k) * 0.8, spread: 0.012, count: 16, out: 1, turns: 0.3 }); }
  }
  if (beat.name === "Recoil" || (t > 8 && t < 11)) for (const b of BANG) if (t > b - 0.02 && t < b + 0.7) { const k = span(t, b, b + 0.6), f = arm(HOLD).muzzle; strands(g, cam, f, [f[0] + 0.3, f[1], f[2] + 0.02], { t: t * 2, color: RECOIL, from: Math.max(0, k * 1.6 - 0.6), to: 1 - (1 - k) ** 3, fade: 1 - k, spread: 0.06, count: 40, out: 1, turns: 0.3 }); }
  if (back) { const rest = arm(HOLD); draw(g, cam, rest.parts.map(p => ({ ...p, fill: "#ffffff", line: undefined })), { ink: 0.14 * back }); }
  if (all > 0) { const c = project(cam, [0.14, 0, 0.17], w, h); halo(g, ...c, h * 0.37, t - 11.2, [TRIGGER, RUMBLE, RECOIL]); }
  draw(g, cam, now.parts);
  if (beat.name === "Aim") { const d = now.muzzle.map((v, i) => v + now.aim[i] * 0.1), p = project(cam, d, w, h), r = unitOf(g); g.strokeStyle = alpha(INK, show); g.lineWidth = 1.6 * r; hexagon(g, ...p, 20 * r, t); g.stroke(); hexagon(g, ...p, 4 * r); g.stroke(); }
  if (beat.name === "Resist") shatter(g, cam, tip, t - 4.75, TRIGGER, { reach: 0.1 });
  if (rapid && bullet(real) !== null) shatter(g, cam, tip, bullet(real) * 2.6, TRIGGER, { count: 9, reach: 0.05 });
  if (beat.name === "Rumble") { const buzz = span(t, 5.9, 6.2) * (1 - span(t, 7.3, 7.7)), c = now.servos.wrist_roll; for (let k = 0; k < 5; k++) { const q = (t * 1.6 + k / 5) % 1; g.strokeStyle = alpha(RUMBLE, buzz * (1 - q)); g.lineWidth = unitOf(g) * 2; g.beginPath(); for (let n = 0; n <= 120; n++) { const a = n / 120 * 6.283, r = 0.035 + q * 0.07 + 0.004 * Math.sin(a * 14 + t * 30), p = project(cam, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] - 0.02], w, h); n ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); } }
  tag(g, cam, now.servos.gripper, "trigger servo", on.gripper[1] * (1 - all), -1, -120); tag(g, cam, now.servos.wrist_roll, "wrist servo", on.wrist_roll[1] * (1 - all), -1, -130);
  if (back) { tag(g, cam, now.servos.shoulder_lift, "shoulder", back, -1, 40); tag(g, cam, now.servos.elbow_flex, "elbow", back, -1, -20); tag(g, cam, now.servos.wrist_flex, "wrist", back, 1, 60); }
}

// ---- recoil, from the side ----
export function side(g, arm, kick, t, push, larger = 1) {
  const [w, h] = size(g); g.clearRect(0, 0, w, h);
  const at = [0.15, 0, 0.13], cam = camera({ eye: [0.15, -1.5, 0.13], at, up: [0, 0, 1], tall: 0.33, wide: 0.5 }, aspect(g)), r = unitOf(g);
  const end = { ...HOLD }, turn = recoil(LIFT.map(j => HOLD[j]), kick.back / 1000, 0, kick.nose, 14); LIFT.forEach((j, i) => { end[j] += turn[i] * larger; });
  const a = arm(HOLD), b = arm(end), now = arm(t === null ? HOLD : kicked(HOLD, kick, t, push, larger), j => LIFT.includes(j) ? lit(RECOIL) : null);
  g.strokeStyle = "rgba(27,29,34,.09)"; g.lineWidth = r; for (let x = -12; x <= 20; x++) { g.beginPath(); g.moveTo(...project(cam, [x * 0.05, 0, -1], w, h)); g.lineTo(...project(cam, [x * 0.05, 0, 1], w, h)); g.stroke(); } for (let z = -6; z <= 12; z++) { g.beginPath(); g.moveTo(0, project(cam, [0, 0, z * 0.05], w, h)[1]); g.lineTo(w, project(cam, [0, 0, z * 0.05], w, h)[1]); g.stroke(); }
  draw(g, cam, b.parts.map(p => ({ ...p, line: RECOIL })), { ink: 0.4, outline: RECOIL });
  if (t !== null && t < 0.5) strands(g, cam, a.muzzle, [a.muzzle[0] + 0.2, 0, a.muzzle[2]], { t: t * 20, color: RECOIL, from: Math.max(0, t / 0.5 * 1.6 - 0.6), to: 1 - (1 - t / 0.5) ** 3, fade: 1 - t / 0.5, spread: 0.03, out: 1, turns: 0.3 });
  draw(g, cam, now.parts);
  for (const [q, c] of [[a, INK], [b, RECOIL]]) { const d = q.muzzle.map((v, i) => v + q.aim[i] * 0.12); g.setLineDash([6 * r, 5 * r]); g.strokeStyle = c; g.lineWidth = 1.6 * r; g.beginPath(); g.moveTo(...project(cam, q.muzzle, w, h)); g.lineTo(...project(cam, d, w, h)); g.stroke(); g.setLineDash([]); }
  for (const j of [2, 3, 4]) { const p = project(cam, now.joints[j], w, h); g.fillStyle = "#fff"; g.strokeStyle = RECOIL; g.lineWidth = 2.4 * r; hexagon(g, ...p, 8 * r); g.fill(); g.stroke(); }
  return turn;
}

/** The gun itself, making the same kick: what the arm is imitating. */
export function gunSide(g, guns, name, kick, t, push, larger = 1) {
  const [w, h] = size(g), gun = guns[name], r = unitOf(g), k = t === null ? 0 : thrown(t, push)[2]; g.clearRect(0, 0, w, h);
  const body = q => { const a = kick.nose * larger * q * Math.PI / 360; return place([0, 0, kick.back * larger * q * 0.012], [Math.cos(a), Math.sin(a), 0, 0]); };
  const back = { rapid: 2.5, spread: 2.6, rockets: 1.9 }[name] || 1.1, long = -gun.muzzle[2], mid = [0, name === "rockets" ? 0.6 : name === "spread" ? 0.4 : 0.25, (back - long - 0.7) / 2], cam = camera({ eye: [9, mid[1], mid[2]], at: mid, up: [0, 1, 0], tall: { rockets: 4.1, spread: 3.5 }[name] || 2.9, wide: long + back + 1.8 }, aspect(g));
  const from = body(0), to = body(1), now = body(k), lineTo = (m, c) => { const a = point(m, gun.muzzle), b = point(m, [gun.muzzle[0], gun.muzzle[1], gun.muzzle[2] - 0.8]); g.setLineDash([6 * r, 5 * r]); g.strokeStyle = c; g.lineWidth = 1.6 * r; g.beginPath(); g.moveTo(...project(cam, a, w, h)); g.lineTo(...project(cam, b, w, h)); g.stroke(); g.setLineDash([]); };
  draw(g, cam, gun.at(1, 0, to, {}).map(p => ({ ...p, line: RECOIL })), { ink: 0.35, outline: RECOIL });
  if (t !== null && t < 0.5) { const a = point(from, gun.muzzle), q = t / 0.5; strands(g, cam, a, [a[0], a[1], a[2] - 1.5], { t: t * 20, color: RECOIL, from: Math.max(0, q * 1.6 - 0.6), to: 1 - (1 - q) ** 3, fade: 1 - q, spread: 0.2, out: 1, turns: 0.3 }); }
  draw(g, cam, gun.at(t === null ? 0 : 1 - span(t, 0.2, 0.4), t === null ? 0 : Math.exp(-t / 0.08), now, { fill: "#ff8a5c", line: TRIGGER })); lineTo(from, INK); lineTo(to, RECOIL);
}

// ---- a gun, squeezed ----
export function gunView(g, guns, name, { pull, kick = 0, since = 9, beam = 0, t = 0 }) {
  const [w, h] = size(g), gun = guns[name], long = -gun.muzzle[2]; g.clearRect(0, 0, w, h);
  const back = { rapid: 2.5, spread: 2.6, rockets: 1.9 }[name] || 1.1, body = mul(place([0, kick * 0.12, kick * 0.35], [Math.cos(kick * 0.06), Math.sin(kick * 0.06), 0, 0]), turnZ(0)), mid = [0, 0.1, (back - long - 0.9) / 2];
  const cam = camera({ eye: [mid[0] + 9, mid[1] + 1.9, mid[2] - 3.6], at: mid, up: [0, 1, 0], fov: true, tall: 2.5, wide: (long + back + 0.9) * 0.96 }, aspect(g)), muzzle = point(body, gun.muzzle), ahead = [muzzle[0], muzzle[1] + 0.02, muzzle[2] - 2.6];
  const color = name === "laser" ? RUMBLE : RECOIL;
  if (since < 0.55) { const k = since / 0.55; strands(g, cam, muzzle, ahead, { t: t * 3, color, from: Math.max(0, k * 1.6 - 0.6), to: 1 - (1 - k) ** 3, fade: 1 - k, spread: { rockets: 0.55, spread: 0.7 }[name] || 0.28, count: name === "spread" ? 60 : 34, out: 1, turns: 0.35 }); }
  if (beam) strands(g, cam, muzzle, ahead.map((v, i) => muzzle[i] + (v - muzzle[i]) * 1.4), { tight: 0.55, t: t * 6, color, spread: 0.22, turns: 3, count: 24 });
  draw(g, cam, gun.at(pull, kick, body, { fill: "#ff8a5c", line: TRIGGER }));
  if (since < 0.9) shatter(g, cam, point(body, [0, 0, -0.2]), since, TRIGGER, { count: 14, reach: 0.5 });
}

// ---- sketches of what could come next. None of these is built. ----
let solids;
function figure(seat) {  // someone facing +x, standing or sitting
  const s = seat ? -0.42 : 0, p = [], add = (...a) => p.push({ mesh: limb(...a) });
  const hip = 0.95 + s, wide = [1, 0, 0, 0, 0, 1.55, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  p.push({ mesh: limb([0, 0, hip + 0.1], [-0.01, 0, hip + 0.42], 0.105, 0.125), world: wide });
  add([0, 0, hip + 0.53], [0.015, 0, hip + 0.6], 0.048); p.push({ mesh: limb([0.025, 0, hip + 0.67], [0.02, 0, hip + 0.73], 0.082, 0.095) });
  p.push({ mesh: box([0.115, 0, hip + 0.72], [0.085, 0.18, 0.1]), fill: "#e9e9e6" }, { mesh: box([0.02, 0, hip + 0.735], [0.215, 0.2, 0.028]), fill: "#e9e9e6" });
  for (const y of [-1, 1]) {
    if (seat) { add([0.03, y * 0.1, hip + 0.02], [0.43, y * 0.12, hip + 0.02], 0.082, 0.06); add([0.45, y * 0.12, hip - 0.02], [0.47, y * 0.12, 0.1], 0.055, 0.04); add([0.47, y * 0.12, 0.05], [0.6, y * 0.13, 0.045], 0.042, 0.034); }
    else { add([0, y * 0.1, hip], [0.03 * y + 0.02, y * 0.14, 0.5], 0.088, 0.06); add([0.03 * y + 0.02, y * 0.14, 0.47], [0.05 * y - 0.02, y * 0.16, 0.1], 0.056, 0.04); add([0.05 * y - 0.01, y * 0.16, 0.05], [0.05 * y + 0.12, y * 0.17, 0.045], 0.042, 0.034); }
  }
  return p;
}
const reach = (y, shoulder, elbow, palm) => [{ mesh: limb(shoulder, elbow, 0.05, 0.042) }, { mesh: limb(elbow, palm, 0.04, 0.03) }, { mesh: limb(palm, [palm[0] + 0.05, palm[1], palm[2] - 0.005], 0.036, 0.03) }];
const moved = (parts, m) => parts.map(p => ({ ...p, world: mul(m, p.world || turnZ(0)) })), still = parts => moved(parts, turnZ(0));
function make() {
  const hip = 0.95, sit = 0.53;
  return solids = {
    suit: [...figure(false), ...[-1, 1].flatMap(y => reach(y, [-0.01, y * 0.215, hip + 0.44], [-0.07, y * 0.27, hip + 0.16], [0.215, y * 0.325, hip + 0.065])),
      { mesh: box([-0.15, 0, hip + 0.28], [0.09, 0.26, 0.36]), fill: "#e9e9e6" }, { mesh: box([0, 0, hip + 0.04], [0.24, 0.4, 0.05]), fill: "#e9e9e6" }, ...[-1, 1].map(y => ({ mesh: box([0.06, y * 0.29, hip + 0.02], [0.15, 0.22, 0.02]), fill: "#e9e9e6" }))],
    seat: [...figure(true), ...[-1, 1].flatMap(y => reach(y, [-0.01, y * 0.215, sit + 0.44], [-0.03, y * 0.27, sit + 0.15], [0.255, y * 0.325, sit + 0.05])),
      { mesh: box([0.16, 0, sit - 0.12], [0.5, 0.46, 0.07]) }, { mesh: box([-0.17, 0, sit + 0.28], [0.07, 0.44, 0.84]) }, { mesh: box([0.1, 0, sit - 0.32], [0.1, 0.1, 0.34]) }, { mesh: box([0.1, 0, 0.02], [0.5, 0.5, 0.03]) }, ...[-1, 1].map(y => ({ mesh: box([0.06, y * 0.34, sit], [0.26, 0.2, 0.025]), fill: "#e9e9e6" }))],
    table: [{ mesh: box([0.3, 0, -0.012], [1.2, 0.44, 0.024]) }], ball: [{ mesh: limb([0, 0, 0], [0, 0, 0.0005], 0.03), fill: "#ffc4ab", line: TRIGGER }],
  };
}
const shift = (x, y, z, turn = 0) => { const m = turnZ(turn); m[12] = x; m[13] = y; m[14] = z; return m; };
const seen = (arm, angles, m, far) => { const a = arm(angles, j => j === "shoulder_pan" ? null : lit(j === "gripper" ? TRIGGER : j === "wrist_roll" ? RUMBLE : RECOIL), far); return { parts: moved(a.parts, m), tip: point(m, a.tip), finger: point(m, a.finger), muzzle: point(m, a.muzzle) }; };
export function concept(g, arm, name, t, drift = 0.16) {  // drift: how far the camera wanders
  solids || make(); const [w, h] = size(g), r = unitOf(g); g.clearRect(0, 0, w, h);
  const sway = Math.sin(t * 0.5) * drift, view = (at, az, el, tall, wide) => camera({ eye: around(at, 4, az + sway, el), at, up: [0, 0, 1], fov: true, tall, wide }, aspect(g)), beat = t % 2.4;
  if (name === "suit" || name === "seat") {
    const sit = name === "seat", z = sit ? 0.545 : 0.98, kick = (off) => kicked({ ...HOLD, gripper: beat > off && beat < off + 0.4 ? 4 : 40 }, { nose: 12, back: 8 }, Math.max(0, beat - off) * 0.7);
    const cam = sit ? view([0.12, 0, 0.66], -0.72, 0.2, 1.42, 1.2) : view([0.05, 0, 1.12], -0.86, 0.12, 1.5, 1.2);
    const base = sit ? 0.1 : 0.06, R = seen(arm, kick(0.3), shift(base, -0.34, z)), L = seen(arm, kick(1.5), shift(base, 0.34, z));
    g.strokeStyle = "rgba(27,29,34,.25)"; g.lineWidth = r; for (const q of [0.35, 0.6, 0.85]) { g.beginPath(); for (let n = 0; n <= 80; n++) { const p = project(cam, [0.08 + Math.cos(n / 80 * 6.283) * q, Math.sin(n / 80 * 6.283) * q, 0], w, h); n ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); }
    draw(g, cam, [...still(solids[name]), ...R.parts, ...L.parts], { width: 0.8 });
    for (const [a, off] of [[R, 0.3], [L, 1.5]]) { const q = beat - off; if (q > 0 && q < 0.6) strands(g, cam, a.muzzle, [a.muzzle[0] + 0.5, a.muzzle[1], a.muzzle[2]], { t: t * 3, color: RECOIL, from: Math.max(0, q / 0.6 * 1.6 - 0.6), to: 1 - (1 - q / 0.6) ** 3, fade: 1 - q / 0.6, spread: 0.06, out: 1, turns: 0.3 }); }
  }
  if (name === "bow") {  // one hand holds the bow, the other draws the string
    const d = ease(span(beat, 0.1, 1.5)) * (1 - ease(span(beat, 1.62, 1.72))), cam = view([0.36, 0, 0.2], -1.35, 0.16, 0.58, 1.02);
    const raised = { ...HOLD, shoulder_lift: -6, elbow_flex: 2, wrist_flex: 85 }, A = seen(arm, { ...raised, gripper: 30 }, shift(0, 0, 0)), B = seen(arm, { ...raised, shoulder_lift: lerp(2, -42, d), elbow_flex: lerp(-6, 42, d), wrist_flex: lerp(85, 81, d), gripper: beat < 1.6 ? 4 : 40 }, shift(0.74, 0, 0, Math.PI));
    const grip = A.muzzle, pull = d > 0.02 ? B.finger : null, X = grip[0] - 0.005, tips = [0.19, -0.13].map(z => [X - 0.055 - d * 0.02 + 0.09, 0, grip[2] + z]);
    draw(g, cam, [...still(solids.table), ...A.parts, ...B.parts]);
    g.strokeStyle = INK; g.lineWidth = 3 * r; g.beginPath(); for (let n = 0; n <= 40; n++) { const q = n / 40, z = lerp(tips[1][2], tips[0][2], q), p = project(cam, [X - 0.02 + Math.abs(q * 2 - 1) ** 2 * (0.055 + d * 0.03), 0, z], w, h); n ? g.lineTo(...p) : g.moveTo(...p); } g.stroke();
    for (const e of tips.map(p => [X + 0.035 + d * 0.03, 0, p[2]])) strands(g, cam, pull || [X + 0.05, 0, grip[2]], e, { tight: 0.5 + d * 0.5, t, color: TRIGGER, spread: 0.02, count: 12 });
  }
  if (name === "touch") {  // what the far gripper holds, the near trigger feels
    const k = ease(span(beat, 0.2, 1)) * (1 - ease(span(beat, 1.7, 2.3))), a = { ...HOLD, gripper: lerp(40, 10, k) }, cam = view([0.3, 0, 0.2], -1.3, 0.18, 0.6, 1.16);
    const A = seen(arm, a, shift(0.2, 0, 0, Math.PI)), B = seen(arm, { ...HOLD, shoulder_lift: -22, elbow_flex: 14, wrist_flex: 4, gripper: lerp(42, 15, k) }, shift(0.4, 0, 0), true), from = [B.tip[0] - 0.01, B.tip[1], B.tip[2]];
    const mid = [0.3, 0, 0.5], arc = q => [0, 1, 2].map(i => (1 - q) ** 2 * B.tip[i] + 2 * q * (1 - q) * mid[i] + q * q * A.finger[i]);
    g.lineWidth = 1.2 * r; for (let i = 0; i < 16; i++) { g.strokeStyle = alpha(TRIGGER, 0.18 + 0.5 * k); g.beginPath(); for (let n = 0; n <= 60; n++) { const q = n / 60, p = arc(q), s = Math.sin(q * Math.PI) * 0.03 * (1.3 - k), u = i / 16 * 6.283 + q * 8 - t * 2, v = project(cam, [p[0], p[1] + Math.cos(u) * s, p[2] + Math.sin(u) * s], w, h); n ? g.lineTo(...v) : g.moveTo(...v); } g.stroke(); }
    const ball = shift(from[0] + 0.0, from[1], from[2]); draw(g, cam, [...still(solids.table), ...A.parts, ...B.parts, ...moved(solids.ball, ball)]);
    for (let n = 0; n < 5; n++) { const p = project(cam, arc((t * 0.6 + n / 5) % 1), w, h); hexagon(g, ...p, 6 * r, t); g.fillStyle = alpha(TRIGGER, k); g.fill(); }
  }
}
