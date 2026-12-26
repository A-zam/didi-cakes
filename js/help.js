import * as THREE from 'three';
import { clamp, mix, ss, TAU } from './geo.js';

// Finding your way: an arrow over the next place, a trail on the floor, names on things, a small map, clocks for what runs by itself,
// and an answer to everything the hands do. It shows, it never does.
const $ = (s) => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), NS = 'http://www.w3.org/2000/svg', CLAY = '#a5482b', CREAM = '#fff1d6';
const TOP = { fridge: [-2.32, 1.28, -1.22], oven: [-1.45, 0.66, -1.24], hob: [-1.3, 1.36, -1.66], sink: [0.35, 1.42, -1.72], left: [-2.2, 1.52, 0.02], right: [-2.2, 1.52, 1.17], mint: [1.04, 1.36, -1.86], serve: [2.45, 1.3, 1.3], bin: [1.02, 0.82, 2.0], mixer: [-1.0, 1.5, 0.12], stand: [0.92, 1.42, 0.12], pack: [2.08, 1.36, -1.62] };
const ROOMS = [['left', -2.7, -0.57, 0.34, 1.16], ['right', -2.7, 0.6, 0.34, 1.17], ['fridge', -2.66, -2.08, 0.68, 0.68], ['oven', -1.9, -2.08, 0.9, 0.64], ['c1', -0.98, -2.08, 0.93, 0.64], ['sink', -0.03, -2.08, 0.76, 0.64], ['mint', 0.75, -2.08, 0.6, 0.64], ['rack', 1.37, -2.08, 0.48, 0.64], ['pack', 1.87, -2.08, 0.83, 0.64], ['d1', -1.37, 1.84, 1.94, 0.44], ['bin', 0.85, 1.88, 0.34, 0.34], ['serve', 2.31, 0.9, 0.39, 0.92]];

export function makeHelp({ scene, cam, S, POS, calm, say, onGo }) {
  const ui = { goal: $('#goal'), jobs: $('#jobs'), toast: $('#toast'), tags: $('#tags'), map: $('#map') }, words = ui.goal.querySelector('span'), where = ui.goal.querySelector('small'), needle = ui.goal.querySelector('svg'), va = V(), vb = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  let on = true, now = 0, goal = null, tags = [], jobSig = '', goalSig = '', tagSig = '', queue = [], busy = 0, key = '';
  const flat = (color, opacity, depth = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: depth, side: THREE.DoubleSide, toneMapped: false });

  // ----- in the room -----
  const mark = new THREE.Group(), cone = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4, 1).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: CLAY, emissive: CLAY, emissiveIntensity: 0.55, transparent: true, depthTest: false })), lid = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.028, 4, 1), cone.material); lid.position.y = 0.064; mark.add(cone, lid); mark.traverse((o) => { o.renderOrder = 9; }); mark.visible = false; scene.add(mark);
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.225, 56).rotateX(-Math.PI / 2), flat(CLAY, 0.8)); disc.renderOrder = 3; disc.visible = false; scene.add(disc);
  const shape = new THREE.Shape([[0, -0.075], [0.085, 0.02], [0.085, 0.07], [0, -0.022], [-0.085, 0.07], [-0.085, 0.02]].map(([x, y]) => new THREE.Vector2(x, y))), trail = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), flat(CLAY, 0.72), 40); trail.count = 0; trail.frustumCulled = false; trail.renderOrder = 3; scene.add(trail);
  const waves = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), flat(CREAM, 0, false)); m.renderOrder = 8; m.visible = false; m.t = 9; scene.add(m); return m; });
  const N = 72, bp = new Float32Array(N * 3).fill(-9), bv = new Float32Array(N * 4), bits = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(bp, 3)), new THREE.PointsMaterial({ size: 0.017, color: CREAM, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false })); bits.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a*=smoothstep(.5,.2,length(gl_PointCoord-.5));'); }; bits.frustumCulled = false; bits.renderOrder = 8; scene.add(bits); let bn = 0;
  function burst(p, bad = false, r = 0.2) {   // a ring that opens and a few crumbs of light
    const w = waves.reduce((a, b) => (b.t > a.t ? b : a)); w.t = 0; w.r = r; w.bad = bad; w.material.color.set(bad ? CLAY : CREAM); w.position.set(p[0], p[1] + 0.02, p[2]); w.up = p[3]; if (bad || calm) return;
    for (let i = 0; i < 18; i++) { const k = bn++ % N, a = i / 18 * TAU, s = 0.16 + 0.14 * Math.random(); bp.set([p[0] + Math.cos(a) * r * 0.45, p[1] + 0.03, p[2] + Math.sin(a) * r * 0.45], k * 3); bv.set([Math.cos(a) * s, 0.42 + 0.3 * Math.random(), Math.sin(a) * s, 0.95], k * 4); }
  }

  // ----- the answer: what just happened, in a few words -----
  const ICON = { ok: 'M3.5 9.5 7.5 13.5 15 5', no: 'M4.5 4.5 13.5 13.5M13.5 4.5 4.5 13.5', big: 'M3.5 9.5 7.5 13.5 15 5', info: 'M9 1.8a7.2 7.2 0 1 0 .01 0M9 5v4.2l2.8 1.8' };
  function show({ text, kind }) {
    const e = ui.toast; e.className = kind; e.replaceChildren(); const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'), t = document.createElement('span'); s.setAttribute('viewBox', '0 0 18 18'); p.setAttribute('d', ICON[kind]); p.setAttribute('pathLength', '1'); s.append(p); t.textContent = text; e.append(s, t); e.hidden = false; busy = { ok: 1.25, big: 2.1, no: 2.5, info: 2.6 }[kind]; e.now = kind;
    for (const a of e.getAnimations()) a.cancel(); e.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : kind === 'no' ? [{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(0)' }] : [{ opacity: 0, transform: 'translateY(10px) scale(.94)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { duration: kind === 'no' ? 380 : 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); if (!calm && kind !== 'no') p.animate([{ strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDasharray: 1, strokeDashoffset: 0 }], { duration: 420, delay: 90, fill: 'backwards', easing: 'ease-out' });
    if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(kind === 'no' ? [18, 50, 18] : 14);
  }
  function toast(text, kind = 'ok') {   // big news waits its turn, small news makes way
    if (!text) return; const big = kind === 'big' || kind === 'info'; if (kind === 'ok' && busy > 0.4 && ['big', 'info'].includes(ui.toast.now)) return; if (big && ui.toast.now === 'no') busy = 0; if (busy > 0.3 && ui.toast.now !== 'ok' && big) { queue = queue.filter((q) => q.text !== text).slice(-1); queue.push({ text, kind }); return; } show({ text, kind });
  }

  // ----- the map -----
  const svg = ui.map.querySelector('svg'), el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; }, rects = {}; svg.setAttribute('viewBox', '-2.8 -2.18 5.6 4.56');
  for (const [id, x, y, w, h] of ROOMS) rects[id] = el('rect', { x, y, width: w, height: h, rx: 0.07 }); rects.table = el('rect', { x: -1.5, y: -0.38, width: 3, height: 0.95, rx: 0.09 });
  const line = el('polyline', { class: 'way' }), dot = el('circle', { r: 0.15, class: 'dot' }), me = el('path', { d: 'M0-.25.17.17 0 .08-.17.17Z', class: 'me' });
  ui.map.addEventListener('click', (e) => { const m = svg.getScreenCTM()?.inverse(); if (!m) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); let best = null, d = 1e9; for (const id of ['left', 'right', 'fridge', 'oven', 'hob', 'sink', 'mint', 'rack', 'pack', 'd1', 'bin', 'serve', 'mixer', 'scale', 'board', 'stand']) { const q = spotOf(id), l = Math.hypot(q[0] - p.x, q[2] - p.y); if (l < d) { d = l; best = id; } } if (d < 0.9) onGo(best); });
  const spotOf = (id) => TOP[id] ?? (POS[id] ? [POS[id][0], POS[id][1] + 0.38, POS[id][2]] : S[id] ? S[id].look.toArray() : [0, 1, 0]), group = (id) => ({ hob: 'oven', d2: 'd1', d3: 'd1' }[id] ?? (rects[id] ? id : 'table'));

  // ----- names on things -----
  const pool = new Map(); function names(list) {   // [{ id, text, p, want, f }]
    tags = list; const sig = list.map((t) => t.id + t.text + t.want).join('|'); if (sig === tagSig) return; tagSig = sig; const keep = new Set(list.map((t) => t.id)); for (const [id, e] of pool) if (!keep.has(id)) { e.remove(); pool.delete(id); }
    for (const t of list) { let e = pool.get(t.id); if (!e) { e = document.createElement('button'); e.type = 'button'; e.tabIndex = -1; e.addEventListener('click', () => tags.find((q) => q.id === t.id)?.f?.()); ui.tags.append(e); pool.set(t.id, e); } e.textContent = t.text; e.classList.toggle('want', !!t.want); t.e = e; t.w = 0; }
    for (const t of list) t.e = pool.get(t.id);
  }
  let walls = [], wallT = 0; function lay() {
    const placed = [], W = innerWidth, H = innerHeight; if ((wallT -= 1) < 0) { wallT = 12; walls = ['#card', '#clock', '#goal', '#jobs', '#lang', '#map', '#away', '#acts', '#arms', '#note', '#state', '#stick'].map((s) => $(s)).filter((e) => e && !e.hidden && e.childElementCount + (e.textContent ? 1 : 0)).map((e) => e.getBoundingClientRect()).filter((r) => r.width); }
    for (const t of [...tags].sort((a, b) => !!b.want - !!a.want || a.p[1] - b.p[1])) {
      const e = pool.get(t.id); if (!e) continue; va.set(t.p[0], t.p[1], t.p[2]); const far = va.distanceTo(cam.position); va.project(cam); const w = t.w ||= e.offsetWidth || 60, x = (va.x + 1) / 2 * W, y = (1 - va.y) / 2 * H, r = { l: x - w / 2 - 3, r: x + w / 2 + 3, t: y - 15, b: y + 15 }, hit = (q) => r.l < (q.r ?? q.right) && r.r > (q.l ?? q.left) && r.t < (q.b ?? q.bottom) && r.b > (q.t ?? q.top); if (t.want && va.z < 1 && x > 0 && x < W) for (let i = 0; i < 40 && (r.t < 8 || walls.some(hit)); i++) { r.t += 6; r.b += 6; }   // what is needed is never covered
      const ok = va.z < 1 && r.l > 0 && r.r < W && r.t > 0 && r.b < H && !placed.some(hit) && !walls.some(hit);
      if (ok) placed.push(r); e.style.opacity = ok ? (t.want ? 1 : mix(1, 0.82, ss(2, 4.5, far))) : 0; e.style.visibility = ok ? 'visible' : 'hidden'; if (ok) e.style.transform = `translate(${(x - w / 2).toFixed(1)}px,${(r.t + 2).toFixed(1)}px)`;
    }
  }

  // ----- the line that says what comes next, and the clocks -----
  function next(g, text, place) { goal = g; const sig = g ? text + '|' + g.to : ''; if (sig === goalSig) return; const first = !goalSig; goalSig = sig; ui.goal.hidden = !g || !on; words.textContent = text; ui.goal.dataset.place = place ?? ''; if (g && on && !first && !calm) words.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' }); }
  ui.goal.addEventListener('click', () => { if (goal?.to && !ui.goal.classList.contains('here')) { onGo(goal.to); return; } for (const e of document.querySelectorAll('#bench .lead, #tags .want')) e.animate(calm ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ scale: 1 }, { scale: 1.16 }, { scale: 1 }, { scale: 1.1 }, { scale: 1 }], { duration: 620, easing: 'ease-in-out' }); });
  const chips = {}; function clocks(list) {
    const sig = list.map((j) => j.id + j.text + j.mood).join('|'); if (sig !== jobSig) { jobSig = sig; const keep = new Set(list.map((j) => j.id)); for (const id in chips) if (!keep.has(id)) { chips[id].remove(); delete chips[id]; } for (const j of list) { let c = chips[j.id]; if (!c) { c = chips[j.id] = document.createElement('button'); c.type = 'button'; c.append(document.createElement('span'), document.createElement('i')); c.addEventListener('click', () => c.to && onGo(c.to)); ui.jobs.append(c); } c.to = j.to; c.className = j.mood; c.firstChild.textContent = j.text; } const order = (m) => (m === 'bad' ? 0 : m === 'good' ? 1 : 2); ui.jobs.append(...[...list].sort((a, b) => order(a.mood) - order(b.mood)).map((j) => chips[j.id])); }
    for (const j of list) chips[j.id].style.setProperty('--p', j.p.toFixed(3));
  }

  function frame(dt, { pos, at, going, path, length }) {
    now += dt; if (busy > 0) { busy -= dt; if (busy <= 0) { if (queue.length) show(queue.shift()); else ui.toast.hidden = true; } }
    const g = on ? goal : null, to = g?.to, there = !to || at === to; mark.visible = !there; if (!there) { const p = spotOf(to); mark.position.set(p[0], p[1] + (calm ? 0 : 0.03 * Math.sin(now * 4)), p[2]); va.copy(mark.position); const k = clamp(va.distanceTo(cam.position) / 2.4, 0.42, 1.5); mark.scale.setScalar(k); mark.rotation.y = calm ? 0.78 : now * 1.6; }
    const walk = !there && !at; disc.visible = walk; let n = 0; if (walk) { const s = S[to].stand; disc.position.set(s[0], 0.012, s[1]); disc.scale.setScalar(calm ? 1 : 1 + 0.08 * Math.sin(now * 4)); const pts = [[pos.x, pos.z], ...path], total = length, step = 0.27, shift = calm ? 0 : (now * 0.42) % step; for (let d = 0.42 + shift; d < total - 0.24 && n < 40; d += step) { let l = d, i = 1; while (i < pts.length) { const a = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l <= a) break; l -= a; i++; } if (i >= pts.length) break; const [ax, az] = pts[i - 1], [bx, bz] = pts[i], a = Math.hypot(bx - ax, bz - az) || 1, x = ax + (bx - ax) * l / a, z = az + (bz - az) * l / a, k = ss(0.4, 0.75, d) * ss(total - 0.2, total - 0.5, d); trail.setMatrixAt(n++, M.compose(va.set(x, 0.011, z), Q.setFromEuler(E.set(0, Math.atan2(-(bx - ax), -(bz - az)), 0)), vb.setScalar(Math.max(0.01, k)))); } trail.instanceMatrix.needsUpdate = true; } trail.count = n; trail.visible = n > 0;
    // which way to turn
    cam.getWorldDirection(va); const face = Math.atan2(va.x, -va.z); if (to) { const p = spotOf(to), a = Math.atan2(p[0] - cam.position.x, -(p[2] - cam.position.z)) - face; needle.style.transform = `rotate(${(a * 180 / Math.PI).toFixed(1)}deg)`; } const txt = there ? '' : `${ui.goal.dataset.place}${length > 0.6 ? `, ${length.toFixed(length < 3 ? 1 : 0).replace('.', document.documentElement.lang === 'en' ? '.' : ',')} ${say('metre')}` : ''}`; if (where.textContent !== txt) where.textContent = txt; needle.toggleAttribute('hidden', there); ui.goal.classList.toggle('here', there);
    // the map turns nothing: the window is always up
    me.setAttribute('transform', `translate(${(at ? S[at].stand[0] : pos.x).toFixed(3)} ${(at ? S[at].stand[1] : pos.z).toFixed(3)}) rotate(${(face * 180 / Math.PI).toFixed(1)})`); dot.style.display = to ? '' : 'none'; if (to) { const p = spotOf(to); dot.setAttribute('cx', clamp(p[0], -2.6, 2.6)); dot.setAttribute('cy', clamp(p[2], -2, 2.2)); } line.setAttribute('points', walk ? [[pos.x, pos.z], ...path].map((q) => q.map((v) => v.toFixed(2)).join(',')).join(' ') : ''); const k = to ? group(to) : ''; if (k !== key) { rects[key]?.classList.remove('on'); rects[k]?.classList.add('on'); key = k; }
    for (const w of waves) { if (w.t > 0.8) { w.visible = false; continue; } w.t += dt; const a = w.t / 0.8; w.visible = a < 1; w.scale.setScalar(w.r * mix(0.45, 1.35, 1 - (1 - Math.min(1, a)) ** 3)); w.material.opacity = 0.95 * (1 - a); if (w.up) w.quaternion.copy(cam.quaternion); else w.rotation.set(-Math.PI / 2, 0, 0); }
    for (let i = 0; i < N; i++) { if (bv[i * 4 + 3] <= 0) continue; bv[i * 4 + 3] -= dt; if (bv[i * 4 + 3] <= 0) { bp[i * 3 + 1] = -9; continue; } bv[i * 4 + 1] -= 1.1 * dt; for (let j = 0; j < 3; j++) bp[i * 3 + j] += bv[i * 4 + j] * dt; } bits.geometry.attributes.position.needsUpdate = true; lay();
  }
  function reset() { goal = null; goalSig = jobSig = tagSig = ''; queue = []; busy = 0; ui.toast.hidden = true; ui.goal.hidden = true; for (const id in chips) { chips[id].remove(); delete chips[id]; } for (const e of pool.values()) e.remove(); pool.clear(); tags = []; bp.fill(-9); bv.fill(0); for (const w of waves) { w.t = 9; w.visible = false; } }
  return { frame, burst, toast, next, clocks, names, reset, spotOf, get on() { return on; }, set on(x) { on = x; goalSig = '#'; document.documentElement.classList.toggle('unguided', !x); } };
}
