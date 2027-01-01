// Sparks, smoke, tracers, beams, shockwaves, debris and spent casings. Everything comes from fixed pools.
import * as THREE from "three";
import { MAT } from "./kit.js";

const rnd = (a, b) => a + Math.random() * (b - a);

class Cloud {  // one draw call of soft round points
  constructor(scene, size, additive) {
    this.n = size; this.next = 0;
    this.pos = new Float32Array(size * 3); this.vel = new Float32Array(size * 3);
    this.color = new Float32Array(size * 4); this.size = new Float32Array(size);
    this.life = new Float32Array(size); this.full = new Float32Array(size); this.grow = new Float32Array(size);
    this.fall = new Float32Array(size); this.alpha = new Float32Array(size);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(this.color, 4));
    g.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { px: { value: 800 } },
      vertexShader: `attribute vec4 tint; attribute float size; uniform float px; varying vec4 c;
        void main() { c = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(size * px / max(.1, -p.z), 420.); }`,
      fragmentShader: `varying vec4 c; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = ${additive ? "pow(max(0., 1. - d), 1.6) * 1.5" : "smoothstep(1., .1, d)"}; if (a * c.a < .004) discard; gl_FragColor = vec4(c.rgb, a * c.a); }`,
    });
    const points = new THREE.Points(g, this.mat);
    points.frustumCulled = false; points.renderOrder = additive ? 5 : 4;
    scene.add(points);
  }
  emit(p, v, color, size, life, { grow = 0, fall = 0, alpha = 1 } = {}) {
    const i = this.next = (this.next + 1) % this.n;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3);
    this.color.set([color.r, color.g, color.b, alpha], i * 4);
    this.size[i] = size; this.life[i] = this.full[i] = life; this.grow[i] = grow; this.fall[i] = fall; this.alpha[i] = alpha;
  }
  step(dt, drag) {
    const k = Math.exp(-drag * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const a = i * 3;
      this.vel[a] *= k; this.vel[a + 1] = this.vel[a + 1] * k - this.fall[i] * dt; this.vel[a + 2] *= k;
      this.pos[a] += this.vel[a] * dt; this.pos[a + 1] += this.vel[a + 1] * dt; this.pos[a + 2] += this.vel[a + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.color[i * 4 + 3] = this.alpha[i] * Math.max(0, this.life[i] / this.full[i]);
    }
    for (const name of ["position", "tint", "size"]) this.geo.attributes[name].needsUpdate = true;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const additive = color => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new Cloud(scene, 2600, true);
    this.smoke = new Cloud(scene, 320, false);
    this.timed = [];   // { mesh, life, full, step(k) }
    this.rod = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0);
    this.disc = new THREE.RingGeometry(0.86, 1, 64);
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 60, 1.6); scene.add(l); return l; });
    this.nextLight = 0;
    this.chunks = this.pool(new THREE.BoxGeometry(1, 0.5, 0.7), MAT.gunmetal, 110);
    this.casings = this.pool(new THREE.CylinderGeometry(0.008, 0.008, 0.034, 10), MAT.brass, 26);
  }
  pool(geo, material, n) {
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
    const mesh = new THREE.InstancedMesh(geo, material, n), list = [];
    mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) { list.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0, s: 0 }); mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
    this.scene.add(mesh);
    return { mesh, list, next: 0 };
  }
  throwOne(pool, p, v, size, life) {
    const o = pool.list[pool.next = (pool.next + 1) % pool.list.length];
    o.p.copy(p); o.v.copy(v); o.s = size; o.life = life; o.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); o.w.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12));
  }
  light(p, color, power, life = 0.16) {
    const l = this.lights[this.nextLight = (this.nextLight + 1) % this.lights.length];
    l.position.copy(p); l.color.set(color); l.userData = { power, life, full: life };
  }
  burst(p, color, n, power, size = 0.16, life = 0.7) {
    const c = new THREE.Color(color), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) this.sparks.emit(p, v.randomDirection().multiplyScalar(power * rnd(0.15, 1)), c, size * rnd(0.4, 1.3), life * rnd(0.4, 1.2), { fall: 5 });
  }
  puff(p, n, size, color = 0x8890a0, power = 1, alpha = 0.35) {
    const c = new THREE.Color(color), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) this.smoke.emit(p, v.randomDirection().multiplyScalar(power * rnd(0.2, 1)).add(UP), c, size * rnd(0.6, 1.2), rnd(0.5, 1.2), { grow: size * 1.4, alpha });
  }
  explode(p, color, scale = 1) {
    const hot = new THREE.Color(0xffc46b), v = new THREE.Vector3();
    for (let i = 0; i < 16 * scale; i++) this.sparks.emit(p, v.randomDirection().multiplyScalar(rnd(0.5, 4) * scale), hot, rnd(0.9, 2) * scale, rnd(0.18, 0.45), { grow: 2.4 * scale });
    this.burst(p, color, 46 * scale, 15 * scale, 0.22 * scale, 0.8);
    this.puff(p, 9 * scale, 1.3 * scale, 0x2a2d38, 2.4, 0.5);
    for (let i = 0; i < 9 * scale; i++) this.throwOne(this.chunks, p, v.randomDirection().multiplyScalar(rnd(3, 11) * Math.sqrt(scale)).add(UP), rnd(0.08, 0.3) * Math.sqrt(scale), rnd(0.8, 1.6));
    this.ring(p, color, 3.4 * scale); this.light(p, 0xffb060, 260 * scale, 0.28);
  }
  ring(p, color, size, life = 0.42) {
    const m = new THREE.Mesh(this.disc, additive(color));
    m.position.copy(p); m.userData.face = true;
    this.hold(m, life, k => { m.scale.setScalar(0.2 + size * (1 - (1 - k) ** 3)); m.material.opacity = (1 - k) * 0.9; });
  }
  line(a, b, color, width, life) {
    const m = new THREE.Mesh(this.rod, additive(color));
    this.stretch(m, a, b, width);
    this.hold(m, life, k => { m.material.opacity = 1 - k; m.scale.x = m.scale.z = width * (1 - k * 0.7); });
  }
  /** A glowing round that flies from the muzzle to the target. */
  tracer(a, b, color, width = 0.018) {
    const m = new THREE.Mesh(this.rod, additive(color)), d = b.clone().sub(a), long = d.length(), from = new THREE.Vector3(), to = new THREE.Vector3();
    m.material.color.multiplyScalar(3);
    this.hold(m, Math.max(0.05, long / 420), k => {
      from.copy(a).addScaledVector(d, Math.max(0, k * 1.25 - 0.25)); to.copy(a).addScaledVector(d, Math.min(1, k * 1.25 + 0.12)); this.stretch(m, from, to, width); });
  }
  stretch(m, a, b, width) {
    const d = b.clone().sub(a), l = d.length() || 0.001;
    m.position.copy(a); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); m.scale.set(width, l, width);
  }
  hold(mesh, life, step) { mesh.renderOrder = 6; mesh.frustumCulled = false; this.scene.add(mesh); step(0); this.timed.push({ mesh, life, full: life, step }); }
  clear() { for (const t of this.timed) this.scene.remove(t.mesh); this.timed = []; }

  step(dt, camera, height) {
    this.sparks.mat.uniforms.px.value = this.smoke.mat.uniforms.px.value = height / (2 * Math.tan(camera.fov * Math.PI / 360));
    this.sparks.step(dt, 2.2); this.smoke.step(dt, 1.6);
    for (const t of this.timed) {
      t.life -= dt;
      if (t.life <= 0) { this.scene.remove(t.mesh); t.mesh.material.dispose(); } else t.step(1 - t.life / t.full);
      if (t.mesh.userData.face) t.mesh.quaternion.copy(camera.quaternion);
    }
    this.timed = this.timed.filter(t => t.life > 0);
    for (const l of this.lights) if (l.userData.life !== undefined) { l.userData.life -= dt; l.intensity = l.userData.power * Math.max(0, l.userData.life / l.userData.full); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (const pool of [this.chunks, this.casings]) {
      pool.list.forEach((o, i) => {
        if (o.life <= 0 && !o.s) return;
        o.life -= dt; o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt);
        if (o.p.y < 0.03 && o.p.z > -9) { o.p.y = 0.03; o.v.y *= -0.35; o.v.x *= 0.6; o.v.z *= 0.6; o.w.multiplyScalar(0.5); }
        o.r.x += o.w.x * dt; o.r.y += o.w.y * dt; o.r.z += o.w.z * dt;
        const k = Math.min(1, Math.max(0, o.life * 3));
        if (k === 0) o.s = 0;
        pool.mesh.setMatrixAt(i, m.compose(o.p, q.setFromEuler(o.r), s.setScalar((pool === this.casings ? 1 : o.s) * k)));
      });
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
