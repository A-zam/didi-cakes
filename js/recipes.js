// The rules of the kitchen. Nothing here draws. Baking, cooling and the clock run in kitchen minutes, hands and machines in real seconds.
// People may do things in any order; the kitchen only refuses what cannot be done, like icing a cake that was never baked. Everything else the customer will taste.
import { clamp, ss } from './geo.js';

export const OPEN = 9 * 60, HOURS = 5, DUE = OPEN + HOURS * 60, WAITS = 30, ARMS = 3;
// how each ingredient leaves its jar: rate is per second while you pour, tap is per tap
export const STUFF = {
  flour: { rate: 120 }, sugar: { rate: 100 }, cocoa: { rate: 32 }, milk: { rate: 130, wet: 1 }, cream: { rate: 160, wet: 1 }, egg: { tap: 1, weight: 50, wet: 1 }, butter: { tap: 50 }, chocolate: { tap: 50, top: 1 },
  walnut: { tap: 10, top: 1 }, cookie: { tap: 10, top: 1 }, pistachio: { tap: 10, top: 1 }, strawberry: { tap: 10, top: 1, wash: 1 }, raspberry: { tap: 10, top: 1, wash: 1 }, blueberry: { tap: 10, top: 1, wash: 1 }, mint: { tap: 5, top: 1 }, crumbs: { top: 1 },
};
// where each ingredient is kept, and how many pieces on top look finished
export const SHELF = { flour: 'left', sugar: 'left', cocoa: 'left', chocolate: 'right', walnut: 'right', cookie: 'right', pistachio: 'right', milk: 'fridge', cream: 'fridge', egg: 'fridge', butter: 'fridge', strawberry: 'fridge', raspberry: 'fridge', blueberry: 'fridge', mint: 'mint' }, ENOUGH = { strawberry: 6, mint: 3, cookie: 5, chocolate: 3, crumbs: 5 };
// mins is how long the five kitchen hours last for real
export const DISHES = {
  tart: { mins: 10, photo: 'tart', shape: 'tart', base: { flour: 200, butter: 100, sugar: 60, egg: 1 }, bake: 18, heat: 180, fill: { cream: 300, sugar: 40 }, tops: ['raspberry', 'pistachio'], level: 1 },
  choc: { mins: 15, photo: 'choc', shape: 'cake', base: { flour: 200, sugar: 180, cocoa: 50, egg: 3, milk: 150 }, bake: 40, heat: 180, fill: { cream: 400, sugar: 50 }, tops: ['strawberry', 'mint'], level: 2 },
  cookie: { mins: 20, photo: 'cook', shape: 'cake', base: { flour: 200, sugar: 180, cocoa: 50, egg: 3, milk: 150 }, bake: 40, heat: 180, fill: { cream: 400, sugar: 50 }, glaze: { chocolate: 150, cream: 100 }, tops: ['cookie', 'chocolate'], level: 3 },
  napoleon: { mins: 20, photo: 'nap', shape: 'stack', base: { flour: 250, butter: 150, egg: 1, milk: 50 }, bake: 14, heat: 200, custard: { milk: 400, egg: 2, sugar: 100, flour: 40 }, tops: ['crumbs'], level: 3 },
};
const BAKE = { tin: 40, tart: 18, tray: 14 }, BAKERS = ['tin', 'tart', 'tray'];
// where things can stand, and what fits there
export const SLOTS = {
  scale: ['bowl', 'pot'], mixer: ['bowl'], board: [...BAKERS, 'bowl', 'pot'], stand: ['cake', 'stack'], t1: ['bowl', 'pot'], t2: ['bowl', 'pot', ...BAKERS], t3: ['bowl', 'pot'], hob: ['pot'], oven: BAKERS, rack: [...BAKERS], c1: ['bowl', 'pot', ...BAKERS], fridge: [...BAKERS, 'bowl', 'pot'],
  d1: BAKERS, d2: BAKERS, d3: BAKERS, pack: ['tart', 'cake', 'stack'], serve: ['tart', 'cake', 'stack'],
};
export const HOME = { bowl1: 'scale', bowl2: 't1', pot: 'hob', tin: 'd1', tart: 'd2', tray: 'd3' };
export const weigh = (mix) => Object.entries(mix).reduce((a, [k, n]) => a + n * (STUFF[k].weight ?? 1), 0), sum = weigh;

// what is this, going by what went in
export function kindOf(v) {
  const m = v.mix, all = weigh(m); if (!all) return 'empty'; const f = m.flour ?? 0, wet = (m.milk ?? 0) + (m.cream ?? 0) + (m.egg ?? 0) * 50;
  if (v.type === 'pot') { if ((m.chocolate ?? 0) > all * 0.35) return 'glaze'; if (wet > all * 0.5 && ((m.egg ?? 0) || f) && (m.cocoa ?? 0) < all * 0.2) return 'custard'; }
  if ((m.cream ?? 0) > all * 0.6 && f < all * 0.05) return 'cream'; if (f >= all * 0.2) return wet > f * 0.75 ? 'batter' : 'dough'; return 'mess';
}
export const ready = (v) => { const k = kindOf(v); return k === 'cream' ? v.whip > 0.62 : k === 'glaze' ? v.cook > 0.85 : k === 'custard' ? v.cook > 0.85 : k === 'batter' || k === 'dough' ? v.stir > 0.7 : false; };
const compare = (mix, want) => { const out = {}; for (const k of new Set([...Object.keys(mix), ...Object.keys(want)])) { const a = mix[k] ?? 0, b = want[k] ?? 0; if (b && a < b * 0.12) out[k] = 'none'; else if (b && a < b * 0.7) out[k] = 'low'; else if (b && a > b * 1.4) out[k] = 'high'; else if (!b && a) out[k] = 'odd'; } return out; };

export class Kitchen {
  constructor(dish) {
    this.dish = dish; this.r = DISHES[dish]; this.t = OPEN; this.pace = (HOURS * 60) / (this.r.mins * 60); this.hand = { stuff: [], sel: 0, item: null }; this.items = {}; this.oven = { on: false, set: 180, T: 20 }; this.mixer = false; this.hob = false; this.out = null; this.over = false; this.log = [];
    for (const [id, slot] of Object.entries(HOME)) this.items[id] = this.fresh(id, id.replace(/\d/, ''), slot); this.dirty = true;
  }
  fresh(id, type, slot) { const o = { id, type, slot, temp: 20 }; if (type === 'bowl' || type === 'pot') Object.assign(o, { mix: {}, stir: 0, whip: 0, cook: 0, lumps: 0, still: 0 }); if (type === 'tin') Object.assign(o, { full: 0, from: null, baked: 0 }); if (type === 'tart') Object.assign(o, { shells: Array(6).fill(null), baked: 0 }); if (type === 'tray') Object.assign(o, { sheets: 0, crumbs: false, baked: 0, from: null }); return o; }
  at(slot) { return Object.values(this.items).find((o) => o.slot === slot) ?? null; }
  say(k, x) { this.note = { k, x }; return false; }
  ok(k = '') { this.note = k ? { k } : null; this.dirty = true; return true; }
  fits(o, slot) { return !!slot && SLOTS[slot]?.includes(o.type) && (!this.at(slot) || this.at(slot) === o) && (slot === 'pack' ? this.done(o) : !o.pack || slot === 'serve'); }
  done(o) { return o.type === 'cake' ? o.n >= o.parts : o.type === 'tart' ? o.baked >= 0.2 && o.shells.some(Boolean) : true; }
  stand(o, slot) { o.slot = slot; if (slot === 'pack') o.pack ??= { lid: 0, a: 0, b: 0, seal: false }; this.hand.item = null; }

  // ----- hands -----
  take(k) {   // an ingredient: up to three at once
    const h = this.hand; if (h.item && !this.setDown()) return this.say('full'); const i = h.stuff.findIndex((s) => s.k === k); if (i >= 0) { h.stuff.splice(i, 1); h.sel = 0; return this.ok('back'); }
    if (h.stuff.length >= ARMS) { const used = h.stuff.findIndex((s) => s.used); if (used < 0) return this.say('arms'); h.stuff.splice(used, 1); } h.stuff.push({ k, used: false, clean: !STUFF[k].wash }); h.sel = h.stuff.length - 1; return this.ok('took');
  }
  grab(o) { if (o.type === 'sponge') return this.lift(); if (o.type === 'dough') return this.say('rolling'); if (o.type === 'layer') return false; if (this.hand.item && this.hand.item !== o && !this.setDown(o.slot)) return this.say('full'); this.hand.stuff = []; if (o.slot === 'mixer') this.mixer = false; o.was = o.slot; if (o.pack && !o.pack.lid) { o.pack = null; o.was = o.type === 'tart' ? 't2' : 'stand'; } o.slot = 'hand'; this.hand.item = o; return this.ok('took'); }
  setDown(not) { const o = this.hand.item; if (!o) return true; if (o.type === 'layer') { this.items.sponge ? this.items.sponge.left++ : (this.items.sponge = { ...o.sponge, left: 1 }); this.hand.item = null; return this.ok(); } for (const s of [o.was, HOME[o.id], 't3', 't2', 't1', 'c1', 'board', 'd1', 'd2', 'd3', 'rack', ...(o.pack ? ['pack'] : [])]) if (s !== not && s !== 'oven' && this.fits(o, s)) { this.stand(o, s); return this.ok(); } return false; }
  put(slot) {
    const o = this.hand.item; if (!o) return this.say('nothing'); if (o.type === 'layer') return slot === 'stand' ? this.stack() : slot === 'board' ? this.setDown() : this.say('layerGoes'); if (this.at(slot)) return this.say('taken'); if (!this.fits(o, slot)) return this.say(slot === 'oven' ? 'notOven' : slot === 'serve' ? 'notServe' : slot === 'pack' ? 'notPack' : slot === 'mixer' ? 'onlyBowl' : 'notHere');
    if (slot === 'oven' && !(o.type === 'tray' ? o.sheets : o.type === 'tart' ? o.shells.some(Boolean) : o.from)) return this.say('emptyOven'); this.stand(o, slot); return this.ok('put');
  }
  wash() {   // berries under the tap; a dirty bowl becomes a clean one
    const h = this.hand, b = h.stuff.filter((s) => !s.clean); if (b.length) { b.forEach((s) => { s.clean = true; }); return this.ok('washed'); }
    if (h.item && (h.item.type === 'bowl' || h.item.type === 'pot')) { const o = h.item, was = o.was; this.items[o.id] = h.item = Object.assign(this.fresh(o.id, o.type, 'hand'), { was }); return this.ok('cleanBowl'); } return this.say(h.stuff.length ? 'cleanAlready' : 'nothingToWash');
  }
  bin() {
    const h = this.hand; if (h.item?.type === 'layer') { h.item = null; return this.ok('gone'); } if (h.item) { const o = h.item; if (['cake', 'stack'].includes(o.type)) { delete this.items[o.id]; h.item = null; return this.ok('gone'); } this.items[o.id] = h.item = Object.assign(this.fresh(o.id, o.type, 'hand'), { was: o.was }); return this.ok('gone'); }
    if (h.stuff.length) { h.stuff = []; return this.ok(); } return this.say('nothing');
  }

  // ----- in the bowl -----
  pour(dt, tap) {   // the chosen ingredient goes into the bowl you stand at
    const v = this.focus, h = this.hand, s = h.stuff[h.sel]; if (!v?.mix || !s) return 0; const q = STUFF[s.k]; if (s.k === 'crumbs') return 0; const n = q.tap ? (tap ? q.tap : 0) : q.rate * dt; if (!n) return 0;
    if (weigh(v.mix) > 1100) { this.say('fullBowl'); return 0; } v.mix[s.k] = (v.mix[s.k] ?? 0) + n; s.used = true; v.stir *= q.tap ? 0.8 : 1 - 0.5 * dt; if (kindOf(v) !== 'cream') v.whip = 0; this.note = null; this.dirty = true; return n;
  }
  whisk(turns) { const v = this.focus; if (!v?.mix || !weigh(v.mix)) return; this.beat(v, turns / 9, turns / 16); v.still = 0; this.dirty = true; }
  beat(v, a, b) { v.stir = Math.min(1, v.stir + a); if (kindOf(v) === 'cream') v.whip = Math.min(2, v.whip + b); }
  fillTin(dt) {
    const b = this.hand.item, t = this.focus; if (!b?.mix || t?.type !== 'tin') return false; const k = kindOf(b); if (k !== 'batter' && !(t.from && t.full < 1)) return this.say(k === 'dough' ? 'isDough' : k === 'empty' ? 'bowlEmpty' : 'notBatter'); if (b.stir < 0.45 && !t.from) return this.say('notMixed'); if (t.baked > 0.03) return this.say('tinFull'); if (this.items.sponge || this.items.cake) return this.say('oneCake');
    if (!t.from) t.from = { mix: { ...b.mix }, stir: b.stir, size: weigh(b.mix) }; t.full = Math.min(1, t.full + dt / 1.8); if (t.full >= 1) { this.items[b.id] = this.hand.item = Object.assign(this.fresh(b.id, b.type, 'hand'), { was: b.was, used: true }); } this.dirty = true; return true;
  }
  tip() { const b = this.hand.item, k = b?.mix && kindOf(b); if (!b?.mix) return false; if (k !== 'dough') return this.say(k === 'batter' ? 'isBatter' : k === 'empty' ? 'bowlEmpty' : 'notDough'); if (b.stir < 0.45) return this.say('notMixed'); if (this.at('board')) return this.say('taken'); this.items.dough = { id: 'dough', type: 'dough', slot: 'board', thick: 1, left: 1, from: { mix: { ...b.mix }, stir: b.stir, size: weigh(b.mix) }, temp: 20 }; this.items[b.id] = this.hand.item = Object.assign(this.fresh(b.id, b.type, 'hand'), { was: b.was, used: true }); return this.ok(); }

  // ----- dough -----
  roll(d) { const o = this.items.dough; if (!o) return; o.thick = Math.max(0.12, o.thick - d * 0.17); this.dirty = true; }
  press(i) {   // from the board into the little moulds, or onto the tray
    const d = this.items.dough, t = this.focus; if (!d) return this.say('noDough'); if (d.thick > 0.4) return this.say('tooThick');
    if (t.type === 'tart') { if (t.baked > 0.03) return this.say('tinFull'); if (i < 0 || t.shells[i]) return false; t.shells[i] = { cream: 0, tops: [], nuts: 0 }; t.from ??= d.from; t.thick = d.thick; d.left -= 1 / 6; } else if (t.type === 'tray') { if (t.baked > 0.03 || t.sheets >= 4) return this.say('tinFull'); t.sheets++; t.from ??= d.from; t.thick = d.thick; d.left -= 1 / 4; } else return false;
    if (d.left < 0.05) delete this.items.dough; return this.ok();
  }

  // ----- sponge -----
  turnOut() { const t = this.focus; if (!t || t.type !== 'tin' || !t.from) return false; if (t.baked < 0.2) return this.say('raw'); if (this.hand.item && !this.setDown()) return this.say('full'); if (t.slot !== 'board' && this.at('board')) return this.say('boardTaken'); const s = { id: 'sponge', type: 'sponge', slot: 'board', parts: 1, left: 1, temp: t.temp, baked: t.baked, from: t.from }; this.items.tin = this.fresh('tin', 'tin', this.at('d1') && this.at('d1') !== t ? 'd3' : 'd1'); this.items.sponge = s; return this.ok('turned'); }
  cut() { const s = this.items.sponge; if (!s || this.items.cake) return false; if (s.parts >= 3) return this.say('cutEnough'); s.parts++; s.left = s.parts; return this.ok('cut'); }
  lift() { const s = this.items.sponge; if (!s) return false; if (this.hand.item && !this.setDown()) return this.say('full'); this.hand.stuff = []; s.left--; const { ...sponge } = s; this.hand.item = { id: 'layer', type: 'layer', sponge, slot: 'hand', temp: s.temp }; if (s.left <= 0) delete this.items.sponge; return this.ok('took'); }
  stack() {
    const y = this.hand.item, st = this.at('stand'); if (y?.type !== 'layer') return false; if (st && (st.type !== 'cake' || st.n >= st.parts)) return this.say('taken');
    if (!st) this.items.cake = { id: 'cake', type: 'cake', slot: 'stand', parts: y.sponge.parts, n: 1, fill: [], baked: y.sponge.baked, from: y.sponge.from, temp: y.temp, cover: 0, cream: null, glaze: null, tops: {}, dirtyFruit: false, hot: 0 }; else { st.fill.push(st.cover); st.cover = 0; st.n++; st.temp = Math.max(st.temp, y.temp); } this.hand.item = null; return this.ok('stacked');
  }
  get building() { const c = this.items.cake; return !!c && c.n < c.parts; }
  dressCake(kind) {   // cream on the knife, or chocolate from the pot; asked once when it starts
    const v = this.hand.item, c = this.focus; if (!v?.mix || !c) return false; const k = kindOf(v); if (k === 'empty') return this.say('bowlEmpty'); if (kind === 'cream') { if (k !== 'cream' && k !== 'custard') return this.say('notCream'); if (k === 'cream' && v.whip < 0.35) return this.say('runny'); if (k === 'custard' && v.cook < 0.6) return this.say('runny'); } else if (k !== 'glaze') return this.say('notGlaze'); else if (v.cook < 0.7) return this.say('notMelted');
    const rec = { mix: { ...v.mix }, whip: v.whip, cook: v.cook, lumps: v.lumps, kind: k }; if (kind === 'cream') { c.cream = rec; if (c.temp > 40) { c.hot = Math.max(c.hot ?? 0, c.temp); this.say('warm'); } else this.note = null; } else { c.glaze = rec; this.note = null; } v.used = true; return true;
  }
  topping(k) { const c = this.focus, s = this.hand.stuff[this.hand.sel]; if (!c || !s) return false; s.used = true; c.tops[k] = (c.tops[k] ?? 0) + 1; if (!s.clean) c.dirtyFruit = true; this.dirty = true; return true; }

  // ----- tartlets -----
  pipe(i, dt) { const t = this.focus, u = t?.shells?.[i]; if (!u) return false; if (t.baked < 0.2) return this.say('raw'); if (!t.cream && !this.dressCake('cream')) return false; const before = u.cream; u.cream = Math.min(1.5, u.cream + dt / 0.9); if (t.temp > 40) t.hot = Math.max(t.hot ?? 0, t.temp); this.dirty = true; return u.cream !== before; }
  crown(i) { const t = this.focus, u = t?.shells?.[i], s = this.hand.stuff[this.hand.sel]; if (!u || !s || !STUFF[s.k].top) return false; if (t.baked < 0.2) return this.say('raw'); if (u.cream < 0.2) return this.say('needsCream'); if (s.k === 'pistachio') u.nuts = Math.min(3, u.nuts + 1); else if (u.tops.length < 3) u.tops.push(s.k); else return false; t.tops ??= {}; t.tops[s.k] = (t.tops[s.k] ?? 0) + 1; s.used = true; if (!s.clean) t.dirtyFruit = true; return this.ok(); }

  // ----- Napoleon -----
  leaf() { const t = this.items.tray, st = this.at('stand'); if (!t.sheets || t.baked < 0.2) return this.say(t.sheets ? 'raw' : 'noSheets'); if (st && st.type !== 'stack') return this.say('taken'); if (!st) this.items.stack = { id: 'stack', type: 'stack', slot: 'stand', n: 1, fill: [], cover: 0, baked: t.baked, from: t.from, thick: t.thick, temp: t.temp, cream: null, tops: {}, place: [], crumbs: 0, hot: 0 }; else { if (st.n >= 8) return this.say('tinFull'); st.fill.push(st.cover); st.cover = 0; st.n++; st.tops = {}; st.place = []; st.crumbs = 0; } t.sheets--; if (!t.sheets) t.crumbs = true; return this.ok('stacked'); }

  // ----- the box -----
  shut() { const p = this.at('pack')?.pack; if (!p || p.lid) return false; p.lid = 1; return this.ok(); }
  tie(way) { const p = this.at('pack')?.pack; if (!p?.lid || p[way]) return false; p[way] = 1; return this.ok(); }
  press1(turn = 0) { const p = this.at('pack')?.pack; if (!p?.a || !p.b || p.seal) return false; p.seal = true; p.turn = turn; return this.ok(); }
  reopen() { const o = this.at('pack'); if (!o?.pack?.lid) return false; o.pack = { lid: 0, a: 0, b: 0, seal: false }; return this.ok(); }

  // ----- the fire, the mixer, the cold -----
  left(v) { const o = this.oven, T = Math.max(o.set, 95); return (0.55 - v.baked) / (0.6 / BAKE[v.type] * Math.exp((T - DISHES[v.type === 'tray' ? 'napoleon' : 'choc'].heat) / 45)); }
  step(dt, m = dt) {   // dt in real seconds, m in kitchen minutes
    if (this.over) return; this.t += m; const o = this.oven, ease = (a, b, tau, d) => a + (b - a) * (1 - Math.exp(-d / tau)), slow = (a, b, tau) => ease(a, b, tau, m);
    o.T = o.on ? Math.min(o.set, o.T + 11 * Math.max(dt, m)) : slow(o.T, 20, 30); if (o.on && o.T > o.set) o.T = slow(o.T, o.set, 8);
    for (const v of Object.values(this.items)) {
      if (v.slot === 'oven') { v.temp = slow(v.temp, o.T, 5); const has = v.type === 'tin' ? v.from : v.type === 'tart' ? v.shells.some(Boolean) : v.sheets; if (has && o.T > 95) { const was = v.baked; v.baked = Math.min(1, v.baked + m * (was > 0.62 ? 0.24 : 0.6) / BAKE[v.type] * Math.exp((o.T - DISHES[v.type === 'tray' ? 'napoleon' : 'choc'].heat) / 45)); if (was < 0.55 && v.baked >= 0.55) this.log.push('smell'); if (was < 0.82 && v.baked >= 0.82) this.log.push('smoke'); this.dirty = true; } }
      else if (!(v.slot === 'hob' && this.hob)) { const was = v.temp; v.temp = slow(v.temp, v.slot === 'fridge' ? 4 : 20, v.slot === 'fridge' ? 5 : v.slot === 'rack' ? 6 : v.type === 'pot' ? 40 : 14); if (v.baked > 0.2 && was > 40 && v.temp <= 40) this.log.push('cooled'); }
    }
    if (this.mixer) { const v = this.at('mixer'); if (!v) this.mixer = false; else if (weigh(v.mix)) { const w = v.whip; this.beat(v, dt / 9, dt / 14); if (w < 1 && v.whip >= 1) this.log.push('whipped'); if (w < 1.45 && v.whip >= 1.45) this.log.push('butter'); this.dirty = true; } }
    if (this.hob) { const v = this.at('hob'); if (v && weigh(v.mix)) { v.temp = ease(v.temp, 98, 8, dt); v.still += dt; const c = v.cook, k = kindOf(v); v.cook = Math.min(3, v.cook + dt * (v.cook > 1 ? 0.35 : 1) * ss(40, 80, v.temp) / (k === 'custard' ? 14 : 9)); if (k === 'custard' && v.still > 14 && v.temp > 70) v.lumps = Math.min(1, v.lumps + dt / 20); if (c < 1 && v.cook >= 1) this.log.push('thick'); if (c < 2 && v.cook >= 2) this.log.push('catching'); this.dirty = true; } }
    if (this.t >= DUE && !this.rang) { this.rang = true; this.log.push('customer'); } if (this.t >= DUE + WAITS) this.finish();
  }
  finish() { if (this.over) return this.out; this.over = true; return this.out = this.judge(); }

  // ----- the customer -----
  best() { return this.at('serve') ?? (['cake', 'stack', 'tart'].includes(this.hand.item?.type) ? this.hand.item : null) ?? this.items.cake ?? this.items.stack ?? (this.items.tart.shells.some((u) => u?.cream) ? this.items.tart : null); }
  judge() {
    const r = this.r, d = this.best(), notes = [], good = []; let score = 100; const bad = (n, k, x) => { score -= n; notes.push({ n, k, x }); }; const late = Math.max(0, this.t - DUE), took = Math.round(Math.min(this.t, DUE + WAITS) - OPEN);
    if (!d || d.baked < 0.2 && d.type !== 'tart' || (d.type === 'tart' && (d.baked < 0.2 || !d.shells.some(Boolean)))) return { moons: 0, score: 0, notes: [], good: [], took, dish: this.dish, none: true };
    if (d.type !== r.shape) bad(40, 'other'); const own = Object.values(DISHES).find((q) => q.shape === d.type && (q === r || d.type !== r.shape)) ?? r, base = compare(d.from.mix, own.base), size = d.from.size / weigh(own.base);
    for (const [k, how] of Object.entries(base)) { if (how === 'none') bad(k === 'cocoa' ? 22 : k === 'egg' ? 12 : 14, k === 'egg' ? 'dense' : 'without', k); else if (how === 'low') bad(6, 'little', k); else if (how === 'high') bad(8, 'much', k); else bad(6, 'odd', k); }
    if (d.from.stir < 0.7) bad(8, 'lumpy'); if (d.baked < 0.38) bad(20, 'pale'); else if (d.baked >= 0.95) bad(34, 'burnt'); else if (d.baked >= 0.8) bad(12, 'dark'); else if (d.baked > 0.5 && d.baked < 0.72) good.push('baked');
    const c = d.cream, want = own.fill ?? own.custard; if (!c) bad(24, 'dry'); else { const f = compare(c.mix, want); if (f.sugar === 'none') bad(5, 'plainCream'); if (f.sugar === 'high') bad(8, 'sweetCream'); if (c.kind === 'cream') { if (c.whip > 1.45) bad(14, 'butter'); else if (c.whip < 0.7) bad(8, 'soft'); } else { if (c.cook > 2) bad(14, 'caught'); if (c.lumps > 0.35) bad(8, 'lumpyCustard'); if (c.cook < 0.85) bad(8, 'soft'); } if (d.hot > 40) bad(10, 'melted'); }
    if (d.type === 'cake') { if (d.parts < 2) bad(12, 'noLayers'); else if (c && d.fill.some((x) => x < 0.4)) bad(8, 'thinLayers'); if (d.n < d.parts) bad(6, 'layerLeft'); if (c && d.cover < 0.45) bad(8, 'bare'); else if (d.cover > 0.85) good.push('smooth'); }
    if (d.type === 'tart') { const n = d.shells.filter((u) => u && u.cream > 0.35).length; if (n < 6) bad(4 * (6 - n), 'missing', 6 - n); if (d.shells.some((u) => u?.cream > 1.3)) bad(4, 'overflow'); } if (d.type === 'stack') { if (d.n < 3) bad(12, 'noLayers'); if (d.fill.some((x) => x < 0.45)) bad(8, 'thinLayers'); } if ((d.type !== 'cake') && d.thick > 0.32) bad(5, 'thickDough');
    if (own.glaze) { if (!d.glaze) bad(12, 'noGlaze'); else if (d.glaze.cook > 2) bad(10, 'caught'); } for (const k of own.tops) if (!d.tops?.[k]) bad(7, 'noTop', k); const n = Object.values(d.tops ?? {}).reduce((a, b) => a + b, 0); if (n >= 12) good.push('fruit'); if (d.dirtyFruit) bad(6, 'sandy');
    if (late > 1) bad(clamp(late * 0.6, 3, 18), 'late', Math.round(late)); else if (DUE - this.t > 45) good.push('early'); if (this.at('serve') !== d) bad(5, 'notCarried'); if (d.pack?.seal) good.unshift('wrapped'); else if (d.pack?.lid) bad(2, 'untied'); else bad(4, 'noBox'); score = clamp(score, 5, 100); notes.sort((a, b) => b.n - a.n);
    return { moons: score >= 90 ? 5 : score >= 74 ? 4 : score >= 54 ? 3 : score >= 34 ? 2 : 1, score: Math.round(score), notes, good, took, dish: this.dish };
  }

  // ----- the card on the wall: what is done so far -----
  card() {
    const r = this.r, vs = [this.items.bowl1, this.items.bowl2, this.items.pot], used = this.items.tin.from ?? this.items.dough?.from ?? this.items.tart.from ?? this.items.tray.from ?? this.items.sponge?.from ?? this.items.cake?.from ?? this.items.stack?.from ?? (this.hand.item?.sponge?.from), d = this.items.cake ?? this.items.stack ?? (this.items.tart.baked > 0.2 ? this.items.tart : null);
    const part = (want, kinds, done) => { const v = vs.filter((q) => q.mix && kinds.includes(kindOf(q))).sort((a, b) => weigh(b.mix) - weigh(a.mix))[0] ?? vs.filter((q) => weigh(q.mix) && Object.keys(want).some((k) => q.mix[k]) && !['cream', 'glaze', 'custard', 'dough', 'batter'].includes(kindOf(q)))[0]; return { list: Object.entries(want).map(([k, n]) => ({ k, n, done: done || (v?.mix[k] ?? 0) >= n * 0.9 })), done: !!done || (!!v && ready(v) && Object.entries(want).every(([k, n]) => (v.mix[k] ?? 0) >= n * 0.9)) }; };
    const dough = r.shape !== 'cake', out = [{ k: dough ? 'sDough' : 'sBatter', ...part(r.base, ['dough', 'batter'], used) }], pan = this.items[{ cake: 'tin', tart: 'tart', stack: 'tray' }[r.shape]], baked = !!this.items.sponge || !!this.items.cake || !!this.items.stack || this.hand.item?.type === 'layer' || (pan.baked >= 0.5 && pan.slot !== 'oven'), any = this.items.sponge ?? this.items.cake ?? this.items.stack ?? this.hand.item?.sponge ?? pan;
    if (dough) out.push({ k: r.shape === 'tart' ? 'sPress' : 'sSheets', done: baked || (r.shape === 'tart' ? pan.shells.every(Boolean) : pan.sheets >= 4) }); out.push({ k: 'sBake', x: r.bake, y: r.heat, done: baked }); out.push({ k: 'sCool', done: baked && any.temp < 40 });
    if (r.fill) out.push({ k: 'sCream', ...part(r.fill, ['cream'], d?.cream) }); if (r.custard) out.push({ k: 'sCustard', ...part(r.custard, ['custard'], d?.cream) });
    if (r.shape === 'cake') out.push({ k: 'sLayers', done: !!this.items.cake && this.items.cake.n >= this.items.cake.parts && this.items.cake.parts > 1 }, { k: 'sCoat', done: (this.items.cake?.cover ?? 0) > 0.6 && !this.building }); if (r.shape === 'tart') out.push({ k: 'sPipe', done: this.items.tart.shells.every((u) => u?.cream > 0.35) }); if (r.shape === 'stack') out.push({ k: 'sStack', done: (this.items.stack?.n ?? 0) >= 4 });
    if (r.glaze) out.push({ k: 'sGlaze', ...part(r.glaze, ['glaze'], d?.glaze) }); out.push({ k: 'sTop', tops: r.tops, done: !!d && r.tops.every((k) => (d.type === 'tart' ? d.shells.every((u) => !u || (k === 'pistachio' ? u.nuts : u.tops.length)) : (d.tops?.[k] ?? 0) >= (ENOUGH[k] ?? 4))) }); out.push({ k: 'sPack', done: !!d?.pack?.seal }, { k: 'sServe', done: !!this.at('serve') }); return out;
  }
}
