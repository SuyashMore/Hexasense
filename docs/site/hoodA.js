// "Under the hood", cards 1 to 3: small loops, each a pure function of time.
import { camera, project, draw, recoil } from "./wire.js";
import { INK, SOFT, TRIGGER, RECOIL, HOLD, lit, shatter } from "./scenes.js";

export const lengthsA = { trigger: 4, bullet: 4.8, recoil: 6 };
export const stillsA = { trigger: 2.3, bullet: 2.3, recoil: 1.62 };

const LIFT = ["shoulder_lift", "elbow_flex", "wrist_flex"], TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, span = (t, a, b) => clamp((t - a) / (b - a));
const loop = (t, long) => ((t % long) + long) % long, noise = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const alpha = (c, a) => `rgba(${[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join()},${clamp(a)})`;
/** Clears the picture. px: one unit of a 720 x 360 picture, whatever its real size. */
function begin(g) { const w = g.canvas.width, h = g.canvas.height; g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = "round"; g.setLineDash([]); g.globalAlpha = 1; return { w, h, px: Math.min(w / 720, h / 360) }; }
function line(g, points, color, width, dash = []) { g.beginPath(); points.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.setLineDash([]); }
function hexagon(g, x, y, r, { fill, stroke, width = 2, turn = 0 } = {}) {
  g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6 + turn; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}
/** A view from angle az, height el: `at` sits at the fraction fx of the width, and `tall` metres fit the height. */
function look(w, h, at, tall, fx, az, el) {
  const a = w / h, off = (0.5 - fx) * tall * a, c = [at[0] - Math.sin(az) * off, at[1] + Math.cos(az) * off, at[2]];
  return camera({ eye: [c[0] + 1.5 * Math.cos(el) * Math.cos(az), c[1] + 1.5 * Math.cos(el) * Math.sin(az), c[2] + 1.5 * Math.sin(el)], at: c, up: [0, 0, 1], tall, wide: 0 }, a);
}

/** Colours the trigger itself, the last part of the arm. */
const tint = (pose, k) => Object.assign(pose.parts.at(-1), lit(TRIGGER, k));

// ---- 1: the trigger's force, as cords that tighten and a curve that is traced ----
const SHOT = 2.5;
const squeeze = (t, at) => t < SHOT ? at * (0.52 * ease(span(t, 0.3, 1.15)) + 0.48 * span(t, 0.95, SHOT) ** 1.25) : t < 3.1 ? at + 3.2 * (1 - (1 - span(t, SHOT, SHOT + 0.12)) ** 3) : (at + 3.2) * (1 - ease(span(t, 3.1, 3.45)));
function trigger(g, { arm, curves }, t) {
  t = loop(t, lengthsA.trigger); const { w, h, px } = begin(g), { at, force } = curves.pistol, x = squeeze(t, at), shot = t >= SHOT, top = at + 3.6;
  const F = v => force[clamp(Math.round(v * 10), 0, force.length - 1)], now = shot ? 70 : F(Math.min(x, at)), hard = (now - 70) / 180;
  const x0 = w * 0.56, x1 = w * 0.955, X = v => lerp(x0, x1, v / top), Y = f => h * (0.84 - (f - 70) / 180 * 0.64);
  const cam = look(w, h, [0.222, 0, 0.07], 0.182, Math.max(0.275, 0.55 * h / w), -1.1, 0.2), on = ease(span(t, 0.3, 0.8)) * (shot ? 1 - span(t, SHOT, SHOT + 0.5) : 1);
  const pose = arm({ ...HOLD, gripper: lerp(40, 3, clamp(x / (at + 3.2))) }, j => j === "gripper" ? lit(TRIGGER, Math.max(on, 0.25)) : null), tip = project(cam, pose.finger, w, h);
  const fall = shot ? 1 - (1 - span(t, SHOT, SHOT + 0.14)) ** 2 : 0, mark = [X(x), shot ? lerp(Y(250), Y(70), fall) : Y(now)];
  // the whole curve, faint, and the part felt so far
  const run = []; for (let v = 0; v < at; v += 0.1) run.push([X(v), Y(F(v))]); const felt = run.filter(p => p[0] <= mark[0]);
  const whole = [...run, [X(at), Y(250)], [X(at), Y(70)], [X(top), Y(70)]];
  line(g, whole, alpha(INK, 0.28), 2.4 * px);
  // cords from the finger to the mark: slack at first, one taut line at the wall, gone with the shot
  const gone = span(t, SHOT, SHOT + 0.16), pull = mark;
  if (on > 0 && gone < 1) for (let i = 0, n = 18; i < n; i++) {
    const k = (i + 0.5) / n * 2 - 1, loose = (1 - hard) ** 1.3, own = (k * 52 + 10 * Math.sin(t * 3 + i * 2.1)) * loose * px + k * 2.5 * px, sag = 26 * loose * px, pts = [];
    for (let s = 0; s <= 20; s++) { const q = lerp(gone, 1, s / 20), b = Math.sin(Math.PI * q); pts.push([lerp(tip[0], pull[0], q), lerp(tip[1], pull[1], q) + b * (own + sag) + Math.sin(q * 9 + t * 4 + i) * 4 * loose * b * px]); }
    line(g, pts, alpha(TRIGGER, on * (1 - gone) * lerp(0.28, 0.6, hard)), lerp(1.3, 1.7, hard) * px);
  }
  if (felt.length > 1 || shot) line(g, shot ? run : [...felt, mark], alpha(TRIGGER, shot ? 1 - span(t, SHOT + 0.1, 3.1) : 1), 5 * px);
  tint(pose, 0.55 + 0.45 * hard * on); draw(g, cam, pose.parts, { width: 1.1 });
  if (shot) shatter(g, cam, pose.finger, t - SHOT, TRIGGER, { count: 20, reach: 0.06 });
  if (shot && t < SHOT + 0.5) { const q = span(t, SHOT, SHOT + 0.5); hexagon(g, X(at), Y(250), lerp(14, 52, 1 - (1 - q) ** 3) * px, { stroke: alpha(TRIGGER, 1 - q), width: 3 * px }); }
  hexagon(g, ...mark, lerp(13, 18, hard) * px, { fill: TRIGGER, stroke: "#fbfcfa", width: 3.5 * px });
}

// ---- 2: a kick for every bullet, and the push that learns the grip ----
const BULLETS = 12, EVERY = lengthsA.bullet / BULLETS, GRIP = [0.68, 1.3];
const pushes = (() => { let p = 1, out; for (let round = 0; round < 4; round++) { out = []; for (let i = 0; i < BULLETS; i++) { const high = p * GRIP[i < 6 ? 0 : 1]; out.push({ push: p, high }); p += (1 - high) * (i < 6 ? 0.72 : 0.45); } } return out; })();
const bounce = q => q < 0 ? 0 : q < 0.09 ? ease(q / 0.09) : 1 - ease((q - 0.09) / 0.2);
const FIRST = 0.06, height = s => { const i = Math.floor((s - FIRST) / EVERY), b = pushes[loop(i, BULLETS)]; return b.high * bounce(s - FIRST - i * EVERY); };
function bullet(g, { arm }, t) {
  t = loop(t, lengthsA.bullet); const { w, h, px } = begin(g), high = height(t), x0 = w * 0.455, x1 = w * 0.985, seen = 3, X = s => x0 + (t - s) / seen * (x1 - x0), base = h * 0.6, Y = v => base - v * h * 0.29;
  const tight = ease(span(t, 4.72, 4.8)) + 1 - ease(span(t, 2.32, 2.46)), cam = look(w, h, [0.215, 0, 0.066], 0.19, Math.max(0.235, 0.47 * h / w), -1.1, 0.2);
  const q = loop(t - FIRST, EVERY), pose = arm({ ...HOLD, gripper: 4 + 17 * high }, j => j === "gripper" ? lit(TRIGGER, 0.35 + 0.65 * Math.exp(-q * 6)) : null);
  const fade = s => clamp((t - s) / 0.05) * clamp((seen - (t - s)) / 0.7);
  line(g, [[x0, Y(1)], [x1, Y(1)]], alpha(INK, 0.45), 2 * px, [3 * px, 9 * px]); line(g, [[x0, base], [x1, base]], alpha(INK, 0.16), 2 * px);
  const from = Math.ceil((t - seen - FIRST) / EVERY), to = Math.floor((t - FIRST) / EVERY);
  for (let i = from; i <= to; i++) {  // below: how hard each push was; above: how high the trigger jumped
    const b = pushes[loop(i, BULLETS)], s = FIRST + i * EVERY + 0.09, x = X(s), a = fade(s), y = base + b.push * h * 0.2; if (a <= 0) continue;
    line(g, [[x, base + 4 * px], [x, y]], alpha(SOFT, a * 0.8), 2.5 * px); hexagon(g, x, y, (4 + 9 * b.push) * px, { fill: alpha(INK, a), stroke: "#fbfcfa", width: 2 * px });
  }
  const pts = []; for (let k = 0; k <= 300; k++) { const s = t - k / 300 * seen; pts.push([X(s), Y(height(s))]); }
  const paint = g.createLinearGradient(x0, 0, x1, 0); paint.addColorStop(0, TRIGGER); paint.addColorStop(0.75, TRIGGER); paint.addColorStop(1, alpha(TRIGGER, 0)); line(g, pts, paint, 4.5 * px);
  for (let i = from; i <= to; i++) { const b = pushes[loop(i, BULLETS)], s = FIRST + i * EVERY + 0.09; if (Math.abs(b.high - 1) < 0.1) hexagon(g, X(s), Y(b.high), 8 * px * ease((t - s) / 0.15), { fill: alpha(TRIGGER, clamp((seen - (t - s)) / 0.7)), stroke: "#fbfcfa", width: 2 * px }); }
  // the hand, as three bands about the grip: close and firm, or wide and light. Each goes behind the handle and comes back in front.
  const c = project(cam, pose.servos.gripper, w, h), u = h / 360, bands = front => { for (let i = 0; i < 3; i++) {
    const x = c[0] + (-64 - i * 24) * u, y = c[1] + (60 + i * 21) * u, r = lerp(58, 37 + i * 3, tight) * u, band = [];
    for (let k = 0; k <= 3; k++) { const a = (front ? 0 : Math.PI) + k * Math.PI / 3, p = Math.cos(a) * r, d = Math.sin(a) * r * 0.36; band.push([x + p * 0.68 - d * 0.73, y + p * 0.73 + d * 0.68]); }
    line(g, band, alpha(INK, lerp(front ? 0.6 : 0.3, front ? 1 : 0.5, tight)), lerp(2, 5.5, tight) * u); } };
  bands(false); tint(pose, 0.75); draw(g, cam, pose.parts, { width: 1.1 }); bands(true);
  hexagon(g, x0, Y(high), 13 * px, { fill: TRIGGER, stroke: "#fbfcfa", width: 3.5 * px });
}

// ---- 3: one kick, split over three joints ----
const POSES = [{ shoulder_lift: -38, elbow_flex: 68, wrist_flex: 51 }, { shoulder_lift: 24, elbow_flex: -14, wrist_flex: 71 }], KICK = { nose: 12, back: 0.008, up: 0.004 }, LARGER = 1.8;
const TURNS = POSES.map(p => recoil(LIFT.map(j => p[j]), KICK.back, KICK.up, KICK.nose, 14));
const bent = (p, turn, k) => ({ ...HOLD, ...Object.fromEntries(LIFT.map((j, i) => [j, p[j] + turn[i] * k[i] * LARGER])) });
function recoilCard(g, { arm }, t) {
  t = loop(t, lengthsA.recoil); const { w, h, px } = begin(g), half = lengthsA.recoil / 2, n = t < half ? 0 : 1, q = t - n * half, turn = TURNS[n], HIT = 1.75;
  const move = ease(span(q, 2.5, 3)), base = Object.fromEntries(LIFT.map(j => [j, lerp(POSES[n][j], POSES[1 - n][j], move)])), k = [0.07, 0.035, 0].map(late => { const s = span(q, HIT + late, HIT + late + 0.13); return (1 - (1 - s) ** 3) * (1 - ease(span(q, 2.2, 2.5))); }), there = span(q, HIT + 0.12, HIT + 0.2);
  const cam = look(w, h, [0.158, 0, 0.113], Math.max(0.3, 0.56 * h / w), 0.5, -Math.PI / 2, 0), P = p => project(cam, p, w, h), show = ease(span(q, 0.25, 0.6)) * (1 - span(q, 2.2, 2.5));
  const now = arm(bent(base, turn, k), j => LIFT.includes(j) ? lit(RECOIL, 0.9) : null), ghost = arm(bent(POSES[n], turn, [1, 1, 1]));
  if (show > 0) { g.globalAlpha = show; draw(g, cam, ghost.parts.map(p => ({ ...p, line: RECOIL })), { ink: 0.7, outline: RECOIL }); g.globalAlpha = 1; }
  draw(g, cam, now.parts, { ink: 0.8 });
  const aim = (a, far) => P(a.muzzle.map((v, i) => v + a.aim[i] * far));
  if (show > 0) { const e = aim(ghost, 0.08); line(g, [P(ghost.muzzle), e], alpha(RECOIL, show), 3 * px, [8 * px, 8 * px]); hexagon(g, ...e, 11 * px, { fill: alpha(RECOIL, show * there), stroke: alpha(RECOIL, show), width: 3 * px });
    const k = span(q, HIT + 0.12, HIT + 0.6); if (k > 0) hexagon(g, ...e, lerp(11, 44, 1 - (1 - k) ** 3) * px, { stroke: alpha(RECOIL, 1 - k), width: 3 * px }); }
  { const e = aim(now, 0.08); line(g, [P(now.muzzle), e], INK, 3 * px); hexagon(g, ...e, 6 * px, { fill: INK }); }
  [2, 3, 4].forEach((j, i) => {
    const [x, y] = P(now.joints[j]), fill = ease(span(q, 0.7 + i * 0.25, 1.15 + i * 0.25)) * (1 - span(q, 2.2, 2.5)), sweep = turn[i] / 14 * Math.PI * 1.5 * fill, r = 32 * px;
    if (fill > 0) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = alpha(RECOIL, 0.16 * fill); g.lineWidth = 6 * px; g.stroke(); g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + sweep, sweep < 0); g.strokeStyle = RECOIL; g.stroke(); }
    hexagon(g, x, y, 14 * px, { fill: "#fff", stroke: RECOIL, width: 4.5 * px });
  });
}

export const hoodA = { trigger, bullet, recoil: recoilCard };
