import * as THREE from 'three';
import { beam, sunlit, WINDOW } from './light.js';
import { TAU, ss, clamp, mix } from './geo.js';

// Didi's kitchen as it looks: the room from tools/kitchen, the daylight that was kept in two pictures, and the sun, which is real and moves.
const C = (h) => new THREE.Color(h), BRIGHT = 1.12, COOL = /^(in_|d_oven$|d_fridge$|g_oven$|i_(milk|cream|egg|butter|strawberry|raspberry|blueberry)$)/, STILL = /^(sky|pane|logo)$/;
export async function makeRoom({ renderer, again, V0, own }) {
  const load = new THREE.TextureLoader(), pic = async (k, srgb, rep) => { const t = await again(() => load.loadAsync(`assets/${k}.webp${V0}`)); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const [map, bin, day, glow, oak, floor, tile, logo] = await Promise.all([again(() => fetch(`assets/kitchen.json${V0}`).then((r) => r.json())), again(() => fetch(`assets/kitchen.bin${V0}`).then((r) => r.arrayBuffer())), pic('light-day'), pic('light-glow'), pic('oak', true, true), pic('floor', true, true), pic('tile', true, true), pic('logo', true)]);
  const T = { oak, floor, tile, plaster: own.plaster, stone: own.stone }, scene = new THREE.Scene(), u = { kDayMap: { value: day }, kGlowMap: { value: glow }, kDay: { value: BRIGHT * map.light.day * Math.PI }, kGlow: { value: 0.6 * BRIGHT * map.light.glow * Math.PI } };
  for (const t of [day, glow]) { t.channel = 1; t.anisotropy = 4; t.generateMipmaps = true; }

  // ----- materials: the room keeps its light in the picture, loose things take it from the air around them -----
  const kept = new Map(), FLAT = { plaster: [0.5, 0.2], stone: [0.7059, 0.8] };
  function material(name, lit) {
    const key = `${name}${lit ? 1 : 0}`; if (kept.has(key)) return kept.get(key); const [hex, rough, metal, tex, wide] = map.mats[name]; let m;
    if (name === 'glass') { m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, transparent: true, opacity: 0.13, depthWrite: false }); kept.set(key, m); return m; }
    m = new THREE.MeshStandardMaterial({ color: C(hex), roughness: rough, metalness: metal, side: ['linen', 'linen2', 'leaf'].includes(name) ? THREE.DoubleSide : THREE.FrontSide }); if (tex) { const t = T[tex].clone(); t.repeat.setScalar(1 / wide); t.needsUpdate = true; m.map = t; }
    if (name === 'lamp') { m.emissive = C('#ffd9a0'); m.emissiveIntensity = 1.5; } if (lit) m.lightMap = day; const [avg, much] = FLAT[tex] ?? [1, 1], dull = lit && rough > 0.58 && !metal;
    m.onBeforeCompile = (s) => { sunlit(s); if (lit) { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <lightmap_pars_fragment>', 'uniform sampler2D kDayMap,kGlowMap; uniform float kDay,kGlow;').replace('#include <lights_fragment_maps>', `{ vec3 l=texture2D(kDayMap,vLightMapUv).rgb, g=texture2D(kGlowMap,vLightMapUv).rgb; irradiance+=l*l*kDay+g*g*kGlow; }\n${dull ? '' : THREE.ShaderChunk.lights_fragment_maps.slice(THREE.ShaderChunk.lights_fragment_maps.indexOf('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )'))}`); }
      if (FLAT[tex]) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `diffuseColor.rgb*=1.+(texture2D(map,vMapUv).rgb-${avg.toFixed(4)})*${(much / avg).toFixed(4)};`); if (tex && lit) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(1.35-.55*dot(texture2D(map,vMapUv).rgb,vec3(.333))),.05,1.);`); };
    m.customProgramCacheKey = () => `room${lit ? 1 : 0}${dull ? 1 : 0}${tex ?? ''}`; kept.set(key, m); return m;
  }
  const groups = {}, shapes = {};
  for (const p of map.parts) {
    const n = p.v, g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), U = new Float32Array(n * 2), q = new Uint16Array(bin, p.p, n * 4), w = new Uint16Array(bin, p.u, n * 2); for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) P[i * 3 + a] = p.lo[a] + p.sp[a] * q[i * 4 + a] / 65535; for (let a = 0; a < 2; a++) U[i * 2 + a] = p.ul[a] + p.us[a] * w[i * 2 + a] / 65535; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(bin, p.n, n * 4), 4), 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (p.l !== undefined) g.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(bin, p.l, n * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(p.big ? new Uint32Array(bin, p.x, p.i) : new Uint16Array(bin, p.x, p.i), 1));
    if (/^[vmt]_/.test(p.g)) { (shapes[p.g] ??= []).push({ g, m: p.m }); continue; } const lit = !COOL.test(p.g), m = new THREE.Mesh(g, STILL.test(p.g) ? null : material(p.m, lit)), G = groups[p.g] ??= Object.assign(new THREE.Group(), { name: p.g }); m.userData.m = p.m; m.matrixAutoUpdate = false; m.receiveShadow = p.m !== 'glass'; m.castShadow = !['wall', 'ceil', 'floor', 'glass'].includes(p.m) && !STILL.test(p.g); if (p.m === 'glass') m.renderOrder = 5; G.add(m); if (!G.parent) scene.add(G);
  }
  // a thing you can carry, made fresh from its shape
  const thing = (name, swap) => { const G = new THREE.Group(); for (const { g, m } of shapes[name]) { const o = new THREE.Mesh(g, swap ?? material(m, false)); o.castShadow = o.receiveShadow = true; G.add(o); } return G; };

  // ----- what is outside: a bright morning with leaves in it, and the street behind frosted glass -----
  const out = { kLeaves: beam.kLeaves, kNow: beam.kNow, kSkyA: { value: C('#fff6e6').multiplyScalar(1.5) }, kSkyB: { value: C('#d9c9a8') }, kWho: { value: 0 } };
  const VS = 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }';
  groups.sky.children[0].material = new THREE.ShaderMaterial({ uniforms: out, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: `varying vec3 vP; uniform sampler2D kLeaves; uniform float kNow; uniform vec3 kSkyA,kSkyB; void main(){ vec2 q=vP.xy-vec2(${WINDOW.x},${WINDOW.y}), s=vec2(sin(kNow*.43)*.006,cos(kNow*.31)*.004); float near=textureLod(kLeaves,q*.42+vec2(.66,.52)+s,1.6).g, far=textureLod(kLeaves,q*.40+vec2(.5,.62)-s,3.).b; vec3 c=mix(kSkyA,kSkyB*1.25,smoothstep(.35,-.9,q.y)*.55); c=mix(c,vec3(.50,.52,.33),far*.42); c=mix(c,vec3(.20,.225,.12),near*.62); gl_FragColor=vec4(c,1.); }` });
  groups.pane.children[0].material = new THREE.ShaderMaterial({ uniforms: out, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: `varying vec3 vP; uniform float kWho,kNow; uniform vec3 kSkyA; float el(vec2 p,vec2 c,vec2 r){ return length((p-c)/r); } void main(){ vec2 q=vec2(vP.z-.2,vP.y); vec3 c=mix(vec3(.80,.70,.56),kSkyA*.82,smoothstep(.9,2.1,vP.y)); q.x+=.12-.12*kWho+sin(kNow*.7)*.006; float d=min(el(q,vec2(0.,1.60),vec2(.115,.15)),min(el(q,vec2(0.,1.0),vec2(.27,.47)),el(q,vec2(0.,1.40),vec2(.085,.12)))); float s=smoothstep(1.32,.72,d)*kWho; c=mix(c,vec3(.27,.20,.16),s*.86); gl_FragColor=vec4(c,1.); }` });
  groups.logo.children[0].material = material('paper', true); { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: logo, transparent: true, color: '#cdbfa9' })); m.position.set(0.18, 1.6, 2.262); m.rotation.y = Math.PI; scene.add(m); }

  // ----- the music player: a walnut box on the wall, a record in it, a cord to pull -----
  const player = (() => {
    const G = new THREE.Group(), box = new THREE.Shape(), w = 0.125, r = 0.022; box.moveTo(-w + r, -w).lineTo(w - r, -w).quadraticCurveTo(w, -w, w, -w + r).lineTo(w, w - r).quadraticCurveTo(w, w, w - r, w).lineTo(-w + r, w).quadraticCurveTo(-w, w, -w, w - r).lineTo(-w, -w + r).quadraticCurveTo(-w, -w, -w + r, -w);
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 256; x.fillStyle = '#2b2320'; x.fillRect(0, 0, 256, 256); x.lineWidth = 1; for (let i = 50; i < 126; i += 3) { x.strokeStyle = i % 2 ? '#4a3c35' : '#1f1916'; x.beginPath(); x.arc(128, 128, i, 0, TAU); x.stroke(); } for (const a of [0.5, 0.5 + Math.PI]) { const g = x.createConicGradient(a, 128, 128); g.addColorStop(0, 'rgb(239 232 220 / 0)'); g.addColorStop(0.06, 'rgb(239 232 220 / .3)'); g.addColorStop(0.12, 'rgb(239 232 220 / 0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); } x.fillStyle = '#a5482b'; x.beginPath(); x.arc(128, 128, 46, 0, TAU); x.fill(); x.fillStyle = '#efe8dc'; x.beginPath(); x.arc(128, 104, 12, 0, TAU); x.fill(); x.fillStyle = '#a5482b'; x.beginPath(); x.arc(133, 101, 10, 0, TAU); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = (g, k) => { const o = new THREE.Mesh(g, typeof k === 'string' ? material(k, false) : k); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
    m(new THREE.ExtrudeGeometry(box, { depth: 0.03, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 6 }), 'walnut'); const disc = m(new THREE.CircleGeometry(0.098, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 0.42 })); disc.position.z = 0.0365; disc.castShadow = false; m(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 16).rotateX(Math.PI / 2), 'brass').position.z = 0.04;
    const cord = new THREE.Group(), line = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.13, 6), material('linen', false)), bead = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12), material('brass', false)); line.position.y = -0.055; bead.position.y = -0.125; cord.add(line, bead); cord.position.set(0.07, -0.12, 0.018); G.add(cord); G.position.set(-0.63, 1.52, WINDOW.z + 0.003); G.scale.setScalar(1.22); scene.add(G); let speed = 0;
    return { G, move(dt, on, pulled) { speed += ((on ? 3.4 : 0) - speed) * (1 - Math.exp(-dt * 1.6)); disc.rotation.z -= speed * dt; cord.position.y = -0.12 - 0.022 * Math.sin(Math.PI * clamp(pulled / 0.34)); } };
  })();

  // ----- the clock -----
  const hand = (w, l, z) => { const g = new THREE.BoxGeometry(w, l, 0.003); g.translate(0, l * 0.42, 0); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#2b2320', roughness: 0.5 })); m.position.set(-0.63, 1.98, WINDOW.z + z); scene.add(m); return m; }, hour = hand(0.011, 0.095, 0.028), minute = hand(0.007, 0.145, 0.032);

  // ----- the sun -----
  const sun = new THREE.DirectionalLight('#ffe0b4', 9 * BRIGHT * 0.52); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -0.72, right: 0.72, top: 0.72, bottom: -0.72, near: 0.3, far: 6 }); sun.shadow.radius = 3; sun.shadow.normalBias = 0.006; sun.shadow.bias = -0.0008; scene.add(sun, sun.target); beam.kLeaves.value = own.window;
  function time(t) {   // t: minutes since midnight
    const k = clamp((t - 540) / 330), az = mix(-0.20, 0.34, k), el = mix(0.335, 0.42, Math.sin(k * Math.PI * 0.8)), d = beam.kBeamD.value.set(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); sun.target.position.set(WINDOW.x, WINDOW.y, WINDOW.z); sun.position.copy(sun.target.position).addScaledVector(d, 1); sun.shadow.camera.far = 5.6; hour.rotation.z = -t / 720 * TAU; minute.rotation.z = -t / 60 * TAU;
  }
  // what the shiny things reflect: this very room
  function look() { const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.05, 20, rt), pm = new THREE.PMREMGenerator(renderer); cam.position.set(0.1, 1.25, 0.12); scene.add(cam); const on = beam.kBeamOn.value; beam.kBeamOn.value = 1; for (let i = 0; i < 2; i++) { renderer.shadowMap.needsUpdate = true; cam.update(renderer, scene); const old = scene.environment; scene.environment = pm.fromCubemap(rt.texture).texture; old?.dispose(); } beam.kBeamOn.value = on; scene.remove(cam); rt.dispose(); pm.dispose(); }
  time(540); return { scene, player, groups, shapes, thing, material, sun, time, look, out, at: map.at, spot: map.spot, u };
}
