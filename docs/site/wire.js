// A small line-art renderer: white surfaces that hide what is behind them, sharp edges as thin lines, and outlines found on screen.
// One WebGL canvas draws every picture on the page, and each picture is copied from it.

// ---- matrices, column by column ----
export const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; };
export const place = ([x, y, z], [w, i, j, k]) => [1 - 2 * (j * j + k * k), 2 * (i * j + k * w), 2 * (i * k - j * w), 0, 2 * (i * j - k * w), 1 - 2 * (i * i + k * k), 2 * (j * k + i * w), 0, 2 * (i * k + j * w), 2 * (j * k - i * w), 1 - 2 * (i * i + j * j), 0, x, y, z, 1];
export const turnZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
export const point = (m, [x, y, z]) => [0, 1, 2].map(r => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12]);
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
/** eye, at, up, and either fov in degrees or wide: how much of the scene fits across the picture's shorter need. */
export function camera({ eye, at, up, fov, tall, wide }, aspect) {
  const z = unit(sub(eye, at)), x = unit(cross(up, z)), y = cross(z, x), far = Math.hypot(...sub(eye, at)) * 2, near = far / 40;
  const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  const h = Math.max(tall, wide / aspect) / 2;  // half the height, at the point looked at
  let p;
  if (fov) { const f = far / 2 / h; p = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0]; }
  else p = [1 / (h * aspect), 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1];
  return { view, m: mul(p, view), near, far };
}
export function project(cam, p, w, h) { const m = cam.m, k = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], q = point(m, p); return [(q[0] / k + 1) / 2 * w, (1 - q[1] / k) / 2 * h]; }

// ---- the renderer ----
const SURFACE = [`#version 300 es
in vec3 p; uniform mat4 m, view, world; uniform float scale; out vec3 v;
void main() { vec4 q = view * world * vec4(p * scale, 1.); v = q.xyz; gl_Position = m * world * vec4(p * scale, 1.); }`, `#version 300 es
precision highp float; in vec3 v; uniform vec3 fill, line; uniform vec2 range; layout(location=0) out vec4 a; layout(location=1) out vec4 b;
void main() { vec3 n = normalize(cross(dFdx(v), dFdy(v))); float d = clamp((-v.z - range.x) / (range.y - range.x), 0., .9999) * 255.;
  float light = .9 + .1 * clamp(dot(n, normalize(vec3(-.4, .8, .6))), 0., 1.);
  a = vec4(fill * light, 1.); b = vec4(n.xy * .5 + .5, floor(d) / 255., fract(d)); }`];
const LINES = [`#version 300 es
in vec2 corner; in vec3 a, b; uniform mat4 m, world; uniform float scale, width; uniform vec2 size; out float seen;
void main() { vec4 p = m * world * vec4(a * scale, 1.), q = m * world * vec4(b * scale, 1.); vec2 d = (q.xy / q.w - p.xy / p.w) * size; d = length(d) < 1e-4 ? vec2(1, 0) : normalize(d);
  vec4 o = corner.x < .5 ? p : q; o.xy += vec2(-d.y, d.x) * corner.y * width / size * o.w; o.z -= .0006 * o.w; gl_Position = o; seen = clamp(length((q.xy / q.w - p.xy / p.w) * size) / (width * 6.), .12, 1.); }`, `#version 300 es
precision highp float; in float seen; uniform vec3 line; uniform float ink; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main() { a = vec4(line, ink * seen); b = vec4(0); }`];
const EDGES = [`#version 300 es
in vec2 corner; out vec2 uv; void main() { uv = corner; gl_Position = vec4(corner * 2. - 1., 0., 1.); }`, `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D info, paint; uniform vec2 size; uniform vec3 line; uniform float wide, jump, ink; out vec4 o;
float depth(vec4 t) { return t.b + t.a / 255.; }
void main() { vec2 s = wide / size; vec4 c = texture(info, uv), base = texture(paint, uv);
  vec4 l = texture(info, uv - vec2(s.x, 0)), r = texture(info, uv + vec2(s.x, 0)), d = texture(info, uv - vec2(0, s.y)), u = texture(info, uv + vec2(0, s.y));
  float e = max(abs(depth(l) + depth(r) - 2. * depth(c)), abs(depth(d) + depth(u) - 2. * depth(c)));
  float n = max(length(l.rg - r.rg), length(d.rg - u.rg));
  float k = max(smoothstep(jump, jump * 2.5, e), .75 * smoothstep(.34, .6, n)) * ink;
  o = vec4(mix(base.rgb, line, k), max(base.a, k)); o.rgb *= o.a; }`];

const gl = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }).getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
export const works = !!gl;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
let programs, target, quad;
function program([v, f]) {
  const p = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
  gl.bindAttribLocation(p, 0, v.includes("in vec2 corner") ? "corner" : "p"); gl.bindAttribLocation(p, 1, "a"); gl.bindAttribLocation(p, 2, "b");
  gl.linkProgram(p);
  const at = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; at[n] = gl.getUniformLocation(p, n); }
  return { p, at };
}
function begin() {
  programs = { surface: program(SURFACE), lines: program(LINES), edges: program(EDGES) };
  quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
}
function targets(w, h) {
  if (target && target.w >= w && target.h >= h) return;
  w = Math.max(w, target?.w || 0); h = Math.max(h, target?.h || 0);
  if (target) { target.tex.forEach(t => gl.deleteTexture(t)); gl.deleteRenderbuffer(target.depth); gl.deleteFramebuffer(target.frame); }
  gl.canvas.width = w; gl.canvas.height = h;
  const frame = gl.createFramebuffer(), depth = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  const tex = [0, 1].map(i => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, i ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, i ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; });
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); target = { w, h, tex, depth, frame };
}

/** One part: its lines and surface, from the packed file. */
const mesh = (file, part, scale) => { const ints = ([at, n], k) => file.slice(at, at + n * k * 2); return upload(new Int16Array(ints(part.points, 3)), new Uint16Array(ints(part.faces, 3)), new Int16Array(ints(part.lines, 6)), scale); };
function upload(points, faces, edges, scale) {
  programs || begin();
  const buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const surface = gl.createVertexArray(); gl.bindVertexArray(surface);
  buffer(gl.ARRAY_BUFFER, points); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 0, 0);
  buffer(gl.ELEMENT_ARRAY_BUFFER, faces);
  const lines = gl.createVertexArray(); gl.bindVertexArray(lines);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  if (edges.length) { buffer(gl.ARRAY_BUFFER, edges); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.SHORT, false, 12, i * 6 - 6); gl.vertexAttribDivisor(i, 1); } }
  gl.bindVertexArray(null);
  return { surface, lines, faces: faces.length, count: edges.length / 6, scale };
}
/** Simple solids in metres, for the sketches: a limb between two points, and a box. */
export function limb(a, b, ra, rb = ra, n = 28) {
  const axis = unit(sub(b, a)), u = unit(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), v = cross(axis, u), p = [], f = [], rings = [];
  for (let i = 0; i <= 8; i++) { const t = (i / 8 - 1) * Math.PI / 2; rings.push([a, Math.sin(t) * ra, Math.cos(t) * ra]); }
  for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; rings.push([b, Math.sin(t) * rb, Math.cos(t) * rb]); }
  for (const [c, along, r] of rings) for (let k = 0; k < n; k++) { const t = k / n * 2 * Math.PI; for (let i = 0; i < 3; i++) p.push((c[i] + axis[i] * along + (u[i] * Math.cos(t) + v[i] * Math.sin(t)) * r) * 2000); }
  for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < n; k++) { const q = r * n + k, w = r * n + (k + 1) % n; f.push(q, w, q + n, w, w + n, q + n); }
  return upload(new Int16Array(p.map(Math.round)), new Uint16Array(f), new Int16Array(0), 0.0005);
}
export function box([x, y, z], [w, d, h]) {
  const p = []; for (let i = 0; i < 8; i++) p.push(x + (i & 1 ? w : -w) / 2, y + (i & 2 ? d : -d) / 2, z + (i & 4 ? h : -h) / 2);
  const c = i => p.slice(i * 3, i * 3 + 3), e = []; for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) e.push(...c(i), ...c(i | k));
  const mm = a => new Int16Array(a.map(v => Math.round(v * 2000)));
  return upload(mm(p), new Uint16Array([0, 1, 2, 1, 3, 2, 4, 6, 5, 5, 6, 7, 0, 4, 1, 1, 4, 5, 2, 3, 6, 3, 7, 6, 0, 2, 4, 2, 6, 4, 1, 5, 3, 3, 5, 7]), mm(e), 0.0005);
}
const get = async url => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw Error(url); return r; };
const load = async name => Promise.all([get(`site/${name}.json`).then(r => r.json()), get(`site/${name}.bin`).then(r => r.arrayBuffer())]);

/** Draws parts [{ mesh, world, fill, line }] over what the picture already shows. ink: 0 to 1, how dark the lines are. */
export function draw(g, cam, parts, { ink = 1, outline = "#1b1d22", width = 1 } = {}) {
  const ratio = g.canvas.clientWidth ? g.canvas.width / g.canvas.clientWidth : 2  /* filmed off the page, at twice the size */, w = g.canvas.width, h = g.canvas.height;
  targets(w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.clearBufferfv(gl.COLOR, 0, [1, 1, 1, 0]); gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.5, 1, 1]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
  for (const kind of ["surface", "lines"]) {
    const { p, at } = programs[kind]; gl.useProgram(p); gl.uniformMatrix4fv(at.m, false, cam.m); gl.uniformMatrix4fv(at.view, false, cam.view);
    gl.uniform2f(at.range, cam.near, cam.far); gl.uniform2f(at.size, w, h); gl.uniform1f(at.width, width * ratio); gl.uniform1f(at.ink, ink);
    gl.colorMask(true, true, true, true);
    if (kind === "lines") { gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); }
    for (const o of parts) {
      const k = o.mesh; if (kind === "lines" && !k.count) continue;
      gl.uniformMatrix4fv(at.world, false, o.world); gl.uniform1f(at.scale, k.scale); gl.uniform3fv(at.fill, hex(o.fill || "#ffffff")); gl.uniform3fv(at.line, hex(o.line || outline));
      gl.bindVertexArray(k[kind]);
      if (kind === "surface") gl.drawElements(gl.TRIANGLES, k.faces, gl.UNSIGNED_SHORT, 0); else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k.count);
    }
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  // outlines: wherever the depth or the slope jumps
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, target.w, target.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  const { p, at } = programs.edges; gl.useProgram(p); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 32);
  target.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.uniform1i(at.paint, 0); gl.uniform1i(at.info, 1);
  gl.uniform2f(at.size, target.w, target.h); gl.uniform3fv(at.line, hex(outline)); gl.uniform1f(at.wide, ratio * 0.5); gl.uniform1f(at.jump, 0.004); gl.uniform1f(at.ink, ink);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  g.drawImage(gl.canvas, 0, target.h - h, w, h, 0, 0, w, h);
}

// ---- the arm ----
export const JOINTS = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex", "wrist_roll", "gripper"];
const LEVEL = 81;  // lift + elbow + wrist flex, in degrees, when the gun points level: the hand hangs from the wrist
export async function loadArm() {
  const [about, file] = await load("arm"), meshes = Object.fromEntries(Object.entries(about.meshes).map(([n, m]) => [n, mesh(file, m, about.scale)]));
  const ready = parts => parts.map(p => ({ mesh: meshes[p.mesh], servo: p.mesh.startsWith("sts"), local: place(p.pos, p.quat), pos: p.pos }));
  const bodies = about.bodies.map(b => ({ ...b, fixed: place(b.pos, b.quat), parts: ready(b.parts) })), far = about.follower.map(ready);
  /** The leader at these angles (degrees), or with the follower's gripper. paint(joint) colours the servo that turns that joint. */
  return (angles, paint = () => null, follower = false) => {
    const world = [], parts = [], servos = {};
    bodies.forEach((b, i) => {
      const m = mul(b.fixed, b.joint ? turnZ((angles[b.joint] || 0) * Math.PI / 180) : turnZ(0));
      world[i] = b.parent < 0 ? m : mul(world[b.parent], m);
      const drives = bodies[i + 1]?.joint;  // a servo sits in the link before the joint it turns
      for (const p of follower && i > 4 ? far[i - 5] : b.parts) { const at = mul(world[i], p.local); parts.push({ mesh: p.mesh, world: at, ...(p.servo ? paint(drives) || { fill: "#e9e9e6" } : {}) }); if (p.servo) servos[drives] = point(world[i], p.pos); }
    });
    const up = (LEVEL - angles.shoulder_lift - angles.elbow_flex - angles.wrist_flex) * Math.PI / 180, pan = -(angles.shoulder_pan || 0) * Math.PI / 180;
    const aim = [Math.cos(up) * Math.cos(pan), Math.cos(up) * Math.sin(pan), Math.sin(up)];  // where the gun points
    return { parts, servos, aim, finger: point(world[6], [-0.007, -0.036, 0.0099]), muzzle: servos.gripper.map((v, i) => v + aim[i] * 0.045), tip: point(world[5], [-0.0079, -0.0002, -0.0981]), joints: world.map(w => [w[12], w[13], w[14]]) };
  };
}

// ---- the guns ----
export async function loadGuns() {
  const [about, file] = await load("guns"), mix = (a, b, c, k, r) => a.map((v, i) => v + (b[i] - v) * k + (c[i] - v) * r);
  return Object.fromEntries(Object.entries(about.guns).map(([name, g]) => {
    const groups = g.groups.map(o => ({ ...o, mesh: mesh(file, o.mesh, about.scale) }));
    return [name, { muzzle: g.muzzle, at: (pull, kick, body, paint) => groups.map(o => ({ mesh: o.mesh, world: mul(body, mix(o.rest, o.pull, o.kick, pull, kick)), ...(o.trigger ? paint : {}) })) }];
  }));
}

// ---- recoil.py again: which joints to turn so the gun jumps back with its nose rising ----
const SHOULDER = [0.0692, 0.1166], LINKS = [[0.028, 0.1126], [0.1349, 0.0052], [0.09, 0]], WEIGHTS = [3.5, 0.8, 3], EFFORT = [0.4, 0.7, 0.03], RAD = Math.PI / 180;
export function hand(angles) {
  const points = [SHOULDER]; let t = 0;
  LINKS.forEach(([x, z], i) => { t += angles[i] * RAD; const c = Math.cos(t), s = Math.sin(t), p = points[i]; points.push([p[0] + c * x + s * z, p[1] - s * x + c * z]); });
  return points;
}
function solve3(a, b) { const det = m => dot(m[0], cross(m[1], m[2])), d = det(a); return [0, 1, 2].map(i => det(a.map((r, j) => r.map((v, k) => k === i ? b[j] : v))) / d); }
export function recoil(start, back, up, nose, limit) {
  const h = hand(start)[3], goal = [h[0] - back, h[1] + up]; let now = [...start];
  for (let n = 0; n < 6; n++) {
    const p = hand(now), arm = p.slice(0, 3).map(q => [p[3][0] - q[0], p[3][1] - q[1]]);
    const j = [arm.map(a => a[1] * RAD * 100), arm.map(a => -a[0] * RAD * 100), [-1, -1, -1]].map((r, i) => r.map(v => v * WEIGHTS[i]));
    const miss = [(goal[0] - p[3][0]) * 100, (goal[1] - p[3][1]) * 100, nose + now.reduce((s, v, i) => s + v - start[i], 0)].map((v, i) => v * WEIGHTS[i]);
    const step = solve3([0, 1, 2].map(r => [0, 1, 2].map(c => j.reduce((s, q) => s + q[r] * q[c], 0) + (r === c ? EFFORT[r] : 0))), [0, 1, 2].map(r => j.reduce((s, q, i) => s + q[r] * miss[i], 0) - EFFORT[r] * (now[r] - start[r])));
    now = now.map((v, i) => v + step[i]);
  }
  const turn = now.map((v, i) => v - start[i]), most = Math.max(...turn.map(Math.abs));
  return turn.map(v => most > 1e-9 ? v * Math.min(1, limit / most) : v);
}
