// The place and what lives in it: a landing pad over a night city, the drones, and the floating pickups.
import { THREE, MAT, Part, plate, rounded, slot, box, rod, pin, post, turned, tube, ringOn, glow, hazard, at } from "./kit.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GUNS } from "./guns.js";

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
function picture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---- city ----
function buildings() {
  const windows = picture(512, 512, (g, w, h) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) { const floor = Math.random();
      for (let x = 0; x < 16; x++) if (Math.random() < 0.18 + floor * 0.35) {
        g.fillStyle = ["#ffd9a0", "#ffc27a", "#a9dcff", "#ffe9cc", "#7fc4ff"][Math.random() * 5 | 0]; g.globalAlpha = rnd(0.25, 1);
        g.fillRect(x * 32 + 7, y * 32 + 9, 18, 14); } }
  });
  windows.wrapS = windows.wrapT = THREE.RepeatWrapping;
  const geos = [], trims = { 0xff2f7d: [], 0x27d8ff: [], 0xffa02e: [] }, keys = Object.keys(trims);
  for (let i = 0; i < 520; i++) {
    const a = rnd(-1.5, 1.5), d = 72 + 230 * Math.random() ** 0.8, x = Math.sin(a) * d, z = -Math.cos(a) * d - 6;
    const w = rnd(8, 20), l = rnd(8, 20), top = rnd(-16, 2) + d * rnd(0.0, 0.2) * (Math.random() < 0.12 ? 1.9 : 1), base = -70, h = top - base;
    const b = new THREE.BoxGeometry(w, h, l), uv = b.attributes.uv, off = Math.floor(rnd(0, 16)) / 16;
    for (let j = 0; j < uv.count; j++) { const side = j < 8 ? l : w; j >= 8 && j < 16 ? uv.setXY(j, 0, 0) : uv.setXY(j, Math.round(uv.getX(j) * side / 0.95) / 16 + off, Math.round(uv.getY(j) * h / 1.35) / 16 + off); }
    geos.push(b.translate(x, base + h / 2, z));
    if (Math.random() < 0.5) geos.push(blank(new THREE.BoxGeometry(w * 0.5, 3, l * 0.5).translate(x, top + 1.5, z)));
    if (Math.random() < 0.24) { const k = keys[Math.random() * 3 | 0], y = top - rnd(0.5, 6);
      trims[k].push(new THREE.BoxGeometry(w + 0.3, 0.28, l + 0.3).translate(x, y, z)); }
    if (Math.random() < 0.12) trims[0xff2f7d].push(new THREE.SphereGeometry(0.35, 6, 5).toNonIndexed().translate(x, top + 7, z)), geos.push(blank(new THREE.BoxGeometry(0.2, 7, 0.2).translate(x, top + 3.5, z)));
  }
  function blank(g) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, 0); return g; }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: 0x1b2233, roughness: 0.7, metalness: 0.3, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: 1.1 })));
  for (const [c, list] of Object.entries(trims)) group.add(new THREE.Mesh(mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g)), new THREE.MeshBasicMaterial({ color: new THREE.Color(+c).multiplyScalar(1.6) })));
  return group;
}
function sign(text, sub, color, x, y, z, w, ry) {
  const t = picture(1024, 320, (g, W, H) => {
    g.fillStyle = "#05060c"; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = color; g.lineWidth = 10; g.strokeRect(20, 20, W - 40, H - 40);
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 130px "Avenir Next", "Segoe UI", sans-serif`; g.fillText(text, W / 2, H * 0.42); g.font = `600 48px "Avenir Next", sans-serif`; g.fillText(sub, W / 2, H * 0.76);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.3125), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) }));
  m.position.set(x, y, z); m.rotation.y = ry;
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, w * 0.3125 + 0.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x11141c, roughness: 0.6 }));
  back.position.z = -0.3; m.add(back);
  return m;
}
const sky = () => new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } },
  vertexShader: `varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec3 d; uniform float t;
    float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p) { return n(p) * .5 + n(p * 2.1) * .27 + n(p * 4.3) * .14 + n(p * 8.7) * .07; }
    void main() {
      vec3 v = normalize(d); float y = v.y;
      vec3 c = mix(vec3(.20, .075, .17), vec3(.022, .03, .085), smoothstep(-.02, .34, y)); c = mix(c, vec3(.006, .009, .028), smoothstep(.3, .9, y));
      c += vec3(.34, .11, .09) * exp(-abs(y) * 13.);
      float cloud = smoothstep(.45, .85, fbm(v * 3.2 + vec3(t * .006, 0., 0.))); c += cloud * mix(vec3(.10, .03, .12), vec3(.02, .06, .12), smoothstep(0., .5, y)) * .8;
      vec3 g = floor(v * 190.); float s = h(g); c += step(.9965, s) * smoothstep(.42, .05, length(fract(v * 190.) - .5)) * 2.2 * smoothstep(.05, .35, y) * (.5 + .5 * sin(t * 2. + s * 900.)) * (1. - cloud) * .9;
      vec3 m = normalize(vec3(-.2, .36, -1.)); float a = acos(clamp(dot(v, m), -1., 1.));
      float disc = smoothstep(.072, .0695, a); float shade = .55 + .45 * smoothstep(-.1, .1, dot(v - m, vec3(-.7, .6, .1)) + .03); float crater = .78 + .35 * fbm(v * 26.);
      c = mix(c, vec3(.95, .82, .74) * shade * crater, disc); c += vec3(.35, .24, .30) * exp(-max(0., a - .07) * 12.) * .5 * (1. - disc);
      gl_FragColor = vec4(c, 1.); }`,
}));

function pad() {
  const p = new Part();
  // deck plates with seams, catwalk edge, lights
  for (let x = -6; x <= 6; x++) for (let z = 0; z < 6; z++) p.add((x + z) % 3 ? MAT.black : MAT.gunmetal, box(1.96, 0.12, 1.96, 9.2 - z * 2, -0.06, x * 2, 0.03));
  p.add(MAT.dark, box(13, 0.8, 27, 4, -0.56, 0, 0.1));
  const edge = glow(0x27d8ff, 2.2), warm = glow(0xffa02e, 2.4);
  for (let x = -6; x <= 6; x++) { p.add(MAT.gunmetal, box(0.12, 0.9, 0.12, 10.1, 0.45, x * 2, 0.02)); p.add(x % 3 ? edge : warm, box(0.13, 0.06, 0.13, 10.1, 0.93, x * 2, 0.01)); }
  p.add(MAT.gunmetal, pin(0.045, 24.2, 10.1, 0.8), pin(0.03, 24.2, 10.1, 0.5), pin(0.03, 24.2, 10.1, 0.25)); p.add(edge, box(0.05, 0.03, 26, 10.22, 0.0, 0, 0.01));
  // vents, crates, pipes and a mast to either side
  for (const s of [1, -1]) {
    p.add(MAT.navy, box(1.5, 1.1, 1.5, 6.4, 0.55, s * 7.4, 0.06), box(1.1, 0.8, 1.1, 6.5, 1.5, s * 7.3, 0.05)).add(MAT.orange, box(1.3, 1.0, 1.9, 4.1, 0.5, s * 8.6, 0.06));
    p.add(MAT.steel, ...[0, 1, 2].flatMap(i => [box(1.56, 0.07, 1.56, 6.4, 0.15 + i * 0.4, s * 7.4, 0.02)])).add(warm, box(0.02, 0.08, 0.5, 5.64, 0.8, s * 7.4, 0.005));
    p.add(MAT.gunmetal, post(0.12, 6, 9.2, 3, s * 10.4), post(0.07, 3, 9.2, 7, s * 10.4)).add(warm, at(new THREE.SphereGeometry(0.14, 12, 8), 9.2, 8.5, s * 10.4));
    for (let i = 0; i < 4; i++) p.add(MAT.steel, pin(0.03, 1.1, 9.2, 1.6 + i * 1.1, s * 10.4));
    p.add(MAT.copper, rod(0.1, 9, 5, 0.18, s * 10.6), rod(0.07, 9, 5, 0.4, s * 10.75));
  }
  const g = p.build();
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.7, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: picture(1024, 1024, (c, w) => {
    c.strokeStyle = c.fillStyle = "rgba(240,176,46,.75)"; c.lineWidth = 26; c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(w / 2 + Math.cos(i * TAU / 6) * 440, w / 2 + Math.sin(i * TAU / 6) * 440); c.stroke();
    c.lineWidth = 7; c.beginPath(); c.arc(w / 2, w / 2, 330, 0, TAU); c.stroke(); c.font = `800 300px "Avenir Next", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("07", w / 2, w / 2 + 14);
    c.globalCompositeOperation = "destination-out"; for (let i = 0; i < 1400; i++) { c.globalAlpha = rnd(0.1, 0.7); c.fillRect(rnd(0, w), rnd(0, w), rnd(1, 12), rnd(1, 4)); } }) }));
  mark.rotation.x = -Math.PI / 2; mark.position.set(0, 0.012, -4.6); g.add(mark);
  return g;
}

export function buildWorld(scene) {
  scene.fog = new THREE.FogExp2(0x1c1126, 0.0062);
  const dome = sky(), city = buildings();
  scene.add(dome, city, pad(), sign("HEXASENSE", "ADAPTIVE TRIGGERS", "#27d8ff", -30, 9.5, -52, 19, 0.5), sign("NOODLES", "OPEN 24 HOURS", "#ff2f7d", 33, 7, -50, 13, -0.55), sign("SERVO & SONS", "TORQUE YOU CAN TRUST", "#ffa02e", 9, 9, -64, 15, -0.1));
  scene.add(new THREE.HemisphereLight(0x8fa8e8, 0x40202e, 0.7));
  const moon = new THREE.DirectionalLight(0xb9ccff, 1.7); moon.position.set(-5, 9, 3); scene.add(moon);
  const neon = new THREE.DirectionalLight(0xff4f96, 1.1); neon.position.set(8, 2, -3); scene.add(neon);
  // searchlights
  const beams = [[-52, -95], [60, -105], [8, -150]].map(([x, z], i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(9, 150, 28, 1, true).translate(0, -75, 0).rotateX(Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying float k; void main() { k = position.y / 150.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `varying float k; void main() { gl_FragColor = vec4(vec3(.5, .68, 1.) * .1 * pow(max(0., 1. - k), 1.6), 1.); }` }));
    m.position.set(x, -25, z); m.userData.i = i; scene.add(m); return m; });
  // traffic between the towers
  const cars = 260, pos = new Float32Array(cars * 3), col = new Float32Array(cars * 3), lanes = [];
  for (let i = 0; i < cars; i++) { const lane = i % 6, way = lane % 2 ? 1 : -1; lanes.push({ u: rnd(-150, 150), v: way * rnd(11, 17), y: -9 + lane * 3.4 + rnd(-0.4, 0.4), z: -52 - lane * 15 });
    col.set(way > 0 ? [1, 0.25, 0.2] : [1, 0.92, 0.75], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const traffic = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); traffic.frustumCulled = false; scene.add(traffic);
  return (t, dt) => {
    dome.material.uniforms.t.value = t;
    for (const b of beams) { b.rotation.z = Math.sin(t * 0.23 + b.userData.i * 2) * 0.5; b.rotation.x = Math.cos(t * 0.17 + b.userData.i) * 0.22; }
    lanes.forEach((c, i) => { c.u += c.v * dt; if (Math.abs(c.u) > 150) c.u = -Math.sign(c.v) * 150; pos[i * 3] = c.u; pos[i * 3 + 1] = c.y; pos[i * 3 + 2] = c.z; }); g.attributes.position.needsUpdate = true;
  };
}

// ---- drones: modelled facing forward, then turned to look at the player ----
export const KINDS = {
  scout:   { hp: 1,  r: 0.95, points: 100,  fuse: 11, speed: 2.6, color: 0x5dffa1 },
  striker: { hp: 1,  r: 0.85, points: 200,  fuse: 9,  speed: 5.2, color: 0xffc53d },
  heavy:   { hp: 3,  r: 1.5,  points: 500,  fuse: 15, speed: 1.7, color: 0xb57bff },
  boss:    { hp: 16, r: 3.0,  points: 3000, fuse: 24, speed: 1.8, color: 0xff4f7d },
};
function rotor(p, f, y, x, r, mat, light) {
  p.add(mat, ringOn(r, r * 0.11, 0, 0, 0).rotateX(Math.PI / 2).translate(x, y, -f)).add(MAT.dark, post(r * 0.16, r * 0.34, f, y, x), box(0.03, 0.03, r * 2, f, y - r * 0.1, x, 0.008), box(r * 2, 0.03, 0.03, f, y - r * 0.1, x, 0.008));
  p.add(light, ringOn(r * 1.05, r * 0.022, 0, 0, 0).rotateX(Math.PI / 2).translate(x, y - r * 0.1, -f));
  const b = new Part(); for (let i = 0; i < 3; i++) b.add(MAT.steel, new THREE.BoxGeometry(r * 0.9, 0.012, r * 0.14).translate(r * 0.46, 0, 0).rotateY(i * TAU / 3));
  const blades = b.build(); blades.position.set(x, y + r * 0.14, -f); blades.name = "blades"; p.put(blades);
}
const eye = (p, light, f, y, x, r) => p.add(MAT.dark, turned([[r * 0.7, 0], [r * 1.25, -r * 0.5], [r * 1.35, 0], [r * 1.15, r * 0.35], [r * 0.95, r * 0.3], [r * 0.8, 0]], f, y, x)).add(light, at(new THREE.SphereGeometry(r * 0.88, 24, 16), f - r * 0.3, y, x)).add(MAT.void, at(new THREE.SphereGeometry(r * 0.3, 14, 10), f + r * 0.4, y, x));
const MODELS = {
  scout(light) {
    const p = new Part();
    p.add(MAT.white, at(new THREE.SphereGeometry(0.5, 32, 20, 0, TAU, 0, Math.PI * 0.46).scale(1, 0.85, 1), 0, 0.04)).add(MAT.gunmetal, at(new THREE.SphereGeometry(0.47, 32, 20).scale(1, 0.8, 1), 0, 0)).add(MAT.teal, ringOn(0.49, 0.045, 0).rotateX(Math.PI / 2));
    eye(p, light, 0.46, 0.0, 0, 0.17);
    for (const s of [1, -1]) { p.add(MAT.gunmetal, box(0.12, 0.08, 0.5, 0, 0.06, s * 0.62, 0.03)); rotor(p, 0, 0.1, s * 1.0, 0.34, MAT.teal, light); p.screws([0.2, 0.18, s * 0.42, 0.03], [-0.2, 0.18, s * 0.42, 0.03]); }
    p.add(MAT.steel, post(0.014, 0.4, -0.2, 0.56, 0.1)).add(light, at(new THREE.SphereGeometry(0.035, 10, 8), -0.2, 0.77, 0.1)).add(MAT.dark, rod(0.035, 0.4, 0.42, -0.3, 0), box(0.24, 0.12, 0.16, 0.2, -0.34, 0, 0.03));
    return p;
  },
  striker(light) {
    const p = new Part();
    p.add(MAT.orange, plate(rounded([[1.0, 0.0], [0.5, 0.16], [-0.3, 0.24], [-0.7, 0.1], [-0.7, -0.1], [0.4, -0.16]], 0.05), 0.34, { bevel: 0.08, segments: 3 }));
    for (const s of [1, -1]) {
      p.add(MAT.gunmetal, plate(rounded([[0.5, 0], [0.1, 0.95], [-0.5, 1.15], [-0.32, 0.5], [-0.5, 0]], 0.04), 0.06, { bevel: 0.02 }).rotateZ(-s * 1.2).translate(s * 0.1, 0.02, 0));
      p.add(light, plate([[0.3, 0.48], [0.12, 0.92], [0.06, 0.92], [0.24, 0.48]], 0.075, { bevel: 0.01 }).rotateZ(-s * 1.2).translate(s * 0.1, 0.02, 0));
      p.add(MAT.dark, turned([[0.04, 0.3], [0.13, 0.2], [0.15, -0.2], [0.11, -0.32], [0.08, -0.3]], -0.5, 0.0, s * 0.3)).add(light, rod(0.1, 0.02, -0.79, 0, s * 0.3)).add(MAT.steel, rod(0.025, 0.7, 0.6, -0.08, s * 0.24));
    }
    eye(p, light, 0.62, 0.02, 0, 0.13);
    p.add(MAT.black, plate(rounded([[-0.1, 0.2], [-0.4, 0.55], [-0.66, 0.55], [-0.6, 0.16]], 0.03), 0.05, { bevel: 0.015 }));
    return p;
  },
  heavy(light) {
    const p = new Part();
    p.add(MAT.navy, plate(rounded([[0.8, 0.3], [0.5, 0.75], [-0.6, 0.75], [-0.95, 0.2], [-0.8, -0.5], [0.4, -0.6], [0.8, -0.2]], 0.1), 1.3, { bevel: 0.16, segments: 3 })).add(MAT.gunmetal, box(0.9, 0.5, 1.9, -0.1, 0.05, 0, 0.08));
    eye(p, light, 0.9, 0.08, 0, 0.27); for (const s of [1, -1]) eye(p, light, 0.84, 0.42, s * 0.42, 0.08);
    for (const s of [1, -1]) {
      p.add(MAT.white, plate(rounded([[0.95, 0.2], [0.6, 0.85], [-0.5, 0.95], [-0.9, 0.3], [-0.6, -0.6], [0.5, -0.7]], 0.1), 0.14, { bevel: 0.05, x: s * 1.0, holes: [slot(-0.3, 0.4, 0.3, 0.16)] })).add(light, box(0.6, 0.08, 0.02, 0.05, 0.3, s * 0.99, 0.01));
      rotor(p, 0.35, 0.15, s * 1.55, 0.42, MAT.gunmetal, light); rotor(p, -0.65, 0.15, s * 1.55, 0.42, MAT.gunmetal, light);
      p.add(MAT.dark, tube(0.06, 0.11, 0.9, 0.9, -0.5, s * 0.45), rod(0.15, 0.4, 0.4, -0.5, s * 0.45)); p.screws([0.5, 0.6, s * 1.08, 0.05], [-0.5, 0.65, s * 1.08, 0.05], [0.4, -0.45, s * 1.08, 0.05], [-0.5, -0.4, s * 1.08, 0.05]);
    }
    return p;
  },
  boss(light) {
    const p = new Part();
    p.add(MAT.dark, plate(rounded([[2.2, 0], [1.3, 0.9], [-1.4, 1.1], [-2.4, 0.3], [-2.0, -0.7], [1.0, -0.9]], 0.15), 1.9, { bevel: 0.25, segments: 3 })).add(MAT.red, plate(rounded([[1.9, 0.25], [1.1, 1.08], [-1.3, 1.25], [-1.7, 0.8], [0.9, 0.6]], 0.1), 1.3, { bevel: 0.12 }));
    eye(p, light, 1.95, 0.05, 0, 0.5); for (let i = 0; i < 4; i++) eye(p, light, 1.72, 0.62 - Math.abs(i - 1.5) * 0.12, (i - 1.5) * 0.42, 0.11);
    for (const s of [1, -1]) {
      p.add(MAT.gunmetal, box(1.4, 0.35, 2.0, -0.2, 0.1, s * 1.9, 0.1)); rotor(p, 0.2, 0.2, s * 2.9, 0.8, MAT.red, light); rotor(p, -1.5, 0.3, s * 2.3, 0.6, MAT.gunmetal, light);
      for (let i = 0; i < 3; i++) p.add(MAT.steel, tube(0.05, 0.085, 1.5, 1.6, -0.75 - Math.sin(i * 2.1) * 0.11, s * 1.15 + Math.cos(i * 2.1) * 0.11)); p.add(MAT.dark, rod(0.24, 0.7, 0.7, -0.75, s * 1.15), ringOn(0.2, 0.03, 2.0, -0.75, s * 1.15));
      p.add(MAT.red, plate(rounded([[1.5, -0.2], [0.8, 0.9], [-0.9, 1.3], [-1.6, 0.5], [-1.2, -0.7], [0.8, -0.8]], 0.12), 0.18, { bevel: 0.06, x: s * 1.3, holes: [slot(-0.9, 0.5, 0.35, 0.22)] })).add(light, box(1.3, 0.1, 0.03, -0.2, 0.35, s * 1.29, 0.01));
      p.add(MAT.olive, rod(0.14, 0.9, 0.2, -0.35, s * 1.75), rod(0.14, 0.9, 0.2, -0.35, s * 2.1)).add(MAT.brass, ringOn(0.14, 0.02, 0.65, -0.35, s * 1.75), ringOn(0.14, 0.02, 0.65, -0.35, s * 2.1));
    }
    for (let i = 0; i < 5; i++) p.add(MAT.steel, post(0.02, 0.9 - i * 0.12, -1.2 - i * 0.16, 1.6, (i - 2) * 0.16));
    return p;
  },
};
const ringGeo = new THREE.PlaneGeometry(2, 2);
const ringShader = color => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { k: { value: 1 }, c: { value: new THREE.Color(color) }, hp: { value: 1 } },
  vertexShader: `varying vec2 u; void main() { u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 u; uniform float k, hp; uniform vec3 c; void main() { float r = length(u), a = fract(atan(u.x, u.y) / 6.28318 + 1.), w = fwidth(r);
    float ring = smoothstep(.925 - w, .925, r) * smoothstep(.965 + w, .965, r); float seg = step(.08, fract(a * 24.)); vec3 col = mix(vec3(1., .16, .2), c, smoothstep(.12, .5, k));
    float inner = smoothstep(.8 - w, .8, r) * smoothstep(.845 + w, .845, r) * step(a, hp) * step(hp, .999);
    gl_FragColor = vec4(mix(col, vec3(1.), inner), max(ring * seg * (a < k ? .8 : .08), inner * .8)); }` });
const cache = {};
export function makeDrone(kind) {
  const k = KINDS[kind];
  if (!cache[kind]) { const light = glow(k.color, 3); cache[kind] = { model: MODELS[kind](light).build(), light }; }
  const root = new THREE.Group(), body = cache[kind].model.clone(), light = cache[kind].light.clone(), blades = [];
  body.traverse(o => { if (o.material === cache[kind].light) o.material = light; if (o.name === "blades") blades.push(o); });
  const turn = new THREE.Group(); body.rotation.y = Math.PI; body.scale.setScalar(1.2); turn.add(body);   // models point -Z, lookAt points +Z
  const ring = new THREE.Mesh(ringGeo, ringShader(k.color)); ring.scale.setScalar(k.r * 1.42); ring.renderOrder = 7;
  root.add(turn);
  return { root, turn, ring, light, blades };
}

// ---- pickups: what you get, turning inside a bubble ----
export const POWERS = {
  laser:   { color: 0xff3d5a, name: "HELIX", tip: "BEAM RIFLE · hold to burn, mind the heat", secs: 18, gun: true },
  rockets: { color: 0x5dffa1, name: "ANVIL", tip: "ROCKETS · pull ALL the way", secs: 18, gun: true },
  rapid:   { color: 0xff9f1c, name: "HORNET", tip: "FULL AUTO · hold it ALL the way", secs: 14, gun: true },
  spread:  { color: 0x4df3ff, name: "MAULER", tip: "SHOTGUN · wide and heavy", secs: 15, gun: true },
  freeze:  { color: 0x9fd4ff, name: "FREEZE", tip: "drones locked", secs: 6 },
  nuke:    { color: 0xffe08a, name: "SHOCKWAVE", tip: "", },
  heart:   { color: 0xff6bd6, name: "SHIELD +1", tip: "" },
};
const inside = {
  freeze() { const p = new Part(), m = glow(0x9fd4ff, 1.6); for (let i = 0; i < 3; i++) { p.add(m, new THREE.BoxGeometry(0.07, 1.1, 0.07).rotateZ(i * Math.PI / 3)); for (const s of [1, -1]) for (const q of [1, -1]) p.add(m, new THREE.BoxGeometry(0.05, 0.26, 0.05).translate(0, 0.1, 0).rotateZ(q * 0.8).translate(0, s > 0 ? 0.32 : 0, 0).rotateZ(i * Math.PI / 3 + (s > 0 ? 0 : Math.PI)).translate(0, 0, 0)); } return p.build(); },
  nuke() { const p = new Part(); p.add(MAT.dark, new THREE.SphereGeometry(0.34, 24, 16)).add(glow(0xffb52e, 2.4), ringOn(0.36, 0.035, 0), ringOn(0.36, 0.035, 0).rotateY(Math.PI / 2), ringOn(0.36, 0.035, 0).rotateX(Math.PI / 2)); return p.build(); },
  heart() { const p = new Part(); p.add(MAT.white, plate(rounded([[0, 0.5], [0.42, 0.34], [0.38, -0.12], [0, -0.52], [-0.38, -0.12], [-0.42, 0.34]], 0.1), 0.16, { bevel: 0.05 })).add(glow(0xff6bd6, 2.4), box(0.42, 0.11, 0.2, 0, 0, 0, 0.02), box(0.11, 0.42, 0.2, 0, 0, 0, 0.02)); return p.build(); },
};
const bubble = color => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) } },
  vertexShader: `varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec3 n, v; uniform vec3 c; void main() { float f = pow(max(0., 1. - abs(dot(n, v))), 2.2); gl_FragColor = vec4(c * (f * 1.7 + .05), 1.); }` });
export function makePickup(kind) {
  const root = new THREE.Group(), item = new THREE.Group(), p = POWERS[kind];
  if (!cache[kind]) { const m = p.gun ? GUNS[kind]().root : inside[kind](); const hand = m.getObjectByName("hand"); if (hand) m.remove(hand); cache[kind] = m; }
  const model = cache[kind].clone(), size = new THREE.Box3().setFromObject(model), mid = size.getCenter(new THREE.Vector3()), s = 1.75 / size.getSize(new THREE.Vector3()).length();
  model.position.copy(mid).multiplyScalar(-s); model.scale.setScalar(s); item.add(model);
  root.add(item, new THREE.Mesh(new THREE.SphereGeometry(1.15, 36, 24), bubble(p.color)));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.022, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(1.6) })); root.add(halo);
  return { root, item, halo };
}
export { THREE };
