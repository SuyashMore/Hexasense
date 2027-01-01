// The arm as a controller: where it points, the trigger, and how each gun should feel.
export const AIM_X = 25, AIM_Y = 20;  // degrees of arm movement from the centre pose to the edge of the screen
export const OPEN = 22, FULL = 4;  // trigger readings (0..100): at rest, and fully closed

// Forces are out of the motor's 1000. Resistance goes from low to high up to the break, then drops to after.
// wall: how much of the pull is free before it stiffens. recoil: how far a kick aims, push: for how long (s).
const FEEL = {
  pistol:  { low: 0, high: 170, after: 0, pull: 9, wall: 0.5, snap: 1, motion: 620, recoil: 9, push: 0.09 },           // free travel, a wall, a crisp break, one kick
  rapid:   { low: 6, high: 16, after: 4, full: FULL, pulse: 6, motion: 720 },                                          // light all the way in, then a tick for every bullet
  spread:  { low: 12, high: 40, after: 3, pull: 11, wall: 0.2, motion: 700, recoil: 14, push: 0.15, wrist: [2.4, 0.16] }, // long and heavy, a shove, then the pump
  rockets: { low: 14, high: 30, after: 12, full: FULL, motion: 750, recoil: 16, push: 0.22, wrist: [4, 0.45] },          // firm to the very end, the longest kick, and the wrist rumbles
  laser:   { low: 10, high: 14, after: 10, pull: 5 },                                                                  // no recoil: it stiffens as it heats
};
// The kick of the whole gun. nose: degrees it rises, back: mm it jumps back, lift_force of 1000, lift_push: s at most.
// The server works out which joints do that in the pose the arm is in (recoil.py). Every gun starts at the most the
// server allows (the top of the website's sliders), so the kick can be felt. Lower a gun's numbers to soften it.
const HARDEST = { nose: 14, back: 12, lift_force: 850, lift_push: 0.18 };
const JOLT = {
  pistol:  { ...HARDEST },
  rapid:   { ...HARDEST, lift_push: 0.12 },  // for every bullet: a longer push would skip every other one
  spread:  { ...HARDEST },
  rockets: { ...HARDEST },
  blast:   { ...HARDEST },  // the sidearm's charged shot
};
const PUMP = { recoil: 5, push: 0.05 };
const IDS = { pistol: 1, rapid: 2, spread: 3, rockets: 4, laser: 5, jammed: 6 };
const save = (k, v) => { try { localStorage[k] = v; } catch { /* private window */ } };
const load = (k, d) => { try { return localStorage[k] ?? d; } catch { return d; } };

/** What the tuning panel changes: shares of the numbers above, 1 as they are. The trigger's kick starts at the panel's
 * top (1.5); the server still clamps every number to its limits. */
export const tuneDefaults = () => ({ arm: { pistol: 1, rapid: 1, spread: 1, rockets: 1 }, resist: 1, recoil: 1.5, rumble: 1 });
export const tune = tuneDefaults();
try { const t = JSON.parse(load("tune", "{}")); for (const k of ["resist", "recoil", "rumble"]) if (t[k] >= 0) tune[k] = t[k]; for (const g in tune.arm) if (t.arm?.[g] >= 0) tune.arm[g] = t.arm[g]; } catch { /* unreadable: keep the defaults */ }
export const saveTune = () => save("tune", JSON.stringify(tune));

export const site = !!document.documentElement.dataset.site;  // played on the website: no game server, so no arm
export const arm = {
  tuning: null,  // the gun being tuned while the panel is open
  ok: false, error: "connecting", resting: null, motors: {}, pose: null, centre: null, target: { x: 0, y: 0 }, pulled: false, grip: OPEN,
  haptics: load("haptics", "1") !== "0", body: load("armKick", "1") !== "0", strength: +load("hapticStrength", 1), gain: +load("aimGain", 1),
  onPress() {}, onRelease() {}, gun: () => "pistol", heat: () => 0, burning: () => false, jammed: () => false,
};
let jolts = 0, jolt = {}, pulls = null, kicks = 0, kickShape = {}, shake = { size: 0, until: 0, secs: 1 };
const pitch = p => p.shoulder_lift + p.elbow_flex + p.wrist_flex;  // parallel joints: their sum is where the gripper points

export const needsFull = gun => !!FEEL[gun].full;
export function recentre() { if (arm.ok) arm.centre = { pan: arm.pose.shoulder_pan, pitch: pitch(arm.pose) }; arm.target.x = arm.target.y = 0; }
/** The arm itself kicks; the laser has no entry, so it never does. */
export function throwBack(name) { 
  const j = JOLT[name], x = (tune.arm[name === "blast" ? "pistol" : name] ?? 0) * arm.strength;
  if (!arm.body || !j || x < 0.05) return;
  jolt = { nose: j.nose * x, back: j.back * x, lift_force: j.lift_force * Math.min(1.2, 0.4 + 0.6 * x), lift_push: 0.025 + (j.lift_push - 0.025) * (0.5 + 0.5 * x) }; jolts++;
 }
/** The recoil of the gun in hand. */
export function kick(gun) {
  const f = FEEL[gun];
  throwBack(gun);
  if (!f.recoil) return;
  kickShape = { recoil: f.recoil, push: f.push }; kicks++;
  if (f.wrist) thump(...f.wrist);
}
export function pumpTick() { kickShape = PUMP; kicks++; }
/** A fading shake of the wrist, in degrees. */
export function thump(size, secs) { const now = performance.now() / 1000; if (size >= left(now)) shake = { size, until: now + secs, secs }; }
const left = now => shake.size * Math.max(0, (shake.until - now) / shake.secs);

function request() {
  if (!arm.haptics) { const f = FEEL[arm.gun()]; return { gun: IDS[arm.gun()], pull: f.pull || 9, full: f.full || 0, kick: kicks }; }  // still tells us about pulls
  const gun = arm.gun(), heat = arm.heat(), s = arm.strength, f = { ...FEEL[gun] };
  let wrist = left(performance.now() / 1000), hz = 9, id = IDS[gun];
  if (gun === "laser") {
    f.high += heat * 24; f.after += heat * 28;
    if (arm.jammed()) { f.low = f.high = f.after = 45; }
    else if (arm.burning()) { wrist = Math.max(wrist, 2.2 + heat * 1.8); hz = 7 + heat * 4; }
  }
  const stiff = s * tune.resist, back = s * tune.recoil;
  return { ...f, ...kickShape, ...jolt, jolt: jolts, gun: id, kick: kicks, wrist: wrist * tune.rumble < 0.5 ? 0 : wrist * tune.rumble * Math.min(1, s), hz,
    low: f.low * stiff, high: f.high * stiff, after: f.after * stiff, motion: (f.motion || 600) * Math.min(1.2, back), recoil: (kickShape.recoil || 0) * back,
    pulse: back < 0.05 ? 0 : f.pulse || 0, travel: 4.5 * back };
}
const post = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
async function sendFeel() {
  if (arm.ok) await post("/haptics", request());
  setTimeout(sendFeel, arm.ok ? 25 : 400);
}
/** Goes into the server's session log beside the trigger readings, to work out misfires afterwards. */
export const note = (type, extra = {}) => { if (arm.ok) post("/event", { type, gun: arm.gun(), grip: +arm.grip.toFixed(1), ...extra }); };

async function poll() {
  let d;
  try { const r = await fetch("/pose"); d = r.ok ? await r.json() : { ok: false, error: "no arm here" }; } catch { d = { ok: false, error: "game server stopped" }; }
  arm.ok = d.ok; arm.error = d.error; arm.resting = d.resting; arm.motors = d.motors || {}; arm.pose = d.pose;
  if (d.ok) {
    arm.grip = d.pose.gripper;
    if (arm.centre) {
      arm.target.x = (d.pose.shoulder_pan - arm.centre.pan) * arm.gain / AIM_X;
      arm.target.y = -(pitch(d.pose) - (d.shift || 0) - arm.centre.pitch) * arm.gain / AIM_Y;
    }
    // the motor side decides when a shot breaks; `pulls` counts them, so a quick one between two polls isn't lost
    if (pulls !== null && d.pulls !== pulls) { if (arm.pulled) arm.onRelease(); arm.pulled = true;
      if (d.gun === IDS[arm.gun()]) arm.onPress("trigger"); }  // a pull judged as the last gun's must not fire this one
    pulls = d.pulls;
    if (!d.pulled && arm.pulled) { arm.pulled = false; arm.onRelease(); }
  } else { pulls = null; if (arm.pulled) { arm.pulled = false; arm.onRelease(); } }
  setTimeout(poll, d.ok ? 10 : 1000);
}
export function settingsKey(k) {
  if (k === "h") { arm.haptics = !arm.haptics; save("haptics", arm.haptics ? "1" : "0"); }
  else if (k === "k") { arm.body = !arm.body; save("armKick", arm.body ? "1" : "0"); }
  else if (k === "-" || k === "=") { arm.strength = Math.min(1.2, Math.max(0.4, arm.strength + (k === "=" ? 0.1 : -0.1))); save("hapticStrength", arm.strength); }
  else if (k === "[" || k === "]") { arm.gain = Math.min(2, Math.max(0.5, arm.gain + (k === "]" ? 0.1 : -0.1))); save("aimGain", arm.gain); }
}
export { save, load };
if (!site) { poll(); sendFeel(); }
