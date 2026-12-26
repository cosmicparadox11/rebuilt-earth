// The globe itself: relief, sea floor, water, drifting clouds and air. Maps come from tools/bake-earth.py.
import * as T from 'three';

export const SURFACE = 1;            // sea level
const TOP = .024;                    // height of a 6500 m peak: about 23 times life, or it would not show
const CLOUDS = 1.03;
const DIR = 'data/earth/';

const noise = `
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

export function buildEarth({ renderer, scene, small, redraw, onHeights }) {
  const loader = new T.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const flat = (r, g, b, a = 255) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
  const load = (name, srgb, done) => loader.load(DIR + name, t => {
    t.anisotropy = aniso; t.wrapS = T.RepeatWrapping; if (srgb) t.colorSpace = T.SRGBColorSpace; done(t); redraw();
  }, undefined, () => console.warn('Map missing:', name));

  // u = 0 of SphereGeometry sits at -x; turn it so longitude 0 faces +z
  const sphere = (r, a, b) => new T.SphereGeometry(r, a, b).rotateY(-Math.PI / 2);
  const u = {
    relief: { value: flat(128, 128, 255) }, cloudMap: { value: flat(0, 0, 0) }, cloudTurn: { value: 0 }, cloudShade: { value: 0 },
    sunDir: { value: new T.Vector3(0, 0, 1) }, close: { value: 0 }, eye: { value: new T.Vector3(0, 0, 4) },
  };
  const ground = new T.MeshStandardMaterial({ color: '#17408a', roughness: .95, displacementScale: TOP });
  ground.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = normalize(position); vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec2 vU; uniform sampler2D relief, cloudMap; uniform float cloudTurn, cloudShade, close; uniform vec3 sunDir, eye;${noise}
      float wet;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 P = normalize(vP), E = normalize(cross(vec3(0,1,0), P)), N = cross(P, E);
      vec3 rl = texture2D(relief, vU).rgb; wet = smoothstep(.35, .65, rl.b);
      // fine grain where the camera is near enough to see past the photograph
      float g1 = vn(P * 420.), g2 = vn(P * 1100.);
      diffuseColor.rgb *= mix(1., mix(.80, 1.20, g1 * .6 + g2 * .4), close * (1. - wet) * .8);
      // soft shadow of the clouds, slid along the sun's direction
      vec3 C = normalize(P + (sunDir - P * dot(sunDir, P)) * .02);
      vec2 cu = vec2(atan(C.x, C.z) / 6.2831853 + .5 - cloudTurn, asin(clamp(C.y, -1., 1.)) / 3.14159265 + .5);
      diffuseColor.rgb *= 1. - textureLod(cloudMap, cu, 2.).r * cloudShade;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.96, .40, wet);')
      .replace('#include <normal_fragment_maps>', `
      vec2 q = rl.rg * 2. - 1.; vec2 sl = sign(q) * q * q * .12 * 16.;                       // slopes, exaggerated like the peaks
      sl += (1. - wet) * close * .35 * vec2(vn(P * 420. + E * .4) - g1, vn(P * 420. + N * .4) - g1);
      float w = wet * mix(.05, .04, close); sl += w * vec2(vn(P * 260.) - .5, vn(P * 260. + 9.) - .5);
      vec3 on = normalize(P - E * sl.x * (1. - wet) - N * sl.y * (1. - wet) - (E * sl.x + N * sl.y) * wet);
      normal = normalize((viewMatrix * vec4(on, 0.)).xyz);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(.8, .28, close);')
      .replace('#include <opaque_fragment>', `
      // air: the ground turns blue towards the edge of the globe
      float rim = 1. - max(dot(P, normalize(eye - P)), 0.);
      outgoingLight = mix(outgoingLight, vec3(.30, .55, 1.), pow(rim, 3.5) * .75);
      #include <opaque_fragment>`);
  };
  const land = new T.Mesh(sphere(1, small ? 256 : 512, small ? 128 : 256), ground); land.receiveShadow = true; scene.add(land);

  const cloudMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...u, amount: { value: 0 } },
    vertexShader: `varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = normalize(mat3(modelMatrix) * position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vP; uniform sampler2D cloudMap; uniform vec3 sunDir, eye; uniform float amount;${noise}
      void main(){ vec3 P = normalize(vP), E = normalize(cross(vec3(0,1,0), P)), N = cross(P, E);
        float c = texture2D(cloudMap, vU).r;
        vec2 px = vec2(1.5 / 2048., 1.5 / 1024.);                                             // lit from one side, so the tops have shape
        float dx = texture2D(cloudMap, vU + vec2(px.x, 0.)).r - texture2D(cloudMap, vU - vec2(px.x, 0.)).r, dy = texture2D(cloudMap, vU + vec2(0., px.y)).r - texture2D(cloudMap, vU - vec2(0., px.y)).r;
        float lit = clamp(dot(normalize(P - (E * dx + N * dy) * .8), sunDir), 0., 1.);
        float rim = max(dot(P, normalize(eye - P * ${CLOUDS})), 0.);
        gl_FragColor = vec4(mix(vec3(.50, .60, .82), vec3(1., .985, .96), smoothstep(.0, .75, lit)), c * amount * smoothstep(0., .3, rim));
        #include <colorspace_fragment>
      }`,
  });
  // the colours above are already display colours
  cloudMat.fragmentShader = cloudMat.fragmentShader.replace('#include <colorspace_fragment>', '');
  const clouds = new T.Mesh(sphere(CLOUDS, 128, 80), cloudMat); clouds.renderOrder = 2; scene.add(clouds);

  const air = new T.Mesh(sphere(1.13, 96, 64), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.BackSide, uniforms: u,
    vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vW; uniform vec3 eye, sunDir; void main(){ vec3 d = normalize(vW - eye); float t = -dot(eye, d); vec3 c = eye + d * t; float r = length(c);
      float a = pow(clamp((1.13 - r) / .13, 0., 1.), 2.6) * (.45 + .55 * smoothstep(-.7, .6, dot(c / r, sunDir)));
      gl_FragColor = vec4(.56, .78, 1., a * .85); }`,
  }));
  air.renderOrder = 1; scene.add(air);

  /* ---------- maps: a light one first, the sharp ones after ---------- */
  const max = renderer.capabilities.maxTextureSize; let best = 0;
  const colour = w => load(`ground-${w}.webp`, true, t => {
    if (w < best) return t.dispose(); best = w; const first = !ground.map; ground.map?.dispose(); ground.map = t; ground.color.set('#fff'); if (first) ground.needsUpdate = true;
    if (first) colour(small || max < 8192 ? 4096 : 8192);
  });
  colour(2048);
  load('relief.jpg', false, t => { u.relief.value = t; });
  let have = 0; load(small ? 'clouds-2048.webp' : 'clouds-4096.webp', false, t => { u.cloudMap.value = t; have = 1; });
  load('height.png', false, t => {
    ground.displacementMap = t; ground.needsUpdate = true;
    const c = document.createElement('canvas'), w = c.width = t.image.width, h = c.height = t.image.height, x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(t.image, 0, 0); const px = x.getImageData(0, 0, w, h).data;
    onHeights(v => { const i = Math.round(((Math.atan2(v.x, v.z) / (2 * Math.PI) + .5) * w - .5 + w)) % w, j = Math.min(h - 1, Math.max(0, Math.round((.5 - Math.asin(v.y) / Math.PI) * h - .5))); return 1 + px[(j * w + i) * 4] / 255 * TOP; });
  });

  return {
    drift(s) { u.cloudTurn.value = (u.cloudTurn.value + s * .00035) % 1; },
    update(d, sun, eye) {
      const near = 1 - T.MathUtils.smoothstep(d, 1.7, 3.6);
      u.close.value = near; u.sunDir.value.copy(sun).normalize(); u.eye.value.copy(eye);
      cloudMat.uniforms.amount.value = have * (.86 - .74 * near); u.cloudShade.value = have * (.42 - .30 * near);
      clouds.rotation.y = u.cloudTurn.value * 2 * Math.PI; clouds.visible = have > 0;
    },
  };
}
