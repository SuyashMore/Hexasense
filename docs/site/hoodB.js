// Three small loops for the "Under the hood" cards: aim, rumble and the motor loop. Each is a plain function of time.
import { mul, turnZ, place, point, camera, project, draw } from "./wire.js";
import { INK, SOFT, TRIGGER, RUMBLE, RECOIL, HOLD, lit, strands, shatter, kicked } from "./scenes.js";

export const lengthsB = { aim: 4, rumble: 5, loop: 4 };
export const stillsB = { aim: 1, rumble: 3.02, loop: 1.42 };

// ---- small helpers ----
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, span = (t, a, b) => clamp((t - a) / (b - a)), wrap = (t, n) => ((t % n) + n) % n;
const alpha = (c, a) => `rgba(${[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join()},${clamp(a).toFixed(3)})`;
/** Clears the picture and returns its size, and r: one device pixel on the 720 by 360 card. */
function begin(g) { const w = g.canvas.width, h = g.canvas.height; g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = "round"; return [w, h, Math.min(w / 720, h / 360)]; }
function hexagon(g, x, y, r, turn = 0) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = turn + i * Math.PI / 3 + Math.PI / 6; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); }
function line(g, a, b, color, width, dash) { g.setLineDash(dash || []); g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]); }
/** A camera whose middle sits at x, y (0 to 1 across the picture, y down), at `scale` pixels for each unit of the scene. */
function view(g, { eye, at, up = [0, 0, 1] }, x, y, scale) {
  const w = g.canvas.width, h = g.canvas.height, cam = camera({ eye, at, up, tall: h / scale, wide: 0 }, w / h), move = turnZ(0); move[12] = x * 2 - 1; move[13] = 1 - y * 2;
  return { ...cam, m: mul(move, cam.m) };
}

// ---- 4: aim that ignores the kick ----
const SHOTS = [0.7, 2.7], KICK = { nose: 12, back: 8 }, SLOW = 0.62;
export function aim(g, { arm }, t) {
  const [w, h, r] = begin(g); t = wrap(t, lengthsB.aim);
  const cam = view(g, { eye: [0.15, -1.5, 0.15], at: [0.15, 0, 0.15] }, 0.33, 0.5, 1060 * r), last = SHOTS.filter(s => s <= t).pop() ?? SHOTS[1] - lengthsB.aim, q = t - last;
  const next = Math.min(...SHOTS.map(s => wrap(s - t, lengthsB.aim))), pose = kicked(HOLD, KICK, q * SLOW, undefined, 1.9);
  pose.gripper = lerp(40, 4, Math.max(ease(1 - next / 0.3), 1 - ease((q - 0.12) / 0.4)));
  const rest = arm(HOLD), up = Math.asin(arm(pose).aim[2]), push = clamp(up / 0.2), now = arm(pose, j => j === "gripper" ? lit(TRIGGER) : j.startsWith("shoulder_l") || j.startsWith("elbow") || j === "wrist_flex" ? lit(RECOIL, push) : null);
  const px = p => project(cam, p, w, h), from = px(rest.muzzle), goal = [w - 92 * r, from[1]], flash = q < 0.9 ? 1 - ease((q - 0.16) / 0.7) : 0, hit = q > 0.16 ? flash : 0;

  // where the arm really points: it jumps, and its hexagon with it
  const m = px(now.muzzle), dir = [Math.cos(up), -Math.sin(up)], far = (goal[0] - m[0]) / dir[0], raw = [goal[0], m[1] + dir[1] * far], show = clamp(up / 0.05);
  if (show > 0) { line(g, m, raw, alpha(RECOIL, 0.75 * show), 2.2 * r, [9 * r, 9 * r]); g.setLineDash([7 * r, 6 * r]); g.strokeStyle = alpha(RECOIL, 0.8 * show); g.lineWidth = 2.2 * r; hexagon(g, ...raw, 26 * r); g.stroke(); g.setLineDash([]); }
  // where the gun points: it does not
  line(g, [from[0] + 16 * r, from[1]], [goal[0] - 46 * r, goal[1]], INK, 2.6 * r);
  if (q < 0.18) { const x = lerp(from[0] + 16 * r, goal[0], q / 0.18); line(g, [Math.max(from[0], x - 70 * r), goal[1]], [x, goal[1]], TRIGGER, 5 * r); }
  // the target, and the crosshair on it
  hexagon(g, ...goal, 15 * r + 5 * r * hit); g.fillStyle = TRIGGER; g.fill();
  if (hit > 0) { hexagon(g, ...goal, (46 + 34 * (1 - hit)) * r); g.strokeStyle = alpha(TRIGGER, hit * 0.8); g.lineWidth = 2 * r; g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 3 * r; hexagon(g, ...goal, 42 * r); g.stroke();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); line(g, [goal[0] + c * 28 * r, goal[1] + s * 28 * r], [goal[0] + c * 54 * r, goal[1] + s * 54 * r], INK, 3 * r); }

  if (push > 0) draw(g, cam, rest.parts.map(p => ({ ...p, fill: "#ffffff", line: undefined })), { ink: 0.16 * push });
  draw(g, cam, now.parts);
}

// ---- 5: rumble from the wrist ----
/** Heat of the beam, 0 to 1, and how many swings so far: 20 whole ones in a loop, so it closes. */
const SWINGS = (() => { const n = 500, heat = i => { const s = i / n * lengthsB.rumble; return ease(span(s, 0.5, 2.9)) * (1 - ease(span(s, 3.3, 4.6))); }, sum = [0]; for (let i = 0; i < n; i++) sum.push(sum[i] + 1.5 + 6.5 * heat(i + 0.5) ** 1.3); const k = 20 / sum[n]; return { n, heat, sum: sum.map(v => v * k) }; })();
const hot = t => SWINGS.heat(wrap(t, lengthsB.rumble) / lengthsB.rumble * SWINGS.n), TURN = 15, NEAR = 9;  // drawn larger than the real 4 degrees; NEAR: the first parts are the base and upper arm, out of this picture
function swing(t) { const s = wrap(t, lengthsB.rumble) / lengthsB.rumble * SWINGS.n, i = Math.min(SWINGS.n - 1, Math.floor(s)); return Math.sin(TAU * lerp(SWINGS.sum[i], SWINGS.sum[i + 1], s - i)) * (0.3 + 0.7 * hot(t)); }
export function rumble(g, { arm }, t) {
  const [w, h, r] = begin(g), heat = hot(t), turn = swing(t), shaken = a => ({ ...HOLD, gripper: 12, wrist_roll: a }), rest = arm(shaken(0)), c = rest.servos.wrist_roll;
  const el = 0.42, az = -1.05, at = [c[0], c[1], c[2] - 0.035], cam = view(g, { eye: [at[0] + Math.cos(el) * Math.cos(az), at[1] + Math.cos(el) * Math.sin(az), at[2] + Math.sin(el)], at }, 0.25, 0.5, 1750 * r), px = p => project(cam, p, w, h);
  const y = h * 0.47, x0 = w * 0.46, x1 = w - 34 * r;

  // the shake, leaving the wrist: newest at the left
  const paint = g.createLinearGradient(x0, 0, x1, 0); paint.addColorStop(0, alpha(RUMBLE, 0)); paint.addColorStop(0.08, RUMBLE); paint.addColorStop(0.75, alpha(RUMBLE, 0.8)); paint.addColorStop(1, alpha(RUMBLE, 0));
  line(g, [x0, y], [x1, y], "rgba(27,29,34,.13)", 1.6 * r);
  g.strokeStyle = paint; g.lineWidth = 3.4 * r; g.beginPath(); for (let i = 0; i <= 260; i++) { const k = i / 260; g[i ? "lineTo" : "moveTo"](lerp(x0, x1, k), y - swing(t - k * 1.5) * 74 * r * Math.min(1, k * 8)); } g.stroke();
  // how hot it is
  for (let i = 0; i < 8; i++) { const k = clamp(heat * 8 - i), x = lerp(x0 + 30 * r, x1 - 24 * r, i / 7); hexagon(g, x, h - 54 * r, 13 * r); g.fillStyle = alpha(RUMBLE, k * (0.35 + 0.65 * i / 7)); g.fill(); g.strokeStyle = k > 0.5 ? RUMBLE : "#b9bcc1"; g.lineWidth = 2 * r; g.stroke(); }

  // rings about the wrist's own axis
  const ring = (radius, z, color, width, wave) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); for (let n = 0; n <= 72; n++) { const a = n / 72 * TAU, q = radius + wave * Math.sin(a * 12); g[n ? "lineTo" : "moveTo"](...px([c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q, z])); } g.stroke(); };
  for (let i = 0; i < 4; i++) { const k = wrap(t * 1.2 + i / 4, 1); ring(0.035 + k * 0.05, c[2] - 0.02, alpha(RUMBLE, (0.15 + 0.85 * heat) * Math.sin(Math.PI * k) ** 0.7), 2.4 * r, 0.0016 * heat); }
  for (const s of [-1, 1]) draw(g, cam, arm(shaken(s * TURN * (0.3 + 0.7 * heat))).parts.slice(NEAR).map(p => ({ ...p, fill: "#ffffff", line: RUMBLE })), { ink: 0.1 + 0.16 * heat, outline: RUMBLE });
  draw(g, cam, arm(shaken(turn * TURN), j => j === "wrist_roll" ? lit(RUMBLE, 0.5 + 0.5 * heat) : null).parts.slice(NEAR));
}

// ---- 6: a motor loop of its own ----
const TICKS = 48, TURNS = 8, FRAMES = 40, BREAKS = [1, 2.75], CROSS = 0.34;
export function loop(g, { arm, guns }, t) {
  const [w, h, r] = begin(g), all = lengthsB.loop; t = wrap(t, all);
  const since = (s, late = 0) => Math.min(...BREAKS.map(b => wrap(s - b - late, all))), q = since(t), next = Math.min(...BREAKS.map(b => wrap(b - t, all)));
  const c = [Math.max(160 * r, w * 0.235), h / 2], R = 126 * r, broke = Math.exp(-q / 0.22);

  // the motor side: a ring of ticks, one lit after another, always at the same pace
  const head = t / all * TURNS * TICKS;
  for (let i = 0; i < TICKS; i++) {
    const a = i / TICKS * TAU, behind = wrap(head - i, TICKS), k = Math.max(0, 1 - behind / 20) ** 1.5;
    hexagon(g, c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, (4.6 + 3.6 * k) * r, a); g.fillStyle = k ? alpha(INK, k) : "rgba(0,0,0,0)"; g.fill(); g.strokeStyle = alpha(k > 0.3 ? INK : SOFT, 0.75 + k); g.lineWidth = 1.6 * r; g.stroke();
  }
  // the trigger it drives
  const pose = { ...HOLD, gripper: lerp(40, 2, next < 0.62 ? ease(1 - next / 0.62) : 1 - ease((q - 0.1) / 0.3)) }, held = arm(pose, j => j === "gripper" ? lit(TRIGGER) : null), mid = held.servos.gripper;
  const near = view(g, { eye: [mid[0] + 0.25, -1.2, mid[2] + 0.25], at: [mid[0], 0, mid[2] - 0.03] }, c[0] / w, 0.5, 1180 * r);
  g.save(); g.beginPath(); g.arc(...c, R - 14 * r, 0, TAU); g.clip(); draw(g, near, held.parts); g.restore();

  // the game side: a screen that redraws now and then, showing what it was told
  const wide = 268 * r, tall = 186 * r, s = [w - wide - 34 * r, c[1] - tall / 2 - 12 * r], frame = Math.floor(t / all * FRAMES), ft = frame / FRAMES * all, told = since(ft, CROSS), flash = Math.exp(-since(t, CROSS) / 0.16) * (since(t, CROSS) < 1 ? 1 : 0);
  g.beginPath(); g.roundRect(...s, wide, tall, 14 * r); g.fillStyle = "#ffffff"; g.fill(); g.fillStyle = alpha(TRIGGER, flash * 0.35); g.fill(); g.strokeStyle = INK; g.lineWidth = 3 * r; g.stroke();
  const kick = told < 1 ? (told < 0.04 ? 1 : Math.exp(-told / 0.16)) : 0, body = place([0, kick * 0.1, kick * 0.2], [Math.cos(kick * 0.14), Math.sin(kick * 0.14), 0, 0]), gun = guns.pistol, screen = view(g, { eye: [7, 1.6, -2.6], at: [0, 0, -0.35], up: [0, 1, 0] }, (s[0] + wide * 0.47) / w, (s[1] + tall * 0.53) / h, 74 * r);
  g.save(); g.beginPath(); g.roundRect(...s, wide, tall, 14 * r); g.clip();
  const muzzle = point(body, gun.muzzle); if (told < 0.45) { const k = told / 0.45; strands(g, screen, muzzle, [muzzle[0], muzzle[1], muzzle[2] - 1.6], { t: ft, color: RECOIL, from: Math.max(0, k * 1.6 - 0.6), to: 1 - (1 - k) ** 3, fade: 1 - k, spread: 0.25, out: 1, turns: 0.3 }); }
  draw(g, screen, gun.at(told < 0.3 ? 1 : 0, kick, body, { fill: "#ff8a5c", line: TRIGGER })); g.restore();
  // its frames, far fewer
  for (let i = 0; i < 10; i++) { const on = frame % 10 === i, x = s[0] + (i + 0.5) * wide / 10; g.beginPath(); g.roundRect(x - 9 * r, s[1] + tall + 18 * r, 18 * r, 13 * r, 3 * r); g.fillStyle = on ? INK : "rgba(0,0,0,0)"; g.fill(); g.strokeStyle = on ? INK : SOFT; g.lineWidth = 1.6 * r; g.stroke(); }

  // the word "shot", crossing over
  const a = [c[0] + R + 14 * r, c[1]], b = [s[0] - 10 * r, c[1]]; line(g, a, b, alpha(SOFT, 0.7), 2 * r, [2 * r, 8 * r]);
  if (broke > 0.02) { hexagon(g, ...c, R + (31 + 10 * (1 - broke)) * r, Math.PI / 6); g.strokeStyle = alpha(TRIGGER, broke); g.lineWidth = 3 * r; g.stroke(); }
  if (q < CROSS) { const k = ease(q / CROSS); for (let i = 5; i >= 0; i--) { const z = clamp(k - i * 0.07); hexagon(g, lerp(a[0], b[0], z), a[1], (13 - i * 1.6) * r, 0); g.fillStyle = alpha(TRIGGER, i ? 0.35 - i * 0.05 : 1); g.fill(); } }
}

export const hoodB = { aim, rumble, loop };
