import * as THREE from 'three';
import { Sky } from '../../vendor/Sky.js';
const $ = s => document.querySelector(s), rad = THREE.MathUtils.degToRad, V = (x, y, z) => new THREE.Vector3(x, z, -y); // model: x south, y east into the hill, z up, metres
const canvas = $('canvas'), touch = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches, Q = new URLSearchParams(location.search);
const fail = t => { $('#msg').textContent = t; $('#bar').hidden = true; };
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { fail('This view needs WebGL, which this browser has turned off.'); throw Error('no webgl'); }
let ratio = Math.min(devicePixelRatio, touch ? 1.5 : 2); renderer.setPixelRatio(ratio); renderer.info.autoReset = false;
renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .15, 12000), world = new THREE.Group(); world.rotation.x = -Math.PI / 2; scene.add(world);

// ------------------------------------------------------------ model file
async function load() {
  const r = await fetch('kailasa.bin'); if (!r.ok) throw Error(r.status); const total = +r.headers.get('content-length') || 0, parts = []; let got = 0;
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) $('#bar i').style.width = Math.min(90, got / total * 90) + '%'; }
  let b = new Blob(parts); const m = new Uint8Array(await b.slice(0, 2).arrayBuffer());
  return m[0] === 0x1f && m[1] === 0x8b ? new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.arrayBuffer();
}
function reader(buf) {
  const n = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const raw = ([o], T, len) => new T(buf, base + o, len);
  const delta = ([o, count, planes], comps) => { // undo byte planes, zigzag and running difference
    const a = new Uint8Array(buf, base + o, count * planes), out = new Int32Array(count), per = count / comps;
    for (let c = 0, i = 0; c < comps; c++) for (let k = 0, sum = 0; k < per; k++, i++) { let z = a[i] | a[i + count] << 8 | a[i + 2 * count] << 16; if (planes > 3) z |= a[i + 3 * count] << 24; sum += (z >>> 1) ^ -(z & 1); out[i] = sum; }
    return out;
  };
  return { head, raw, delta };
}
function geometry(f, m) {
  const n = m.verts, q = f.delta(m.pos, 3), o = f.delta(m.oct, 2), c = f.delta(m.col, 4), P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = m.lo[k] + q[k * n + i] / 65535 * m.size[k]; C[i * 4 + k] = c[k * n + i]; } C[i * 4 + 3] = c[3 * n + i];
    let x = (o[i] - 128) / 127, y = (o[n + i] - 128) / 127, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * Math.sign(t || 1); y = (1 - Math.abs(t)) * Math.sign(y || 1); }
    const l = 127 / Math.hypot(x, y, z); N[i * 4] = x * l; N[i * 4 + 1] = y * l; N[i * 4 + 2] = z * l;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('tone', new THREE.BufferAttribute(C, 4, true));
  const idx = f.delta(m.idx, 1); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), 1)); g.computeBoundingSphere(); return g;
}

function volume(g) { // below zero when the triangles face inwards
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), p = g.attributes.position.array, x = g.index.array; let v = 0;
  for (let i = 0; i < x.length; i += 3) { const [a, b, d] = [x[i] * 3, x[i + 1] * 3, x[i + 2] * 3], ax = p[a] - c.x, ay = p[a + 1] - c.y, az = p[a + 2] - c.z, bx = p[b] - c.x, by = p[b + 1] - c.y, bz = p[b + 2] - c.z, dx = p[d] - c.x, dy = p[d + 1] - c.y, dz = p[d + 2] - c.z; v += ax * (by * dz - bz * dy) + ay * (bz * dx - bx * dz) + az * (bx * dy - by * dx); }
  return v;
}

// ------------------------------------------------------------ materials: baked stone colour and shading, plus fine grain that never runs out up close
const noise = /* glsl */`
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p) { return n3(p) * .5 + n3(p * 2.03 + 7.) * .27 + n3(p * 4.1 + 3.) * .15 + n3(p * 8.3) * .08; }`;
function stone(kind, inst) {
  const m = new THREE.MeshStandardMaterial({ roughness: .93 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 tone; ${inst ? 'attribute vec4 tint;' : ''} varying vec4 vTone; varying vec3 vP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTone = ${inst ? 'vec4(tint.rgb * tint.rgb, tint.a)' : 'vec4(tone.rgb * tone.rgb, tone.a)'}; vP = ${inst ? '(instanceMatrix * vec4(position, 1.)).xyz' : 'position'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vTone; varying vec3 vP; float gH; ${noise}
      vec3 rough(vec3 N, float h, float amt) { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition); vec3 r1 = cross(b, N), r2 = cross(N, a); float d = dot(a, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * N - amt * g); }`)
      .replace('#include <color_fragment>', `float far = length(vViewPosition), near = smoothstep(38., 5., far), mid = smoothstep(150., 30., far), grain = mid > 0. ? mix(.5, fb(vP * 6.5), mid) : .5, fine = near > 0. ? fb(vP * 34.) : .5;
        vec3 base = vTone.rgb * mix(1., smoothstep(.12, .88, grain) * 1.15 + .43, .85) * mix(1., .35 + 1.3 * fine, near); base = mix(base, vec3(.30, .27, .22), smoothstep(.62, .72, fb(vP * 11. + 40.)) * near * .35);
        ${kind === 'Hill' || kind === 'Plain' ? 'base *= .72 + .56 * fb(vP * .9);' : 'float run = fb(vec3(vP.xy * 1.3, vP.z * .09)); base *= mix(1., .55, smoothstep(.5, .68, run) * .6);'}
        diffuseColor.rgb = base; gH = grain * .045 + fine * .02 * near;`)
      .replace('#include <normal_fragment_maps>', `normal = rough(normal, gH, ${kind === 'Plain' ? '.0' : '.8'} * smoothstep(120., 12., far));`)
      .replace('#include <aomap_fragment>', 'float occ = mix(.24, 1., pow(vTone.a, .8)); reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * .5; reflectedLight.directDiffuse *= mix(.7, 1., smoothstep(.0, .45, vTone.a));');
  };
  m.customProgramCacheKey = () => kind + !!inst; return m;
}
function leaf(name) {
  const grass = /turf|tuft/.test(name), lawn = /turf/.test(name), m = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (instanceMatrix * vec4(position, 1.)).xyz; vR = fract(sin(dot(instanceMatrix[3].xy, vec2(12.99, 78.23))) * 43758.5);');
    const [a, b] = lawn ? ['.040,.080,.014', '.095,.145,.034'] : grass ? ['.075,.092,.022', '.230,.180,.070'] : ['.030,.058,.012', '.095,.120,.030'];
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; varying float vR; ${noise}`).replace('#include <color_fragment>', `diffuseColor.rgb = 1.25 * mix(vec3(${a}), vec3(${b}), clamp(fb(vP * .1) * 1.6 - .42 + vR * .35, 0., 1.));`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .55));');
  };
  m.customProgramCacheKey = () => 'leaf' + grass + lawn; return m;
}
const bark = new THREE.MeshStandardMaterial({ color: 0x4a3f36, roughness: .95 });

// ------------------------------------------------------------ light, after the times of day in the film
const TIMES = { Morning: { az: 24, el: 33, color: [1, .84, .66], power: 5.2, ev: 1.2, sky: .62, haze: [.66, .67, .66] }, Midday: { az: 50, el: 58, color: [1, .92, .81], power: 5.4, ev: .9, sky: .7, haze: [.66, .71, .75] }, Sunset: { az: 16, el: 12, color: [1, .60, .32], power: 5.6, ev: 1.35, sky: .5, haze: [.72, .55, .42] } };
const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, near: 1, far: 420 }); sun.shadow.normalBias = .06; sun.shadow.bias = -.0004; scene.add(sun, sun.target); sun.target.position.copy(V(0, 40, 6));
const sky = new Sky(); sky.scale.setScalar(9000); scene.add(sky); Object.assign(sky.material.uniforms.turbidity, { value: 5 }); sky.material.uniforms.rayleigh.value = 1.3; sky.material.uniforms.mieCoefficient.value = .004; sky.material.uniforms.mieDirectionalG.value = .8;
sky.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(3.)) * 1.0;\n#include <tonemapping_fragment>'); };
const bounce = new THREE.HemisphereLight(0xffffff, 0x8a6a4a, 1); const fill = new THREE.DirectionalLight(); scene.add(bounce, fill); /* light thrown back by the sunlit walls */ scene.fog = new THREE.FogExp2(0xffffff, .00042);
const pm = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene(); let env, dirty = true, time = 'Morning';
function light(name) {
  const t = TIMES[time = name], a = rad(t.az), e = rad(t.el), d = V(Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e));
  sun.position.copy(sun.target.position).addScaledVector(d, 200); sun.color.setRGB(...t.color); sun.intensity = t.power; sky.material.uniforms.sunPosition.value.copy(d); renderer.toneMappingExposure = t.ev;
  scene.fog.color.setRGB(...t.haze); bounce.color.setRGB(.86, .88, .95).lerp(sun.color, name === 'Sunset' ? .45 : .25); bounce.groundColor.setRGB(.42, .30, .20); bounce.intensity = t.sky * 1.8; fill.color.copy(sun.color); fill.intensity = t.sky * .75; fill.position.copy(V(d.x * 40 + 60, -120, 70));
  skyScene.add(sky); env?.dispose(); env = pm.fromScene(skyScene, 0, 1, 20000); scene.add(sky); scene.environment = env.texture; scene.environmentIntensity = t.sky * .22; renderer.shadowMap.needsUpdate = dirty = true; press('#times', name);
}

// ------------------------------------------------------------ viewpoints and moving about
const VIEWS = { // name: [from, look at, how you move, field of view]
  Above: [[-20, -62, 40], [0, 34, 7], 'orbit', 42], Gate: [[-9, -34, 1.75], [0, 20, 8.5], 'walk', 48], Court: [[13.4, 11.9, 1.75], [9.5, 48, 10], 'walk', 66],
  Elephants: [[17.6, 42.2, 1.75], [11.4, 51, 4.2], 'walk', 58], Tower: [[17.2, 45, 23], [0, 73, 21], 'orbit', 46], Rim: [[21, 99, 47], [-2, 62, 23.5], 'orbit', 62] };
const pos = new THREE.Vector3(), at = new THREE.Vector3(); let mode = 'orbit', yaw = 0, pitch = 0, dist = 1, grid, fly = null; const keys = new Set(); let walking = false, moved = false;
const floor = (x, y) => { const g = grid.head, i = Math.round((x - g.x) / g.step), j = Math.round((y - g.y) / g.step); if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return null; const v = grid.data[j * g.nx + i]; return v < 0 ? null : v / 80 - 2; };
const free = (x, y) => [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]].every(([a, b]) => floor(x + a, y + b) !== null);
function nearest(x, y) { for (let r = 0; r < 12; r += .25) for (let a = 0; a < 6.28; a += .3) { const u = x + Math.cos(a) * r, v = y + Math.sin(a) * r; if (free(u, v)) return [u, v]; } return [x, y]; }
const aim = () => { const d = at.clone().sub(pos); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(THREE.MathUtils.clamp(d.y / d.length(), -1, 1)); dist = d.length(); };
const dir = (y = yaw, p = pitch) => new THREE.Vector3(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
function press(sel, name) { for (const b of $(sel).children) b.setAttribute('aria-pressed', b.textContent === name); }
function view(name, cut) {
  const [f, l, m, fov] = VIEWS[name]; let p = f; if (m === 'walk') { const [x, y] = nearest(f[0], f[1]); p = [x, y, floor(x, y) + 1.65]; }
  const wide = fov * (innerWidth < innerHeight ? 1.25 : 1), to = { p: V(...p), l: V(...l), fov: wide }; mode = m; keys.clear(); walking = false; press('#views', name); hint(); $('#go').hidden = !(touch && m === 'walk');
  if (cut || still) { pos.copy(to.p); at.copy(to.l); cam.fov = wide; aim(); dirty = true; return; }
  if (mode === 'walk') at.copy(pos).addScaledVector(dir(), 30); fly = { t: 0, p0: pos.clone(), l0: at.clone(), f0: cam.fov, ...to, up: Math.max(0, 34 - Math.max(pos.y, to.p.y)) * (pos.distanceTo(to.p) > 12 ? 1 : 0) };
}
const hint = () => $('#hint').textContent = mode === 'walk' ? (touch ? 'Drag to look. Hold Walk to move.' : 'Drag to look. Move with W A S D or the arrow keys, Shift to hurry.') : touch ? 'Drag to turn. Pinch to go closer.' : 'Drag to turn. Scroll to go closer.';
const ptr = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); pinch = 0; });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { ptr.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o || fly) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  if (mode === 'walk') { yaw += dx * .0032; pitch = THREE.MathUtils.clamp(pitch + dy * .0032, -1.2, 1.35); }
  else { yaw -= dx * .0042; pitch = THREE.MathUtils.clamp(pitch - dy * .0042, -1.45, -.03); }
  moved = dirty = true;
});
function zoom(k) { if (mode === 'orbit') { dist = THREE.MathUtils.clamp(dist * k, 9, 260); dirty = true; } else { cam.fov = THREE.MathUtils.clamp(cam.fov * k, 24, 75); dirty = true; } }
canvas.addEventListener('wheel', e => { e.preventDefault(); if (!fly) zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
addEventListener('keydown', e => { if (e.target.closest?.('button') && /^(Enter| )$/.test(e.key)) return; if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); if (/Arrow/.test(e.code)) e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const go = $('#go'); go.addEventListener('pointerdown', e => { go.setPointerCapture(e.pointerId); walking = true; }); for (const t of ['pointerup', 'pointercancel', 'contextmenu']) go.addEventListener(t, e => { e.preventDefault(); walking = false; });
const has = (...k) => k.some(c => keys.has(c)) ? 1 : 0; let speed = 0;
function step(dt) {
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 2.6); const k = fly.t * fly.t * fly.t * (fly.t * (fly.t * 6 - 15) + 10); pos.lerpVectors(fly.p0, fly.p, k); pos.y += Math.sin(Math.PI * k) * fly.up; at.lerpVectors(fly.l0, fly.l, k); cam.fov = fly.f0 + (fly.fov - fly.f0) * k; aim(); if (fly.t === 1) fly = null; return dirty = true;
  }
  const f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') + (walking ? 1 : 0), s = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
  if (mode === 'orbit') { if (s || f) { yaw += s * dt * .8; pitch = THREE.MathUtils.clamp(pitch - f * dt * .5, -1.45, -.03); dirty = true; } pos.copy(at).addScaledVector(dir(), -dist); return; }
  if (!f && !s) return void (speed = 0);
  speed += ((has('ShiftLeft', 'ShiftRight') ? 6.5 : 2.6) - speed) * Math.min(1, dt * 6); const l = Math.hypot(f, s), vx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) / l * speed * dt, vz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) / l * speed * dt;
  if (free(pos.x + vx, -pos.z)) pos.x += vx; if (free(pos.x, -(pos.z + vz))) pos.z += vz; pos.y += (floor(pos.x, -pos.z) + 1.65 - pos.y) * Math.min(1, dt * 9); dirty = true;
}
function size() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; dirty = true; } addEventListener('resize', size);
let last = 0, slow = 0;
function draw() { cam.position.copy(pos); cam.lookAt(pos.clone().add(dir())); cam.updateProjectionMatrix(); renderer.info.reset(); renderer.render(scene, cam); }
function frame(now) {
  requestAnimationFrame(frame); const gap = (now - last) / 1000; last = now; step(Math.min(.05, gap)); if (!dirty) { slow = 0; return; } dirty = false; draw();
  slow = gap > .034 ? slow + 1 : Math.max(0, slow - 2); if (slow > 24 && ratio > .8) { ratio = Math.max(.8, ratio * .8); renderer.setPixelRatio(ratio); size(); slow = 0; } // keep weaker computers smooth
}

try {
  const f = reader(await load()); $('#bar i').style.width = '94%'; await new Promise(r => setTimeout(r, 30));
  for (const m of f.head.meshes) { const o = new THREE.Mesh(geometry(f, m), stone(/Hill|Plain/.test(m.name) ? m.name : 'Stone')); o.name = m.name; o.receiveShadow = true; o.castShadow = m.name !== 'Plain'; world.add(o); }
  const M = new THREE.Matrix4();
  for (const s of f.head.sets) {
    const base = geometry(f, s), a = f.raw(s.m, Float32Array, s.count * 12), tint = s.tint && f.raw(s.tint, Uint8Array, s.count * 4), plant = s.kind !== 'stone', small = /turf|tuft/.test(s.name), sides = [[], []];
    for (let i = 0; i < s.count; i += small && touch ? 4 : 1) { M.fromArray([...a.subarray(i * 12, i * 12 + 12), 0, 0, 0, 1]).transpose(); sides[M.determinant() < 0 ? 1 : 0].push(i); }
    const inward = !plant && volume(base) < 0; if (inward) { const n = base.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] = -n[i]; }
    sides.forEach((ids, mirrored) => { // mirrored copies need their triangles wound the other way, or they show inside out
      if (!ids.length) return; const g = base.clone(); if (mirrored ^ inward) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t; } }
      if (tint) { const t = new Uint8Array(ids.length * 4); ids.forEach((i, k) => { t.set(tint.subarray(i * 4, i * 4 + 4), k * 4); t[k * 4 + 3] = Math.max(80, t[k * 4 + 3]); }); g.setAttribute('tint', new THREE.InstancedBufferAttribute(t, 4, true)); }
      const o = new THREE.InstancedMesh(g, s.kind === 'leaf' ? leaf(s.name) : plant ? bark : stone('Stone', true), ids.length); o.name = s.name;
      ids.forEach((i, k) => o.setMatrixAt(k, M.fromArray([...a.subarray(i * 12, i * 12 + 12), 0, 0, 0, 1]).transpose())); o.receiveShadow = !small; o.castShadow = !small; o.computeBoundingSphere(); world.add(o);
    });
  }
  grid = { head: f.head.grid, data: f.raw(f.head.grid.h, Int16Array, f.head.grid.nx * f.head.grid.ny) };
  for (const [sel, list, fn] of [['#views', VIEWS, view], ['#times', TIMES, light]]) for (const n in list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => fn(n); $(sel).append(b); }
  size(); light(TIMES[Q.get('time')] ? Q.get('time') : 'Morning'); view(VIEWS[Q.get('view')] ? Q.get('view') : 'Above', true); $('#ui').hidden = false; draw(); $('#load').classList.add('gone'); requestAnimationFrame(frame);
  window.kailasa = { free, renderer, view, light, pos, info: () => renderer.info.render, draw, floor };
} catch (e) { console.error(e); fail('The temple did not load. Check the connection and reload the page.'); }
