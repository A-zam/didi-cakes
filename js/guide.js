// The voice that says what comes next. It only looks at the kitchen, it never touches anything: people may ignore it.
import { STUFF, ARMS, SHELF, ENOUGH, HOME, kindOf, ready, weigh } from './recipes.js';

const NEAR = 0.9, PAN = { cake: 'tin', tart: 'tart', stack: 'tray' };
// which part of the recipe a bowl or pan is for, going by what is in it
export function part(K, v) {
  if (!v?.mix) return null; const m = v.mix, r = K.r; if (v.type === 'pot') return r.custard ? 'custard' : r.glaze ? 'glaze' : null; if (!weigh(m)) return null;
  if (m.cream && r.fill) return 'fill'; if (Object.keys(m).some((k) => k !== 'sugar' && m[k])) return 'base'; const twin = v.id === 'bowl1' ? K.items.bowl2 : K.items.bowl1; return r.fill && (used(K) || Object.keys(twin.mix).some((k) => k !== 'sugar' && r.base[k])) ? 'fill' : 'base';
}
// how much of an ingredient the recipe wants in this bowl
export function amount(K, v, k) { const p = part(K, v); if (p) return K.r[p]?.[k] ?? 0; return (used(K) ? K.r.fill?.[k] : K.r.base[k]) ?? K.r.fill?.[k] ?? 0; }
const used = (K) => K.items.tin.from ?? K.items.dough?.from ?? K.items.tart.from ?? K.items.tray.from ?? K.items.sponge?.from ?? K.items.cake?.from ?? K.items.stack?.from ?? K.hand.item?.sponge?.from;

// k: the words, to: the place, x: a thing, list: what to look for there, wait: only time helps
export function next(K, at = null) {
  if (!K || K.over) return null; const r = K.r, I = K.items, h = K.hand, it = h.item, pan = I[PAN[r.shape]], food = I.cake ?? I.stack ?? (r.shape === 'tart' ? I.tart : null); let later = null;
  const go = (k, to, o = {}) => ({ k, to, ...o }), rest = (o) => ['scale', 't3', 't2', 't1', 'c1', HOME[o.id]].find((s) => s && K.fits(o, s)) ?? null, put = (o, s) => go('nPut', s && K.fits(o, s) ? s : rest(o), { x: o.pack?.lid ? 'box' : o.type }), take = (o, k = 'nTake') => go(k, o.slot, { x: o.pack?.lid ? 'box' : o.type }), free = (g) => (it ? go('nFree', null, { x: it.type }) : g), hold = (o, g) => (it === o ? g : it && ['mixer', 'board'].includes(it.was) && rest(it) ? put(it) : take(o));   // what was in the way must not go back there
  const wash = (v) => (it === v ? go('nWashBowl', 'sink', { x: v.type }) : take(v)), clear = (o) => (it === o ? put(o) : take(o));

  function gather(v, want) {   // from the shelves into the bowl
    const miss = Object.keys(want).filter((k) => (v.mix[k] ?? 0) < want[k] * NEAR); if (!miss.length) return null; const have = miss.filter((k) => h.stuff.some((s) => s.k === k)), room = ARMS - h.stuff.filter((s) => !s.used || miss.includes(s.k)).length;
    const more = (s) => miss.filter((k) => SHELF[k] === s && !have.includes(k)), here = at && room > 0 && more(at).length ? at : null; if (here || !have.length) { const s = here ?? SHELF[miss[0]]; return room > 0 ? go('nGet', s, { list: more(s).slice(0, room) }) : go('nEmpty', null); }
    if (v.slot === 'hand') return put(v, v.type === 'pot' ? 'hob' : 'scale'); return go('nPour', v.slot, { x: have[0], n: want[have[0]] });
  }
  const bowl = (p) => { const b = [I.bowl1, I.bowl2]; return b.find((v) => part(K, v) === p) ?? b.filter((v) => !weigh(v.mix)).sort((x, y) => (y.slot === 'scale') - (x.slot === 'scale'))[0] ?? null; };

  function base() {
    if (r.shape === 'cake' && I.tin.from && I.tin.full < 0.98 && I.tin.baked < 0.03) { const v = [I.bowl1, I.bowl2].find((q) => kindOf(q) === 'batter'); if (v) return hold(v, go('nFill', I.tin.slot)); } if (used(K)) return null;
    const v = bowl('base'); if (!v) return wash(I.bowl1); const g = gather(v, r.base); if (g) return g; if (kindOf(v) !== (r.shape === 'cake' ? 'batter' : 'dough')) return wash(v); if (v.stir <= 0.7) return v.slot === 'hand' ? put(v, 'scale') : v.slot === 'mixer' ? (K.mixer ? go('nWhip', 'mixer', { wait: 0 }) : go('nMixOn', 'mixer')) : free(go('nWhisk', v.slot));
    if (r.shape === 'cake') return hold(v, go('nFill', I.tin.slot === 'hand' ? 'board' : I.tin.slot)); const b = K.at('board'); if (b && b !== v) return clear(b); return hold(v, go('nTip', 'board'));
  }
  function side(more) {   // what can be made while something bakes or cools
    if (r.fill) { const v = bowl('fill'), done = !more && food?.cream && (!v || !weigh(v.mix)); if (!v && !done) return wash(I.bowl1.used ? I.bowl1 : I.bowl2); if (!done) { const g = gather(v, r.fill); if (g) return g; if (kindOf(v) !== 'cream' || v.whip > 1.5) return wash(v); if (v.whip >= 0.9) { if (v.slot === 'mixer' && K.mixer) return go('nMixOff', 'mixer'); } else if (v.slot === 'mixer') { if (!K.mixer) return go('nMixOn', 'mixer'); later ??= go('nWhip', 'mixer', { wait: 0 }); } else { const b = K.at('mixer'); return b ? clear(b) : hold(v, go('nMixer', 'mixer', { x: v.type })); } } }
    const p = I.pot, want = r.custard ?? r.glaze; if (want && (more || !(r.glaze ? food?.glaze : food?.cream && food.n >= 4))) { const g = gather(p, want); if (g) return g; if (kindOf(p) !== (r.custard ? 'custard' : 'glaze') || p.cook > 2.4) return wash(p); if (p.cook >= 0.9) { if (p.slot === 'hob' && K.hob) return go('nHobOff', 'hob'); } else if (p.slot !== 'hob') return hold(p, go('nHob', 'hob', { x: 'pot' })); else if (!K.hob) return go('nHobOn', 'hob'); else if (r.custard) return free(go('nStir', 'hob')); else later ??= go('nMelt', 'hob', { wait: 0 }); }
    return null;
  }
  const meanwhile = (g) => side() ?? later ?? g, cream = (k, s) => { const v = r.custard ? I.pot : bowl('fill'); if (!v || !ready(v) || (r.fill && v.whip < 0.75)) return side(true) ?? later; return hold(v, go(k, s)); };
  const enough = (k) => (food.type === 'tart' ? food.shells.every((u) => !u || (k === 'pistachio' ? u.nuts : u.tops.length)) : (food.tops[k] ?? 0) >= (ENOUGH[k] ?? 4));
  function wrap() {   // into the box, lid, ribbon both ways, seal, and off to the table
    if (K.at('serve') === food) return go('nRing', 'serve'); const p = food.pack, b = K.at('pack'); if (!p) return b && b !== food ? clear(b) : hold(food, go('nBox', 'pack', { x: food.type }));
    if (p.seal) return hold(food, go('nServe', 'serve', { x: 'box' })); if (food.slot === 'hand') return put(food, 'pack'); return free(go(!p.lid ? 'nLid' : p.a && p.b ? 'nSeal' : 'nTie', 'pack'));
  }
  function finish() {
    const miss = r.tops.filter((k) => !enough(k)); if (miss.includes('crumbs')) return it ? go('nFree', null, { x: it.type }) : go(h.stuff.some((s) => s.k === 'crumbs') ? 'nTop' : 'nCrumbs', 'stand', { x: 'crumbs' });
    if (miss.length) { const got = miss.filter((k) => h.stuff.some((s) => s.k === k)); if (!got.length) return go('nGet', SHELF[miss[0]], { list: miss.filter((k) => SHELF[k] === SHELF[miss[0]]) }); if (h.stuff.some((s) => got.includes(s.k) && !s.clean)) return go('nWash', 'sink', { x: got.find((k) => STUFF[k].wash) }); return food.slot === 'hand' ? put(food, food.type === 'tart' ? 't2' : 'stand') : go('nTop', food.slot, { x: got[0] }); }
    return wrap();
  }

  if (food?.pack?.lid || (food && K.at('serve') === food)) return wrap(); if (food?.pack && (r.tops.some((k) => !enough(k)) || (food.type === 'tart' ? food.shells.some((u) => u && u.cream < 0.35) : food.cover < 0.45))) return take(food); const first = base(); if (first) return first;
  // rolling out and pressing in
  const d = I.dough; if (d && r.shape !== 'cake' && pan.baked < 0.03) { if (d.thick > 0.32) return free(go('nRoll', 'board')); if (r.shape === 'tart' ? pan.shells.some((u) => !u) : pan.sheets < 4) return pan.slot === 'hand' ? put(pan, 't2') : pan.slot === 'oven' ? take(pan) : free(go('nPress', pan.slot, { x: pan.type })); }
  // the oven
  const loaded = pan.from && (pan.type !== 'tray' || pan.sheets), after = I.sponge || I.cake || I.stack || it?.type === 'layer';
  if (loaded && !after) {
    if (pan.slot === 'oven') { if (pan.baked >= 0.55) return take(pan, 'nOut'); if (!K.oven.on) return go('nOvenOn', 'oven'); if (Math.abs(K.oven.set - r.heat) >= 10 && pan.baked < 0.3) return go('nHeat', 'oven', { n: r.heat }); return meanwhile(go('nBake', 'oven', { wait: 1 })); }
    if (pan.baked < 0.45) return hold(pan, go('nOven', 'oven', { x: pan.type }));
    if (pan.temp > 40) { if (it === pan) return go(K.fits(pan, 'rack') ? 'nRack' : 'nPut', K.fits(pan, 'rack') ? 'rack' : rest(pan), { x: pan.type }); if (pan.slot !== 'rack' && pan.slot !== 'fridge' && K.fits(pan, 'rack')) return take(pan); return meanwhile(go('nCool', pan.slot, { wait: 1 })); }
  }
  if (r.shape === 'cake') {
    const s = I.sponge, c = I.cake; if (it?.type === 'layer') return go('nLayer', 'stand'); if (!s && !c) { if (it === pan) return K.at('board') ? put(pan, 't2') : put(pan, 'board'); const b = K.at('board'); if (b && b !== pan) return clear(b); return go('nTurn', pan.slot); }
    if (s && !c) { if (s.temp > 40) return meanwhile(go('nCool', 'board', { wait: 1 })); return s.left === s.parts && s.parts < 3 ? free(go('nCut', 'board')) : go('nLift', 'board'); } if (K.building) return c.cover < 0.45 ? cream('nBetween', 'stand') : go('nLift', 'board');
    if (c.slot !== 'stand' && c.slot !== 'serve') { if (c.cover < 0.6 || (r.glaze && !c.glaze)) return hold(c, put(c, 'stand')); } if (c.cover < 0.6) return cream('nCoat', c.slot); if (r.glaze && !c.glaze) return ready(I.pot) ? hold(I.pot, go('nGlaze', c.slot)) : side() ?? later;
  } else if (r.shape === 'tart') { if (it === pan && pan.shells.some((u) => u && u.cream < 0.35)) return put(pan, 't2'); if (pan.shells.some((u) => u && u.cream < 0.35)) return cream('nPipe', pan.slot); }
  else { const t = I.tray, st = I.stack; if (t.sheets) { if (!st && !ready(I.pot)) return cream(); if (st && st.cover < 0.45) return cream('nBetween', 'stand'); if (it === t) return K.fits(t, 't2') ? put(t, 't2') : K.fits(t, 'board') ? put(t, 'board') : go('nLeaf', 'stand'); if (!['board', 't2'].includes(t.slot)) return take(t); return go('nLeaf', 'stand'); } if (!st) return wash(I.bowl1); if (st.cover < 0.45) return cream('nCoat', 'stand'); }
  return finish();
}

// what is running by itself: p is how far, mood is '', 'good' or 'bad'
export function jobs(K) {
  if (!K || K.over) return []; const out = [], o = K.oven, v = K.at('oven'), has = v && (v.type === 'tin' ? v.from : v.type === 'tart' ? v.shells.some(Boolean) : v.sheets), I = K.items;
  if (has) { if (!o.on && v.baked < 0.55) out.push({ id: 'oven', to: 'oven', k: 'jOff', p: 0, mood: 'bad' }); else if (v.baked >= 0.82) out.push({ id: 'oven', to: 'oven', k: 'jBurn', p: 1, mood: 'bad' }); else if (v.baked >= 0.55) out.push({ id: 'oven', to: 'oven', k: 'jReady', p: 1, mood: 'good' }); else out.push({ id: 'oven', to: 'oven', k: o.T < 95 ? 'jHeat' : 'jBake', n: Math.max(1, Math.ceil(K.left(v))), p: v.baked / 0.55, mood: '' }); } else if (o.on) out.push({ id: 'oven', to: 'oven', k: o.T < o.set - 4 ? 'jHeat' : 'jHot', p: Math.min(1, o.T / o.set), mood: '' });
  const m = K.at('mixer'); if (K.mixer && m) { const c = kindOf(m) === 'cream', p = c ? m.whip : m.stir; out.push({ id: 'mixer', to: 'mixer', k: c && p > 1.3 ? 'jOver' : p >= 0.9 ? 'jReady' : 'jMix', p: Math.min(1, p / 0.9), mood: c && p > 1.3 ? 'bad' : p >= 0.9 ? 'good' : '' }); }
  const q = K.at('hob'); if (K.hob && q && weigh(q.mix)) { const lumps = kindOf(q) === 'custard' && q.still > 5 && q.temp > 60; out.push({ id: 'hob', to: 'hob', k: q.cook > 1.6 ? 'jBurn' : q.cook >= 0.9 ? 'jReady' : lumps ? 'jStir' : 'jCook', p: Math.min(1, q.cook / 0.9), mood: q.cook > 1.6 || (lumps && q.cook < 0.9) ? 'bad' : q.cook >= 0.9 ? 'good' : '' }); }
  const hot = [I.tin, I.tart, I.tray, I.sponge].find((x) => x && x.baked > 0.2 && x.slot !== 'oven' && x.temp > 40); if (hot) out.push({ id: 'cool', to: hot.slot === 'hand' ? null : hot.slot, k: 'jCool', x: hot.type, p: Math.min(1, Math.max(0, (180 - hot.temp) / 140)), mood: '' });
  return out;
}
