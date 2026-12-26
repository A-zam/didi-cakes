import * as THREE from 'three';
import { CAKES, STOPS, WALLS, FINALE, LOOP } from './config.js';
import { ss, clamp, mix, TAU } from './geo.js';
import { L, N, STEP, DROP, EARLY, LAST, ride, stand, sink, face, fit, pace } from './coil.js';
import { makeSun, makeFlour, makeSky, makePillars, makeWire, makeName, makeLogo } from './world.js';
import { loadCakes } from './cakes.js';
import { makePost } from './post.js';
import { lang, say, onChange, picked, toggle, fillAbout } from './order.js';

const $ = (s) => document.querySelector(s), html = document.documentElement, query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || query.has('calm');
const again = async (f, n = 4) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n) throw e; await new Promise((r) => setTimeout(r, 300 * i * i)); } };   // shaky connection: ask again
const rest = () => new Promise((r) => setTimeout(r)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const V0 = new URL(import.meta.url).search;   // the version stamp, so pictures and code always belong together
const ST = [...STOPS, LOOP], END = STOPS.length - 1;
const phase = (el, k) => { // a moon drawn as one path: k 0 new, 1 full
  const rx = Math.abs(1 - 2 * k) * 10; el.setAttribute('d', `M0 -10A10 10 0 0 1 0 10A${rx.toFixed(2)} 10 0 0 ${k > 0.5 ? 1 : 0} 0 -10Z`);
};
const can3D = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
boot().catch((e) => { console.error(e); const why = $('.why'); why.dataset.say = can3D() ? 'stuck' : 'plain'; why.textContent = say(why.dataset.say); html.classList.remove('js', 'loading'); });

async function boot() {
  window.didiStarted = true;
  html.classList.add('loading'); const load = (k) => phase($('#wait path'), clamp(k, 0.02, 1)); load(0.02);
  const renderer = new THREE.WebGLRenderer({ canvas: $('#sky'), powerPreference: 'high-performance' });
  $('#sky').addEventListener('webglcontextlost', (e) => { e.preventDefault(); const n = +(sessionStorage.didiTries || 0) + 1; sessionStorage.didiTries = n; sessionStorage.didiQuality = n === 1 ? 0.75 : 0.5; sessionStorage.didiStop = html.dataset.at ?? 0; html.classList.remove('js', 'loading'); if (n <= 2) setTimeout(() => location.reload(), 600); });

  // ----- her photos and logo -----
  const files = { stone: 0, lightTop: 0, lightSide: 0, plaster: 0, window: 0, paper: 1, logoRing: 1, logoDidi: 1, logoArt: 1, logoCakes: 1, logoSince: 1 };
  const loader = new THREE.TextureLoader(), T = {}, keys = Object.keys(files); let got = 0;
  const words = CAKES.flatMap((c) => Object.values(c.name)).join('');
  const [boxes] = await Promise.all([again(() => fetch(`assets/logo.json${V0}`).then((r) => r.json())), document.fonts.load('100px Forum', words), document.fonts.load('100px Forum', 'Didi'),
    ...keys.map(async (k) => { const t = await again(() => loader.loadAsync(`assets/${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}.webp${V0}`)); T[k] = t; t.anisotropy = 8; if (files[k] && !k.startsWith('logo')) t.colorSpace = THREE.SRGBColorSpace; load(++got / keys.length * 0.4); })]);
  for (const t of [T.plaster, T.stone]) t.wrapS = t.wrapT = THREE.RepeatWrapping; T.lightTop.generateMipmaps = false; T.lightTop.minFilter = THREE.LinearFilter; T.lightSide.wrapS = THREE.RepeatWrapping;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 420), light = { uTint: { value: new THREE.Color(1, 1, 1) }, uFog: { value: new THREE.Color() } };
  T.window.generateMipmaps = false; T.window.minFilter = THREE.LinearFilter; const sun = makeSun(T.window), flour = makeFlour(scene, sun, calm ? 0 : 320), sky = makeSky(scene, T.plaster, sun), wire = makeWire(scene), logo = makeLogo(scene, boxes, { ring: T.logoRing, didi: T.logoDidi, art: T.logoArt, cakes: T.logoCakes, since: T.logoSince });
  const items = [];
  const cakes = await loadCakes((u) => again(() => fetch(u + V0)), (n) => again(() => loader.loadAsync(`assets/${n}.webp${V0}`)), [...CAKES.map((c) => c.photo), 'home'], light), stands = makePillars(scene, T, N + 1, light); load(0.62);
  for (const [i, c] of CAKES.entries()) {
    const holder = new THREE.Group(); holder.add(cakes[i].mesh); scene.add(holder); const name = makeName(scene, i + 1, 'Forum'); name.write(c.name[lang]);
    items.push({ ...c, ...cakes[i], stand: stands.list[i], holder, label: name, i, s: STOPS[i + 1], pull: 0, ry: 0, vy: 0, yaw: 0, pick: 0 }); renderer.initTexture(cakes[i].u.uT.value); load(0.62 + (i + 1) * 0.03); await rest();
  }
  // the last stand carries no cake but flour, eggs and a whisk: her words stand beside it
  const HOME = N + 1, holder = new THREE.Group(); holder.add(cakes[N].mesh); scene.add(holder); renderer.initTexture(cakes[N].u.uT.value);
  items.push({ ...cakes[N], home: true, stand: stands.list[N], holder, label: { write() {}, fit() {}, u: { uA: { value: 0 } }, m: { position: V() } }, i: N, s: STOPS[HOME], pull: 0, ry: 0, vy: 0, yaw: 0, pick: 0 });
  let spoken = lang; onChange(() => { if (spoken === lang) return; spoken = lang; items.forEach((it, i) => { if (!it.home) it.label.write(CAKES[i].name[lang]); }); size(); shown = null; });
  const post = makePost(renderer, scene, camera);
  // ----- where are we -----
  let p = 0, target = 0, stop = 0, vel = 0, time = 0, since = 0, lastInput = -9, shown = null, orbit = 0, orbitV = 0;
  const ptr = { x: 0, y: 0, lx: 0, ly: 0, px: 0, py: 0, sx: -99, sy: -99, down: false, id: null, moved: 0, axis: '' };
  // reading about a cake: you lean in, it moves aside, and its words open next to it
  let reading = false, side = 0, slide = 0; const panel = $('#about'), story = $('#story'); let pane = panel; const slip = $('#slip'), root = html.classList;
  const read = () => { if (reading || !items[stop - 1] || stop === HOME || Math.abs(p - ST[stop]) > 2.5) return; reading = true; fillAbout(items[stop - 1].id); panel.inert = false; root.add('reading'); setTimeout(() => { if (reading) panel.querySelector('h2').focus({ preventScroll: true }); }, 120); };
  const shut = (stay) => { if (!reading) return; const inside = panel.contains(document.activeElement); reading = false; panel.inert = true; root.remove('reading'); if (inside) { document.activeElement?.blur(); if (stay === true) setTimeout(() => $('#hint').focus({ preventScroll: true }), 700); } };
  panel.addEventListener('click', (e) => { if (e.target.closest('[data-shut]')) shut(true); });
  const go = (i) => { shut(); stop = clamp(i, 0, ST.length - 1); target = ST[stop]; lastInput = -9; };
  const nudge = (d) => { if (stop > END) return; shut(); target = clamp(target + d, ST[Math.max(0, stop - 1)], ST[Math.min(END, stop + 1)]); lastInput = time; };
  const settle = () => { if (lastInput < 0 || time - lastInput < 0.16) return; const d = target - ST[stop]; go(Math.abs(d) > 1.5 ? stop + Math.sign(d) : stop); };

  // One deliberate scroll of any size is one step; the coasting that follows a swipe is ignored.
  const wheel = { sum: 0, last: 0, locked: false };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || slip.open || !html.classList.contains('js')) return; e.preventDefault(); if (stop > END) return;
    const d = (e.deltaY || e.deltaX) * (e.deltaMode === 2 ? 400 : e.deltaMode ? 20 : 1), now = performance.now(), idle = now - wheel.last; wheel.last = now;
    if (wheel.locked) { if (Math.abs(p - ST[stop]) > 2.5 || (idle < 140 && Math.abs(vel) > 0.6)) return; wheel.locked = false; wheel.sum = 0; }
    if (idle > 600 || d * wheel.sum < 0) wheel.sum = 0; wheel.sum += d;
    if (Math.abs(wheel.sum) >= 16) { go(stop + Math.sign(wheel.sum)); wheel.sum = 0; wheel.locked = true; } else nudge(d * 0.06);
  }, { passive: false });
  const onButton = (e) => e.target.closest?.('button, a, dialog, #about');
  addEventListener('keydown', (e) => {
    if (slip.open) return; if (e.key === 'Escape') shut(true);
    if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return;
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); if (stop <= END) go(stop + 1); }
    if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(stop - 1); }
    if (e.key === 'Home') go(0); if (e.key === 'End') go(END); if (e.key === 'Enter') reading ? shut() : read();
    const it = items[stop - 1], s = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (s) { if (it) it.vy += s * 2.5; else orbitV += s; }
  });
  const move = (e) => { ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; };
  addEventListener('pointerdown', (e) => { if (onButton(e)) return; move(e); Object.assign(ptr, { down: true, t: performance.now(), id: e.pointerId, lx: e.clientX, ly: e.clientY, moved: 0, axis: '' }); });
  addEventListener('pointermove', (e) => {
    move(e); if (!ptr.down || e.pointerId !== ptr.id) return; const dx = e.clientX - ptr.lx, dy = e.clientY - ptr.ly; ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.moved += Math.hypot(dx, dy);
    if (!ptr.axis && ptr.moved > 9) ptr.axis = e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx) ? 'travel' : 'spin';
    if (ptr.axis === 'travel') nudge(-dy * 0.075); const it = items[stop - 1];
    if (ptr.axis === 'spin') { if (it) { it.vy += dx * 0.02; } else if (stop === END) orbitV += dx * 0.006; }
  });
  const nearest = () => { let best = null, m = 1e9; for (const it of items) { if (it.home) continue; a.copy(it.holder.position).project(camera); const d = Math.hypot((a.x - ptr.x) * camera.aspect, a.y - ptr.y); if (d < m) { m = d; best = it; } } return m < 0.27 * Math.min(1, camera.aspect * 1.2) ? best : null; };
  const release = (e) => { if (e?.type === 'pointerup' && ptr.down && ptr.moved < 9 && stop === END && Math.abs(p - FINALE) < 2) { const it = nearest(); if (it) toggle(it.id); }
    else if (e?.type === 'pointerup' && ptr.down && ptr.moved < 9 && performance.now() - ptr.t < 400) { if (reading) shut(); else if (nearest() === items[stop - 1]) read(); } ptr.down = false; ptr.axis = ''; };
  addEventListener('pointerup', release); addEventListener('pointercancel', release); addEventListener('blur', () => { release(); }); addEventListener('contextmenu', (e) => { if (html.classList.contains('js') && e.pointerType !== 'mouse' && !e.target.closest?.('dialog')) e.preventDefault(); });
  $('#next').addEventListener('click', () => go(stop + 1)); $('#hint').addEventListener('click', () => stop ? read() : go(1)); $('#home').addEventListener('click', () => go(0));

  const a = V();

  // ----- size and quality -----
  let quality = Math.min(devicePixelRatio, 1.7, Math.max(0.6, Math.sqrt(2.5e6 / (innerWidth * innerHeight))), +(sessionStorage.didiQuality || 9)), slow = 0, lite = false, half = 1, wide = 1, press = 0, pressV = 0, open = 0; const a0 = V();
  function size() {
    const l = quality < 0.9; if (l !== lite) { lite = l; for (const t of [post.composer.renderTarget1, post.composer.renderTarget2]) { t.samples = l ? 2 : 4; t.dispose(); } }
    renderer.setPixelRatio(quality); renderer.setSize(innerWidth, innerHeight, false); post.composer.setPixelRatio(quality); post.composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.fov = mix(44, 34, ss(0.6, 1.2, camera.aspect)); half = Math.tan(camera.fov * Math.PI / 360); wide = half * camera.aspect; camera.updateProjectionMatrix();
    const tall = camera.aspect < 0.9; fit(half, wide, tall); ride(0, V(), a0); sky.place(Math.min(half * 0.54, wide * 0.8)); wire.u.uPx.value = half * 0.9 / innerHeight; flour.u.uPx.value = innerHeight * quality / half; sun.uAt.value.set(tall ? 0.02 : wide * 0.5, half * 0.12, half * (tall ? 2.1 : 2.75)); open = Math.atan2(a0.x, a0.z);
    ride(0, logo.group.position, a); face(a, logo.group.quaternion);
    for (const it of items) it.label.fit(half, wide, tall);
  }
  addEventListener('resize', size);

  // the sun goes round the house: white in the morning, low and golden by the tart, then a little moonlight
  const HOUR = [[1, 0.97, 0.9, 0.17, 0.075], [1, 0.97, 0.89, 0.18, 0.075], [1, 0.95, 0.85, 0.2, 0.08], [1, 0.92, 0.78, 0.23, 0.085], [1, 0.88, 0.7, 0.27, 0.09], [1, 0.83, 0.6, 0.32, 0.1], [0.98, 0.9, 0.8, 0.3, 0.08], [1, 0.86, 0.66, 0.5, 0.06], [1, 0.9, 0.78, 0, 0], [1, 0.97, 0.9, 0.17, 0.075]];
  function shine() {
    const k = Math.min(HOUR.length - 2, ST.findLastIndex((s) => p >= s)), f = ss(0.15, 0.85, (p - ST[k]) / (ST[k + 1] - ST[k])), h = HOUR[k].map((v, i) => mix(v, HOUR[k + 1][i], f)), on = ss(0.4, 2.6, since);
    sun.uSun.value.set(h[0], h[1], h[2]); sun.uLit.value = h[3] * on; sun.uShade.value = h[4] * on; sun.uNow.value = calm ? 3 : time; sun.uShift.value = mix(-open, EARLY - Math.PI, ss(6, 26, p)); flour.u.uA.value = 0.42 * on * (1 - ss(LAST + 10, LAST + 40, p));
  }

  const M = new THREE.Matrix4(), pos = V(), dir = V(), Y = V(0, 1, 0), home = V(), view = new THREE.Quaternion();
  const ring = $('#ring'), cap = $('#caption'), hint = $('#hint');
  function frame(dt) {
    time += dt; since += dt; settle();
    const want = (target - p) * (calm ? 2 : 1.7), far = Math.abs(target - p), cap0 = (far > 70 ? 25 + (far - 60) * 0.6 : p > LAST ? 17 : p < STOPS[1] ? 19 : 25) * (calm ? 0.6 : 1);   // the two big turns take their time
    vel += (clamp(want, -cap0, cap0) - vel) * (1 - Math.exp(-dt * (Math.abs(want) > Math.abs(vel) ? 2 : 7))); p += vel * dt;
    if (Math.abs(target - p) < 0.01 && Math.abs(vel) < 0.02) { p = target; vel = 0; }
    if (p >= LOOP - 0.4) { p = target = vel = stop = 0; since = orbit = orbitV = 0; }
    p = Math.max(0, p);

    // camera: along the spring
    const active = items[stop - 1], hold = active?.pull ?? 0, sway = calm ? 0 : 1; ride(p, pos, dir); face(dir, view);
    ptr.px += (ptr.x - ptr.px) * (1 - Math.exp(-dt * 4)); ptr.py += (ptr.y - ptr.py) * (1 - Math.exp(-dt * 4));
    camera.quaternion.copy(view); camera.position.copy(pos).addScaledVector(a.set(1, 0, 0).applyQuaternion(view), ptr.px * 0.8 * sway).addScaledVector(a.set(0, 1, 0).applyQuaternion(view), ptr.py * 0.4 * sway).addScaledVector(dir, L.dist * 0.42 * ss(0, 1, hold));
    if (p > 24) { home.copy(pos).addScaledVector(dir, L.dist); if (hold > 0.001) home.y += 0.35 * hold; camera.quaternion.setFromRotationMatrix(M.lookAt(camera.position, home, Y)); }
    if (!calm) camera.rotateZ(clamp(-vel * 0.002, -0.05, 0.05) * ss(14, 30, p)); camera.updateMatrixWorld();
    // make room for the words or the order: slide the whole picture, so the cake stays whole
    const told = stop === HOME && Math.abs(p - ST[HOME]) < 9; if (reading) pane = panel; else if (told) pane = story; root.toggle('told', told && Math.abs(p - ST[HOME]) < 4);
    side += ((reading || told ? 1 : 0) - side) * (1 - Math.exp(-dt * (calm ? 30 : 3.2))); slide += ((slip.open && innerWidth > 760 ? 1 : 0) - slide) * (1 - Math.exp(-dt * (calm ? 30 : 4)));
    const sheet = innerWidth <= 760, right = Math.max(slide * slip.offsetWidth, sheet ? 0 : side * (innerWidth - pane.offsetLeft)), up = sheet ? side * (pane.offsetHeight + (pane === story && innerHeight > 660 ? 64 : 20)) : 0;
    if (right > 0.5 || up > 0.5) camera.setViewOffset(innerWidth, innerHeight, right / 2, up / 2, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
    shine(); sky.update(p, camera); logo.update(p * pace(), since, Math.min(half * 1.72, wide * 1.84), time, calm); logo.group.visible = p < 24;

    // the spring gives when you reach the end, and bounces once
    const last = p > LAST + 8, want2 = ss(LAST + 2, FINALE - 8, p); if (calm) press = want2; else for (let i = 0; i < 2; i++) { pressV += ((want2 - press) * 70 - pressV * 8.5) * dt / 2; press += pressV * dt / 2; }
    if (!ptr.down) orbitV += -orbit * dt * 0.5; orbitV *= Math.exp(-dt * 2.2); orbit += orbitV * 2 * dt; const turn = last ? (orbit + (calm ? 0 : 0.07 * Math.sin(time * 0.35))) * ss(LAST + 8, FINALE - 4, p) : 0;
    const clear = ss(12, 22, p) * (1 - ss(LOOP - 17, LOOP - 7, p)); light.uFog.value.copy(sky.mist); light.uTint.value.copy(sky.day);
    const y = camera.position.y, dy = sink(p); stands.mu.uMist.value.set(mix(y - 26, dy - 40, clamp(press)), mix(y - 9, dy - 26, clamp(press))); wire.u.uMist.value.set(mix(y - 34, dy - 40, clamp(press)), mix(y - 14, dy - 26, clamp(press)));
    const H = post.composer.renderTarget1.height, floor = up / innerHeight, foot = ss(LAST + 20, FINALE - 4, p), low = ss(0, 0.5, hold) * 0.6; stands.mu.uFoot.value.set(H * mix(camera.aspect < 0.9 ? 0.06 : -0.02, camera.aspect < 0.9 ? 0.27 : 0.2, foot) - H * low, H * mix(camera.aspect < 0.9 ? 0.34 : 0.24, camera.aspect < 0.9 ? 0.42 : 0.33, foot) - H * low); if (floor > 0.01) stands.mu.uFoot.value.set(H * floor * 0.97, H * (floor + 0.09));
    wire.u.uRad.value = mix(L.R, L.ring + 3.4, press); wire.u.uDrop.value = mix(DROP, L.drop, press); wire.u.uTurn.value = turn; wire.u.uSink.value = dy; wire.u.uA.value = clear * mix(0.55, 0.8, clamp(press)) * (1 - side); wire.m.visible = clear > 0.01;

    // cakes on their stands
    items.forEach((it, i) => {
      const d = p - it.s, m = it.stand.m, su = it.stand.u, at = m.position; it.vy *= Math.exp(-dt * 3); it.label.u.uA.value = ss(-13, -4, d) * (1 - ss(7, 15, d)) * (1 - ss(0.05, 0.4, it.pull)) * (1 - ss(0, 0.6, Math.max(side, slide))); it.label.m.visible = it.label.u.uA.value > 0.004;
      it.pick += ((picked.has(it.id) ? 1 : 0) - it.pick) * (1 - Math.exp(-dt * 6));
      const here = i === stop - 1 && Math.abs(d) < 2.5, held = here && ptr.down && ptr.axis !== 'travel';
      const near = here && reading ? (innerHeight < 660 ? 0.16 : camera.aspect > 0.9 ? mix(0.05, 0.5, ss(1.25, 1.65, camera.aspect)) : 0.5) : held ? 1 : 0; it.pull += (near - it.pull) * (1 - Math.exp(-dt * (near ? 1.9 : 3)));
      stand(i, press, turn, at); at.y += dy + (last ? it.pick * 1.1 : 0) - (it.low ?? 0) * (1 - clamp(press));
      const far = at.distanceTo(camera.position), haze = last ? mix(ss(10, 60, far) * 0.6, ss(L.far, L.far * 3.2, far) * 0.7, clamp(press)) : ss(L.dist * 1.25, L.dist * 4.2, far) * 0.72; su.uHaze.value = it.u.uHaze.value = mix(1, haze, clear);
      // one stand at a time, and the next one waiting: the rest step out of sight
      su.uSolid.value = (it.home ? ss(-56, -38, d) * (1 - ss(3, 15, d)) : mix((1 - ss(13, 25, d)) * ss(-56, -38, d), 1, ss(LAST + 8, LAST + 24, p))) * Math.min(1, clear * 3) * (i === stop - 1 ? 1 : 1 - ss(0, 0.6, side));
      a.copy(at).setY(at.y + 0.6).project(camera); const seen = clear > 0.01 && a.z < 1 && Math.abs(a.x) < 1.6; m.visible = seen && su.uSolid.value > 0.01; it.holder.visible = seen && Math.abs(a.y) < 1.6; if (!seen) return;
      // each cake turns to greet you: it keeps its best side towards the camera and gives way a little
      const az = Math.atan2(camera.position.x - at.x, camera.position.z - at.z), off = Math.atan2(Math.sin(az - i * STEP), Math.cos(az - i * STEP));
      it.ry = clamp(mix(it.ry + it.vy * dt * 2, calm ? 0 : (0.05 + 0.08 * it.pull) * Math.sin(time * (0.3 + 0.25 * it.pull) + i), held && Math.abs(it.vy) > 0.05 ? 0 : 1 - Math.exp(-dt * 0.9)), -0.22, 0.22);
      it.holder.position.copy(at); const yaw = az - it.az - (last ? 0 : 0.2 * Math.tanh(off / 0.8)) + it.ry; it.holder.rotation.y = m.rotation.y = yaw; su.uYaw.value = yaw - (i * STEP + turn);
      m.renderOrder = far * 0.001; it.mesh.renderOrder = 12 - far * 0.05; it.u.uSoft.value = clamp((far / L.dist - 1.25) * 1.1, 0, 1.6) * (1 - clamp(press)); it.u.uA.value = su.uSolid.value * mix(ss(-0.85, -0.5, a.y), 1, ss(LAST + 2, LAST + 14, p));
      it.label.m.renderOrder = 12 - it.label.m.position.distanceTo(camera.position) * 0.05;
    });

    post.u.uTime.value = time; post.u.uWarp.value = calm ? 0 : clamp((Math.abs(vel) - 4) / 40, 0, 0.6); post.composer.render(dt);

    // words
    const at = Math.abs(p - ST[stop]) < 3 && stop <= END && (stop || since > 2.8) ? stop : -1, dark = sky.light < 0.24;
    if (at !== shown) {
      shown = at; html.dataset.at = at; const cake = CAKES[at - 1]; html.classList.toggle('finale', at === END); $('#pick').inert = at !== END;
      if (at === 0 || at === HOME) { cap.querySelector('h2').textContent = ''; cap.querySelector('p').textContent = at ? '' : say('soul'); } if (cake) { cap.querySelector('h2').textContent = CAKES[at - 1].name[lang]; cap.querySelector('p').textContent = CAKES[at - 1].line[lang]; }
      hint.textContent = at === 0 ? say('hintStart') : cake ? say('about') : '';
      $('#next').textContent = say(at === 0 ? 'enter' : at === END ? 'again' : 'next'); $('#next').classList.toggle('on', at >= 0);
    }
    html.classList.toggle('dark', dark); html.classList.toggle('away', p > 8);
    phase($('#phase path'), clamp(0.12 + 0.88 * p / FINALE, 0, 1));
    const quiet = hold < 0.12 && !reading; cap.classList.toggle('on', at >= 0 && at <= N && !reading); hint.classList.toggle('on', !!hint.textContent && at >= 0 && quiet); $('#next').classList.toggle('on', at >= 0 && quiet); ring.style.transform = `translate(${ptr.sx}px,${ptr.sy}px) scale(${1 + hold * 0.9})`; ring.style.setProperty('--fill', hold); $('#sky').style.cursor = '';
  }

  // draw every world once behind the curtain, so nothing stutters later
  size(); renderer.setRenderTarget(post.composer.renderTarget1); await renderer.compileAsync(scene, camera);
  const gl = renderer.getContext(), dot = new Uint8Array(4), drawn = () => { frame(0.001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); }, timed = (n) => { drawn(); const t = performance.now(); for (let i = 0; i < n; i++) drawn(); return (performance.now() - t) / n; };
  for (const [i, s] of [...STOPS, 0].entries()) { p = target = s; stop = Math.min(i, END); vel = 0; press = +(s >= FINALE); frame(0); load(0.76 + 0.24 * i / STOPS.length); await rest(); }
  // time the heaviest close-up now, so the first thing anyone sees already runs smoothly
  p = target = STOPS[1]; stop = 1; drawn(); drawn(); const cost = timed(4);
  if (cost > 13) { quality = clamp(quality * Math.sqrt(13 / cost), 0.65, quality); size(); drawn(); }
  if (query.has('time')) console.warn('cost', cost.toFixed(1), 'quality', quality.toFixed(2));
  p = target = vel = stop = since = press = pressV = 0; shown = null;
  if (query.has('at')) { stop = +query.get('at'); p = target = ST[stop]; since = 9; press = +(p >= FINALE); }
  if (sessionStorage.didiStop > 0) { stop = +sessionStorage.didiStop; p = target = ST[stop]; since = 9; } sessionStorage.removeItem('didiStop');   // back to where you were after a graphics reset
  frame(0.016); if (query.has('time')) console.warn('ready', Math.round(performance.now()), renderer.info.programs.length);
  html.classList.remove('loading'); html.classList.add('js');
  let before = 0, fps = 60;
  renderer.setAnimationLoop((now) => {
    const raw = before ? Math.max(0, now - before) / 1000 : 1 / 60; before = now; if (now > 20000) sessionStorage.removeItem('didiTries'); if (html.dataset.freeze) return; frame(Math.min(raw, 0.05));
    if (document.hidden || raw > 0.5) return; fps += (1 / Math.max(raw, 1e-3) - fps) * 0.05; html.dataset.fps = fps.toFixed(0);
    slow = fps < 42 ? slow + raw : Math.min(slow, 0); if (slow > 1.5 && quality > 0.65) { slow = -4; const ms = timed(3); if (ms > 19) { quality = Math.max(0.65, quality * 0.82); size(); } }   // battery savers cap the frame rate: only a slow drawing counts
  });
  window.didi = { timed, frame, go, items, renderer, camera, ptr, scene, get quality() { return quality; }, get state() { return { p, stop, target, vel, time }; }, set p(x) { p = target = x; vel = pressV = 0; press = +(x >= FINALE); }, ride, set since(x) { since = x; } };
}
