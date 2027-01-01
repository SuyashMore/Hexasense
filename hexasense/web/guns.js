// The five guns. Original designs, built from plates, tubes and screws (kit.js); no model files are loaded.
// Each returns { root, muzzle, update(s) } where s = { pull 0..1, recoil 0..1, charge, heat, loading, firing, ammo, t }.
import { THREE, MAT, Part, plate, rounded, slot, box, rod, pin, post, turned, tube, ringOn, cable, rail, glow, decal, label, hazard, screen, at } from "./kit.js";

const lerp = (a, b, k) => a + (b - a) * k;
const shift = (list, df, dy) => list.map(([f, y]) => [f + df, y + dy]);

// The trigger itself moves with the real one on the arm.
function triggerBlade(f, y, material = MAT.steel) {
  const blade = new Part().add(material, plate(rounded([[-0.05, 0.05], [0.05, 0.05], [0.045, -0.08], [0.085, -0.24], [0.05, -0.26], [-0.01, -0.12]], 0.02), 0.07, { bevel: 0.012 }))
    .add(MAT.dark, pin(0.02, 0.09, 0, 0.02)).build();
  blade.position.set(0, y, -f);
  blade.userData.pull = k => { blade.rotation.x = -k * 0.42; };
  return blade;
}
const guard = (f0, f1, y0, y1, t = 0.045, width = 0.11) => plate(rounded([[f0, y1], [f1, y1], [f1, y0 + 0.08], [f1 - 0.1, y0], [f0 + 0.06, y0], [f0, y0 + 0.12]], 0.06), width,
  { bevel: 0.014, holes: [rounded([[f0 + t, y1 - t * 0.6], [f1 - t, y1 - t * 0.6], [f1 - t, y0 + 0.1], [f1 - 0.12, y0 + t], [f0 + 0.08, y0 + t], [f0 + t, y0 + 0.13]], 0.05)] });

// The guns are held by a robot wrist like the arm's own: black servos in yellow printed brackets.
function robotHand() {
  const p = new Part();
  p.add(MAT.printed, box(0.5, 0.16, 0.46, -0.52, -0.98, 0, 0.05), box(0.14, 0.62, 0.44, -0.8, -0.72, 0, 0.05));
  p.both(MAT.printed, s => plate(rounded([[-0.86, -1.04], [-0.3, -1.04], [-0.05, -0.62], [-0.12, -0.5], [-0.42, -0.5], [-0.86, -0.44]], 0.06), 0.07, { bevel: 0.018, x: s * 0.215, holes: [slot(-0.62, -0.32, -0.8, 0.1)] }));
  p.add(MAT.rubber, box(0.46, 0.06, 0.34, -0.5, -0.88, 0, 0.02));
  // wrist servo
  p.add(MAT.dark, box(0.46, 0.5, 0.42, -0.72, -1.36, 0, 0.03), box(0.5, 0.05, 0.45, -0.72, -1.2, 0, 0.015), box(0.5, 0.05, 0.45, -0.72, -1.52, 0, 0.015));
  p.both(MAT.steel, s => [pin(0.13, 0.03, -0.62, -1.36, s * 0.225), pin(0.05, 0.05, -0.62, -1.36, s * 0.23)]);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) p.screws([-0.62 + Math.cos(i * 1.571 + 0.785) * 0.09, -1.36 + Math.sin(i * 1.571 + 0.785) * 0.09, s * 0.243, 0.018]);
  // forearm, running back out of view
  p.both(MAT.printed, s => plate(rounded([[-0.5, -1.24], [-0.5, -1.5], [-1.1, -1.8], [-2.7, -2.5], [-2.8, -2.2], [-1.2, -1.42], [-0.8, -1.2]], 0.07), 0.06, { bevel: 0.018, x: s * 0.27, holes: [slot(-1.02, -0.82, -1.42, 0.08)] }));
  p.add(MAT.printed, plate([[-1.1, -1.5], [-1.1, -1.76], [-2.7, -2.46], [-2.75, -2.24]], 0.5, { bevel: 0.03 }));
  p.both(MAT.steel, s => pin(0.07, 0.03, -1.35, -1.66, s * 0.305));
  p.add(MAT.rubber, cable([[-0.9, -1.3, 0.16], [-1.0, -1.1, 0.3], [-1.3, -1.25, 0.34], [-1.9, -1.8, 0.24], [-2.6, -2.1, 0.2]], 0.032));
  p.add(MAT.red, cable([[-0.9, -1.34, 0.1], [-1.05, -1.16, 0.22], [-1.35, -1.33, 0.25], [-1.9, -1.84, 0.17], [-2.6, -2.1, 0.13]], 0.016));
  const hand = p.build();
  hand.name = "hand";
  return hand;
}

function gun(build) {
  const root = new THREE.Group(), g = { root, muzzle: new THREE.Object3D(), update() {} };
  build(g, root);
  root.add(g.muzzle);
  root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

// ---- KESTREL: the sidearm. Coils along the barrel light up as a charged shot builds. ----
export const pistol = () => gun((g, root) => {
  const frame = new Part();
  frame.add(MAT.polymer, plate(rounded([[-0.72, 0.4], [-0.72, 0.28], [-0.62, 0.2], [-0.3, 0.12], [0.38, 0.12], [0.5, 0.16], [1.34, 0.16], [1.4, 0.22], [1.4, 0.4]], 0.03), 0.29, { bevel: 0.025 }));
  frame.add(MAT.polymer, plate(rounded([[-0.62, 0.24], [-0.02, 0.2], [-0.06, -0.06], [-0.12, -0.2], [-0.3, -0.98], [-0.84, -0.9], [-0.66, -0.3], [-0.7, 0.05]], 0.06), 0.27, { bevel: 0.05, segments: 4 }));
  frame.both(MAT.grip, s => plate(rounded([[-0.58, 0.0], [-0.16, -0.02], [-0.36, -0.84], [-0.76, -0.78], [-0.6, -0.28]], 0.05), 0.03, { bevel: 0.012, x: s * 0.137 }));
  frame.add(MAT.grip, box(0.05, 0.62, 0.16, -0.24, -0.5, 0, 0.02).rotateX(0));
  frame.add(MAT.black, guard(-0.08, 0.52, -0.24, 0.16), box(0.62, 0.07, 0.31, -0.57, -0.97, 0, 0.03));
  frame.add(MAT.black, ...rail(0.62, 1.3, 0.16, 0.2, -1));
  // controls and pins
  frame.both(MAT.steel, s => [box(0.3, 0.05, 0.03, 0.02, 0.33, s * 0.15, 0.012), box(0.1, 0.07, 0.04, -0.1, 0.31, s * 0.152, 0.014)]);
  for (let i = 0; i < 4; i++) frame.both(MAT.dark, s => box(0.012, 0.06, 0.012, -0.13 + i * 0.022, 0.31, s * 0.172, 0.003));
  frame.both(MAT.black, s => [pin(0.055, 0.03, -0.08, 0.05, s * 0.14), pin(0.035, 0.012, -0.08, 0.05, s * 0.158)]);
  frame.screws([-0.5, 0.2, 0.15, 0.028], [-0.5, 0.2, -0.15, 0.028], [0.3, 0.2, 0.15, 0.024], [0.3, 0.2, -0.15, 0.024], [1.24, 0.28, 0.15, 0.022], [1.24, 0.28, -0.15, 0.022], [-0.5, -0.1, 0.158, 0.024], [-0.5, -0.1, -0.158, 0.024], [-0.56, -0.74, 0.158, 0.024], [-0.56, -0.74, -0.158, 0.024]);
  // light module under the barrel
  frame.add(MAT.black, box(0.5, 0.17, 0.2, 0.98, 0.0, 0, 0.03), rod(0.085, 0.1, 1.26, 0.0), tube(0.07, 0.095, 0.08, 1.32, 0.0));
  frame.both(MAT.gunmetal, s => box(0.3, 0.04, 0.012, 0.95, 0.02, s * 0.102, 0.005));
  frame.add(glow(0x9fe8ff, 1.6), rod(0.07, 0.01, 1.325, 0.0));
  // barrel and coils
  frame.add(MAT.steel, tube(0.062, 0.095, 1.62, 0.72, 0.6), rod(0.03, 1.3, 0.68, 0.47));
  frame.add(MAT.void, rod(0.06, 0.01, 1.44, 0.6));
  const coil = glow(0x35d6ff, 0.5);
  for (let f = 0.52; f < 1.2; f += 0.095) frame.add(coil, ringOn(0.1, 0.014, f, 0.6));
  frame.put(decal(0.46, 0.11, 0.9, 0.285, 0.1465, label("KESTREL", "HX-09  CAL .45 COIL")));
  frame.put(decal(0.3, 0.07, 1.02, -0.045, -0.1015, label("600 LM", "", "#8a94a3")));
  root.add(frame.build());

  const slide = new Part();
  const side = [[-0.8, 0.42], [1.42, 0.42], [1.42, 0.68], [1.3, 0.79], [-0.68, 0.79], [-0.8, 0.72]];
  const windows = [slot(0.48, 0.7, 0.63, 0.1), slot(0.75, 0.97, 0.63, 0.1), slot(1.02, 1.24, 0.63, 0.1)];
  slide.both(MAT.gunmetal, s => plate(rounded(side, 0.03), 0.075, { bevel: 0.02, x: s * 0.13, holes: windows }));
  slide.add(MAT.gunmetal, box(0.95, 0.06, 0.24, -0.3, 0.765, 0), box(0.2, 0.06, 0.24, 1.3, 0.752, 0), box(0.1, 0.36, 0.24, -0.74, 0.6, 0), box(0.72, 0.045, 0.07, 0.84, 0.775, 0));
  slide.add(MAT.black, box(0.3, 0.05, 0.13, 0.28, 0.768, 0.05));
  slide.add(MAT.steel, box(0.28, 0.14, 0.03, 0.28, 0.69, 0.158, 0.01));       // the chamber in its port
  slide.add(MAT.dark, box(0.1, 0.03, 0.02, 0.1, 0.7, 0.172, 0.006));
  for (let i = 0; i < 9; i++) slide.both(MAT.black, s => plate(shift([[0, 0], [0.02, 0], [0.075, 0.27], [0.055, 0.27]], -0.72 + i * 0.045, 0.46), 0.014, { bevel: 0.004, segments: 1, x: s * 0.17 }));
  for (let i = 0; i < 4; i++) slide.both(MAT.black, s => plate(shift([[0, 0], [0.02, 0], [0.04, 0.1], [0.02, 0.1]], 1.26 + i * 0.035, 0.46), 0.014, { bevel: 0.004, segments: 1, x: s * 0.17 }));
  slide.both(MAT.orange, s => box(0.9, 0.022, 0.01, 0.72, 0.5, s * 0.168, 0.004));
  // sights
  slide.add(MAT.black, plate([[-0.72, 0.79], [-0.52, 0.79], [-0.58, 0.9], [-0.7, 0.9]], 0.22, { bevel: 0.01 }), plate([[1.18, 0.78], [1.36, 0.78], [1.3, 0.89], [1.24, 0.89]], 0.06, { bevel: 0.008 }));
  slide.both(glow(0x7dff6b, 1.8), s => rod(0.017, 0.01, -0.705, 0.86, s * 0.06)).add(glow(0xff8a3d, 2), rod(0.016, 0.01, 1.235, 0.865));
  // compensator
  slide.add(MAT.black, plate(rounded([[1.44, 0.44], [1.66, 0.48], [1.66, 0.74], [1.44, 0.78]], 0.03), 0.3, { bevel: 0.025, holes: [slot(1.49, 1.61, 0.69, 0.05)] }), tube(0.07, 0.1, 0.03, 1.665, 0.6));
  slide.add(MAT.void, rod(0.07, 0.01, 1.67, 0.6));
  slide.screws([1.55, 0.53, 0.151, 0.022], [1.55, 0.53, -0.151, 0.022]);
  slide.put(decal(0.36, 0.1, -0.06, 0.62, -0.1695, label("HEXA", "SENSE ARMS", "#aeb8c4")));
  const moving = slide.build();
  root.add(moving);
  const hammer = new Part().add(MAT.steel, plate(rounded([[-0.05, -0.04], [0.06, -0.04], [0.02, 0.17], [-0.07, 0.2], [-0.1, 0.14]], 0.02), 0.07, { bevel: 0.012 })).build();
  hammer.position.set(0, 0.5, 0.83);
  const blade = triggerBlade(0.16, 0.08);
  root.add(hammer, blade, robotHand());
  g.muzzle.position.set(0, 0.6, -1.72);
  g.update = s => {
    moving.position.z = s.recoil * 0.34;
    hammer.rotation.x = lerp(0, -0.7, Math.max(s.pull * 0.9, s.recoil));
    blade.userData.pull(s.pull);
    coil.emissiveIntensity = 0.5 + s.charge * 9 + (s.charge >= 1 ? Math.sin(s.t * 30) * 2 : 0) + s.recoil * 6;
  };
});

// ---- HORNET: the automatic rifle. ----
export const rifle = () => gun((g, root) => {
  const p = new Part();
  // receivers
  p.add(MAT.gunmetal, plate(rounded([[-1.0, 0.36], [0.72, 0.36], [0.72, 0.84], [-0.9, 0.84], [-1.0, 0.76]], 0.04), 0.3, { bevel: 0.03 }));
  p.add(MAT.black, plate(rounded([[-1.0, 0.4], [-1.0, 0.2], [-0.72, 0.1], [0.14, 0.1], [0.2, -0.02], [0.68, -0.02], [0.74, 0.1], [0.74, 0.4]], 0.04), 0.27, { bevel: 0.03 }));
  p.both(MAT.orange, s => plate(rounded([[-0.9, 0.74], [-0.9, 0.6], [-0.4, 0.6], [-0.3, 0.48], [0.1, 0.48], [0.1, 0.56], [-0.22, 0.56], [-0.34, 0.74]], 0.02), 0.014, { bevel: 0.005, x: s * 0.154 }));
  // grip, guard, magazine well
  p.add(MAT.polymer, plate(rounded([[-0.66, 0.16], [-0.14, 0.14], [-0.18, -0.1], [-0.38, -0.88], [-0.84, -0.82], [-0.66, -0.2]], 0.07), 0.24, { bevel: 0.05, segments: 4 }));
  p.both(MAT.grip, s => plate(rounded([[-0.58, 0.0], [-0.24, -0.06], [-0.44, -0.78], [-0.76, -0.74], [-0.58, -0.2]], 0.05), 0.02, { bevel: 0.008, x: s * 0.122 }));
  p.add(MAT.black, guard(-0.16, 0.26, -0.24, 0.12), plate(rounded([[0.22, 0.06], [0.7, 0.06], [0.74, -0.16], [0.26, -0.16]], 0.03), 0.25, { bevel: 0.03 }));
  // magazine: curved, ribbed, with a window showing the rounds
  const mag = (w, grow = 0) => { const s = new THREE.Shape(); s.moveTo(0.29 - grow, -0.1); s.quadraticCurveTo(0.32, -0.6, 0.5, -1.06 - grow); s.lineTo(0.92 + grow, -0.94 - grow); s.quadraticCurveTo(0.72, -0.54, 0.69 + grow, -0.1); s.closePath(); return plate(s, w, { bevel: 0.025, curve: 14 }); };
  p.add(MAT.polymer, mag(0.19)); p.add(MAT.black, box(0.52, 0.07, 0.23, 0.71, -1.02, 0, 0.02).rotateX(0));
  for (let i = 0; i < 6; i++) p.both(MAT.polymer, s => box(0.3, 0.022, 0.016, 0.52 + i * i * 0.0065, -0.26 - i * 0.13, s * 0.098, 0.006));
  for (let i = 0; i < 7; i++) p.both(MAT.brass, s => rod(0.026, 0.2, 0.52 + i * i * 0.005, -0.32 - i * 0.085, s * 0.086, 0.02, 14));
  // barrel, gas block, muzzle brake
  p.add(MAT.steel, tube(0.045, 0.075, 1.5, 2.0, 0.6), turned([[0.075, -0.1], [0.11, -0.08], [0.11, 0.08], [0.075, 0.1]], 2.18, 0.6));
  p.add(MAT.dark, turned([[0.05, -0.24], [0.1, -0.24], [0.115, -0.2], [0.115, 0.2], [0.095, 0.24], [0.05, 0.24]], 2.86, 0.6));
  for (let i = 0; i < 4; i++) p.add(MAT.void, box(0.035, 0.05, 0.24, 2.74 + i * 0.08, 0.63, 0, 0.01)).add(MAT.steel, ringOn(0.113, 0.006, 2.7 + i * 0.08, 0.6));
  p.add(MAT.void, rod(0.05, 0.01, 3.098, 0.6));
  // handguard: a vented cage over the barrel, lit from inside
  const vents = y => [0, 1, 2, 3].map(i => slot(0.86 + i * 0.31, 1.1 + i * 0.31, y, 0.085));
  p.both(MAT.black, s => plate(rounded([[0.74, 0.4], [2.02, 0.44], [2.12, 0.52], [2.12, 0.74], [2.04, 0.82], [0.74, 0.84]], 0.04), 0.04, { bevel: 0.014, x: s * 0.14, holes: [...vents(0.56), ...vents(0.7)] }));
  p.add(MAT.black, box(1.34, 0.04, 0.26, 1.42, 0.83), box(1.28, 0.04, 0.26, 1.4, 0.43));
  const core = glow(0xff7a1a, 1.2);
  p.add(core, rod(0.088, 1.2, 1.42, 0.6));
  for (let i = 0; i < 8; i++) p.add(MAT.dark, ringOn(0.092, 0.012, 0.86 + i * 0.16, 0.6));
  p.add(MAT.black, ...rail(-0.82, 2.02, 0.85), ...rail(1.1, 1.9, 0.41, 0.18, -1));
  // angled foregrip
  p.add(MAT.polymer, plate(rounded([[1.2, 0.34], [1.8, 0.34], [1.66, 0.14], [1.4, 0.06], [1.26, 0.16]], 0.05), 0.17, { bevel: 0.04 }));
  // stock tube and butt
  p.add(MAT.steel, rod(0.1, 0.7, -1.3, 0.56)); for (let i = 0; i < 6; i++) p.add(MAT.dark, ringOn(0.1, 0.012, -1.1 - i * 0.09, 0.56));
  p.add(MAT.polymer, plate(rounded([[-1.4, 0.72], [-1.4, 0.4], [-1.62, 0.16], [-1.96, 0.1], [-1.96, 0.76]], 0.05), 0.2, { bevel: 0.04, holes: [slot(-1.86, -1.58, 0.36, 0.12)] }), box(0.06, 0.68, 0.22, -1.98, 0.43, 0, 0.02));
  // pins, screws, selector
  p.screws(...[1, -1].flatMap(s => [[-0.8, 0.28, s * 0.14, 0.03], [0.62, 0.24, s * 0.14, 0.03], [0.0, 0.2, s * 0.14, 0.022], [-0.28, 0.2, s * 0.14, 0.022], [0.84, 0.48, s * 0.166, 0.022], [2.02, 0.56, s * 0.166, 0.022], [0.84, 0.78, s * 0.166, 0.022], [1.94, 0.77, s * 0.166, 0.022]]));
  p.both(MAT.steel, s => [pin(0.05, 0.03, -0.5, 0.28, s * 0.145), box(0.17, 0.04, 0.02, -0.44, 0.29, s * 0.165, 0.01)]);
  p.add(MAT.dark, box(0.46, 0.17, 0.012, 0.18, 0.67, 0.152, 0.01));  // ejection port
  // holographic sight
  p.add(MAT.black, box(0.5, 0.09, 0.26, 0.0, 0.97, 0, 0.02));
  p.both(MAT.black, s => plate(rounded([[-0.2, 0.98], [0.24, 0.98], [0.24, 1.38], [0.1, 1.38], [-0.02, 1.12], [-0.2, 1.1]], 0.03), 0.03, { bevel: 0.01, x: s * 0.145 })).add(MAT.black, box(0.14, 0.03, 0.31, 0.17, 1.385));
  p.both(MAT.steel, s => pin(0.035, 0.03, -0.14, 0.97, s * 0.14)).add(MAT.glass, box(0.012, 0.34, 0.26, 0.18, 1.2));
  p.put(decal(0.42, 0.12, 0.42, 0.24, 0.1365, label("HORNET", "HX-556 AUTO"))); p.put(decal(0.42, 0.12, 0.42, 0.24, -0.1365, label("HORNET", "HX-556 AUTO")));
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.058, 40), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  reticle.position.set(0, 1.2, -0.17); reticle.add(new THREE.Mesh(new THREE.CircleGeometry(0.008, 16), reticle.material));
  p.put(reticle);
  const counter = screen(0.2, 0.12, -0.262, 0.99, 0, 160);
  p.put(counter);
  root.add(p.build());

  const bolt = new Part().add(MAT.steel, box(0.4, 0.12, 0.02, 0.2, 0.67, 0.158, 0.008)).add(MAT.dark, box(0.07, 0.06, 0.16, 0.02, 0.7, 0.22, 0.02), box(0.012, 0.05, 0.02, 0.3, 0.67, 0.166, 0.003)).build();
  const blade = triggerBlade(0.06, 0.06, MAT.orange);
  root.add(bolt, blade, robotHand());
  g.muzzle.position.set(0, 0.6, -3.12);
  let shown = -1, warmth = 0;
  g.update = s => {
    bolt.position.z = s.recoil * 0.3;
    blade.userData.pull(s.pull);
    warmth = lerp(warmth, s.firing ? 1 : 0, s.firing ? 0.02 : 0.01);
    core.emissiveIntensity = 0.6 + warmth * 3.4;
    if (s.ammo !== shown) {
      shown = s.ammo;
      counter.userData.draw((c, w, h) => { c.fillStyle = "#0b0502"; c.fillRect(0, 0, w, h); c.fillStyle = "#ff9a3d"; c.font = `800 ${h * 0.8}px ui-monospace, Menlo`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(s.ammo).padStart(2, "0"), w / 2, h * 0.56); });
    }
  };
});

// ---- MAULER: a pump shotgun. The fore-end racks after each shot. ----
export const shotgun = () => gun((g, root) => {
  const p = new Part();
  p.add(MAT.gunmetal, plate(rounded([[-0.9, 0.5], [-0.74, 0.16], [-0.3, 0.1], [0.7, 0.1], [0.84, 0.2], [0.84, 0.8], [-0.62, 0.8], [-0.9, 0.66]], 0.05), 0.33, { bevel: 0.04, segments: 3 }));
  p.both(MAT.black, s => plate(rounded([[-0.62, 0.68], [-0.62, 0.52], [-0.3, 0.34], [0.72, 0.34], [0.72, 0.68]], 0.03), 0.02, { bevel: 0.008, x: s * 0.168 }));
  // grip
  p.add(MAT.sand, plate(rounded([[-0.8, 0.36], [-0.2, 0.16], [-0.2, -0.04], [-0.42, -0.86], [-0.9, -0.78], [-0.74, -0.16], [-0.88, 0.1]], 0.08), 0.25, { bevel: 0.055, segments: 4 }));
  p.both(MAT.grip, s => plate(rounded([[-0.62, -0.04], [-0.28, -0.1], [-0.48, -0.76], [-0.8, -0.7], [-0.64, -0.2]], 0.05), 0.02, { bevel: 0.008, x: s * 0.126 }));
  p.add(MAT.black, guard(-0.2, 0.36, -0.28, 0.12, 0.05, 0.13));
  // twin tubes, clamp, vented rib
  p.add(MAT.steel, tube(0.1, 0.135, 2.5, 2.0, 0.64), turned([[0.1, -0.08], [0.16, -0.08], [0.17, 0.06], [0.145, 0.08], [0.1, 0.08]], 3.22, 0.64));
  p.add(MAT.void, rod(0.1, 0.01, 3.24, 0.64));
  p.add(MAT.black, rod(0.115, 2.2, 1.9, 0.32), turned([[0, 0.08], [0.09, 0.06], [0.125, -0.02], [0.125, -0.12], [0, -0.12]], 3.06, 0.32));
  for (let i = 0; i < 3; i++) p.add(MAT.steel, ringOn(0.126, 0.008, 2.96 + i * 0.035, 0.32));
  p.add(MAT.gunmetal, plate(rounded([[2.72, 0.18], [2.86, 0.18], [2.86, 0.8], [2.72, 0.8]], 0.03), 0.32, { bevel: 0.03 }));
  p.add(MAT.black, box(2.1, 0.03, 0.08, 1.9, 0.83)); for (let i = 0; i < 14; i++) p.add(MAT.black, box(0.05, 0.05, 0.06, 0.95 + i * 0.145, 0.795, 0, 0.008));
  // heat shield
  const holes = []; for (let i = 0; i < 11; i++) for (let j = 0; j < 2; j++) holes.push(slot(0.94 + i * 0.16 + j * 0.05, 1.04 + i * 0.16 + j * 0.05, 0.58 + j * 0.11, 0.06));
  p.both(MAT.red, s => plate(rounded([[0.86, 0.5], [2.68, 0.5], [2.68, 0.7], [2.6, 0.77], [0.86, 0.77]], 0.03), 0.02, { bevel: 0.007, x: s * 0.155, holes }));
  // shells on the side, and one being fed below
  p.add(MAT.black, box(0.94, 0.1, 0.03, 0.1, 0.5, -0.19, 0.01));
  for (let i = 0; i < 6; i++) { const f = -0.28 + i * 0.15;
    p.add(MAT.red, post(0.058, 0.34, f, 0.56, -0.235)).add(MAT.brass, post(0.061, 0.11, f, 0.36, -0.235), post(0.068, 0.015, f, 0.3, -0.235)).add(MAT.black, box(0.02, 0.1, 0.1, f + 0.075, 0.5, -0.22, 0.006)).add(MAT.steel, post(0.02, 0.01, f, 0.29, -0.235)); }
  p.add(MAT.dark, box(0.44, 0.19, 0.012, 0.32, 0.62, 0.176, 0.01)).add(MAT.brass, rod(0.06, 0.1, 0.16, 0.62, 0.15)).add(MAT.red, rod(0.056, 0.24, 0.33, 0.62, 0.15));
  // sights: ghost ring and a bright bead
  p.add(MAT.black, ...rail(-0.5, 0.78, 0.81), ringOn(0.085, 0.02, -0.34, 1.0), box(0.1, 0.06, 0.16, -0.34, 0.9));
  p.both(MAT.black, s => plate([[-0.42, 0.88], [-0.26, 0.88], [-0.3, 1.06], [-0.38, 1.06]], 0.025, { bevel: 0.006, x: s * 0.115 }));
  p.add(MAT.black, plate([[2.9, 0.78], [3.12, 0.78], [3.06, 0.95], [3.0, 0.95]], 0.05, { bevel: 0.01 })).add(glow(0x4df3ff, 2.2), rod(0.022, 0.02, 3.0, 0.94));
  // stock stub, pins, screws
  p.add(MAT.sand, plate(rounded([[-0.84, 0.72], [-0.8, 0.36], [-1.5, 0.1], [-2.1, 0.02], [-2.1, 0.62], [-1.3, 0.66]], 0.07), 0.25, { bevel: 0.055, segments: 3 })).add(MAT.rubber, box(0.1, 0.64, 0.26, -2.13, 0.32, 0, 0.03));
  p.screws(...[1, -1].flatMap(s => [[-0.62, 0.3, s * 0.168, 0.032], [0.02, 0.2, s * 0.168, 0.028], [0.62, 0.2, s * 0.168, 0.032], [0.92, 0.535, s * 0.167, 0.018], [2.62, 0.535, s * 0.167, 0.018], [2.79, 0.3, s * 0.162, 0.03], [2.79, 0.5, s * 0.162, 0.03]]));
  p.put(decal(0.5, 0.14, -0.24, 0.46, 0.1805, label("MAULER", "HX-12  3 IN. MAG")));
  root.add(p.build());

  const pump = new Part();
  pump.add(MAT.sand, plate(rounded([[1.1, 0.14], [1.2, 0.08], [2.0, 0.08], [2.1, 0.16], [2.1, 0.42], [2.0, 0.48], [1.2, 0.48], [1.1, 0.42]], 0.05), 0.33, { bevel: 0.07, segments: 4 }));
  for (let i = 0; i < 10; i++) pump.add(MAT.rubber, plate(rounded([[0, 0.065], [0.035, 0.065], [0.035, 0.43], [0, 0.43]].map(([f, y]) => [f + 1.2 + i * 0.08, y]), 0.012), 0.35, { bevel: 0.05, segments: 3 }));
  pump.both(MAT.steel, s => box(0.6, 0.03, 0.015, 0.9, 0.3, s * 0.15, 0.005));
  const fore = pump.build(), blade = triggerBlade(0.08, 0.06);
  root.add(fore, blade, robotHand());
  g.muzzle.position.set(0, 0.64, -3.28);
  g.update = s => {
    const k = 1 - s.loading;  // 0 just fired .. 1 ready: back, then forward
    fore.position.z = s.loading > 0 ? Math.sin(Math.min(1, Math.max(0, (k - 0.3) / 0.6)) * Math.PI) * 0.42 : 0;
    blade.userData.pull(s.pull);
  };
});

// ---- ANVIL: the rocket launcher. ----
function rocketBody(fins = true) {
  const r = new Part();
  r.add(MAT.olive, rod(0.15, 0.7, 0, 0)).add(MAT.red, turned([[0.15, 0], [0.145, 0.1], [0.11, 0.24], [0.05, 0.34], [0, 0.36]], 0.35, 0)).add(MAT.brass, ringOn(0.15, 0.012, 0.34, 0), ringOn(0.15, 0.012, -0.2, 0));
  r.add(MAT.dark, turned([[0.06, 0], [0.11, -0.12], [0.1, -0.12], [0.05, 0]], -0.35, 0));
  for (let i = 0; i < (fins ? 4 : 0); i++) r.add(MAT.steel, plate([[-0.34, 0.13], [-0.12, 0.13], [-0.26, 0.27], [-0.4, 0.27]], 0.018, { bevel: 0.005 }).rotateZ(i * Math.PI / 2 + Math.PI / 4));
  return r.build();
}
export const rocketModel = rocketBody;
export const launcher = () => gun((g, root) => {
  const p = new Part(), y = 0.86;
  // main tube with ribs and a flared exhaust
  p.add(MAT.olive, turned([[0.24, -1.7], [0.31, -1.7], [0.31, 1.95], [0.24, 1.95]], 0.5, y, 0, 56));
  p.add(MAT.dark, turned([[0.24, -0.4], [0.4, -0.42], [0.42, -0.38], [0.33, -0.02], [0.33, 0.05], [0.24, 0.05]], -1.2, y, 0, 56));
  p.add(MAT.void, turned([[0.238, -1.7], [0.238, 1.3]], 0.5, y, 0, 40));
  for (let i = 0; i < 6; i++) p.add(MAT.gunmetal, turned([[0.31, -0.03], [0.335, -0.02], [0.335, 0.02], [0.31, 0.03]], 1.1 + i * 0.1, y, 0, 56));
  p.add(MAT.gunmetal, turned([[0.24, -0.22], [0.36, -0.22], [0.38, -0.18], [0.38, 0.12], [0.34, 0.18], [0.24, 0.18]], 2.34, y, 0, 56), turned([[0.31, -0.06], [0.35, -0.05], [0.35, 0.05], [0.31, 0.06]], -0.5, y, 0, 56), turned([[0.31, -0.06], [0.35, -0.05], [0.35, 0.05], [0.31, 0.06]], 0.78, y, 0, 56));
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; p.add(MAT.steel, rod(0.022, 0.02, 2.53, y + Math.sin(a) * 0.31, Math.cos(a) * 0.31, 0.022, 6)); }
  const band = new THREE.CanvasTexture((() => { const c = document.createElement("canvas"); c.width = 1024; c.height = 64; hazard()(c.getContext("2d"), 1024, 64); return c; })());
  band.colorSpace = THREE.SRGBColorSpace;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.383, 0.383, 0.16, 56, 1, true).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: band, roughness: 0.55, metalness: 0.2 }));
  stripe.position.set(0, y, -2.31); p.put(stripe);
  // body under the tube
  p.add(MAT.black, plate(rounded([[-0.82, 0.62], [-0.82, 0.3], [-0.6, 0.12], [0.34, 0.12], [0.5, 0.24], [1.0, 0.24], [1.1, 0.34], [1.1, 0.62]], 0.05), 0.34, { bevel: 0.04, segments: 3 }));
  p.both(MAT.olive, s => plate(rounded([[-0.7, 0.54], [-0.7, 0.34], [-0.5, 0.2], [0.26, 0.2], [0.42, 0.32], [0.96, 0.32], [0.96, 0.54]], 0.04), 0.02, { bevel: 0.008, x: s * 0.175, holes: [slot(0.5, 0.88, 0.43, 0.1)] }));
  p.both(glow(0x5dffa1, 1.6), s => box(0.34, 0.03, 0.01, 0.69, 0.43, s * 0.174, 0.004));
  p.add(MAT.polymer, plate(rounded([[-0.68, 0.2], [-0.12, 0.16], [-0.16, -0.08], [-0.36, -0.88], [-0.84, -0.82], [-0.66, -0.2]], 0.07), 0.25, { bevel: 0.05, segments: 4 }));
  p.both(MAT.grip, s => plate(rounded([[-0.58, 0.0], [-0.22, -0.06], [-0.42, -0.78], [-0.76, -0.74], [-0.58, -0.2]], 0.05), 0.02, { bevel: 0.008, x: s * 0.126 }));
  p.add(MAT.black, guard(-0.14, 0.36, -0.28, 0.14, 0.05, 0.13));
  // fore grip, hoses
  p.add(MAT.polymer, plate(rounded([[1.3, 0.54], [1.66, 0.54], [1.6, 0.3], [1.66, -0.2], [1.36, -0.2], [1.4, 0.3]], 0.05), 0.2, { bevel: 0.045, segments: 3 }));
  for (let i = 0; i < 5; i++) p.add(MAT.rubber, box(0.3, 0.035, 0.22, 1.5, 0.24 - i * 0.09, 0, 0.015));
  p.add(MAT.rubber, cable([[-0.7, 0.44, 0.19], [-0.9, 0.5, 0.36], [-0.6, 0.72, 0.4], [-0.3, 0.84, 0.36]], 0.03), cable([[1.0, 0.44, -0.19], [1.2, 0.46, -0.36], [1.5, 0.66, -0.38], [1.9, 0.8, -0.35]], 0.03));
  p.add(MAT.brass, rod(0.045, 0.08, -0.3, 0.84, 0.35), rod(0.045, 0.08, 1.88, 0.8, -0.35));
  // sight unit with a screen facing the player
  p.add(MAT.black, box(0.44, 0.3, 0.3, 0.1, 1.38, -0.16, 0.04), box(0.3, 0.1, 0.12, 0.1, 1.2, -0.1, 0.02), tube(0.07, 0.1, 0.12, 0.36, 1.4, -0.16)).add(MAT.glass, rod(0.07, 0.01, 0.41, 1.4, -0.16));
  p.both(MAT.gunmetal, s => box(0.3, 0.03, 0.012, 0.1, 1.46, -0.16 + s * 0.152, 0.005));
  const view = screen(0.24, 0.2, -0.126, 1.38, -0.16, 200); p.put(view);
  p.add(MAT.black, ...rail(0.5, 1.0, 1.17, 0.16)); p.both(MAT.steel, s => box(0.5, 0.05, 0.03, -0.9, 1.2, s * 0.08, 0.01));
  p.screws(...[1, -1].flatMap(s => [[-0.6, 0.44, s * 0.188, 0.028], [-0.36, 0.28, s * 0.188, 0.028], [0.2, 0.28, s * 0.188, 0.028], [0.42, 0.46, s * 0.188, 0.024], [0.92, 0.5, s * 0.188, 0.024]]));
  p.put(decal(0.62, 0.16, -0.12, 0.43, 0.1895, label("ANVIL", "HX-RL  CLEAR BACKBLAST", "#e9edc9"))); p.put(decal(0.62, 0.16, -0.12, 0.43, -0.1895, label("ANVIL", "HX-RL  CLEAR BACKBLAST", "#e9edc9")));
  root.add(p.build());
  const round = rocketBody(false); round.scale.setScalar(1.45); round.position.y = y;
  const blade = triggerBlade(0.08, 0.06, MAT.red);
  root.add(round, blade, robotHand());
  g.muzzle.position.set(0, y, -2.62);
  let drawn = "";
  g.update = s => {
    const k = 1 - s.loading;
    round.visible = k > 0.25;
    round.position.z = lerp(1.4, -2.0, Math.min(1, Math.max(0, (k - 0.25) / 0.6)) ** 0.5);
    blade.userData.pull(s.pull);
    const now = s.loading > 0 ? "load" : "ready";
    if (now !== drawn) { drawn = now; view.userData.draw((c, w, h) => {
      const col = now === "ready" ? "#5dffa1" : "#ffb02e";
      c.fillStyle = "#031008"; c.fillRect(0, 0, w, h); c.strokeStyle = c.fillStyle = col; c.lineWidth = 3;
      c.strokeRect(w * 0.3, h * 0.22, w * 0.4, h * 0.42); c.beginPath(); c.moveTo(w / 2, h * 0.1); c.lineTo(w / 2, h * 0.76); c.moveTo(w * 0.15, h * 0.43); c.lineTo(w * 0.85, h * 0.43); c.stroke();
      c.font = `700 ${h * 0.16}px ui-monospace, Menlo`; c.textAlign = "center"; c.fillText(now === "ready" ? "READY" : "LOADING", w / 2, h * 0.93); }); }
  };
});

// ---- HELIX: the beam rifle. Its fins open as it heats. ----
export const laser = () => gun((g, root) => {
  const p = new Part(), y = 0.62;
  p.add(MAT.pearl, plate(rounded([[-1.0, 0.8], [-1.1, 0.5], [-0.8, 0.16], [0.3, 0.12], [0.62, 0.26], [0.9, 0.34], [0.9, 0.42], [0.5, 0.42], [0.36, 0.9], [-0.7, 0.96]], 0.07), 0.34, { bevel: 0.06, segments: 4 }));
  p.both(MAT.navy, s => plate(rounded([[-0.84, 0.74], [-0.86, 0.5], [-0.62, 0.3], [0.2, 0.26], [0.34, 0.36], [0.2, 0.74], [-0.3, 0.8]], 0.05), 0.024, { bevel: 0.01, x: s * 0.174, holes: [slot(-0.66, -0.1, 0.62, 0.1)] }));
  const heatGlow = glow(0xff3d5a, 1.5), plasma = glow(0xff4d6a, 3);
  p.both(heatGlow, s => box(0.52, 0.05, 0.01, -0.38, 0.62, s * 0.172, 0.004));
  p.add(MAT.polymer, plate(rounded([[-0.68, 0.22], [-0.12, 0.18], [-0.16, -0.08], [-0.36, -0.88], [-0.84, -0.82], [-0.66, -0.2]], 0.07), 0.24, { bevel: 0.05, segments: 4 }));
  p.both(MAT.grip, s => plate(rounded([[-0.58, 0.0], [-0.22, -0.06], [-0.42, -0.78], [-0.76, -0.74], [-0.58, -0.2]], 0.05), 0.02, { bevel: 0.008, x: s * 0.121 }));
  p.add(MAT.pearl, guard(-0.14, 0.36, -0.28, 0.16, 0.05, 0.13));
  // the beam chamber: glowing core in a glass tube, wound with copper
  p.add(plasma, rod(0.05, 1.5, 1.2, y)).add(MAT.glass, tube(0.13, 0.145, 1.44, 1.22, y));
  for (let i = 0; i < 15; i++) p.add(MAT.copper, ringOn(0.155, 0.018, 0.62 + i * 0.085, y));
  p.add(MAT.gunmetal, turned([[0.05, -0.1], [0.2, -0.1], [0.22, -0.04], [0.22, 0.06], [0.16, 0.1], [0.05, 0.1]], 0.5, y), turned([[0.05, -0.1], [0.17, -0.1], [0.23, -0.02], [0.23, 0.06], [0.2, 0.1], [0.05, 0.1]], 1.96, y));
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + Math.PI / 2, dx = Math.cos(a) * 0.235, dy = Math.sin(a) * 0.235;
    p.add(MAT.steel, rod(0.024, 1.4, 1.22, y + dy, dx)).add(MAT.brass, rod(0.036, 0.06, 0.6, y + dy, dx), rod(0.036, 0.06, 1.84, y + dy, dx)); }
  // three prongs around the emitter
  for (let i = 0; i < 3; i++) p.add(MAT.pearl, plate(rounded([[2.0, 0.12], [2.16, 0.24], [2.7, 0.2], [2.94, 0.1], [2.7, 0.13], [2.3, 0.14], [2.06, 0.06]], 0.025), 0.07, { bevel: 0.016 }).rotateZ(i * Math.PI * 2 / 3).translate(0, y, 0))
    .add(heatGlow, plate([[2.3, 0.125], [2.7, 0.115], [2.7, 0.13], [2.3, 0.14]], 0.03, { bevel: 0.003 }).rotateZ(i * Math.PI * 2 / 3).translate(0, y, 0));
  p.add(MAT.brass, turned([[0, 0.16], [0.03, 0.1], [0.07, 0], [0.09, -0.06], [0, -0.06]], 2.12, y)).add(plasma, at(new THREE.SphereGeometry(0.045, 20, 14), 2.3, y));
  // power cell, cables, gauges
  p.add(MAT.black, box(0.52, 0.2, 0.26, 0.62, 0.18, 0, 0.04)); p.add(heatGlow, box(0.3, 0.05, 0.264, 0.64, 0.18, 0, 0.004));
  for (let i = 0; i < 4; i++) p.add(MAT.gunmetal, box(0.02, 0.21, 0.27, 0.42 + i * 0.135, 0.18, 0, 0.006));
  p.add(MAT.rubber, cable([[0.84, 0.18, 0.12], [1.05, 0.12, 0.2], [1.4, 0.22, 0.18], [1.9, 0.42, 0.14]], 0.026), cable([[0.84, 0.18, -0.12], [1.05, 0.1, -0.2], [1.4, 0.2, -0.18], [1.9, 0.42, -0.14]], 0.026)).add(MAT.red, cable([[0.84, 0.24, 0.1], [1.05, 0.22, 0.24], [1.4, 0.34, 0.23], [1.88, 0.5, 0.2]], 0.014));
  p.add(MAT.black, box(0.1, 0.24, 0.06, 0.16, 1.03), ringOn(0.07, 0.014, 0.16, 1.2)).add(glow(0xff6b81, 2), at(new THREE.SphereGeometry(0.012, 10, 8), 0.16, 1.2));
  p.screws(...[1, -1].flatMap(s => [[-0.76, 0.52, s * 0.19, 0.026], [0.2, 0.4, s * 0.19, 0.026], [-0.3, 0.38, s * 0.19, 0.022], [-0.56, 0.36, s * 0.19, 0.022]]));
  p.put(decal(0.5, 0.13, -0.2, 0.45, 0.188, label("HELIX", "HX-LR  CLASS IV LASER"))); p.put(decal(0.5, 0.13, -0.2, 0.45, -0.188, label("HELIX", "HX-LR  CLASS IV LASER")));
  p.put(decal(0.24, 0.05, 0.62, 0.3, 0.1315, hazard()));
  const gauge = screen(0.2, 0.1, -0.98, 0.84, 0, 160); gauge.position.z = 1.0; gauge.position.y = 0.86; gauge.rotation.x = -0.35;
  p.put(gauge);
  root.add(p.build());
  const fins = [1, -1].map(s => {
    const f = new Part();
    f.add(MAT.gunmetal, box(0.62, 0.02, 0.15, -0.3, 0, s * 0.075, 0.008));
    for (let i = 0; i < 9; i++) f.add(MAT.steel, box(0.03, 0.045, 0.13, -0.56 + i * 0.065, 0.025, s * 0.08, 0.006));
    f.add(heatGlow, box(0.56, 0.008, 0.1, -0.3, -0.014, s * 0.08, 0.002));
    const b = f.build(); b.position.set(s * 0.02, 0.965, 0); b.userData.s = s; return b; });
  const blade = triggerBlade(0.08, 0.08, MAT.red);
  root.add(...fins, blade, robotHand());
  g.muzzle.position.set(0, y, -2.9);
  let level = -1;
  g.update = s => {
    blade.userData.pull(s.pull);
    const hot = s.heat;
    plasma.emissiveIntensity = (s.firing ? 6 : 1.6) + Math.sin(s.t * 40) * (s.firing ? 1.2 : 0.1);
    heatGlow.emissiveIntensity = 0.7 + hot * 5;
    for (const f of fins) f.rotation.z = f.userData.s * hot * 0.85;
    const n = Math.round(hot * 20);
    if (n !== level) { level = n; gauge.userData.draw((c, w, h) => { c.fillStyle = "#100308"; c.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) { c.fillStyle = i < n / 2 ? (i > 6 ? "#ff3d3d" : "#ffb02e") : "#3a1620"; c.fillRect(w * (0.06 + i * 0.09), h * 0.2, w * 0.065, h * 0.6); } }); }
  };
});

export const GUNS = { pistol, rapid: rifle, spread: shotgun, rockets: launcher, laser };
