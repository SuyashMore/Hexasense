// The start position: where the arm should be before a round, drawn against where it is, and when it has left it.
import { arm, AIM_X, AIM_Y, save, load } from "./arm.js";

const IDEAL = { shoulder_pan: 4, shoulder_lift: -8, elbow_flex: 46, wrist_flex: 43, wrist_roll: -5 };
const ROWS = {  // near: how close counts as in position. more / less: what to do when the reading is too low / too high
  shoulder_pan:  { name: "Base", near: 15, more: "turn right", less: "turn left" },
  shoulder_lift: { name: "Upper arm", near: 14, more: "lean forward", less: "lean back" },
  elbow_flex:    { name: "Forearm", near: 14, more: "lower it", less: "raise it" },
  wrist_flex:    { name: "Gun angle", near: 16, more: "nose down", less: "nose up" },
  wrist_roll:    { name: "Gun twist", near: 20, more: "twist it level", less: "twist it level" },
};
// A kick needs room before the end stops, so a position of your own has to stay inside these.
const ROOM = { shoulder_pan: [-60, 60], shoulder_lift: [-90, 40], elbow_flex: [-70, 86], wrist_flex: [-80, 80], wrist_roll: [-60, 60] };
const HOLD = 0.5, LEFT = 0.8;  // seconds in position before it counts, and out of it before the round stops
let ideal = { ...IDEAL }, since = null, out = null;
try { const own = JSON.parse(load("posture", "null")); if (own && Object.keys(IDEAL).every(k => own[k] >= ROOM[k][0] && own[k] <= ROOM[k][1])) ideal = own; } catch { /* unreadable: the standard one */ }

const errors = () => Object.fromEntries(Object.keys(ROWS).map(k => [k, arm.pose[k] - ideal[k]]));
const pitch = p => p.shoulder_lift + p.elbow_flex + p.wrist_flex;
/** In the start position, and still there after a moment. Always true without an arm. */
export function ready(now) {
  if (!arm.ok) { since = null; return true; }
  if (Object.entries(errors()).some(([k, e]) => Math.abs(e) > ROWS[k].near)) { since = null; return false; }
  since ??= now; return now - since > HOLD;
}
/** How far out of the playing range the arm is: 0 in range, rising to 1 when the round should stop. Aiming is allowed for. */
export function leaving(now) {
  if (!arm.ok) { out = null; return 0; }
  const e = errors(), gain = Math.max(0.5, arm.gain);
  const bad = Math.abs(e.shoulder_pan) > AIM_X / gain * 1.3 + 15 || Math.abs(pitch(arm.pose) - pitch(ideal)) > AIM_Y / gain * 1.3 + 16
    || Math.abs(e.shoulder_lift) > 45 || Math.abs(e.elbow_flex) > 45 || Math.abs(e.wrist_flex) > 55 || Math.abs(e.wrist_roll) > 50;
  if (!bad) { out = null; return 0; }
  out ??= now; return Math.min(1, (now - out) / LEFT + 0.01);
}
/** Makes the present pose the start position. Returns why not, or "". */
export function usePresent() {
  if (!arm.ok) return "No arm connected.";
  const tight = Object.keys(ROOM).find(k => arm.pose[k] < ROOM[k][0] || arm.pose[k] > ROOM[k][1]);
  if (tight) return `${ROWS[tight].name} is too near its end stop to kick from there.`;
  ideal = Object.fromEntries(Object.keys(IDEAL).map(k => [k, Math.round(arm.pose[k])])); save("posture", JSON.stringify(ideal)); return "";
}
export function useStandard() { ideal = { ...IDEAL }; save("posture", "null"); }

// ---- the drawing: the arm from the side, and its base from above ----
const LINKS = [[0.028, 0.1126], [0.1349, 0.0052], [0.09, 0]];  // the same links as recoil.py
function side(p) {
  let x = 0.0692, z = 0.1166, turned = 0; const pts = [[x, 0], [x, z]];
  ["shoulder_lift", "elbow_flex", "wrist_flex"].forEach((j, i) => { turned += p[j] * Math.PI / 180; const c = Math.cos(turned), s = Math.sin(turned), [a, b] = LINKS[i]; x += c * a + s * b; z += -s * a + c * b; pts.push([x, z]); });
  return pts.map(([a, b]) => `${(a * 640 + 50).toFixed(1)},${(176 - b * 640).toFixed(1)}`);
}
const bone = (p, color, width, extra = "") => { const pts = side(p); return `<polyline points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`; };
function limbs(p, e) {  // each link in its own joint's colour
  const pts = side(p), good = "#46e6a0", bad = "#ffb03d", joints = [null, "shoulder_lift", "elbow_flex", "wrist_flex"];
  return pts.slice(1).map((b, i) => { const j = joints[i], c = !j ? "#8b97ab" : Math.abs(e[j]) <= ROWS[j].near ? good : bad; const [x1, y1] = pts[i].split(","), [x2, y2] = b.split(","); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`; }).join("")
    + pts.slice(1).map(q => { const [x, y] = q.split(","); return `<circle cx="${x}" cy="${y}" r="4" fill="#0a0f1a"/>`; }).join("");
}
function hand(deg, color, width) { const a = deg * Math.PI / 180; return `<line x1="254" y1="50" x2="${254 + Math.sin(a) * 30}" y2="${50 - Math.cos(a) * 30}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`; }
export function draw(el, steady) {
  const p = arm.pose, e = errors(), c = Math.abs(e.shoulder_pan) <= ROWS.shoulder_pan.near ? "#46e6a0" : "#ffb03d";
  if (!el.firstChild) el.innerHTML = `<h2></h2><svg viewBox="0 0 300 190" role="img" aria-label="Your arm against the start position"></svg><ul></ul><p></p>`;
  el.querySelector("h2").textContent = steady ? "In position" : "Match the outline";
  el.classList.toggle("good", steady);
  el.querySelector("svg").innerHTML = `<line x1="14" y1="178" x2="286" y2="178" stroke="#ffffff40" stroke-width="2"/>${bone(ideal, "#27d8ff", 20, 'opacity=".3"')}${limbs(p, e)}
    <circle cx="254" cy="50" r="34" fill="none" stroke="#ffffff30"/>${hand(ideal.shoulder_pan, "#27d8ff55", 14)}${hand(p.shoulder_pan, c, 5)}<text x="254" y="100" text-anchor="middle" fill="#e9f2ff" opacity=".7" font-size="11">from above</text>`;
  const text = Object.entries(ROWS).map(([k, r]) => { const d = e[k], ok = Math.abs(d) <= r.near; return [r.name, ok ? "good" : `${d < 0 ? r.more : r.less} ${Math.round(Math.abs(d))}°`, ok]; });
  const ul = el.querySelector("ul"); if (ul.children.length !== text.length) ul.innerHTML = text.map(() => "<li><span></span><b></b></li>").join("");
  text.forEach(([n, t, ok], i) => { const li = ul.children[i]; li.classList.toggle("ok", ok); li.firstChild.textContent = n; li.lastChild.textContent = t; });
}
