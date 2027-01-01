// Arm Blaster: hold a rooftop landing pad against drones, in first person, aiming with a robot arm (or the mouse).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildWorld, makeDrone, makePickup, KINDS, POWERS } from "./world.js";
import { GUNS, rocketModel } from "./guns.js";
import { Effects } from "./fx.js";
import * as tuning from "./tune.js";
import * as posture from "./posture.js";
import { arm, recentre, kick, throwBack, pumpTick, thump, note, settingsKey, needsFull, save, load, site, OPEN, FULL } from "./arm.js";
import { wake, sfx } from "./sound.js";

const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (dt, k) => 1 - Math.exp(-dt * k);

// ---- tuning ----
const LEVELS = {  // speed and time multipliers, shield, and how strongly the crosshair leans to a target
  chill:  { speed: 0.7,  fuse: 1.5,  shield: 7, magnet: 0.55 },
  normal: { speed: 1,    fuse: 1.05, shield: 5, magnet: 0.38 },
  wild:   { speed: 1.35, fuse: 0.78, shield: 3, magnet: 0.18 },
};
const ARSENAL = {  // wait: seconds between shots. reach: degrees of forgiveness. pose: where it sits in view
  pistol:  { name: "KESTREL", what: "SIDEARM", color: "#8fe9ff", wait: 0.12, reach: 1.3, scale: 0.13, pose: [0.235, -0.235, -0.5], back: 0.055, climb: 0.2 },
  rapid:   { name: "HORNET", what: "AUTOMATIC RIFLE", color: "#ff9f3d", wait: 1 / 6, reach: 1.3, scale: 0.118, pose: [0.225, -0.25, -0.43], back: 0.035, climb: 0.05 },
  spread:  { name: "MAULER", what: "PUMP SHOTGUN", color: "#4df3ff", wait: 0.62, reach: 6, scale: 0.12, pose: [0.23, -0.25, -0.43], back: 0.1, climb: 0.26 },
  rockets: { name: "ANVIL", what: "ROCKET LAUNCHER", color: "#5dffa1", wait: 0.75, reach: 1.3, scale: 0.125, pose: [0.3, -0.31, -0.55], back: 0.14, climb: 0.2 },
  laser:   { name: "HELIX", what: "BEAM RIFLE", color: "#ff5d78", wait: 0.14, reach: 1, scale: 0.118, pose: [0.225, -0.24, -0.43], back: 0, climb: 0 },
};
const CHARGE = 0.9;  // seconds of holding the sidearm's trigger for a charged blast
const TOUCH = matchMedia("(pointer: coarse)").matches;
let level = LEVELS[load("blasterLevel")] ? load("blasterLevel") : "chill";

// ---- stage ----
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), powerPreference: "high-performance" });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.03, 900);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
camera.position.set(0, 1.75, 0); camera.rotation.order = "YXZ"; scene.add(camera);
const animateWorld = buildWorld(scene), fx = new Effects(scene);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.55, 0.92);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
let W = 1, H = 1, density = Math.min(devicePixelRatio || 1, 1.6);
function resize() {
  W = innerWidth; H = innerHeight;
  camera.aspect = W / H; camera.fov = W / H < 1 ? 72 : 60; camera.updateProjectionMatrix();
  renderer.setPixelRatio(density); renderer.setSize(W, H, false); composer.setPixelRatio(density); composer.setSize(W, H);
}
addEventListener("resize", resize); resize();

// ---- the gun in view ----
const holder = new THREE.Group(), flash = new THREE.PointLight(0xffc27a, 0, 9, 1.8), models = {};
camera.add(holder);
const keyLight = new THREE.PointLight(0xcfe2ff, 2.2, 4, 1.6); keyLight.position.set(-0.55, 0.65, 0.1); camera.add(keyLight);
const rimLight = new THREE.PointLight(0xff4f96, 1.5, 4, 1.6); rimLight.position.set(1.0, 0.25, -0.9); camera.add(rimLight);
const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, c: { value: new THREE.Color() }, seed: { value: 0 } },
  vertexShader: `varying vec2 u; void main() { u = position.xy * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 u; uniform float k, seed; uniform vec3 c; void main() { float r = length(u), a = atan(u.y, u.x) + seed; float star = pow(abs(cos(a * 2.5)), 9.) * .75 + .25; float f = pow(max(0., 1. - r / (star + .05)), 1.7) * 2.2 + pow(max(0., 1. - r * 2.6), 2.) * 4.; gl_FragColor = vec4((c * f + f * f * .12) * k, 1.); }` }));
scene.add(flare, flash);
function gunModel(name) {
  if (!models[name]) { const g = models[name] = GUNS[name](); g.root.scale.setScalar(ARSENAL[name].scale); g.root.visible = false; holder.add(g.root); }
  return models[name];
}
Object.keys(GUNS).forEach(gunModel);

// ---- state ----
let mode = "title", gun = "pistol", gunSecs = 0, time = 0, held = false, byArm = false, charge = 0, heat = 0, jammed = false, wait = 0, pumpAt = 0, queued = 0, firing = 0, spare = 30;
let drones = [], pickups = [], rockets = [], active = {}, queue = [], spawnIn = 0, pickupIn = 0;
let score = 0, shield = 5, maxShield = 5, wave = 0, combo = 0, comboLeft = 0, shots = 0, hits = 0, overAt = 0, best = +load("blasterBest3d", 0);
let shake = 0, hurt = 0, freeze = 0, hitMark = 0, recoil = 0, draw = 1, sway = V();
const kickBack = { z: 0, v: 0 }, climb = { a: 0, v: 0 };
const mouse = { x: 0, y: 0 }, target = { x: 0, y: 0 }, aim = { x: 0, y: 0 };  // screen positions, -1..1
const ray = new THREE.Raycaster(), aimPoint = V(0, 2, -30), rules = () => LEVELS[level];
arm.gun = () => arm.tuning || (mode === "play" ? gun : "pistol"); arm.heat = () => heat; arm.burning = () => mode === "play" && gun === "laser" && held && !jammed; arm.jammed = () => jammed;

function start() {
  for (const o of [...drones, ...pickups, ...rockets]) drop(o);
  drones = []; pickups = []; rockets = []; active = {}; fx.clear();
  score = shots = hits = combo = wave = 0; maxShield = shield = rules().shield; pickupIn = 5; equip("pistol");
  recentre();  // wherever the arm points now is the middle of the screen
  for (const n of order) gunModel(n).root.getObjectByName("hand").visible = true;
  mode = "play"; nextWave(); hud();
}
function drop(o) { scene.remove(o.root); if (o.ring) scene.remove(o.ring); }
function nextWave() {
  wave++; queue = [];
  if (wave % 4 === 0) queue = ["scout", "scout", "boss"];
  else for (let i = 0; i < 3 + wave; i++) { const r = Math.random(); queue.push(wave > 2 && r < 0.16 ? "heavy" : wave > 1 && r < 0.42 ? "striker" : "scout"); }
  queue.reverse(); spawnIn = 1.6;
  shout(`WAVE ${wave}`, wave % 4 ? "" : "GUNSHIP INBOUND", "#8fe9ff", 1.7);
  if (wave > 1) { shield = Math.min(maxShield, shield + 1); sfx.tune([523, 659, 784]); }
}

// ---- drones ----
// Positions are chosen in view angles, so they stay on screen in any window shape.
function place(distance) {
  const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), a = rnd(-1, 1) * Math.min(0.72, half * 0.78), e = rnd(0.03, 0.34);
  return V(Math.sin(a) * distance, 1.75 + Math.tan(e) * distance, -Math.cos(a) * distance);
}
function spawn(kind) {
  const d = makeDrone(kind), k = KINDS[kind], from = place(60);
  from.y += 8; from.x *= 1.6;
  Object.assign(d, { kind, hp: k.hp, age: 0, near: 46, v: V(), goal: place(30), seed: rnd(0, 9), born: 0, punch: 0 });
  d.root.position.copy(from); scene.add(d.root, d.ring); drones.push(d);
  return d;
}
const fuse = d => KINDS[d.kind].fuse * rules().fuse;
function moveDrones(dt) {
  for (const d of [...drones]) {
    const k = KINDS[d.kind], p = d.root.position, stuck = active.freeze > 0, left = 1 - d.age / fuse(d);
    d.born += dt; d.punch = Math.max(0, d.punch - dt * 5);
    for (const b of d.blades) b.rotation.y += dt * (stuck ? 3 : 46);
    if (!stuck) {
      const speed = k.speed * rules().speed * (1 + wave * 0.03) * (d.born < 1.6 ? 5 : 1), to = d.goal.clone().sub(p);
      if (to.length() < 1.4) d.goal = place(rnd(0.8, 1.15) * (d.kind === "boss" ? 20 : 11 + 10 * left));
      d.v.lerp(to.setLength(speed * 1.6), ease(dt, 1.8)); p.addScaledVector(d.v, dt); p.y += Math.sin(time * 2 + d.seed) * dt * 0.35;
      d.age += dt;
    }
    d.root.lookAt(camera.position); d.turn.rotation.z = clamp(d.v.x * 0.05, -0.5, 0.5); d.turn.rotation.x = clamp(-d.v.y * 0.05, -0.3, 0.3);
    d.turn.position.z = -d.punch * 0.5; d.turn.scale.setScalar(Math.min(1, d.born * 2.5));
    const angry = left < 0.25 && !stuck;  // the eye races before it fires
    d.light.emissive.set(stuck ? 0x9fd4ff : angry && Math.sin(time * 26) > 0 ? 0xff2030 : k.color); d.light.emissiveIntensity = 2.4 + d.punch * 9 + (angry ? 3 : 0);
    d.ring.position.copy(p); d.ring.quaternion.copy(camera.quaternion); d.ring.visible = d.born > 0.7;
    d.ring.material.uniforms.k.value = left; d.ring.material.uniforms.hp.value = k.hp > 1 ? d.hp / k.hp : 1;
    if (d.age >= fuse(d)) strike(d);
  }
}
function strike(d) {  // it got its shot off
  const p = d.root.position.clone(), at = camera.position.clone().add(V(rnd(-0.3, 0.3), -0.25, -0.4)), color = KINDS[d.kind].color;
  fx.line(p, at, 0xff3348, 0.07, 0.3); fx.line(p, at, 0xffffff, 0.025, 0.2);
  if (d.kind === "boss") d.age = fuse(d) * 0.5; else { fx.ring(p, color, 2.5); drones.splice(drones.indexOf(d), 1); drop(d); }
  shield--; combo = 0; shake = 0.7; hurt = 1; sfx.hurt(); thump(3.2, 0.3);
  if (shield <= 0) { mode = "over"; overAt = performance.now(); held = false; best = Math.max(best, score); save("blasterBest3d", best); hud(); }
}
function damage(d, amount, where) {
  if (!drones.includes(d)) return;
  d.hp -= amount; d.punch = 1; hitMark = 1;
  const p = d.root.position, k = KINDS[d.kind];
  fx.burst(where || p, 0xffe0a0, 12, 8, 0.12, 0.4); sfx.hit();
  if (d.hp > 0) return;
  combo++; comboLeft = 3.5;
  const gained = k.points * multiplier(), big = { scout: 1, striker: 1, heavy: 1.5, boss: 3 }[d.kind];
  score += gained; drones.splice(drones.indexOf(d), 1); drop(d);
  fx.explode(p, k.color, big); popup(p, `+${gained}`); sfx.boom(Math.min(1.5, 0.6 + big * 0.3));
  freeze = d.kind === "boss" ? 0.16 : k.hp > 1 ? 0.06 : 0.03; shake = Math.max(shake, 0.13 * big);
  const cheer = { 4: "ON TARGET", 8: "RELENTLESS", 14: "UNTOUCHABLE" }[combo];
  if (d.kind === "boss") { shout("GUNSHIP DOWN", "", "#ffc53d", 1.8); sfx.tune([523, 659, 784, 1047]); thump(4, 0.5); } else if (cheer) shout(cheer, `x${multiplier()} SCORE`, "#ffc53d", 1);
  if (d.kind === "boss" || Math.random() < 0.1) addPickup(null, p.clone());
}
const multiplier = () => Math.min(5, 1 + Math.floor(combo / 3));

// ---- pickups ----
function addPickup(kind, from) {
  const guns = Object.keys(POWERS).filter(n => POWERS[n].gun && n !== gun), others = Object.keys(POWERS).filter(n => !POWERS[n].gun && (n !== "heart" || shield < maxShield)), pool = Math.random() < 0.72 ? guns : others;
  kind = kind || pool[Math.random() * pool.length | 0];
  const c = makePickup(kind), side = Math.random() < 0.5 ? -1 : 1, edge = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 0.3;
  Object.assign(c, { kind, age: 0, a: side * edge, way: from ? 0 : -side * edge * 2 / 11, d: rnd(13, 17), h: rnd(2.6, 5) });
  if (from) { c.a = Math.atan2(from.x, -from.z); c.d = Math.max(12, Math.hypot(from.x, from.z)); c.h = Math.max(2, from.y); }
  scene.add(c.root); pickups.push(c); movePickup(c, 0);
  return c;
}
function movePickup(c, dt) {
  c.age += dt; c.a += c.way * dt; c.root.position.set(Math.sin(c.a) * c.d, c.h + Math.sin(c.age * 1.8) * 0.25, -Math.cos(c.a) * c.d);
  c.item.rotation.y += dt * 1.5; c.halo.rotation.set(Math.PI / 2 + Math.sin(c.age) * 0.4, c.age, 0); c.root.scale.setScalar(Math.min(1, c.age * 3 + 0.01));
}
function collect(c) {
  const p = POWERS[c.kind], at = c.root.position;
  pickups.splice(pickups.indexOf(c), 1); drop(c);
  shout(p.name, p.tip, "#" + new THREE.Color(p.color).getHexString(), 1.6); fx.burst(at, p.color, 60, 12, 0.2, 0.8); fx.ring(at, p.color, 4); fx.light(at, p.color, 160, 0.3); sfx.tune([659, 880, 1047, 1319]);
  if (p.gun) equip(c.kind, p.secs);
  else if (p.secs) active[c.kind] = p.secs;
  else if (c.kind === "heart") shield = Math.min(maxShield, shield + 1);
  else { shake = 0.8; thump(4, 0.5); fx.ring(camera.position.clone().add(V(0, 0, -3)), 0xffe08a, 60, 0.8); sfx.boom(1.5); for (const d of [...drones]) damage(d, d.kind === "boss" ? 6 : 99); }
}

// ---- shooting ----
function equip(name, secs = 0) {
  gunModel(gun).root.visible = false; gun = name; gunSecs = secs; gunModel(name).root.visible = true;
  held = false;  // a squeeze that began with the last gun must not fire this one
  charge = heat = wait = pumpAt = queued = 0; jammed = false; draw = 0; spare = 30;
}
function press(source = "mouse") {
  if (arm.tuning) { tuning.testFire(); return; }
  note("press", { source, mode });
  const again = mode === "title" || mode === "away" || (mode === "over" && performance.now() - overAt > 1300);
  if (again) {
    if (!steady) { nudge = 1; sfx.dry(); return; }  // the arm has to be in its start position first
    if (mode === "away") { recentre(); mode = "play"; hud(); } else start();
    return;
  }
  if (mode !== "play") return;
  held = true; byArm = source === "trigger"; charge = 0;
  if (gun === "laser") { if (jammed) sfx.dry(); } else if (wait > 0) queued = 0.3; else { wait = 0; fire(); }  // a touch early still counts
}
function release() { tuning.cease(); if (held && mode === "play" && gun === "pistol" && charge >= 1) blast(); held = false; charge = 0; }
arm.onPress = press; arm.onRelease = release;
function openTuning() {
  const playing = mode === "play"; held = false; charge = 0; if (playing) mode = "pause";
  tuning.open(gun, sfx, () => { if (playing) mode = "play"; $("hud").classList.remove("tuning"); hud(); });
  $("hud").classList.add("tuning"); hud();
}

const muzzle = () => gunModel(gun).muzzle.getWorldPosition(V());
const off = (o, radius) => { const d = o.root.position.clone().sub(ray.ray.origin), l = d.length(); return ray.ray.direction.angleTo(d) - Math.atan(radius / l); };  // degrees outside its edge, in radians
const size = o => o.kind in KINDS ? KINDS[o.kind].r : 1.2;
const under = degrees => [...drones, ...pickups].filter(o => off(o, size(o)) < degrees * Math.PI / 180).sort((a, b) => off(a, size(a)) - off(b, size(b)) || a.root.position.length() - b.root.position.length());
function strikeOne(o, amount, where) { if (POWERS[o.kind]) collect(o); else damage(o, amount, where); }
function bang(power, color) {
  const g = ARSENAL[gun], m = muzzle();
  kickBack.v += g.back * 34 * power; climb.v += g.climb * 24 * power; recoil = 1; firing = 0.09; shots++;
  flare.position.copy(m); flare.scale.setScalar((gun === "spread" ? 0.95 : gun === "rapid" ? 0.5 : 0.6) * power); flare.material.uniforms.c.value.set(color); flare.material.uniforms.k.value = 1.3; flare.material.uniforms.seed.value = rnd(0, 6);
  flash.position.copy(m); flash.color.set(color); flash.intensity = 7 * power;
  for (let i = 0; i < 3; i++) fx.smoke.emit(m, V(rnd(-0.2, 0.2), rnd(0.1, 0.5), rnd(-1.6, -0.5)), new THREE.Color(0x9aa2b4), 0.1, rnd(0.3, 0.7), { grow: 0.5, alpha: 0.16 });
}
function fire() {
  const g = ARSENAL[gun], m = muzzle();
  note("shot"); wait = g.wait + Math.min(0, wait); queued = 0;
  if (gun === "rockets") return launch(m);
  const found = under(g.reach), first = found[0], end = first ? first.root.position.clone().add(V(rnd(-0.3, 0.3), rnd(-0.3, 0.3), 0)) : aimPoint.clone();
  const side = V(1, 0.35, 0.2).applyQuaternion(camera.quaternion);
  if (gun === "spread") {
    bang(1.2, 0xffb066); shake = Math.max(shake, 0.26);
    for (let i = 0; i < 11; i++) fx.tracer(m, aimPoint.clone().add(V().randomDirection().multiplyScalar(aimPoint.distanceTo(m) * 0.1 * Math.sqrt(Math.random()))), 0xffc98a, 0.013);
    pumpAt = 0.3;
  } else { bang(1, gun === "rapid" ? 0xff9a3c : 0x9fe4ff); fx.tracer(m, end, gun === "rapid" ? 0xffa04d : 0x8fe0ff, gun === "rapid" ? 0.02 : 0.026); shake = Math.max(shake, 0.05); fx.throwOne(fx.casings, m.clone().lerp(camera.position, 0.55), side.multiplyScalar(rnd(1.6, 2.4)).add(V(0, 1.4, 0)), 1, 1.4); }
  if (gun === "rapid") spare = spare > 1 ? spare - 1 : 30;
  sfx[gun](); kick(gun);
  if (found.length) hits++;
  (gun === "spread" ? found : found.slice(0, 1)).forEach(o => strikeOne(o, gun === "spread" ? 2 : 1, gun === "spread" ? undefined : end));
}
function blast() {  // the sidearm's charged shot
  note("blast"); bang(2, 0x35d6ff); shake = 0.5; sfx.mega(); thump(3, 0.25); throwBack("blast");
  const m = muzzle(), found = under(13), end = found[0] ? found[0].root.position.clone() : aimPoint.clone();
  fx.line(m, end, 0x35d6ff, 0.16, 0.35); fx.line(m, end, 0xffffff, 0.06, 0.28); fx.ring(end, 0x35d6ff, 6); fx.burst(end, 0x35d6ff, 90, 16, 0.24); fx.light(end, 0x35d6ff, 300, 0.3);
  if (found.length) hits++;
  found.forEach(o => strikeOne(o, 4));
}
function launch(m) {
  bang(1.5, 0xffa347); shake = 0.34; sfx.rockets(); kick(gun);
  const first = under(2)[0], r = { root: rocketModel(), to: first ? first.root.position.clone() : aimPoint.clone().sub(m).setLength(34).add(m), chase: first, age: 0 };
  r.root.scale.setScalar(0.34); r.root.position.copy(m); r.v = r.to.clone().sub(m).setLength(16); scene.add(r.root); rockets.push(r);
  for (let i = 0; i < 9; i++) fx.smoke.emit(m, V(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)), new THREE.Color(0xb9b2aa), 0.25, rnd(0.5, 1), { grow: 1.3, alpha: 0.25 });
}
function moveRockets(dt) {
  for (const r of [...rockets]) {
    r.age += dt; const p = r.root.position;
    if (r.chase && drones.includes(r.chase)) r.to.copy(r.chase.root.position);
    const to = r.to.clone().sub(p), far = to.length();
    r.v.lerp(to.setLength(20 + r.age * 70), ease(dt, 9)); p.addScaledVector(r.v, dt); r.root.lookAt(p.clone().sub(r.v)); r.root.rotateZ(r.age * 9);
    const tail = p.clone().addScaledVector(r.v, -0.012); fx.sparks.emit(tail, r.v.clone().multiplyScalar(-0.1), new THREE.Color(0xffb04a), 0.55, 0.16, { grow: -1 }); fx.smoke.emit(tail, V(rnd(-0.3, 0.3), rnd(0, 0.5), 0), new THREE.Color(0x8f8a92), 0.22, 0.8, { grow: 0.7, alpha: 0.28 });
    if (far < Math.max(0.9, r.v.length() * dt * 1.3) || r.age > 3) {
      rockets.splice(rockets.indexOf(r), 1); drop(r); fx.explode(p, 0xffa23a, 2); sfx.boom(1.3); shake = Math.max(shake, 0.4);
      const near = [...drones, ...pickups].filter(o => o.root.position.distanceTo(p) < 4.6 + size(o));
      if (near.length) hits++;
      near.forEach(o => strikeOne(o, 3));
    }
  }
}
const beam = [[0xff2846, 0.03, 0.4], [0xff5068, 0.014, 0.8], [0xffd8dc, 0.005, 1]].map(([c, w, o]) => { const m = new THREE.Mesh(fx.rod, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.userData.w = w; m.visible = false; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m; });
function runGun(dt) {
  wait = Math.max(-0.05, wait - dt);  // the overshoot carries into the next shot, so bullets keep step with the ticks
  if (pumpAt > 0 && (pumpAt -= dt) <= 0) pumpTick();
  if (queued > 0) { queued -= dt; if (wait <= 0) fire(); }
  // no bullets unless the trigger is still pulled home, whatever the recoil is doing to it
  if (gun === "rapid" && held && wait <= 0 && (!byArm || arm.grip <= FULL + 8)) fire();
  const burning = gun === "laser" && held && !jammed;
  if (gun === "laser") {
    heat = clamp(heat + dt * (burning ? 1 / 3.4 : -1 / 1.8), 0, 1);
    if (burning) {
      firing = 0.05; const found = under(ARSENAL.laser.reach), end = found[0] ? found[0].root.position : aimPoint;
      for (const b of beam) { const w = b.userData.w * (1 + heat * 0.7) * rnd(0.8, 1.2); fx.stretch(b, muzzle(), end, w); }
      flash.position.copy(muzzle()); flash.color.set(0xff3d5a); flash.intensity = 0.9; fx.burst(end, 0xff6a7c, 2, 7, 0.16, 0.3);
      if (wait <= 0) { wait = 0.14; sfx.beam(); shots++; if (found.length) hits++; found.forEach(o => strikeOne(o, 1)); }
      if (heat >= 1) { jammed = true; held = false; sfx.overheat(); shout("OVERHEAT", "LET IT COOL", "#ff5d78", 1.1); fx.puff(muzzle(), 14, 0.14, 0xcfd6e6, 0.5, 0.4); }
    } else if (jammed && heat < 0.25) { jammed = false; sfx.tune([880]); }
  }
  for (const b of beam) b.visible = burning && !jammed;
  if (gun === "pistol" && held && charge < 1) { charge = Math.min(1, charge + dt / CHARGE); if (charge === 1) sfx.charge(); }
  if (gunSecs > 0 && (gunSecs -= dt) <= 0) equip("pistol");
  moveRockets(dt);
}

function update(dt) {
  if (comboLeft > 0 && (comboLeft -= dt) <= 0) combo = 0;
  for (const n in active) if ((active[n] -= dt) <= 0) delete active[n];
  runGun(dt);
  if ((pickupIn -= dt) <= 0) { addPickup(); pickupIn = rnd(7, 10); }
  for (const c of [...pickups]) { movePickup(c, dt); if (c.age > 13) { pickups.splice(pickups.indexOf(c), 1); drop(c); } }
  if (queue.length && (spawnIn -= dt) <= 0) { spawn(queue.pop()); spawnIn = Math.max(0.9, 2.3 - wave * 0.1) / rules().speed; }
  moveDrones(dt);
  if (mode === "play" && !queue.length && !drones.length) nextWave();
}

// ---- aiming and the camera ----
function look(dt) {
  const src = arm.ok && arm.centre ? arm.target : mouse;
  target.x = clamp(src.x, -1, 1); target.y = clamp(src.y, -1, 1);
  let want = target;
  if (mode === "play") {  // lean toward whatever the crosshair is nearly on, which hides a shaky hand
    let near = null, gap = 0.16; const p = V();
    for (const o of [...drones, ...pickups]) { p.copy(o.root.position).project(camera); if (p.z > 1) continue; const d = Math.hypot((p.x - target.x) * camera.aspect, p.y - target.y); if (d < gap) { gap = d; near = { x: p.x, y: p.y }; } }
    if (near) { const k = rules().magnet * (1 - gap / 0.16) ** 0.6; want = { x: target.x + (near.x - target.x) * k, y: target.y + (near.y - target.y) * k }; }
  }
  const px = aim.x, k = ease(dt, 20); aim.x += (want.x - aim.x) * k; aim.y += (want.y - aim.y) * k;
  sway.x += (clamp((aim.x - px) / Math.max(dt, 0.004) * 0.02, -0.09, 0.09) - sway.x) * ease(dt, 9);
  const s = shake * shake; shake = Math.max(0, shake - dt * 1.7);
  camera.rotation.set(aim.y * 0.1 + climb.a * 0.05 + Math.sin(time * 61) * s * 0.03, -aim.x * 0.2 + Math.sin(time * 53) * s * 0.03, Math.sin(time * 47) * s * 0.03 - sway.x * 0.1);
  camera.updateMatrixWorld();
  ray.setFromCamera(new THREE.Vector2(aim.x, aim.y), camera); aimPoint.copy(ray.ray.direction).multiplyScalar(45).add(ray.ray.origin);
}
const spring = (s, key, dt, stiff, damp) => { for (let i = 0, h = dt / 3; i < 3; i++) { s.v += (-stiff * s[key] - damp * s.v) * h; s[key] += s.v * h; } };
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), local = V(), ahead = V();
function poseGun(dt) {
  const g = ARSENAL[gun], m = gunModel(gun);
  spring(kickBack, "z", dt, 260, 24); spring(climb, "a", dt, 210, 19);
  draw = Math.min(1, draw + dt * 2.8); recoil = Math.max(0, recoil - dt * 8.5); firing = Math.max(0, firing - dt);
  const pull = arm.ok ? clamp((OPEN - arm.grip) / (OPEN - 1), 0, 1) : held ? 1 : 0, up = 1 - (1 - draw) ** 3, narrow = clamp(camera.aspect / 1.4, 0.45, 1);
  const breathe = Math.sin(time * 1.4) * 0.003, tremble = charge > 0.15 ? charge * 0.0025 : arm.burning() ? 0.0012 + heat * 0.002 : 0;
  holder.position.set(g.pose[0] * narrow - sway.x * 0.25 + rnd(-tremble, tremble), g.pose[1] + breathe - (1 - up) * 0.34 + aim.y * 0.02 + rnd(-tremble, tremble), g.pose[2] + kickBack.z * 0.45);
  local.copy(aimPoint); camera.worldToLocal(local);
  m4.lookAt(holder.position, local, ahead.set(0, 1, 0)); q.setFromRotationMatrix(m4); holder.quaternion.copy(q);
  holder.rotateX(climb.a * 0.42 - (1 - up) * 0.9); holder.rotateZ(-sway.x * 1.4 + (1 - up) * 0.5);
  m.update({ pull, recoil, charge, heat, loading: gun === "spread" || gun === "rockets" ? Math.max(0, wait) / g.wait : 0, firing: firing > 0, ammo: spare, t: time });
  flare.quaternion.copy(camera.quaternion); flare.material.uniforms.k.value *= Math.exp(-dt * 26); flash.intensity *= Math.exp(-dt * 20);
}
// On the title screen the guns take turns on show.
const order = Object.keys(GUNS); let shown = 0, turn = 0;
function showcase(dt) {
  turn += dt; if (turn > 7) { turn = 0; shown = (shown + 1) % order.length; }
  const name = order[shown], m = gunModel(name), wide = clamp(camera.aspect / 1.6, 0.42, 1);
  for (const n of order) { gunModel(n).root.visible = n === name; gunModel(n).root.getObjectByName("hand").visible = false; }
  const inOut = Math.min(1, turn * 2.2, (7 - turn) * 2.6), long = name === "pistol" ? 0.95 : 0.66;
  holder.position.set(0.24 * wide, 0.1 - (1 - inOut) * 0.6, -1.05); holder.rotation.set(0.14, -Math.PI / 2 - 0.55 + turn * 0.17, 0.04); holder.scale.setScalar(long / ARSENAL[name].scale * 0.215 * wide);
  m.update({ pull: Math.max(0, Math.sin(turn * 2.4)), recoil: 0, charge: Math.max(0, Math.sin(turn * 1.1)), heat: 0.5 + Math.sin(turn) * 0.5, loading: 0, firing: false, ammo: 30, t: time });
  $("name").firstChild.textContent = ARSENAL[name].name; $("name").lastChild.textContent = ARSENAL[name].what; flare.material.uniforms.k.value = 0;
}

// ---- heads-up display ----
let shoutLeft = 0, shoutFull = 1;
function shout(big, small, color, secs) { $("shout").innerHTML = ""; $("shout").append(big, Object.assign(document.createElement("small"), { textContent: small })); $("shout").style.color = color; shoutLeft = shoutFull = secs; }
function popup(at, words) {
  const p = at.clone().project(camera), e = document.createElement("div");
  e.className = "pop num"; e.textContent = words; e.style.left = (p.x + 1) / 2 * W + "px"; e.style.top = (1 - p.y) / 2 * H + "px"; e.onanimationend = () => e.remove(); $("hud").append(e);
}
function hud() {
  const playing = mode === "play"; document.documentElement.classList.toggle("menu", !playing);
  for (const id of ["score", "combo", "shield", "gun", "cross"]) $(id).classList.toggle("off", !playing);
  $("card").classList.toggle("off", playing); $("name").classList.toggle("off", mode !== "title"); if (!playing) $("power").classList.add("off");
  if (playing) return;
  const c = $("card"); c.innerHTML = "";
  const add = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; c.append(e); return e; };
  add("h1", { title: "Arm Blaster", over: "Pad lost", pause: "Paused", away: "Out of position" }[mode]);
  if (mode === "away") add("p", "The arm left its playing position, so the round is stopped. Your score is kept.");
  if (mode === "over") { add("p", `Score ${score.toLocaleString()}   ·   best ${best.toLocaleString()}   ·   wave ${wave}   ·   ${shots ? Math.round(hits / shots * 100) : 0}% on target`).style.whiteSpace = "pre"; }
  else if (mode === "title" && site) { add("p", "Hold the landing pad. Each drone fires when the ring around it runs out, so drop it first."); add("p", TOUCH ? "Tap a drone to shoot it. Keep your finger down for the automatic and the beam." : "Aim with the mouse, click to shoot. Hold for the automatic and the beam."); add("p", "Shoot the floating bubbles for other guns. With a real arm, you would feel every shot."); }
  else if (mode === "title") { add("p", "Hold the landing pad. Each drone fires when the ring around it runs out, so drop it first."); add("p", "Shoot the floating bubbles for other guns. Rockets and the automatic only fire with the trigger pulled all the way in."); add("p", "Hold the sidearm's trigger to charge it, then let go."); }
  if (mode !== "pause" && mode !== "away") { const l = add("div", "", "levels"); Object.keys(LEVELS).forEach((n, i) => { const e = document.createElement("span"); e.textContent = `${i + 1}  ${n}`; e.className = n === level ? "on" : ""; e.onclick = () => { level = n; save("blasterLevel", n); hud(); }; for (const type of ["mousedown", "touchstart"]) e.addEventListener(type, x => x.stopPropagation()); l.append(e); }); }
  add("p", mode === "pause" ? site ? `${TOUCH ? "Tap" : "Click"} to carry on` : "Press P to carry on" : !arm.ok ? TOUCH ? "Tap to start" : "Click to start" : !steady ? "Move the arm into the start position" : mode === "away" ? "Squeeze to carry on" : "Squeeze to start", "go");
}
$("ticks").innerHTML = [0, 90, 180, 270].map(a => `<path d="M0 -12V-21" transform="rotate(${a})"/>`).join("");
let hudAt = 0;
function drawHud(dt) {
  const g = ARSENAL[gun], over = mode === "play" && drones.some(d => off(d, size(d)) < g.reach * Math.PI / 180);
  hitMark = Math.max(0, hitMark - dt * 6); hurt = Math.max(0, hurt - dt * 1.8); shoutLeft = Math.max(0, shoutLeft - dt);
  $("cross").style.transform = `translate(${(aim.x + 1) / 2 * W}px, ${(1 - aim.y) / 2 * H}px)`;
  const wide = gun === "spread" ? 30 : 0, open = wide + recoil * 9;
  [...$("ticks").children].forEach((t, i) => t.setAttribute("transform", `rotate(${i * 90}) translate(0 ${-open})`)); $("ticks").setAttribute("stroke", over ? "#ff5468" : "#fff");
  const arc = gun === "laser" ? heat : gun === "pistol" ? charge : wait > 0 && g.wait > 0.3 ? 1 - wait / g.wait : 0;
  $("arc").setAttribute("stroke-dasharray", `${arc * 100} 100`); $("arc").setAttribute("stroke", jammed || (gun === "laser" && heat > 0.75) ? "#ff3d4f" : g.color); $("arc").setAttribute("opacity", arc > 0.02 ? 1 : 0);
  $("mark").setAttribute("opacity", hitMark); $("hurt").style.opacity = Math.max(hurt, mode === "play" && shield === 1 ? 0.25 + Math.sin(time * 4) * 0.1 : 0);
  const k = shoutLeft / shoutFull; $("shout").style.opacity = mode === "play" ? Math.min(1, k * 4) : 0; $("shout").style.transform = `translate(-50%, -50%) scale(${1 + Math.max(0, k - 0.88) * 3})`;
  if ((hudAt -= dt) > 0) return; hudAt = 0.05;
  const s = $("status"), set = (text, dim) => { const t = text + dim; if (s.dataset.t !== t) { s.dataset.t = t; s.textContent = text; const e = document.createElement("em"); e.textContent = dim; s.append(e); if (mode !== "play") hud(); } };
  set(arm.ok ? arm.resting ? `Haptics resting: ${arm.resting}.` : "Arm connected." : site ? "" : `Mouse only: ${arm.error}.`, mode === "play" ? "" : site ? TOUCH ? "" : "Q next gun · P pause · Esc leave" : `  T tune recoil · R recentre · [ ] aim speed ${arm.gain.toFixed(1)} · H haptics ${arm.haptics ? "on" : "off"} · K arm recoil ${arm.body ? "on" : "off"} · - = strength ${arm.strength.toFixed(1)} · Q next gun · P pause`);
  if (mode !== "play") return;
  $("score").firstChild.textContent = score.toLocaleString(); $("score").lastChild.textContent = `WAVE ${wave} · BEST ${best.toLocaleString()}`;
  $("combo").textContent = multiplier() > 1 ? `x${multiplier()}` : "";
  const sh = $("shield"); if (sh.children.length !== maxShield) sh.innerHTML = "<i></i>".repeat(maxShield); [...sh.children].forEach((e, i) => e.classList.toggle("on", i >= maxShield - shield)); sh.classList.toggle("low", shield <= 2);
  const extra = active.freeze; $("power").classList.toggle("off", !(gunSecs > 0 || extra)); $("power").style.setProperty("--c", extra ? "#9fd4ff" : g.color); $("power").firstChild.textContent = extra ? "DRONES FROZEN" : g.name; $("power").querySelector("i").style.width = (extra ? extra / 6 : gunSecs / (POWERS[gun]?.secs || 1)) * 100 + "%";
  $("gun").style.setProperty("--c", g.color); $("gun").querySelector("b").textContent = g.name;
  $("gun").querySelector("small").textContent = gun === "laser" ? jammed ? "COOLING" : "HOLD TO BURN" : gun === "pistol" ? charge >= 1 ? "LET GO TO BLAST" : "HOLD TO CHARGE" : needsFull(gun) ? wait > 0.2 ? "LOADING" : site ? gun === "rapid" ? "HOLD TO FIRE" : "READY" : "PULL ALL THE WAY" : g.what;
  const pull = arm.ok ? clamp(1 - arm.grip / OPEN, 0, 1) : held ? 1 : 0; $("gauge").firstChild.style.height = pull * 100 + "%"; $("gauge").lastChild.style.bottom = (needsFull(gun) ? 1 - FULL / OPEN : 9 / OPEN) * 100 + "%";
}

// ---- the arm: its start position, and motors that have gone limp ----
const frozen = () => mode === "pause" || mode === "away";
let steady = false, nudge = 0, poseAt = 0, hint = "", hintLeft = 0;
const note2 = text => { hint = text; hintLeft = 3; };
function watchArm(dt) {
  const now = performance.now() / 1000, was = steady, waiting = mode === "title" || mode === "over" || mode === "away";
  steady = posture.ready(now); nudge = Math.max(0, nudge - dt * 2); hintLeft = Math.max(0, hintLeft - dt);
  const away = mode === "play" ? posture.leaving(now) : 0;
  $("warn").classList.toggle("off", !away);
  if (away >= 1) { mode = "away"; held = false; charge = 0; sfx.dry(); note("away"); hud(); return; }
  if (steady !== was && waiting) { if (steady && arm.ok) sfx.tune([784, 1047]); hud(); }
  const show = waiting && arm.ok && arm.pose && !arm.tuning; $("posture").classList.toggle("off", !show); $("hud").classList.toggle("posing", show);
  if (show && (poseAt -= dt) <= 0) {
    poseAt = 0.04; posture.draw($("posture"), steady); $("posture").style.transform = nudge ? `translateX(${Math.sin(nudge * 30) * 6 * nudge}px)` : "";
    $("posture").querySelector("p").textContent = hintLeft ? hint : "U: start from where the arm is now.  I: standard position.";
  }
  const names = arm.ok ? Object.keys(arm.motors) : [], m = $("motors"); m.classList.toggle("off", !names.length);
  if (m.children.length !== names.length) m.innerHTML = names.map(() => "<div><span></span><u><i></i></u><b></b></div>").join("");
  names.forEach((n, i) => { const v = arm.motors[n], e = m.children[i]; e.className = v.limp ? "limp" : v.load > 0.75 ? "hot" : ""; e.children[0].textContent = n; e.children[1].firstChild.style.width = v.load * 100 + "%"; e.children[2].textContent = v.limp ? "LIMP" : ""; });
  $("muted").classList.toggle("off", !(arm.ok && !arm.haptics && !arm.tuning));
  const limp = names.filter(n => arm.motors[n].limp), l = $("limp"); l.classList.toggle("off", !limp.length);
  if (limp.length) {
    const all = limp.includes("Trigger"), v = arm.motors[all ? "Trigger" : limp[0]], why = { "working too hard": "overloaded", warm: "too warm", "high current": "overloaded (high current)" }[v.limp] || v.limp;
    l.firstChild.textContent = all ? "TRIGGER AND RECOIL ARE LIMP" : limp[0] === "Rumble" ? "RUMBLE IS LIMP" : "ARM RECOIL IS LIMP";
    l.lastChild.textContent = `${limp.map(n => n.toLowerCase()).join(", ")} motor${limp.length > 1 ? "s" : ""} ${why}. ${v.limp === "warm" ? "Back when it has cooled." : `Back in ${Math.max(1, Math.ceil(v.left))} s.`}`;
  }
}

// ---- mouse and keyboard ----
addEventListener("mousemove", e => { mouse.x = e.clientX / W * 2 - 1; mouse.y = 1 - e.clientY / H * 2; });
const resume = () => { if (site && mode === "pause") { mode = "play"; hud(); return true; } };
addEventListener("mousedown", () => { wake(); if (!resume()) press("mouse"); }); addEventListener("mouseup", release);
// A finger shoots where it lands. The view turns with the aim, so settle that first, on the drone under the finger if there is one.
let finger = null;
const pointAt = (t, first) => {
  mouse.x = t.clientX / W * 2 - 1; mouse.y = 1 - t.clientY / H * 2;
  if (!first || mode !== "play") return;
  const p = V(), seen = o => p.copy(o.root.position).project(camera); let near = null, gap = 0.3;
  for (const o of [...drones, ...pickups]) { seen(o); const d = Math.hypot((p.x - mouse.x) * camera.aspect, p.y - mouse.y); if (p.z < 1 && d < gap) { gap = d; near = o; } }
  for (let i = 0; i < 8; i++) { if (near) { seen(near); mouse.x = clamp(p.x, -1, 1); mouse.y = clamp(p.y, -1, 1); } aim.x = mouse.x; aim.y = mouse.y; look(0); }
};
addEventListener("touchstart", e => { if (e.target.closest?.(".levels")) return; e.preventDefault(); if (finger !== null) return; const t = e.changedTouches[0]; finger = t.identifier; wake(); pointAt(t, true); if (!resume()) press("touch"); }, { passive: false });
addEventListener("touchmove", e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === finger) pointAt(t); }, { passive: false });
for (const type of ["touchend", "touchcancel"]) addEventListener(type, e => { for (const t of e.changedTouches) if (t.identifier === finger) { finger = null; release(); } });
if (site) {
  const pause = () => { if (mode === "play") { mode = "pause"; held = false; hud(); } };
  addEventListener("blur", pause); document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  addEventListener("keydown", e => { if (e.key === "Escape") parent.postMessage("leave", location.origin); });
}
addEventListener("keydown", e => {
  wake(); const k = e.key.toLowerCase();
  if (k === "t" && !e.repeat && !site) { if (arm.tuning) tuning.close(); else openTuning(); return; }
  if (arm.tuning) { if (k === "escape" || k === "p") tuning.close(); else if (k === " ") { e.preventDefault(); if (!e.repeat) press("key"); } return; }
  if (k === " ") { e.preventDefault(); if (!e.repeat) press("key"); }
  settingsKey(k); if (k === "r") recentre();
  const picked = Object.keys(LEVELS)[+k - 1]; if (k === "u" && mode !== "play") { const why = posture.usePresent(); note2(why || "This is the start position now."); }
  if (k === "i" && mode !== "play") { posture.useStandard(); note2("Back to the standard start position."); }
  if (picked && mode !== "play") { level = picked; save("blasterLevel", level); hud(); }
  if (k === "q" && mode === "play") { const n = order[(order.indexOf(gun) + 1) % order.length]; equip(n, POWERS[n]?.secs || 0); }  // practice: no need to wait for a bubble
  if (k === "p" && (mode === "play" || mode === "pause")) { mode = mode === "play" ? "pause" : "play"; held = false; hud(); }
});
addEventListener("keyup", e => { if (e.key === " ") release(); });

// ---- loop ----
let last = performance.now(), slow = 0;
function tick(now) {
  const real = (now - last) / 1000, dt = Math.min(0.05, real); last = now;
  watchArm(dt); step(dt); composer.render();
  // keep it smooth on slower machines: drop the resolution a notch if frames stay long
  slow = real < 0.2 && real > 0.024 ? slow + 1 : Math.max(0, slow - 1); if (slow > 70 && density > 0.8) { density = Math.max(0.8, density - 0.25); slow = 0; resize(); }
  requestAnimationFrame(tick);
}
function step(dt) {
  time += dt;
  look(frozen() ? 0 : dt);
  if (freeze > 0) freeze -= dt; else if (mode === "play") update(dt);
  if (mode === "title") showcase(dt); else { holder.scale.setScalar(1); if (!frozen()) poseGun(dt); for (const n of order) gunModel(n).root.visible = n === gun && mode !== "over"; }
  if (!frozen()) { fx.step(dt, camera, H * density); animateWorld(time, dt); }
  drawHud(dt);
}
// for tests and screenshots, from the browser console
window.blaster = { start, step, press, release, equip, spawn, addPickup, damage, mouse, arm, scene, camera, renderer, get state() { return { mode, gun, held, score, shield, wave, shots, hits, heat, jammed, charge, combo, drones, pickups, rockets, queue, density }; }, set(o) { if (o.queue) queue = o.queue; if (o.spawnIn !== undefined) spawnIn = o.spawnIn; if (o.pickupIn !== undefined) pickupIn = o.pickupIn; if (o.shown !== undefined) { shown = o.shown; turn = o.turn ?? 2; } if (o.freeze !== undefined) freeze = o.freeze; if (o.shield !== undefined) shield = o.shield; } };
renderer.compile(scene, camera); hud(); requestAnimationFrame(tick);
