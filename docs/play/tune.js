// The tuning panel: how hard each gun kicks, and the trigger. Pull the real trigger while it is open to feel the change.
import { arm, tune, tuneDefaults, saveTune, kick, note } from "./arm.js";

const GUNS = { pistol: "Kestrel, sidearm", rapid: "Hornet, automatic", spread: "Mauler, shotgun", rockets: "Anvil, rockets" };
const TRIGGER = { resist: "Resistance", recoil: "Recoil and ticks", rumble: "Wrist rumble" };
const el = (tag, text = "", cls = "") => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const panel = el("div", "", "off"); panel.id = "tune"; document.body.append(panel);
let burst = null, sound = {}, done = () => {};

function shot() { kick(arm.tuning); sound[arm.tuning]?.(); }
/** One test shot, or automatic fire until `cease` (or `rounds` bullets). */
export function testFire(rounds = 24) {
  cease(); shot();
  if (arm.tuning === "rapid") burst = setInterval(() => { if (--rounds > 0) shot(); else cease(); }, 1000 / 6);
}
export function cease() { clearInterval(burst); burst = null; }

function row(label, get, set, gun) {
  const r = el("label", "", "row"), name = el("span", label), value = el("output"), input = document.createElement("input");
  Object.assign(input, { type: "range", min: 0, max: 150, step: 5, value: Math.round(get() * 100) });
  const show = () => { value.textContent = input.value === "0" ? "off" : `${input.value}%`; };
  input.oninput = () => { set(input.value / 100); show(); if (gun) pick(gun); };
  input.onchange = () => { saveTune(); note("tune", { tune }); };
  if (gun) { r.dataset.gun = gun; r.onpointerdown = () => pick(gun); }
  show(); r.append(name, value, input); return r;
}
function pick(gun) {
  if (arm.tuning !== gun) cease();
  arm.tuning = gun;
  for (const r of panel.querySelectorAll("[data-gun]")) r.classList.toggle("on", r.dataset.gun === gun);
  panel.querySelector(".hint").textContent = `Hold the arm and pull the trigger to feel the ${GUNS[gun].split(",")[0]}${gun === "rapid" || gun === "rockets" ? " (all the way in)" : ""}.`;
}
function build(gun) {
  panel.innerHTML = "";
  panel.append(el("h2", "Arm recoil"));
  for (const g in GUNS) panel.append(row(GUNS[g], () => tune.arm[g], v => { tune.arm[g] = v; }, g));
  panel.append(el("h2", "Trigger and wrist"));
  for (const k in TRIGGER) panel.append(row(TRIGGER[k], () => tune[k], v => { tune[k] = v; }));
  const foot = el("div", "", "foot"), add = (text, fn) => { const b = el("button", text); b.onclick = () => { b.blur(); fn(); }; foot.append(b); };
  add("Fire", () => testFire(8)); add("Reset", () => { Object.assign(tune, tuneDefaults()); saveTune(); build(arm.tuning); }); add("Done", close);
  panel.append(el("p", "", "hint"), foot); pick(gun);
}
export function open(gun, sfx, onClose) { sound = sfx; done = onClose; panel.classList.remove("off"); build(GUNS[gun] ? gun : "pistol"); }
export function close() { if (!arm.tuning) return; cease(); arm.tuning = null; panel.classList.add("off"); done(); }
for (const type of ["mousedown", "mouseup"]) panel.addEventListener(type, e => e.stopPropagation());  // a click here is not a shot
