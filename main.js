import * as T from 'three';
import { buildEarth, SURFACE } from './earth.js';
import places, { checked } from './data/places.js';
import { models } from './models.js';

const $ = s => document.querySelector(s), css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const calm = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 760px)');
const KINDS = { all: 'All', city: 'Cities', monument: 'Monuments', ancient: 'Ancient' };
// A scan is measured from the real place with photos or lasers. A model is built by hand, in code or by AI.
const DRAWN = new Set(['prambanan', 'pompeii', 'wazir-khan', 'sydney-opera']), CAPTURED = new Set(['grace-cathedral', 'sutro-tower']);
const inViewer = p => p.via === 'Sketchfab' || p.via === 'SuperSplat', isScan = p => CAPTURED.has(p.id) || (inViewer(p) && !DRAWN.has(p.id));
const typeOf = p => isScan(p) ? 'scan' : 'model', TYPES = { model: '3D model', scan: '3D scan' };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const where = p => [...new Set([p.place, p.country])].filter(x => x && x !== p.title).join(', ') || p.title;

/* ---------- places: fan out the ones that share a spot ---------- */
const rad = T.MathUtils.degToRad;
const toVec = (lat, lon, r = 1) => new T.Vector3(Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat)), Math.cos(rad(lat)) * Math.cos(rad(lon))).multiplyScalar(r);
const groups = [];
for (const p of places) {
  let g = groups.find(g => Math.hypot(g.lat - p.lat, (g.lon - p.lon) * Math.cos(rad(p.lat))) < .8);
  if (!g) groups.push(g = { lat: p.lat, lon: p.lon, all: [] });
  p.group = g; g.all.push(p);
}
for (const g of groups) g.all.sort((a, b) => b.top - a.top).forEach((p, i) => {
  const a = i * 2.4, d = i ? .75 + .22 * i : 0;
  p.v = toVec(p.lat + Math.sin(a) * d, p.lon + Math.cos(a) * d / Math.cos(rad(p.lat)));
});

/* ---------- scene ---------- */
const canvas = $('#globe');
let renderer;
try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { $('#stage').hidden = true; }
const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .05, 20);
const TINT = { model: new T.Color(css('--model')), scan: new T.Color(css('--scan')) }, PICKED = new T.Color('#ffffff');
// a scan's mark is a fifth of the size of a model's
const meshes = {}, SIZE = .062, SCAN = 1 / 5; let earth;

function buildScene() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  earth = buildEarth({ renderer, scene, small: small.matches, redraw: () => { dirty = true; }, onHeights: at => { for (const p of places) p.r = at(p.v); dirty = true; } });
  const mat = new T.MeshStandardMaterial({ roughness: .8, flatShading: true });
  const byModel = Object.groupBy ? Object.groupBy(places, p => p.model) : places.reduce((o, p) => ((o[p.model] ||= []).push(p), o), {});
  for (const [k, ps] of Object.entries(byModel)) {
    const m = new T.InstancedMesh((models[k] || models.skyline)(), mat, ps.length);
    m.castShadow = true; m.frustumCulled = false; ps.forEach((p, i) => { p.mesh = m; p.i = i; m.setColorAt(i, TINT[typeOf(p)]); }); meshes[k] = m; scene.add(m);
  }
  scene.add(new T.HemisphereLight('#dfe8ff', '#6d7fb8', 1.4));
  const sun = new T.DirectionalLight('#fff1dc', 2.9); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small.matches ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -1.15, near: .5, far: 6 }); sun.shadow.normalBias = .004; sun.shadow.bias = -.0006;
  scene.add(sun, sun.target); scene.userData.sun = sun;
}

/* ---------- camera: a latitude/longitude and a distance, all eased ---------- */
const FAR = 4.6, NEAR = 1.55;
const view = { lat: 22, lon: 62, d: FAR }, goal = { lat: 22, lon: 62, d: FAR };
let selected = null, hovered = null, lastTouch = -1e9, drag = null, shown = places, visiting = false, flight = null, W = 1, H = 1, dirty = true;
const far = () => FAR * (small.matches ? 1.12 : 1);

function resize() {
  const s = $('#stage'); W = s.clientWidth; H = s.clientHeight; if (!renderer) return;
  renderer.setSize(W, H, false); cam.aspect = W / H;
  // keep the globe clear of the panel on wide screens
  if (small.matches) cam.setViewOffset(W, H, 0, -H * .06, W, H); else cam.setViewOffset(W, H, -Math.min(200, W * .1), H * .03, W, H);
  cam.fov = small.matches ? Math.max(32, 2 * Math.atan(Math.tan(rad(16)) / Math.min(1, W / H)) * 57.3) : 32; cam.updateProjectionMatrix(); dirty = true;
}
const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), mtx = new T.Matrix4(), sc = new T.Vector3(), pos = new T.Vector3(), tmp = new T.Vector3();
function placeModels() {
  const k = SIZE * T.MathUtils.clamp((view.d - 1) / 2.9, .13, .86);
  const on = new Set(shown);
  for (const p of places) {
    const s = !on.has(p) ? 0 : k * (p === selected ? 1.75 : p === hovered ? 1.35 : p.top ? 1.2 : 1) * (isScan(p) ? SCAN : 1);
    p.s = p.s === undefined || calm.matches ? s : p.s + (s - p.s) * .22; if (Math.abs(p.s - s) > 1e-5) dirty = true;
    q.setFromUnitVectors(up, p.v); pos.copy(p.v).multiplyScalar((p.r || SURFACE) - .0008); sc.setScalar(Math.max(p.s, 1e-6));
    p.mesh.setMatrixAt(p.i, mtx.compose(pos, q, sc)); p.mesh.setColorAt(p.i, p === selected || p === hovered ? PICKED : TINT[typeOf(p)]);
  }
  for (const m of Object.values(meshes)) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}
const project = p => {
  tmp.copy(p.v).multiplyScalar((p.r || SURFACE) + (p.s || 0) * .5); const facing = p.v.dot(cam.position) > 1.02; tmp.project(cam);
  p.x = (tmp.x + 1) / 2 * W; p.y = (1 - tmp.y) / 2 * H; p.seen = facing && p.x > 0 && p.x < W && p.y > 0 && p.y < H; p.h = (p.s || 0) * .6 * H / (cam.position.length() - 1) / 1.1;
};
const pool = []; const box = $('#labels');
function drawLabels() {
  const left = small.matches ? 0 : $('#panel').offsetWidth + 24, max = small.matches ? 6 : 16, used = []; let n = 0;
  const order = shown.filter(p => p.seen).sort((a, b) => (b === selected) - (a === selected) || (b === hovered) - (a === hovered) || b.top - a.top || a.group.all.indexOf(a) - b.group.all.indexOf(b));
  for (const p of order) {
    if (n >= max) break;
    const text = p === selected || p === hovered ? p.title : p.kind !== 'city' && p.title.length < 23 ? p.title : p.place.split(',')[0], w = text.length * 7.4 + 40, x = Math.min(Math.max(p.x - w / 2, left), W - w - 4), y = p.y - p.h - 26;
    if (p.x < left || y < 4 || used.some(u => x < u.x + u.w + 6 && x + w + 6 > u.x && y < u.y + 26 && y + 26 > u.y)) continue;
    used.push({ x, y, w }); const e = pool[n] ||= box.appendChild(el('span')); n++;
    e.hidden = false; if (e.textContent !== text) e.textContent = text;
    e.className = 'mark ' + typeOf(p) + (p === selected || p === hovered ? ' on' : ''); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  for (let i = n; i < pool.length; i++) pool[i].hidden = true;
}
let prev = 0, drawn = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(50, t - prev); prev = t; if (visiting || document.hidden) return;
  if (!selected && !drag && !calm.matches && t - lastTouch > 4000 && goal.d > 3) { goal.lon += dt * .0035; dirty = true; }
  if (flight) {
    const k = Math.min(1, (t - (flight.t ||= t)) / flight.ms), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    view.lat = flight.a.lat + (goal.lat - flight.a.lat) * e; view.lon = flight.a.lon + (goal.lon - flight.a.lon) * e;
    view.d = flight.a.d + (goal.d - flight.a.d) * e + Math.sin(Math.PI * k) * flight.hop; dirty = true; if (k === 1) { flight = null; }
  } else for (const k of ['lat', 'lon', 'd']) { const d = goal[k] - view[k]; if (Math.abs(d) > 1e-4) { view[k] += d * (1 - Math.exp(-dt * .011)); dirty = true; } }
  // the clouds drift, but only as often as they need to
  if (earth && !calm.matches && t - drawn > 40) { earth.drift((t - drawn) / 1000); dirty = true; }
  if (!dirty) return; dirty = false; drawn = t;
  cam.position.copy(toVec(view.lat, view.lon, view.d));
  // lean the camera when close, so the models stand up instead of being seen from above
  const lean = T.MathUtils.smoothstep(4.2 - view.d, 0, 2.5) * .92; const east = tmp.set(0, 1, 0).cross(cam.position).normalize().clone();
  const focus = cam.position.clone().normalize(); cam.position.sub(focus).applyAxisAngle(east, lean).add(focus); cam.lookAt(focus.multiplyScalar(lean / .92));
  cam.updateMatrixWorld();
  const sun = scene.userData.sun; sun.position.set(-2.1, 1.7, 2).applyQuaternion(cam.quaternion).normalize().multiplyScalar(3);
  document.body.classList.toggle('close', view.d < far() * .8);
  earth.update(view.d, sun.position, cam.position); placeModels(); places.forEach(project); renderer.render(scene, cam); drawLabels();
}
function flyTo(lat, lon, d) {
  lon = view.lon + T.MathUtils.euclideanModulo(lon - view.lon + 180, 360) - 180;
  const far = Math.hypot(lat - view.lat, lon - view.lon);
  Object.assign(goal, { lat, lon, d }); flight = calm.matches ? null : { a: { ...view }, ms: 800 + Math.min(900, far * 9), hop: Math.min(.9, far / 90) };
  if (calm.matches) Object.assign(view, goal); dirty = true;
}

/* ---------- pointer ---------- */
const touches = new Map();
const nearest = (x, y, r) => { let best = null, bd = r; for (const p of shown) if (p.seen) { const d = Math.hypot(p.x - x, p.y - p.h * .3 - y); if (d < bd) { bd = d; best = p; } } return best; };
const zoom = f => { flight = null; goal.d = T.MathUtils.clamp(1 + (goal.d - 1) * f, NEAR, far() * 1.15); lastTouch = performance.now(); dirty = true; };
const hover = p => { if (p === hovered) return; hovered = p; canvas.classList.toggle('hit', !!p); dirty = true; };
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, e); drag = { x: e.offsetX, y: e.offsetY, moved: touches.size > 1 }; flight = null; Object.assign(goal, view); });
canvas.addEventListener('pointermove', e => {
  lastTouch = performance.now();
  if (!touches.has(e.pointerId)) { hover(nearest(e.offsetX, e.offsetY, 24)); return; }
  if (touches.size === 2) { const o = [...touches.values()].find(t => t.pointerId !== e.pointerId), was = touches.get(e.pointerId), d = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); zoom(d(was, o) / Math.max(1, d(e, o))); touches.set(e.pointerId, e); drag.moved = true; return; }
  const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true; hover(null); const k = 48 * (view.d - 1) / H; goal.lon -= dx * k / Math.max(.35, Math.cos(rad(goal.lat))); goal.lat = T.MathUtils.clamp(goal.lat + dy * k, -75, 80); drag.x = e.offsetX; drag.y = e.offsetY; dirty = true;
});
const end = e => { const d = drag; touches.delete(e.pointerId); if (!touches.size) drag = null; else { const o = [...touches.values()][0]; drag = { x: o.offsetX, y: o.offsetY, moved: true }; } if (e.type === 'pointerup' && d && !d.moved) { const p = nearest(e.offsetX, e.offsetY, 32); if (p) pick(p); } };
canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', () => hover(null));
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(T.MathUtils.clamp(e.deltaY, -120, 120) * .0022)); }, { passive: false });

/* ---------- list ---------- */
let kind = 'all', type = '';
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
for (const p of places) p.find = plain([p.title, p.place, p.country, p.by, p.note].join(' '));
places.sort((a, b) => b.top - a.top || a.title.localeCompare(b.title));
$('#checked').textContent = 'Links checked ' + new Date(checked).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
for (const [k, name] of Object.entries(KINDS)) $('#kinds').append(el('button', { type: 'button', textContent: name, ariaPressed: String(k === kind), onclick(e) { kind = k; for (const b of $('#kinds').children) b.ariaPressed = String(b === e.target); fill(); } }));
for (const [k, name] of Object.entries(TYPES)) $('#types').append(el('button', { type: 'button', className: 'mark ' + k, ariaPressed: 'false', onclick(e) { type = type === k ? '' : k; for (const b of $('#types').children) b.ariaPressed = String(!!type && b === e.currentTarget); fill(); } }, name + 's ', el('span')));
function fill() {
  const words = plain($('#q').value).split(/\s+/).filter(Boolean);
  const found = places.filter(p => (kind === 'all' || p.kind === kind) && words.every(w => p.find.includes(w)));
  Object.keys(TYPES).forEach((k, i) => { $('#types').children[i].lastChild.textContent = found.filter(p => typeOf(p) === k).length; });
  shown = found.filter(p => !type || typeOf(p) === type);
  $('#count').textContent = shown.length ? `${shown.length} ${shown.length === 1 ? 'place' : 'places'} to visit` : 'No rebuilt place matches that yet. Try a country or a shorter word.';
  $('#list').replaceChildren(...shown.map(p => el('li', {}, el('button', { type: 'button', onclick: () => pick(p), onmouseenter: () => hover(p), onmouseleave: () => hover(null) }, el('b', { textContent: p.title }), el('small', { textContent: where(p) + ' · by ' + p.by }), el('i', { className: 'mark ' + typeOf(p), textContent: TYPES[typeOf(p)] })))));
  dirty = true;
}
$('#q').addEventListener('input', fill);
$('#surprise').onclick = () => { const l = shown.filter(p => p.mode === 'visit' && p !== selected); const from = l.length ? l : places; pick(from[Math.floor(Math.random() * from.length)]); };

/* ---------- one place ---------- */
const link = (text, href) => !href ? text : el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });
const setHash = (h, push) => { const u = h ? '#' + h : location.pathname + location.search; if (location.hash.slice(1) !== h) history[push ? 'pushState' : 'replaceState'](null, '', u); };
// Map data inside our own places that has to be credited where people can see it.
const CREDIT = { hampi: ['Map data: © ', link('OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'), ' (ODbL). Terrain: Copernicus DEM GLO-30, © DLR and Airbus, provided under Copernicus by the EU and ESA. Ground colour: ', link('Sentinel-2 cloudless 2016', 'https://s2maps.eu'), ' by EOX IT Services GmbH, contains modified Copernicus Sentinel data 2016 and 2017 (', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'), ').'] };
function pick(p, push = true) {
  selected = p; hover(null); setHash(p.id, push); document.body.classList.add('picked');
  document.title = `${p.title} · Rebuilt Earth`;
  const watch = p.mode === 'watch', verb = watch ? (p.embed ? 'Watch the film' : 'Watch on ' + p.via) : inViewer(p) ? 'See it in 3D' : 'Go inside';
  const go = p.embed ? el('button', { type: 'button', className: 'go', textContent: verb, onclick: () => visit(p) }) : Object.assign(link(verb, p.url), { className: 'go' });
  const near = p.group.all.filter(o => o !== p).slice(0, 5);
  $('#detail').replaceChildren(
    el('button', { type: 'button', className: 'back', textContent: 'All places', onclick: () => unpick() }),
    el('h2', { textContent: p.title }), el('p', { className: 'where', textContent: where(p) }), el('p', { className: 'kind mark ' + typeOf(p), textContent: TYPES[typeOf(p)] + (isScan(p) ? ', captured from the real place' : ', built to look like the real place') }), el('p', { className: 'note', textContent: p.note }),
    el('dl', {}, el('dt', { textContent: 'Made by' }), el('dd', {}, link(p.by, p.byUrl)), ...(p.via ? [el('dt', { textContent: 'Shared on' }), el('dd', {}, link(p.via === 'Web' ? 'the web' : p.via, p.source))] : [])),
    go, el('p', { className: 'hint', textContent: !p.embed ? 'Opens on its own site in a new tab.' : watch ? 'Plays here, from YouTube.' : !p.via ? 'Opens here. Works best on a computer.' : inViewer(p) ? 'Shown in ' + p.via + '’s viewer. Drag to turn, scroll to go closer.' : 'Opens here. Big cities can take a minute to load and work best on a computer.' }),
    ...(CREDIT[p.id] ? [el('p', { className: 'hint' }, ...CREDIT[p.id])] : []),
    ...(near.length ? [el('div', { className: 'near' }, 'Also rebuilt here', ...near.map(o => el('button', { type: 'button', textContent: `${o.title}, by ${o.by}`, onclick: () => pick(o) })))] : []));
  if (small.matches) $('#detail').insertBefore(go, $('#detail dl')), $('#detail').insertBefore($('#detail .hint'), $('#detail dl'));
  $('#browse').hidden = true; $('#detail').hidden = false; $('#detail').scrollTop = 0; $('#detail').focus({ preventScroll: true });
  flyTo(p.lat, p.lon, small.matches ? 2.3 : 2.05);
}
function unpick(push = true) {
  const was = selected; selected = null; setHash('', push); document.title = 'Rebuilt Earth: visit places people remade in 3D'; document.body.classList.remove('picked');
  $('#detail').hidden = true; $('#browse').hidden = false; lastTouch = performance.now(); flyTo(Math.min(40, Math.max(-25, view.lat)), view.lon, far());
  const i = shown.indexOf(was); if (i >= 0) $('#list').children[i].firstChild.focus();
}

/* ---------- going inside ---------- */
function visit(p, push = true) {
  const open = () => {
    if (selected !== p) return; visiting = true; if (push) history.pushState(null, '', '#' + p.id + '/inside');
    $('#v-title').textContent = p.title; $('#v-by').textContent = p.by; p.byUrl ? $('#v-by').href = p.byUrl : $('#v-by').removeAttribute('href'); $('#v-open').href = p.url;
    $('#v-wait').textContent = `Opening ${p.title}. If nothing appears, open it in its own tab.`;
    const yt = p.via === 'YouTube' && p.mode === 'watch' && new URL(p.url).searchParams.get('v');
    const f = el('iframe', { title: `${p.title}, by ${p.by}`, allow: 'fullscreen; autoplay; gamepad; pointer-lock; xr-spatial-tracking; accelerometer; gyroscope', referrerPolicy: 'strict-origin-when-cross-origin' });
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-presentation');
    f.src = yt ? `https://www.youtube-nocookie.com/embed/${yt}` : p.url; f.onload = () => f.focus();
    $('#frame').append(f); $('#visit').hidden = false; $('#app').inert = true; $('#leave').focus();
  };
  if (calm.matches || !push) return open();
  flyTo(p.lat, p.lon, 1.25); setTimeout(open, 750);
}
function leave() {
  if (!visiting) return; visiting = false; $('#frame iframe')?.remove(); $('#visit').hidden = true; $('#app').inert = false; dirty = true;
  if (selected) flyTo(selected.lat, selected.lon, small.matches ? 2.3 : 2.05); $('.go')?.focus();
}
$('#leave').onclick = () => { setHash(selected.id, false); leave(); };
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (visiting) $('#leave').click(); else if (selected) unpick(); });
function route() {
  const [id, inside] = location.hash.slice(1).split('/'), p = places.find(p => p.id === id);
  if (!inside) leave(); if (!p) { if (selected) unpick(false); return; }
  if (p !== selected) { leave(); pick(p, false); } if (inside && p.embed && !visiting) visit(p, false);
}
addEventListener('popstate', route);

if (renderer) { buildScene(); new ResizeObserver(resize).observe($('#stage')); resize(); goal.d = far(); view.d = calm.matches ? far() : far() * 1.5; requestAnimationFrame(frame); }
fill(); route();
