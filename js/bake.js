import { makeMusic } from './music.js';
import { TEXT, BAKE, LANGS, SITE, CAKES } from './config.js';
import { KITCHEN } from './words.js';
import { ss, clamp, mix, TAU } from './geo.js';
import { Cake, KINDS, TICK, R, packOther } from './dough.js';
import { DISHES } from './recipes.js';

// The playground: a menu, a kitchen to bake in, a customer, and then a slice, a name and a picture to share.
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], html = document.documentElement, root = html.classList, query = new URLSearchParams(location.search);
const store = { get: (k) => { try { return localStorage[k]; } catch { return null; } }, set: (k, v) => { try { localStorage[k] = v; } catch { /* private window */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || query.has('calm'), V0 = new URL(import.meta.url).search, wrap = (a) => a - TAU * Math.round(a / TAU);
const again = async (f, n = 4) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n) throw e; await new Promise((r) => setTimeout(r, 300 * i * i)); } };
let lang = [store.get('didiLang'), ...(navigator.languages ?? [])].map((l) => String(l ?? '').slice(0, 2)).find((l) => LANGS.includes(l)) ?? 'uz';
const say = (k) => KITCHEN[lang][k] ?? BAKE[lang][k] ?? TEXT[lang][k], fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const phase = (el, k) => { const rx = Math.abs(1 - 2 * k) * 10; el.setAttribute('d', `M0 -10A10 10 0 0 1 0 10A${rx.toFixed(2)} 10 0 0 ${k > 0.5 ? 1 : 0} 0 -10Z`); };
boot().catch((e) => { console.error(e); root.remove('js', 'loading'); });

async function boot() {
  window.didiStarted = true; root.add('loading'); phase($('#wait path'), 0.3); words();
  const [{ makeOven }] = await Promise.all([import('./oven.js'), document.fonts.load('100px Forum', 'Didi Кремåo‘')]); phase($('#wait path'), 0.6);
  const oven = await makeOven($('#sky'), { calm, again, V0 }), { cu, eye, sun } = oven, cake = new Cake(); phase($('#wait path'), 0.85);

  // Outside the kitchen there are only a few places: the door, the menu, the finished dish. Each has a wall, a sun and a place for the camera.
  const evening = [1, 0.86, 0.66, 0.42, 0.06], STEPS = { start: { wall: 1, sun: [1, 0.97, 0.9, 0.17, 0.075], pitch: 0.44, near: 1, y: 0.7, spin: 0.22 }, menu: { wall: 1, sun: [1, 0.97, 0.9, 0.17, 0.075], pitch: 0.44, near: 1, y: 0.7, spin: 0.22 }, kitchen: { wall: 1, sun: evening, pitch: 0.4, near: 1, y: 0.7, spin: 0 }, done: { wall: 7, sun: evening, pitch: 0.4, near: 0.98, y: 0.78, spin: 0.2 }, shown: { wall: 7, sun: evening, pitch: 0.44, near: 1, y: 0.78, spin: 0.24 } };
  let step = 'start', time = 0, since = 0, secs = 0, morph = 1, morphV = 0, spin = 0.2, side = 0, wallAt = 1, floodTo = null, slice = null, shared = null, show = null, film = null, code = '', toldAt = null, out = null, guest = null, other = null, kit = null, kitWait = null, opening = false;
  const ptr = { x: 0, y: 0, sx: -99, sy: -99, down: false, id: null }, form = $('#sign'), panel = $('#done'), name = () => form.elements.cake.value.trim() || say('mine'), by = () => form.elements.by.value.trim();

  // ----- going from one place to the next -----
  function go(s) {
    if (step === s) return; step = s; since = 0; ptr.down = false; html.dataset.step = s; const w = STEPS[s].wall; if (w !== wallAt) { if (floodTo !== null) { oven.wall.uC0.value.copy(oven.COL[floodTo]); wallAt = floodTo; } floodTo = w; oven.wall.uC1.value.copy(oven.COL[w]); oven.disc = 0.001; }
    root.toggle('cooking', s === 'kitchen'); draw(); const f = { done: '#verdict h2', menu: '#menu h2' }[s]; if (f) setTimeout(() => { if (step === s) $(f).focus({ preventScroll: true }); }, 620); else if (s === 'kitchen') document.activeElement?.blur();
  }
  const openKitchen = () => kitWait ??= (async () => { const { makeKitchen } = await import('./kitchen.js'); const k = await makeKitchen({ oven, cake, again, V0, calm, say, onEnd: finish, onTake: takeNote, onMusic: () => kitchenMusic(), sounds: store.get('didiSound') !== 'off', guided: store.get('didiGuide') !== 'off' }); k.resize(innerWidth, innerHeight); await k.warm(); k.words(); return kit = k; })().catch((e) => { kitWait = null; throw e; });
  async function cook(dish) {   // the menu closes, the door opens
    if (opening) return; opening = true; root.add('opening'); $('#menu > p').textContent = say('opening'); try { await openKitchen(); } catch (e) { console.error(e); opening = false; root.remove('opening'); $('#menu > p').textContent = say('loadFail'); return; } opening = false; root.remove('opening');
    kit.dish = dish; slice = null; show = null; shared = null; guest = null; oven.cut(0, 0, 0); if (location.hash) history.replaceState(null, '', location.pathname + location.search); cake.reset(); go('kitchen'); kit.enter(dish); fitKitchen(); fold(false); giveNote();
  }
  const quit = () => { hideNote(); music?.stop(); kit?.unmount(); fitKitchen(); perform(ours(), false).run(1); present(null); go('menu'); };
  function finish(o, d) { music?.stop();   // the customer has tasted it
    out = o; secs = o.took; kit.unmount(); for (const t of cake.tops) t.at = -9; fitKitchen(); form.elements.cake.value = ''; if (d?.type === 'cake') { cake.dish = d.dish; cake.moons = o.moons; oven.load(cake); oven.colours(cake); present(null); } else if (d && !o.none) present({ type: d.type, dish: d.dish, moons: o.moons, baked: d.baked, custard: d.cream?.kind === 'custard', from: d.from, shells: d.shells, n: d.n, fill: d.fill, cover: d.cover, crumbs: d.crumbs, place: d.place }); else present('none'); if (d && !o.none) wrapUp(d);
    morph = 1; cake.live = Math.min(cake.live, 0.1); wallAt = 1; oven.wall.uC0.value.copy(oven.COL[1]); pack(); go('done');
  }
  // tartlets and Napoleon take the place of the cake on the stand
  // the box it was packed in stands closed for a moment, then the lid goes up; k is how far it is open
  let gift = null; const facing = (b) => { b.g.rotation.y = 0.5 - oven.turn.rotation.y; if (guest) guest.rotation.y = b.g.rotation.y; }; function wrapUp(o) { if (gift) { gift.b.g.removeFromParent(); gift = null; } if (!o?.pack?.lid) return; const b = kit.boxes(o.type, o.n > 4 && o.type === 'stack'); b.set(o.pack); b.faint.forEach((m) => { m.visible = false; }); b.g.position.set(0, 0, 0); facing(b); b.g.scale.setScalar({ tart: 9.6, stack: 12.5 }[o.type] ?? 10); oven.turn.add(b.g); gift = { b, k: calm ? 1 : 0, open: calm, wait: calm ? 0 : 3.2 }; unwrap(0); }
  function unwrap(dt) { const g = gift; if (g.wait > 0) { g.wait -= dt; if (g.wait <= 0) { g.open = true; kit.sound.play('take'); draw(); } } g.k = calm ? +g.open : clamp(g.k + (g.open ? dt : -dt) / 1.5); const e = ss(0, 1, g.k) ** 2, s = 1 / g.b.g.scale.y; g.b.lid.rotation.z = 0; g.b.lid.position.set(0, g.b.foot + e * 8 * s, 0); g.b.lid.visible = g.b.tray.visible = g.k < 1; g.b.tray.position.y = -0.5 * s * ss(0, 0.45, g.k); }
  const box = (open) => { if (!gift) return; if (gift.open !== open) kit.sound.play('take'); gift.wait = 0; gift.open = open; draw(); };
  function present(o) { other = o; wrapUp(null); if (guest) { oven.turn.remove(guest); guest = null; } const mine = !o; oven.body.visible = mine; for (const h of oven.heaps) h.visible = mine; if (o && o !== 'none') { guest = kit.D[o.type](); guest.set({ ...o, free: o.type === 'tart' }); guest.scale.setScalar(o.type === 'tart' ? 9.6 : 12.5); oven.turn.add(guest); } }
  function takeLast() { if (step === 'shown') { show = perform(shared, true); morph = 0; morphV = 0; } }

  // ----- words -----
  const length = (m) => fill(say('takeTime'), { h: Math.floor(m / 60), m: m % 60 }), dishName = (id) => CAKES.find((c) => c.id === id)?.name[lang] ?? '';
  function menu() { $('#dishes').replaceChildren(...['tart', 'choc', 'cookie', 'napoleon'].map((id) => { const li = document.createElement('li'), b = document.createElement('button'), i = new Image(), t = document.createElement('b'), s = document.createElement('span'); b.type = 'button'; i.src = `assets/photo-${DISHES[id].photo}.webp${V0}`; i.alt = ''; i.width = 900; i.height = 723; t.textContent = dishName(id); s.textContent = `${say(['easy', 'medium', 'hard'][DISHES[id].level - 1])}, ${say('lasts').replace('{n}', DISHES[id].mins)}`; b.append(i, t, s); b.addEventListener('click', () => cook(id)); li.append(b); return li; })); }
  function verdict() {   // moons out of five, and what the customer said
    const none = out?.none, m = out?.moons ?? 0; $('#verdict h2').textContent = say(`m${m}`); const p = $('#moons'); p.setAttribute('aria-label', fill(say('moons'), { n: m })); p.hidden = none; p.innerHTML = [1, 2, 3, 4, 5].map((i) => `<svg viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10"/>${i <= m ? '<circle class="full" r="10"/>' : ''}</svg>`).join('');
    $('#said').replaceChildren(...lines().map((t) => { const q = document.createElement('p'); q.textContent = t; return q; }));
  }
  const lines = () => { if (!out) return []; const v = say('v'), l = out.none ? [v.none] : [...out.notes.slice(0, out.good.length && out.notes.length < 3 ? 2 : 3).map((n) => fill(v[n.k], { x: ['late', 'missing'].includes(n.k) ? '' : n.x && say(n.x), n: n.x })), ...out.good.slice(0, Math.max(0, (out.notes.length ? 1 : 2))).map((k) => v[k === 'early' ? 'earlyV' : k])]; return l.length ? l.slice(0, 3) : [v.fine]; };
  function draw() {
    words(); menu(); const own = step === 'shown' && shared, h = $('#say h1'), p = $('#say p'); if (step === 'done') verdict(); $('#menu').inert = step !== 'menu'; $('#kitchen').inert = step !== 'kitchen';
    h.textContent = step === 'start' ? say('title') : own ? `“${shared.name || say('mine')}”` : ''; p.textContent = step === 'start' ? say('intro') : own ? line(shared) : ''; const on = $('#on'); on.hidden = !['start', 'shown'].includes(step); on.textContent = step === 'start' ? say('begin') : say('yours'); on.classList.add('send');
    const r = $('#redo'), nothing = step === 'done' && out?.none; r.hidden = step !== 'shown' || !!other || !(shared?.strokes); r.textContent = say('replay'); panel.inert = step !== 'done'; form.hidden = nothing; $('#sharing').hidden = nothing; $('#savefilm').hidden = !canFilm || !!other; $('#cutit').hidden = !!other; $('#boxit').hidden = !gift; $('#boxit').textContent = say(gift?.open ? 'boxIt' : 'unbox'); $('#cutit').textContent = say(slice ? 'closeCut' : 'cut'); $('#anew').textContent = say(nothing ? 'tryAgain' : 'anew'); $('#anew').className = nothing ? 'send' : 'link'; $('#noise').textContent = say(kit ? (kit.sound.on ? 'soundOn' : 'soundOff') : store.get('didiSound') === 'off' ? 'soundOff' : 'soundOn'); $('#helper').textContent = say((kit ? kit.help.on : store.get('didiGuide') !== 'off') ? 'guideOn' : 'guideOff'); $('#card h2').textContent = kit?.dish ? dishName(kit.dish) : ''; fold(open); music?.words(); if (kit?.held && step === 'kitchen' && !$('#trifold').hidden) writeNote(); report();
  }
  const line = (o) => (o.dish ? fill(say(o.by ? 'madeBy' : 'madeIn'), { by: o.by, t: length(o.secs) }) : fill(BAKE[lang][o.by ? 'madeBy' : 'madeIn'], { by: o.by, secs: o.secs }));
  let open = false; function fold(x) { open = x; $('#card').classList.toggle('open', x); const b = $('#fold'); b.setAttribute('aria-expanded', x); b.firstChild.textContent = say(x ? 'hide' : 'recipe'); $('#card .inner').inert = !x; if (x && music?.open) music.show(false); }
  // The order comes in on a note folded in three. It opens in the middle of the room, the clock waits, and a tap folds it away to the corner.
  let music = null; function kitchenMusic() { music ??= makeMusic({ say, onSound: (x) => { if (kit) kit.tune = x; } }); fold(false); music.show(!music.open); }
  let folding = false; const order = $('#trifold'), hideNote = () => { order.hidden = true; root.remove('ordering'); }, across = () => innerHeight <= 520 && innerWidth > 760, shut = () => (across() ? 'perspective(900px) rotateY(-90deg)' : 'perspective(900px) rotateX(90deg)');
  function writeNote() {
    const el = (n, t, c) => { const e = document.createElement(n); e.textContent = t; if (c) e.className = c; return e; }; order.replaceChildren(...kit.parts().map((p, i) => { const d = el('div', '', 'leaf'), ol = el('ol', ''); if (!i) d.append(el('h2', dishName(kit.dish)), el('p', say('orderFor'))); const h = el('h3', ''); h.append(el('b', i + 1), el('span', p.name)); ol.append(...p.steps.map((s) => el('li', s.text))); d.append(h, ol); if (i === 2) { const b = el('button', say('takeNote'), 'send'); b.type = 'button'; d.append(el('small', say(matchMedia('(hover: hover)').matches ? 'helloKeys' : 'hello')), b); } return d; }));
  }
  function giveNote() { writeNote(); order.hidden = false; root.add('ordering'); folding = false; const [a, b, c] = order.children; order.querySelector('.send').focus({ preventScroll: true }); if (calm) return; order.animate([{ opacity: 0, translate: '0 2rem' }, { opacity: 1, translate: '0 0' }], { duration: 380, delay: 250, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.2,1)' }); [b, c].forEach((e, i) => e.animate([{ transform: shut() }, { transform: 'none' }], { duration: 420, delay: 560 + i * 260, fill: 'backwards', easing: 'cubic-bezier(.3,.7,.3,1)' })); }
  async function takeNote() {
    if (folding || order.hidden || !kit?.held) return; folding = true; kit.sound.play('take'); if (!calm) { const [, b, c] = order.children, o = { duration: 190, fill: 'forwards', easing: 'ease-in' }; for (const e of order.getAnimations({ subtree: true })) e.finish(); await c.animate([{ transform: 'none' }, { transform: shut() }], o).finished; await b.animate([{ transform: 'none' }, { transform: shut() }], o).finished;
      const f = order.firstChild.getBoundingClientRect(), t = $('#card').getBoundingClientRect(), k = t.width / f.width; order.style.transformOrigin = `${f.left - order.getBoundingClientRect().left}px 0`; await order.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: `translate(${t.left - f.left}px,${t.top - f.top}px) scale(${k})`, opacity: 0.2 }], { duration: 400, fill: 'forwards', easing: 'cubic-bezier(.5,.1,.2,1)' }).finished; for (const e of order.getAnimations({ subtree: true })) e.cancel(); order.style.transformOrigin = ''; }
    if (step !== 'kitchen') return; hideNote(); folding = false; document.activeElement?.blur(); kit.held = false; if (!calm) $('#card').animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }
  order.addEventListener('click', takeNote); $('#tunes').addEventListener('click', () => kitchenMusic());
  $('#fold').addEventListener('click', () => fold(!open)); $('#quit').addEventListener('click', quit); $('#helper').addEventListener('click', () => { kit.help.on = !kit.help.on; store.set('didiGuide', kit.help.on ? 'on' : 'off'); $('#helper').textContent = say(kit.help.on ? 'guideOn' : 'guideOff'); }); $('#noise').addEventListener('click', () => { kit.sound.on = !kit.sound.on; store.set('didiSound', kit.sound.on ? 'on' : 'off'); $('#noise').textContent = say(kit.sound.on ? 'soundOn' : 'soundOff'); });
  function words() { html.lang = lang; document.title = `${say('title')}, Didi Cakes`; $$('[data-say]').forEach((e) => { e.textContent = say(e.dataset.say); }); $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang)); }
  $$('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; store.set('didiLang', lang); draw(); kit?.words(); }));
  function report(key = '') { $('#told').textContent = key ? say(key) : ''; toldAt = key ? time : null; }
  function boast() { const q = lines()[0]; return [fill(say('post'), { name: name(), t: length(secs) }), out && q ? fill(say('said'), { q }) : ''].filter(Boolean).join(' '); }   // the line for the post: true to this one
  const local = /^(localhost|127\.|\[::1\]|$)/.test(location.hostname), link = () => (SITE ? `${SITE.replace(/\/$/, '')}/bake.html` : location.origin + location.pathname) + `#${code}`, caption = () => local && !SITE ? boast() : `${boast()}\n\n${say('turn')} ${link()}`;

  // ----- a cake in a link -----
  const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const squeeze = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());
  let packing = 0; async function pack() { const n = ++packing, title = form.elements.cake.value.trim(), u = other && other !== 'none' ? packOther(other, title, by(), secs) : cake.pack(title, by(), secs); let c; try { c = `z${b64(await squeeze(u, CompressionStream))}`; } catch { c = `r${b64(u)}`; } if (n === packing) code = c; }
  async function unpack(s) { if (s.length > 9000 || !/^[zr][\w-]+$/.test(s)) return null; try { let u = un64(s.slice(1)); if (s[0] === 'z') { const rd = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let size = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; size += value.length; if (size > 9000) throw new Error('large'); parts.push(...value); } u = Uint8Array.from(parts); } return Cake.read(u); } catch { return null; } }

  // Bake a recorded cake again: all at once, or as a short film.
  function perform(o, long) {
    cake.reset(); Object.assign(cake, { creamKind: o.creamKind, glazeKind: o.glazeKind }); cake.bake(o.flavour, o.baked); cake.dish = o.dish; cake.moons = o.moons; cake.stack(o.of ?? 3, o.n ?? 3, o.fill ?? [1, 1]); cake.creamKind = o.creamKind; cake.glazeKind = o.glazeKind; oven.colours(cake); slice = null; oven.cut(0, 0, 0); oven.load(cake); const L = cake.length, at = (q) => q && { th: q.th, s: q.s * L }; cake.strokes = o.strokes.map(at); cake.pours = o.pours.map(at); // still in the record, or the next link would come without its cream
    const s = { i: 0, j: 0, k: 0, t: 0, o, last: null, long, wait: 0 }; s.run = (dt) => {
      s.t += dt; const part = (a, b, n) => Math.min(n, Math.floor(clamp((s.t - a) / (b - a)) * n + 1e-6)), T = long ? [1.5, 5.6, 5.8, 7.6, 8.4, 10.4] : [0, 0, 0, 0, 0, 0]; let q = null; s.tool = '';
      if (s.t >= T[0]) for (const to = long ? part(T[0], T[1], o.strokes.length) : o.strokes.length; s.i < to; s.i++) { q = at(o.strokes[s.i]); if (q) s.last ? cake.spread(s.last, q) : cake.spread(q, q, 0.12); s.last = q; s.seen = q; } if (s.i < o.strokes.length) s.tool = 'knife';
      if (s.t >= T[2]) for (const to = long ? part(T[2], T[3], o.pours.length) : o.pours.length; s.j < to; s.j++) if (o.pours[s.j]) { cake.pour(at(o.pours[s.j])); s.seen = at(o.pours[s.j]); if (!long) for (let n = 0; n < 6; n++) cake.flow(TICK / 2); } if (s.t >= T[2] && s.j < o.pours.length) s.tool = 'jet';
      if (long) { if (s.j) { cake.flow(TICK / 2); cake.flow(TICK / 2); } } else while (cake.flow(TICK / 2));
      if (s.t >= T[4]) for (const to = long ? part(T[4], T[5], o.tops.length) : o.tops.length; s.k < to; s.k++) { if (!s.k) while (cake.flow(TICK / 2)); const t = cake.put(o.tops[s.k].kind, at(o.tops[s.k])); if (t && long) t.at = time; }
      return s.t > (long ? 11.2 : 0) && s.k >= o.tops.length;
    }; return s;
  }
  const record = () => { const b = cake.pack(form.elements.cake.value.trim(), by(), secs); return Cake.read(b); };

  // ----- the hands: in the kitchen they belong to the kitchen, elsewhere they only turn the stand -----
  const busy = (e) => e.target.closest?.('button, a, input, form, #done, #menu'), cooking = () => step === 'kitchen' && kit;
  const move = (e) => { ptr.sx = e.clientX; ptr.sy = e.clientY; };
  addEventListener('pointerdown', (e) => { if (cooking()) { kit.input.down(e); move(e); return; } if (busy(e) || ptr.down) return; ptr.down = true; ptr.id = e.pointerId; move(e); if (step === 'done' && !matchMedia('(hover: hover)').matches) document.activeElement?.blur(); });
  addEventListener('pointermove', (e) => { if (cooking()) { kit.input.move(e); move(e); return; } if (ptr.down && e.pointerId !== ptr.id) return; const dx = e.clientX - ptr.sx; move(e); if (ptr.down) spin += dx * 0.02; });
  const up = (e) => { if (cooking()) kit.input.up(e); ptr.down = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', () => { kit?.input.blur(); ptr.down = false; }); addEventListener('contextmenu', (e) => { if (!busy(e)) e.preventDefault(); });
  addEventListener('keydown', (e) => { if (cooking()) kit.input.key(e); else if (e.key === 'Escape' && step === 'menu') go('start'); }); addEventListener('keyup', (e) => { if (cooking()) kit.input.keyup(e); });
  $('#on').addEventListener('click', () => { if (step === 'shown') { shared = null; history.replaceState(null, '', location.pathname + location.search); } openKitchen().catch(() => {}); go('menu'); }); $('#redo').addEventListener('click', takeLast);
  $('#boxit').addEventListener('click', () => box(!gift?.open)); $('#cutit').addEventListener('click', () => { box(true); slice = slice ? null : { th: bestCut(), t: 0 }; if (!slice) oven.cut(0, 0, 0); cake.tops.forEach((t) => { t.cut = !!slice && Math.abs(wrap(t.th - slice.th)) < 0.34; }); $('#cutit').textContent = say(slice ? 'closeCut' : 'cut'); });
  const bestCut = () => { let best = 0, m = 1e9; for (let i = 0; i < 72; i++) { const th = i / 72 * TAU, far = Math.abs(wrap(th + oven.turn.rotation.y - 0.66)); let k = far * 0.35; for (const t of cake.tops) for (const s of [-1, 1]) { const r = Math.hypot(t.x, t.z), d = Math.abs(Math.sin(wrap(t.th - th - s * 0.34))) * r; if (Math.cos(t.th - th - s * 0.34) > 0 && d < 0.2) k += 1 - d / 0.2; } if (k < m) { m = k; best = th; } } return best; };
  form.addEventListener('input', () => { pack(); report(); }); form.addEventListener('submit', (e) => { e.preventDefault(); share(); });
  $('#anew').addEventListener('click', () => { form.elements.cake.value = ''; if (out?.none && kit.dish) { cook(kit.dish); return; } slice = null; oven.cut(0, 0, 0); go('menu'); });

  // ----- the picture and the film -----
  const card = document.createElement('canvas'), cx = card.getContext('2d'), logo = new Image(); logo.src = `assets/logo-didi.webp${V0}`; card.width = 1080; card.height = 1350;
  function letter(title, who, k = 1) {
    cx.globalAlpha = k; cx.fillStyle = '#efe8dc'; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; let z = 104; cx.font = `${z}px Forum`; const w = cx.measureText(title).width; if (w > 920) { z = Math.max(46, z * 920 / w); cx.font = `${z}px Forum`; } cx.fillText(title, 540, 188, 960); cx.font = '400 34px "Golos Text"'; cx.fillText(who, 540, 252, 960);
    if (logo.complete && logo.naturalWidth) { const h = 82, lw = h * logo.naturalWidth / logo.naturalHeight; cx.save(); tint.width = Math.ceil(lw); tint.height = h; const tx = tint.getContext('2d'); tx.drawImage(logo, 0, 0, lw, h); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#efe8dc'; tx.fillRect(0, 0, lw, h); cx.drawImage(tint, 540 - lw / 2, 1168); cx.restore(); } cx.font = '400 30px "Golos Text"'; cx.fillText(BAKE[lang].cardFoot, 540, 1296, 960); if (out && !out.none) for (let i = 0; i < 5; i++) { const x = 540 + (i - 2) * 46; cx.beginPath(); cx.arc(x, 300, 14, 0, TAU); cx.lineWidth = 2; cx.strokeStyle = '#efe8dc'; cx.stroke(); if (i < out.moons) cx.fill(); } cx.globalAlpha = 1;
  }
  const tint = document.createElement('canvas'), who = () => fill(by() ? say('madeBy') : say('madeIn'), { by: by(), t: length(secs) });
  const boxed = (a, b) => a + (gift ? (1 - ss(0, 1, gift.k)) * b : 0), settle = () => { oven.resize(1080, 1350, 1); Object.assign(eye, { pitch: 0.46, near: boxed(1.02, 0.2), y: boxed(0.62, 0.42), right: 0, up: 0 }); };
  function picture() { const keep = { ...eye }, old = oven.quality, [w, h] = oven.size, flood = oven.disc; if (floodTo !== null) { oven.wall.uC0.value.copy(oven.COL[floodTo]); } oven.disc = 0; oven.wall.uC1.value.copy(oven.COL[8]); settle(); oven.draw(0, time); cx.drawImage(oven.renderer.domElement, 0, 0, 1080, 1350); oven.resize(w, h, old); Object.assign(eye, keep); oven.disc = flood; letter(name(), who()); return card; }
  const file = () => `${(form.elements.cake.value.trim() || 'didi-cake').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'didi-cake'}`, save = (href, n) => { const a = document.createElement('a'); a.href = href; a.download = n; document.body.append(a); a.click(); a.remove(); };
  const jpeg = () => picture().toDataURL('image/jpeg', 0.92), blob = (url) => { const b = atob(url.split(',')[1]); return new Blob([Uint8Array.from(b, (c) => c.charCodeAt(0))], { type: 'image/jpeg' }); };
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
  async function share() {   // phone: hand over picture and words together; computer: save the picture and open LinkedIn with the words ready
    const url = jpeg(), text = caption(), pic = new File([blob(url)], `${file()}.jpg`, { type: 'image/jpeg' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [pic] })) { try { await navigator.share({ files: [pic], text }); } catch (e) { if (e.name !== 'AbortError') { save(url, pic.name); report('saved'); } } return; }
    save(url, pic.name); open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, '_blank', 'noopener'); report('linked');
  }
  $('#telegram').addEventListener('click', (e) => { e.currentTarget.href = `https://t.me/share/url?url=${encodeURIComponent(link().split('#')[0])}&text=${encodeURIComponent(boast())}`; report('sentTo'); });   // a plain link, so a phone opens the app itself; without the cake's code, 700 characters that Telegram would show in full
  $('#savepic').addEventListener('click', () => { save(jpeg(), `${file()}.jpg`); report('saved'); });
  $('#copylink').addEventListener('click', async () => { await pack(); report(await copy(link()) ? 'copied' : 'notCopied'); if (!$('#told').textContent.length) return; });
  const TYPE = window.MediaRecorder && ['video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)), canFilm = !!TYPE && !!card.captureStream;
  $('#savefilm').addEventListener('click', () => {
    if (film) return; if (gift) Object.assign(gift, { k: 1, wait: 0, open: true }); const o = record(); slice = null; root.add('filming'); report('filming'); card.id = 'reel'; card.setAttribute('aria-hidden', 'true'); document.body.append(card); const old = [...oven.size, oven.quality]; settle(); show = perform(o, true); morph = 0; morphV = 0; cx.fillStyle = '#2a221d'; cx.fillRect(0, 0, 1080, 1350);
    const rec = new MediaRecorder(card.captureStream(30), { mimeType: TYPE, videoBitsPerSecond: 9e6 }), parts = []; rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => { film = null; slice = null; box(true); oven.cut(0, 0, 0); cake.tops.forEach((t) => { t.cut = false; }); $('#cutit').textContent = say('cut'); card.remove(); root.remove('filming'); size(); if (parts.length && !rec.lost) { const u = URL.createObjectURL(new Blob(parts, { type: TYPE.split(';')[0] })); save(u, `${file()}.${TYPE.includes('mp4') ? 'mp4' : 'webm'}`); setTimeout(() => URL.revokeObjectURL(u), 60000); report('filmSaved'); } else report('filmLost'); };
    // the first seconds of a cold encoder are lost: let it run in on a recording nobody keeps, while the first picture stands still
    film = { rec, whole: o, t: 0, hold: true }; const mine = film, warm = new MediaRecorder(card.captureStream(30), { mimeType: TYPE, videoBitsPerSecond: 9e6 });
    const begin = () => { if (mine.begun) return; mine.begun = true; setTimeout(() => { if (warm.state !== 'inactive') warm.stop(); }, 300); if (film !== mine) return; rec.start(500); setTimeout(() => { mine.hold = false; }, 900); };
    warm.ondataavailable = (e) => { if (e.data.size) begin(); }; warm.onerror = begin; warm.start(250); setTimeout(begin, 6000);
  });
  addEventListener('visibilitychange', () => { if (document.hidden && film) { const whole = film.whole; film.rec.lost = true; film.hold = false; if (film.rec.state === 'recording') film.rec.stop(); else film.rec.onstop(); show = null; perform(whole, false).run(1); oven.load(cake); morph = 1; } });

  // ----- every frame -----
  const room = () => { const wide = oven.half * oven.camera.aspect, need = 2.7 / wide; return need / Math.max(0.35, (panel.offsetLeft - 20) / innerWidth) / Math.max(8.8, 2.62 / wide); };   // step back until the stand clears the words beside it
  let quality = Math.min(devicePixelRatio, 1.7, Math.max(0.6, Math.sqrt(2.2e6 / (innerWidth * innerHeight)))), slow = 0; const size = () => { if (!film) { oven.resize(innerWidth, innerHeight, quality); kit?.resize(innerWidth, innerHeight); } }, fitKitchen = size; addEventListener('resize', size);
  function knives(h, down) { oven.hold(h?.tool === 'knife' ? h : null, 1 / 60, down); oven.stream(h?.tool === 'jet' ? h : null, time); }
  const none = { tops: [] }, onCake = (q) => { const o = cake.skin(q.th, q.s), th = q.th + oven.turn.rotation.y, r = o.q.r + o.q.nr * o.t, h = { up: o.q.ny > 0.7 }; h.N = { x: Math.sin(th) * o.q.nr, y: o.q.ny, z: Math.cos(th) * o.q.nr }; h.P = { x: Math.sin(th) * r, y: o.q.y + o.q.ny * o.t, z: Math.cos(th) * r }; return h; };
  const ring = (on, down) => { const r = $('#ring'); r.style.transform = `translate(${ptr.sx}px,${ptr.sy}px) scale(${down ? 0.7 : on ? 1.35 : 1})`; };
  function frame(dt) {
    if (film?.hold) dt = 0; time += dt; since += dt; if (cooking()) { kit.step(dt); if (cooking()) { kit.draw(); const left = clamp((kit.K.t - 540) / 300); phase($('#phase path'), Math.max(0.04, left)); ring(kit.can, kit.ptr.down); return; } } const S = STEPS[step], K = 1 - Math.exp(-dt * (calm ? 20 : 2.4)); if (toldAt !== null && time - toldAt > 9 && !film) report();
    // the wall: the moon grows until it is the next hour
    if (floodTo !== null) { oven.disc = Math.min(1, oven.disc + dt * (calm ? 3 : 0.75)); if (oven.disc >= 1) { oven.wall.uC0.value.copy(oven.COL[floodTo]); wallAt = floodTo; floodTo = null; oven.disc = 0; } } else oven.wall.uC1.value.lerp(oven.COL[step === 'shown' ? 8 : Math.min(8, S.wall + 1)], K);
    const dark = (floodTo !== null && oven.disc > 0.5 ? floodTo : wallAt) >= 6; root.toggle('dark', dark);
    sun.uSun.value.set(...S.sun); sun.uLit.value += (S.sun[3] - sun.uLit.value) * K; sun.uShade.value += (S.sun[4] - sun.uShade.value) * K; oven.key.intensity = 1.9; oven.scene.environmentIntensity = dark ? 0.8 : 0.95; oven.key.color.setRGB(1, 0.88, 0.74);

    // a cake that is shown again rises out of its tin
    if (morph < 1.0001) { if (calm) morph = 1; else { morphV += ((1 - morph) * 90 - morphV * 11) * dt; morph += morphV * dt; if (Math.abs(1 - morph) < 0.002 && Math.abs(morphV) < 0.02) morph = 1; } }
    const hb = mix(0.42, 1.12, ss(0, 0.6, cake.baked)), m = morph; cu.kShape.value.set(mix(hb, cake.H, m), cake.layer, cake.H, mix(0.2, 0, m)); oven.su.kUnder.value = other ? 0 : 1; cu.kOn.value = other ? 0 : clamp(m, 0, 1.15); cu.kRaw.value = 1 - ss(0.05, 0.6, m); cu.kWet.value = 0;
    const off = ss(0, 0.75, show ? show.t : 9); oven.tin.visible = off < 1 && !!show; oven.tin.position.y = off * 2.6; oven.tin.material.opacity = 1 - ss(0.35, 1, off);

    if (show) { const end = show.run(dt); if (cake.dirty) oven.load(cake); if (end && !film) show = null; if (end && film) { film.end ??= 0; film.end += dt; if (!slice && film.end > 0.2 && (!gift || gift.open)) { slice = { th: bestCut(), t: 0 }; cake.tops.forEach((t) => { t.cut = Math.abs(wrap(t.th - slice.th)) < 0.34; }); } if (gift?.open && film.end > 2.4) box(false); if (film.end > (gift ? 5.6 : 3.2) && film.rec.state === 'recording') { film.rec.stop(); show = null; } } }
    if (!show && cake.live > 0) while (cake.flow(TICK / 2)); if (cake.dirty) oven.load(cake);

    // the stand turns, faster while a recording is played
    const want = gift && !gift.open && gift.wait <= 0 ? -wrap(2 * (oven.turn.rotation.y + gift.b.g.rotation.y - 0.5)) * 1.3 : slice ? -wrap(oven.turn.rotation.y + slice.th - 0.66) * 1.6 : show ? (show.tool === 'knife' ? 1.9 : 0.8) : S.spin * (calm ? 0 : gift && !gift.open ? 0.3 : 1); spin += (want - spin) * (1 - Math.exp(-dt * (slice ? 5 : 3))); oven.turn.rotation.y += spin * dt;
    let off1 = null; if (slice) { slice.t += dt; off1 = oven.cut(slice.th, 0.34, 0.92 * (calm ? 1 : ss(0.25, 1.5, slice.t)) * (gift ? ss(0.6, 1, gift.k) : 1)); if (gift && !gift.open && gift.k <= 0.55) { slice = null; oven.cut(0, 0, 0); cake.tops.forEach((t) => { t.cut = false; }); off1 = null; if (!film) draw(); }; }

    if (gift) unwrap(dt); let h = null; if (show?.tool && show.seen) { h = onCake(show.seen); h.N = oven.camera.position.clone().set(h.N.x, h.N.y, h.N.z); h.P = h.N.clone().set(h.P.x, h.P.y, h.P.z); h.tool = show.tool; } knives(h, true); if (!other) oven.lay(morph < 0.5 ? none : cake, time, null, off1);

    // the camera, and room for the words
    if (film) { film.t += dt; Object.assign(eye, { pitch: mix(0.4, 0.5, ss(1, 6, film.t)), near: boxed(1.02, 0.2), y: boxed(0.62, 0.42), right: 0, up: 0 }); } else { const phone = innerWidth <= 760, open1 = step === 'done' ? 1 : 0; side += (open1 - side) * (1 - Math.exp(-dt * (calm ? 30 : 3.2))); const low = phone ? mix(190, panel.offsetHeight + 10, side) : 60;
      eye.right = phone ? 0 : side * (innerWidth - panel.offsetLeft); eye.up += (low - eye.up) * (1 - Math.exp(-dt * 6)); eye.pitch += (S.pitch - eye.pitch) * K; eye.near += (Math.max(S.near * (slice ? 0.94 : 1), !open1 ? 0 : phone ? 0.49 / Math.max(0.3, 1 - panel.offsetHeight / innerHeight) : room()) - eye.near) * K; eye.y += (S.y - eye.y) * K; }
    oven.draw(dt, time); if (film) { cx.drawImage(oven.renderer.domElement, 0, 0, 1080, 1350); letter(name(), who(), 1); }
    phase($('#phase path'), { start: 0.04, menu: 0.04 }[step] ?? 1); ring(false, ptr.down); $('#say').classList.toggle('on', since > 0.35);
  }

  // ----- the first cake you see: one from a link, or one of ours -----
  size(); oven.colours(cake); const given = location.hash.length > 5 ? await unpack(location.hash.slice(1)) : null;
  if (given) { shared = given; if (given.type) { try { await openKitchen(); size(); } catch (e) { console.error(e); shared = null; } } step = 'shown'; wallAt = 7; oven.wall.uC0.value.copy(oven.COL[7]); oven.wall.uC1.value.copy(oven.COL[8]); sun.uLit.value = 0.42; if (given.type) { if (shared) present(given); else { step = 'start'; perform(ours(), false).run(1); } } else { show = perform(given, !calm); if (calm) { show.run(1); show = null; } else { morph = 0; } } }
  else perform(ours(), false).run(1);
  html.dataset.step = step; Object.assign(eye, { pitch: STEPS[step].pitch, y: STEPS[step].y }); if (cake.dirty) oven.load(cake); draw(); await oven.renderer.compileAsync(oven.scene, oven.camera); oven.cut(0, 0.3, 0); oven.jet.visible = oven.knife.visible = true; oven.draw(0, 0); oven.cut(0, 0, 0); frame(0.001); phase($('#wait path'), 1);
  // time the picture before anyone sees it, and choose a sharpness this computer can keep up with
  const gl = oven.renderer.getContext(), dot = new Uint8Array(4), timed = (n) => { const f = () => { frame(0.0001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); }; f(); const t = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - t) / n; };
  timed(1); const cost = timed(3); if (cost > 13) { quality = clamp(quality * Math.sqrt(13 / cost), 0.6, quality); size(); frame(0.001); }
  root.remove('loading'); root.add('js', 'play', 'away'); let before = 0, fps = 60;
  oven.renderer.setAnimationLoop((now) => { const rawT = before ? Math.max(0, now - before) / 1000 : 1 / 60; before = now; if (html.dataset.freeze) return; frame(Math.min(rawT, 0.05)); if (document.hidden || rawT > 0.5 || film) return; fps += (1 / Math.max(rawT, 1e-3) - fps) * 0.05; html.dataset.fps = fps.toFixed(0); slow = fps < 42 ? slow + rawT : Math.min(slow, 0); if (slow > 1.5 && quality > 0.6) { slow = -4; if (timed(2) > 19) { quality = Math.max(0.6, quality * 0.82); size(); } } });
  $('#sky').addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 800); }, { once: true });
  window.play = { cake, oven, go, cook, frame, picture, caption, link, pack, perform, ptr, lines, get kit() { return kit; }, get out() { return out; }, get state() { return { step, morph, time, quality, slice: !!slice, show: !!show, film: !!film, secs, opening }; } };
  if (step === 'start') setTimeout(() => openKitchen().catch(() => {}), 1200);   // get the kitchen ready while they read

  // our own cake for the door: vanilla, cream, dark chocolate, a small heap of fruit
  function ours() {
    const o = { flavour: 0, baked: 0.6, creamKind: 0, glazeKind: 0, secs: 0, name: '', by: '', strokes: [], pours: [], tops: [] };
    for (let i = 0; i < 280; i++) o.strokes.push({ th: -i * 0.13, s: 0.09 + 0.87 * Math.max(0, i - 48) / 232 }); o.strokes.push(null); for (let i = 0; i < 30; i++) o.pours.push({ th: i * 0.23, s: 0.62 + 0.03 * Math.sin(i) });
    for (let i = 0; i < 7; i++) o.tops.push({ kind: 0, th: i * 0.9, s: 0.88 }); for (let i = 0; i < 7; i++) o.tops.push({ kind: 1, th: i * 0.898 + 0.45, s: 0.76 }); for (let i = 0; i < 7; i++) o.tops.push({ kind: 2, th: i * 0.898, s: 0.745 }); for (let i = 0; i < 3; i++) o.tops.push({ kind: 4, th: i * 2.1 + 0.2, s: 0.93 }); return o;
  }
}
