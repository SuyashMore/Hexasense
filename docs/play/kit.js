// A small hard-surface modelling kit: bevelled plates, tubes, rails and screws, and the materials they wear.
// Everything is laid out by (f, y, x): f forward toward the muzzle, y up, x to the right. Forward is -Z in the scene.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---- textures, painted once on canvases ----
function canvas(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d"), w, h);
  return c;
}
function tiled(c, color = false) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);

// Brushed metal: fine streaks with a few deeper scratches. Used for roughness and, faintly, for bump.
const brushed = tiled(canvas(512, 512, (g, w, h) => {
  g.fillStyle = "#a8a8a8"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    const v = rnd(120, 215) | 0;
    g.strokeStyle = `rgba(${v},${v},${v},.22)`; g.lineWidth = rnd(0.4, 1.3);
    const y = rnd(0, h), x = rnd(-80, w);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(20, 190), y + rnd(-0.6, 0.6)); g.stroke();
  }
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(245,245,245,${rnd(0.15, 0.5)})`; g.lineWidth = rnd(0.4, 1);
    const x = rnd(0, w), y = rnd(0, h), a = rnd(-0.5, 0.5), l = rnd(8, 60);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}));
// Cast polymer: a pebbled grain.
const grain = tiled(canvas(256, 256, (g, w, h) => {
  const d = g.createImageData(w, h);
  for (let i = 0; i < d.data.length; i += 4) { const v = rnd(110, 200); d.data.set([v, v, v, 255], i); }
  g.putImageData(d, 0, 0);
}));
// Grip stippling: raised diamonds.
const diamonds = tiled(canvas(256, 256, (g, w, h) => {
  g.fillStyle = "#333"; g.fillRect(0, 0, w, h);
  for (let y = 0; y <= 16; y++) for (let x = 0; x <= 16; x++) {
    const px = x * 16 + (y % 2) * 8, py = y * 16;
    const r = g.createRadialGradient(px, py, 0, px, py, 8);
    r.addColorStop(0, "#fff"); r.addColorStop(1, "#333");
    g.fillStyle = r; g.beginPath(); g.moveTo(px, py - 8); g.lineTo(px + 8, py); g.lineTo(px, py + 8); g.lineTo(px - 8, py); g.fill();
  }
}));

const metal = (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({
  color, metalness: 0.92, roughness, roughnessMap: brushed, bumpMap: brushed, bumpScale: 0.25, vertexColors: true, ...extra });
const paint = (color, extra = {}) => new THREE.MeshPhysicalMaterial({
  color, metalness: 0.25, roughness: 0.5, roughnessMap: brushed, clearcoat: 0.55, clearcoatRoughness: 0.3, vertexColors: true, ...extra });
export const glow = (color, power = 2.5) => new THREE.MeshStandardMaterial({ color: 0x050505, emissive: color, emissiveIntensity: power, roughness: 0.4 });

export const MAT = {
  black:   metal(0x2c3038, 0.62),
  gunmetal: metal(0x565d69, 0.5),
  steel:   metal(0xb9c0c9, 0.36),
  dark:    metal(0x14161a, 0.7),
  brass:   metal(0xd9a441, 0.34),
  copper:  metal(0xd07a4a, 0.34),
  polymer: new THREE.MeshStandardMaterial({ color: 0x24272d, roughness: 0.82, metalness: 0.05, bumpMap: grain, bumpScale: 0.35, vertexColors: true }),
  grip:    new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.9, metalness: 0, bumpMap: diamonds, bumpScale: 2.2, vertexColors: true }),
  rubber:  new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.95, bumpMap: grain, bumpScale: 0.3, vertexColors: true }),
  printed: new THREE.MeshStandardMaterial({ color: 0xf0a81c, roughness: 0.6, metalness: 0.02, bumpMap: brushed, bumpScale: 0.6, vertexColors: true }),
  orange:  paint(0xe8590c), teal: paint(0x12808a), red: paint(0xb3202c), white: paint(0xa9b0ba), pearl: paint(0x737b87), sand: paint(0x9b8a6c), olive: paint(0x59634a), navy: paint(0x27406e),
  void:    new THREE.MeshBasicMaterial({ color: 0x020203 }),
  glass:   new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
};

// ---- shapes ----
const X = new THREE.Vector3(1, 0, 0);
export const at = (geo, f = 0, y = 0, x = 0) => geo.translate(x, y, -f);

/** A side profile, [[f, y], ...], given thickness `width` and a bevelled edge. `holes` are profiles too. */
export function plate(points, width, { bevel = 0.02, holes = [], x = 0, segments = 2, curve = 8 } = {}) {
  const s = points instanceof THREE.Shape ? points : new THREE.Shape(points.map(p => new THREE.Vector2(...p)));
  s.holes.push(...holes.map(h => h instanceof THREE.Path ? h : new THREE.Path(h.map(p => new THREE.Vector2(...p)))));
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segments, curveSegments: curve });
  geo.translate(0, 0, -(width - bevel * 2) / 2).rotateY(Math.PI / 2).translate(x, 0, 0);
  geo.userData.worn = true;
  return geo;
}
/** A profile with rounded corners. */
export function rounded(points, r) {
  const s = new THREE.Shape(), n = points.length, v = i => new THREE.Vector2(...points[(i + n) % n]);
  for (let i = 0; i < n; i++) {
    const p = v(i), a = v(i - 1).sub(p), b = v(i + 1).sub(p), k = Math.min(r, a.length() / 2, b.length() / 2);
    const from = p.clone().add(a.setLength(k)), to = p.clone().add(b.setLength(k));
    i ? s.lineTo(from.x, from.y) : s.moveTo(from.x, from.y);
    s.quadraticCurveTo(p.x, p.y, to.x, to.y);
  }
  s.closePath();
  return s;
}
export function slot(f0, f1, y, h) {  // a pill-shaped hole
  const p = new THREE.Path(), r = h / 2;
  p.absarc(f1 - r, y, r, -Math.PI / 2, Math.PI / 2, false);
  p.absarc(f0 + r, y, r, Math.PI / 2, Math.PI * 1.5, false);
  p.closePath();
  return p;
}
export function box(l, h, w, f = 0, y = 0, x = 0, r = 0.015) {
  const geo = new RoundedBoxGeometry(w, h, l, 2, Math.min(r, l / 2.2, h / 2.2, w / 2.2));
  geo.userData.worn = true;
  return at(geo, f, y, x);
}
export const rod = (r, l, f = 0, y = 0, x = 0, r2 = r, seg = 32) => at(new THREE.CylinderGeometry(r2, r, l, seg).rotateX(-Math.PI / 2), f, y, x);
export const pin = (r, w, f = 0, y = 0, x = 0, seg = 20) => at(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2), f, y, x);
export const post = (r, h, f = 0, y = 0, x = 0, r2 = r, seg = 20) => at(new THREE.CylinderGeometry(r2, r, h, seg), f, y, x);
/** A turned part around the forward axis: [[radius, f], ...]. */
export const turned = (points, f = 0, y = 0, x = 0, seg = 40) =>
  at(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), seg).rotateX(-Math.PI / 2), f, y, x);
export const tube = (ri, ro, l, f = 0, y = 0, x = 0, seg = 40) =>
  turned([[ri, -l / 2], [ro - 0.01, -l / 2], [ro, -l / 2 + 0.01], [ro, l / 2 - 0.01], [ro - 0.01, l / 2], [ri, l / 2], [ri, -l / 2]], f, y, x, seg);
export const ringOn = (r, thick, f, y = 0, x = 0) => at(new THREE.TorusGeometry(r, thick, 10, 40), f, y, x);
export function cable(points, r = 0.02) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([f, y, x]) => new THREE.Vector3(x, y, -f))), 32, r, 10);
}
/** An accessory rail: a base with evenly spaced teeth, standing on y. */
export function rail(f0, f1, y, width = 0.2, up = 1) {
  const parts = [box(f1 - f0, 0.035, width * 0.72, (f0 + f1) / 2, y + 0.017 * up)];
  for (let f = f0 + 0.03; f < f1 - 0.02; f += 0.078)
    parts.push(plate([[f - 0.021, 0], [f + 0.021, 0], [f + 0.021, 0.042], [f - 0.021, 0.042]].map(([a, b]) => [a, y + (0.03 + b) * up]), width, { bevel: 0.007, segments: 1 }));
  return parts;
}
/** A hex-socket screw head on the gun's side (side = 1 right, -1 left): [metal, socket]. */
export const screw = (f, y, x, r = 0.03) => {
  const s = Math.sign(x) || 1;
  return [pin(r, 0.02, f, y, x), at(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.004, 6).rotateZ(Math.PI / 2), f, y, x + s * 0.0105)];
};

// ---- assembling ----
/** Texture coordinates from position, so every surface has the same grain whatever shape it came from; worn edges. */
function finish(geo) {
  const worn = geo.userData.worn;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, n = g.attributes.normal, count = p.count;
  const uv = new Float32Array(count * 2), color = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    let ax = 0, ay = 0, az = 0;
    for (let j = i; j < i + 3; j++) { ax += Math.abs(n.getX(j)); ay += Math.abs(n.getY(j)); az += Math.abs(n.getZ(j)); }
    for (let j = i; j < i + 3; j++) {
      const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
      uv[j * 2] = (az > ax && az > ay ? x : z) * 1.3; uv[j * 2 + 1] = (ay > ax && ay > az ? x : y) * 1.3;
      const edge = worn ? 1 - Math.max(Math.abs(n.getX(j)), Math.abs(n.getY(j)), Math.abs(n.getZ(j))) : 0;
      color.fill(1 + Math.min(1, edge * 3.2) * 0.9, j * 3, j * 3 + 3);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", p); out.setAttribute("normal", n);
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); out.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return out;
}

/** Collects shapes by material and merges them, so a part with hundreds of pieces draws in a handful of calls. */
export class Part {
  constructor() { this.bins = new Map(); this.extra = []; }
  add(material, ...geos) {
    if (!this.bins.has(material)) this.bins.set(material, []);
    this.bins.get(material).push(...geos.flat(3));
    return this;
  }
  /** The same pieces on both sides. */
  both(material, make) { return this.add(material, make(1), make(-1)); }
  screws(...list) { for (const s of list) { const [head, socket] = screw(...s); this.add(MAT.steel, head).add(MAT.void, socket); } return this; }
  put(object) { this.extra.push(object); return this; }
  build(pivot = [0, 0, 0]) {
    const group = new THREE.Group(), [f, y, x] = pivot;
    for (const [material, geos] of this.bins) {
      const geo = mergeGeometries(geos.map(finish));
      geo.translate(-x, -y, f);
      group.add(new THREE.Mesh(geo, material));
    }
    for (const o of this.extra) { o.position.x -= x; o.position.y -= y; o.position.z += f; group.add(o); }
    group.position.set(x, y, -f);
    return group;
  }
}

/** A printed marking on the gun's side. */
export function decal(w, h, f, y, x, paintIt, px = 512) {
  const t = new THREE.CanvasTexture(canvas(px, Math.round(px * h / w), paintIt));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({
    map: t, transparent: true, roughness: 0.6, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  m.position.set(x, y, -f);
  m.rotation.y = x >= 0 ? Math.PI / 2 : -Math.PI / 2;
  return m;
}
export const label = (big, small = "", color = "#dfe6ee") => (g, w, h) => {
  g.fillStyle = color; g.textBaseline = "middle";
  g.font = `800 ${h * (small ? 0.5 : 0.72)}px "Avenir Next", "Segoe UI", sans-serif`; g.letterSpacing = `${h * 0.06}px`;
  g.fillText(big, 4, h * (small ? 0.32 : 0.52));
  g.font = `500 ${h * 0.24}px ui-monospace, Menlo, monospace`;
  if (small) g.fillText(small, 6, h * 0.78);
};
export const hazard = (a = "#f2b01e", b = "#15161a") => (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b;
  for (let x = -h; x < w; x += h * 1.1) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h * 1.55, 0); g.lineTo(x + h * 0.55, h); g.fill(); }
};
/** A little lit screen whose picture can be redrawn. */
export function screen(w, h, f, y, x, px = 256) {
  const c = canvas(px, Math.round(px * h / w), () => {}), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  m.position.set(x, y, -f);
  m.userData.draw = fn => { fn(c.getContext("2d"), c.width, c.height); t.needsUpdate = true; };
  return m;
}
export { THREE, X };
