// Plays the pictures: each one is drawn only while it is on screen.
import { works, loadArm, loadGuns, recoil } from "./wire.js";
import { film, side, gunSide, gunView, concept, BEATS, LENGTH, HOLD } from "./scenes.js";
import { hoodA, lengthsA, stillsA } from "./hoodA.js";
import { hoodB, lengthsB, stillsB } from "./hoodB.js";

const $ = id => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const svg = (tag, attrs, text = "") => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.textContent = text; return e; };
const hexPath = (x, y, r) => "M" + [0, 1, 2, 3, 4, 5].map(i => [x + Math.cos(i * Math.PI / 3 + Math.PI / 6) * r, y + Math.sin(i * Math.PI / 3 + Math.PI / 6) * r].map(v => v.toFixed(1)).join()).join("L") + "Z";

// ---- pictures: paint(g, seconds since the last one) while visible, or once when something changed ----
const pictures = [];
function picture(canvas, paint) {
  const p = { canvas, g: canvas.getContext?.("2d"), paint, seen: false, dirty: true }; pictures.push(p);
  seen.observe(canvas); if (p.g) sized.observe(canvas); return p;
}
const seen = new IntersectionObserver(list => list.forEach(e => { pictures.find(p => p.canvas === e.target).seen = e.isIntersecting; }), { rootMargin: "60px" });
const sized = new ResizeObserver(list => list.forEach(({ target: c }) => { const r = 2;  // always twice as fine, so thin lines stay smooth on ordinary screens too
  c.width = Math.round(c.clientWidth * r); c.height = Math.round(c.clientHeight * r); pictures.find(p => p.canvas === c).dirty = true; }));
let before = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - before) / 1000); before = now;
  if (!$("arcade").open) for (const p of pictures) if (p.seen && (!calm || p.dirty || p.busy)) { p.dirty = false; p.paint(p.g, dt); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- the loop ----
{
  const ring = $("ring"), items = [...$("steps").children], at = i => [200 + Math.cos(i * Math.PI / 3 - Math.PI / 2) * 128, 180 + Math.sin(i * Math.PI / 3 - Math.PI / 2) * 128];
  ring.append(svg("path", { d: "M" + [0, 1, 2, 3, 4, 5].map(at).join("L") + "Z", class: "ink" }));
  const nodes = items.map((_, i) => { const [x, y] = at(i), n = svg("path", { d: hexPath(x, y, 30), class: "ink" }); n.style.fill = "#fbfcfa"; ring.append(n, svg("text", { x, y: y + 6, class: "mid", style: "font-size:18px;fill:#1b1d22" }, i + 1)); return n; });
  const pulse = svg("path", { d: hexPath(0, 0, 9), fill: "#ff5a1f" }); ring.append(pulse, svg("text", { x: 200, y: 176, class: "mid" }, "up to 100"), svg("text", { x: 200, y: 195, class: "mid" }, "times a second"));
  let t = 0;
  picture(ring, (_, dt) => { t += calm ? 0 : dt * 0.8; const i = Math.floor(t) % 6, k = clamp((t % 1 - 0.35) / 0.65, 0, 1), a = at(i), b = at(i + 1); pulse.setAttribute("transform", `translate(${a[0] + (b[0] - a[0]) * k} ${a[1] + (b[1] - a[1]) * k})`); nodes.forEach((n, j) => { n.style.stroke = j === i && k < 0.5 ? "#ff5a1f" : ""; items[j].classList.toggle("on", j === i && k < 0.5); }); });
}
// ---- dials ----
for (const d of document.querySelectorAll("#dials .card")) {
  const s = svg("svg", { viewBox: "0 0 120 74", "aria-hidden": "true" }), p = k => [60 - Math.cos(k * Math.PI) * 46, 60 - Math.sin(k * Math.PI) * 46], arc = (a, b) => `M${p(a)}A46 46 0 0 1 ${p(b)}`, from = +d.dataset.from, to = +d.dataset.to;
  for (let i = 0; i <= 24; i++) { const k = i / 24, [x, y] = p(k), ok = k >= from && k <= to, q = [60 - Math.cos(k * Math.PI) * 38, 60 - Math.sin(k * Math.PI) * 38]; s.append(svg("path", { d: `M${x} ${y}L${q}`, stroke: ok && to < 1 ? "#1b1d22" : "#ff5a1f", "stroke-width": 1.6, opacity: ok || to === 1 ? 1 : 0.55 })); }
  if (to < 1) s.append(svg("path", { d: arc(from, to), class: "ink" }), svg("path", { d: `M60 60L${p((from + to) / 2).map((v, i) => 60 + (v - 60) * 0.7)}`, class: "ink" }), svg("path", { d: hexPath(60, 60, 6), fill: "#fbfcfa", stroke: "#1b1d22", "stroke-width": 2 }));
  else s.append(svg("path", { d: hexPath(60, 48, 17), class: "hot line" }), svg("text", { x: 60, y: 54, class: "mid", style: "font-size:18px;fill:#ff5a1f" }, "!"));
  d.prepend(s);
}

// ---- the real arm: one clip for each behaviour, playing by itself while on screen ----
{
  const v = $("clip"), CLIPS = { sidearm: "Sidearm", automatic: "Sub machine gun", beam: "Beam", shotgun: "Shotgun", rockets: "Rockets" }, order = Object.keys(CLIPS); let seenIt = false, now = 0;
  const play = () => { if (seenIt && !calm) v.play().catch(() => 0); };
  const pick = k => { now = order.indexOf(k); v.poster = `img/real-${k}.jpg`; v.src = `img/real-${k}.mp4`; [...$("clips").children].forEach((b, i) => { b.setAttribute("aria-pressed", i === now); b.lastChild.style.transform = "scaleX(0)"; }); };
  for (const [k, name] of Object.entries(CLIPS)) { const b = document.createElement("button"); b.textContent = name; b.append(document.createElement("i")); b.onclick = () => { pick(k); v.play().catch(() => 0); }; $("clips").append(b); }
  v.onended = () => { if (!calm) { pick(order[(now + 1) % order.length]); play(); } };
  picture(v, () => { $("clips").children[now].lastChild.style.transform = `scaleX(${v.duration ? v.currentTime / v.duration : 0})`; });
  v.muted = true; pick(order[0]); new IntersectionObserver(([e]) => { seenIt = e.isIntersecting; if (seenIt) play(); else v.pause(); }, { threshold: 0.35 }).observe(v);
}

// ---- the game, over the whole window; the page rests while it is open ----
{
  const box = $("arcade"), leave = () => box.close();
  $("play").onclick = e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || !box.showModal) return;  // a new tab still works
    e.preventDefault(); const f = Object.assign(document.createElement("iframe"), { src: "play/", title: "Arm Blaster", allow: "autoplay" });
    f.onload = () => f.contentWindow?.focus(); box.prepend(f); box.showModal(); document.body.style.overflow = "hidden";
  };
  box.querySelector("button").onclick = leave; box.onclose = () => { box.querySelector("iframe")?.remove(); document.body.style.overflow = ""; $("play").focus({ preventScroll: true }); };
  addEventListener("message", e => { if (e.origin === location.origin && e.data === "leave") leave(); });
}

// ---- the drawings ----
async function start() {
  if (!works) throw Error("no WebGL 2");
  const [arm, guns, curves] = await Promise.all([loadArm(), loadGuns(), fetch("site/curves.json", { cache: "no-cache" }).then(r => r.json()), document.fonts?.load('600 40px "Outfit"', "HexaSense").catch(() => 0)]);

  // the film
  let t = 0.2, playing = !calm;
  const COLORS = ["#1b1d22", "#ff5a1f", "#ff5a1f", "#7a4dff", "#0a84ff", "#1b1d22"], STILL = [1.3, 4.5, 7.3, 9.8, 11.75, 15];
  const reel = picture($("film"), (g, dt) => {
    if (playing) { t = (t + dt) % LENGTH; }
    film(g, arm, t); const now = BEATS.findIndex(b => t < b.to);
    if ($("note").textContent !== BEATS[now].note) $("note").textContent = BEATS[now].note;
    buttons.forEach((b, i) => { b.setAttribute("aria-pressed", i === now); b.lastChild.style.transform = `scaleX(${i === now ? (t - BEATS[i].from) / (BEATS[i].to - BEATS[i].from) : 0})`; });
  });
  const buttons = BEATS.map((b, i) => { const e = document.createElement("button"); e.textContent = b.name === "HexaSense" ? "All of it" : b.name; e.style.setProperty("--c", COLORS[i]); e.append(document.createElement("i")); $("pause").before(e);
    e.onclick = () => { t = playing ? b.from : STILL[i]; reel.dirty = true; }; return e; });
  const label = () => { $("pause").textContent = playing ? "Pause" : "Play"; $("pause").setAttribute("aria-label", playing ? "Pause the animation" : "Play the animation"); };
  $("pause").onclick = () => { playing = !playing; reel.busy = playing; reel.dirty = true; label(); }; label(); if (calm) t = 4.5;

  // recoil
  const KICKS = { Sidearm: [6, 3, "pistol"], "Sub machine gun": [3, 1, "rapid"], Shotgun: [9, 6, "spread"], Rockets: [12, 8, "rockets"] }, nose = $("nose"), back = $("back"), rows = {}; let since = null, rest = 1, touched = false, shown = "pistol", shotOnce = false, larger = 2.5;
  for (const j of ["Shoulder", "Elbow", "Wrist"]) { const d = document.createElement("div"); d.innerHTML = `${j}<span><i></i></span><output></output>`; $("joints").append(d); rows[j] = d; }
  const view = picture($("side"), (g, dt) => {
    if (since !== null) { since += dt / 4; if (since > 0.75) { since = null; rest = 1.6; } } else if (!calm && !touched && (rest -= dt) < 0) { if (shotOnce) { const all = Object.values(KICKS); choose(all[(all.findIndex(k => k[2] === shown) + 1) % all.length]); } shoot(); }
    view.busy = since !== null; side(g, arm, { nose: +nose.value, back: +back.value }, since, 0.15, larger); gunSide(twin.g, guns, shown, { nose: +nose.value, back: +back.value }, since, 0.15, larger);
  });
  const twin = picture($("twin"), () => { view.dirty = true; });
  $("larger").onclick = () => { larger = larger === 1 ? 2.5 : 1; $("larger").textContent = larger === 1 ? "Real size" : "Motion drawn 2.5× larger"; $("larger").setAttribute("aria-pressed", larger > 1); touched = true; shoot(); };
  const readout = () => {
    $("noseV").textContent = nose.value + "°"; $("backV").textContent = back.value + " mm"; view.dirty = true;
    const turn = recoil([HOLD.shoulder_lift, HOLD.elbow_flex, HOLD.wrist_flex], back.value / 1000, 0, +nose.value, 14);
    Object.values(rows).forEach((d, i) => { const v = turn[i], bar = d.querySelector("i").style; bar.left = 50 + Math.min(0, v) / 14 * 50 + "%"; bar.width = Math.abs(v) / 14 * 50 + "%"; d.querySelector("output").textContent = (v > 0.05 ? "+" : v < -0.05 ? "−" : "") + Math.abs(v).toFixed(1) + "°"; });
    for (const b of $("kicks").children) { const k = KICKS[b.textContent]; b.setAttribute("aria-pressed", k[0] === +nose.value && k[1] === +back.value); }
  };
  const choose = ([n, b, model]) => { shown = model; nose.value = n; back.value = b; readout(); };
  const shoot = () => { since = 0; shotOnce = true; view.busy = true; };
  for (const [name, kick] of Object.entries(KICKS)) { const e = document.createElement("button"); e.textContent = name; e.onclick = () => { touched = false; choose(kick); shoot(); }; $("kicks").append(e); }
  nose.value = 6; back.value = 3; nose.oninput = back.oninput = () => { touched = true; readout(); }; nose.onchange = back.onchange = shoot; $("fire").onclick = () => { touched = true; shoot(); }; readout();

  // guns
  const GUNS = { pistol: ["Kestrel", "Sidearm: free travel, a wall, then a crisp snap and one short kick."], rapid: ["Hornet", "Sub machine gun: light all the way in, then the trigger kicks back on every bullet."], spread: ["Mauler", "Shotgun: a long, heavy pull and a shove, then a small tick as it pumps."], rockets: ["Anvil", "Rockets: firm to the very end. Fires only when fully closed, with the longest kick."], laser: ["Helix", "Beam: no recoil. It stiffens as it heats, and the wrist shakes faster."] };
  const slide = $("squeeze"), curve = $("curve"); let gun = "pistol", x = 0, held = false, auto = !calm, clock = 0, fired = false, shot = 9, kick = 0, time = 0;
  const X = v => 44 + v / 22 * 340, Y = f => 208 - f / 260 * 180; let dot, mark;
  const plot = () => {
    curve.replaceChildren(); const c = curves[gun];
    for (const f of [0, 100, 200]) curve.append(svg("path", { d: `M44 ${Y(f)}H384`, stroke: "rgba(27,29,34,.13)" }), svg("text", { x: 36, y: Y(f) + 5, class: "end" }, f));
    curve.append(svg("path", { d: "M" + c.force.map((f, i) => `${X(i / 10).toFixed(1)} ${Y(f).toFixed(1)}`).join("L"), class: "ink" }), svg("path", { d: `M${X(c.at)} ${Y(0)}V34`, stroke: "#ff5a1f", "stroke-dasharray": "4 4" }), svg("text", { x: X(c.at) + (c.at > 14 ? -9 : 14), y: 44, class: c.at > 14 ? "end" : "", style: "fill:#b93400" }, "fires here"), svg("text", { x: 44, y: 234 }, "open"), svg("text", { x: 384, y: 234, class: "end" }, "closed"));
    dot = svg("path", { d: hexPath(0, 0, 9), fill: "#ff5a1f", stroke: "#fff", "stroke-width": 2 }); curve.append(dot);
  };
  const barrel = picture($("gun"), (g, dt) => {
    time += dt; clock += dt; shot += dt;
    if (auto && clock >= 3.6) { const all = Object.keys(GUNS); pick(all[(all.indexOf(gun) + 1) % all.length]); }
    if (auto) { const q = clock; x = q < 1.5 ? 20 * (q / 1.5) ** 1.3 : q < 2.5 ? 20 : Math.max(0, 20 - (q - 2.5) * 90); } else if (!held && x > 0) x = Math.max(0, x - dt * 130);
    const c = curves[gun]; if (!held) slide.value = x; $("squeezeV").textContent = Math.round(x / 22 * 100) + "%";
    const was = fired; fired = x >= c.at || (fired && x > c.at - 4);
    if (fired && gun !== "laser" && (!was || (gun === "rapid" && shot > 1 / 6))) { shot = 0; kick = { rapid: 0.5, rockets: 1.25, spread: 1.1 }[gun] || 1; }
    const jump = shot < 0.04 ? shot / 0.04 : Math.exp(-(shot - 0.04) / 0.11);
    gunView(g, guns, gun, { pull: clamp(x / c.at, 0, 1), kick: kick * jump, since: gun === "laser" ? 9 : shot, beam: gun === "laser" && fired ? 1 : 0, t: time });
    dot.setAttribute("transform", `translate(${X(x)} ${Y(c.force[Math.round(x * 10)])})`); barrel.busy = x > 0 || shot < 1;
  });
  for (const [k, [name]] of Object.entries(GUNS)) { const b = document.createElement("button"); b.textContent = name; b.onclick = () => { auto = !calm; pick(k); }; $("guns").append(b); }
  function pick(k) { gun = k; fired = false; shot = 9; clock = 0; x = 0; [...$("guns").children].forEach((b, i) => b.setAttribute("aria-pressed", Object.keys(GUNS)[i] === k)); $("feel").textContent = GUNS[k][1]; plot(); barrel.dirty = true; }
  slide.oninput = () => { auto = false; held = true; x = +slide.value; barrel.busy = true; }; for (const e of ["change", "pointerup", "pointercancel", "blur"]) slide.addEventListener(e, () => { held = false; }); slide.addEventListener("keydown", () => { held = true; auto = false; });
  pick("pistol");

  for (const c of document.querySelectorAll("[data-concept]")) { let t = { bow: 1.5, touch: 1.3 }[c.dataset.concept] || 0.5; picture(c, (g, dt) => { t += calm ? 0 : dt; concept(g, arm, c.dataset.concept, t); }); }

  // under the hood: one loop for each card, half of them drawn each frame
  const hood = { ...hoodA, ...hoodB }, lengths = { ...lengthsA, ...lengthsB }, stills = { ...stillsA, ...stillsB };
  for (const [i, c] of document.querySelectorAll("[data-hood]").entries()) { const k = c.dataset.hood; let t = calm ? stills[k] : 0, turn = i; picture(c, (g, dt) => { if (!calm) { t = (t + dt) % lengths[k]; if (turn++ % 2) return; } hood[k](g, { arm, guns, curves }, t); }); }
}
start().catch(e => { console.error(e); const img = Object.assign(new Image(), { src: "img/cover.jpg", alt: "The HexaSense arm" }); img.style.cssText = "max-width:100%"; $("film").replaceWith(img); document.querySelectorAll("#beats, .two canvas, .concepts canvas, .six canvas, #guns").forEach(n => n.hidden = true); });
