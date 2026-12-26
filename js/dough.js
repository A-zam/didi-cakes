import { ss, clamp, mix, TAU } from './geo.js';

// How a cake behaves: the sponge, the cream under the blade, the chocolate running down, what lies on top.
// Nothing here draws. The same movements always give the same cake, so a short link can bake it again.
export const W = 512, ROWS = 192, R = 1.5, CORNER = 0.07, FILL = 0.1, V1 = 0.46, V2 = 0.54, TICK = 1 / 15, MOST = 90;
export const FLAVOURS = ['vanilla', 'cocoa'], CREAMS = ['milk', 'coffee', 'berry', 'custard'], GLAZES = ['chocolate', 'caramel'], KINDS = ['strawberry', 'raspberry', 'blueberry', 'walnut', 'mint', 'chocolate', 'cookie', 'pistachio'];
const SIZE = { strawberry: 0.19, raspberry: 0.15, blueberry: 0.11, walnut: 0.17, mint: 0.17, chocolate: 0.2, cookie: 0.21, pistachio: 0.09 }, TALL = { strawberry: 0.13, raspberry: 0.2, blueberry: 0.15, walnut: 0.11, mint: 0.05, chocolate: 0.12, cookie: 0.1, pistachio: 0.03 };
const LIMIT = 1100, wrap = (a) => a - TAU * Math.round(a / TAU), hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const wave = (x, seed) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return mix(hash(i + seed * 57), hash(i + 1 + seed * 57), k) * 2 - 1; };
const ring = (th, n, seed) => { const x = ((th / TAU) % 1 + 1) % 1 * n, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return mix(hash(i % n + seed * 91), hash((i + 1) % n + seed * 91), k) * 2 - 1; };   // the same, but it closes round the cake

// The outline runs from the foot of the cake, up the side, round the edge, to the middle of the top.
export function outline(v, H, out = {}) {
  const c = CORNER;
  if (v < V1) { const y = v / V1 * (H - c); return Object.assign(out, { r: R, y, nr: 1, ny: 0, s: y }); }
  if (v < V2) { const a = (v - V1) / (V2 - V1) * Math.PI / 2; return Object.assign(out, { r: R - c + c * Math.cos(a), y: H - c + c * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a), s: H - c + c * a }); }
  const k = (v - V2) / (1 - V2); return Object.assign(out, { r: (1 - k) * (R - c), y: H, nr: 0, ny: 1, s: H - c + c * Math.PI / 2 + (R - c) * k });
}

export const DISHES = ['tart', 'choc', 'cookie', 'napoleon'];
// tartlets and Napoleon in a link: they have no strokes to replay, only what is on them
export function packOther(o, name, by, secs) {
  const out = [4, o.type === 'tart' ? 0 : 1, DISHES.indexOf(o.dish) + 1, o.moons ?? 0, Math.round(clamp(o.baked) * 255), o.custard ? 1 : 0, secs & 255, secs >> 8], pct = (x) => out.push(Math.round(clamp(x / 1.5) * 200)), kind = (k) => Math.max(0, KINDS.indexOf(k));
  if (o.type === 'tart') for (const u of o.shells) { if (!u) { out.push(255); continue; } pct(u.cream); out.push(u.nuts, u.tops.length, ...u.tops.map(kind)); } else { out.push(o.n); for (let i = 0; i < o.n; i++) pct(i < o.n - 1 ? o.fill[i] : o.cover); out.push(Math.min(200, o.crumbs ?? 0), o.place.length); for (const t of o.place) out.push(kind(t.k), Math.round((t.x + 1) * 127), Math.round((t.z + 1) * 127)); }
  const E = new TextEncoder(); for (const s of [name, by]) { const b = E.encode(s.slice(0, 40)); out.push(b.length, ...b); } return Uint8Array.from(out);
}
function readOther(b) {
  let i = 1; const one = () => { if (i >= b.length) throw new Error('short'); return b[i++]; }, pick = (n) => { const x = one(); if (x >= n) throw new Error('unknown'); return x; }, text = () => { const n = one(); if (i + n > b.length) throw new Error('short'); return new TextDecoder().decode(b.subarray(i, i += n)).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, 40); };
  const o = { type: pick(2) ? 'stack' : 'tart', dish: DISHES[pick(DISHES.length + 1) - 1], moons: pick(6), baked: one() / 255, custard: !!one(), secs: one() + one() * 256 };
  if (o.type === 'tart') o.shells = Array.from({ length: 6 }, () => { const c = one(); return c === 255 ? null : { cream: c / 200 * 1.5, nuts: pick(4), tops: Array.from({ length: pick(4) }, () => KINDS[pick(KINDS.length)]) }; }); else { o.n = pick(9); const l = Array.from({ length: o.n }, () => one() / 200 * 1.5); o.cover = l.pop() ?? 0; o.fill = l; o.crumbs = pick(201); o.place = Array.from({ length: pick(41) }, () => ({ k: KINDS[pick(KINDS.length)], x: one() / 127 - 1, z: one() / 127 - 1 })); }
  o.name = text(); o.by = text(); return o;
}

export class Cake {
  constructor() { this.B = new Float32Array(W * ROWS); this.C = new Float32Array(W * ROWS); this.G = new Float32Array(W * ROWS); this.data = new Float32Array(W * ROWS * 4); this.reset(); }
  reset() { this.flavour = 0; this.baked = 0.6; this.of = this.n = 3; this.fill = [1, 1]; this.creamKind = 0; this.glazeKind = 0; this.strokes = []; this.pours = []; this.tops = []; this.build(); }
  build() {
    const b = this.baked, L = this.layer = (0.31 + 0.17 * ss(0, 0.55, b) - 0.05 * ss(0.78, 1, b)) * 3 / this.of, H = this.H = this.n * L + (this.n - 1) * FILL; this.rows = Array.from({ length: ROWS }, (_, j) => ({ ...outline((j + 0.5) / ROWS, H), v: (j + 0.5) / ROWS }));
    this.edge = H - CORNER; this.rim = this.edge + CORNER * Math.PI / 2; this.length = this.rim + R - CORNER; this.C.fill(0); this.G.fill(0);
    this.rows.forEach((q, j) => { for (let i = 0; i < W; i++) {
      const th = i / W * TAU, k = j * W + i; let base = 0, cream = 0;
      if (q.v < V2) { const n = Math.min(this.n - 1, Math.floor(q.y / (L + FILL))), y = q.y - n * (L + FILL), lean = 0.016 * Math.cos(th - n * 2.1) + 0.012 * ring(th, 9, n);
        if (y <= L) { const e = Math.min(n || q.y > 0.05 ? y : 1, n === this.n - 1 ? 1 : L - y); base = lean - 0.04 * Math.exp(-e / 0.025); } else { const f = (y - L) / FILL; base = -0.06; cream = Math.min(1, this.fill[n] ?? 1) * (0.035 + (0.05 + 0.028 * ring(th, 13, n + 5) + 0.012 * ring(th, 41, n + 8)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * f)))); }
      } else base = 0.012 * wave(q.r * 5, 3) + 0.01 * ring(th, 7, 4) * q.r / R;
      this.B[k] = base; this.C[k] = cream;
    } });
    this.drops = []; this.cover = new Float32Array(W); this.runs = Array.from({ length: 46 }, (_, k) => ({ th: (k + 0.75 * hash(k + 3)) / 46 * TAU, w: 0.034 + 0.026 * hash(k + 90), far: 0.16 + 0.8 * hash(k + 200) ** 1.6, vol: 0, len: 0, was: -1 })); this.live = 0; this.dirty = true; this.stroke = 0;
  }
  bake(flavour, baked) { this.flavour = flavour; this.baked = Math.round(clamp(baked) * 255) / 255; this.build(); }

  // a cake still being built: n sponge layers of the final number, with as much cream between them as was really spread
  stack(of, n, fill) { Object.assign(this, { of, n, fill: fill.slice() }); this.strokes = []; this.pours = []; this.tops = []; this.build(); }

  // one touch of the blade at angle th, s along the outline: it lays cream down and levels what is there
  touch(th, s0, k) {
    const { rows, B, C, rim } = this, LONG = 0.27, WIDE = 0.12, n = this.stroke++, lift = 0.074 + 0.012 * wave(n * 0.021, 1) + 0.005 * wave(n * 0.09, 2), rough = 0.75 + 0.75 * wave(n * 0.017, 5);
    for (let j = 0; j < ROWS; j++) {
      const q = rows[j], top = q.s > rim, d0 = q.s - s0; if (d0 > LONG + 0.12 || (d0 < -LONG - 0.12)) continue;
      const span = q.r < 0.3 ? Math.PI : Math.min(1.2, WIDE * 1.7 / q.r), i0 = Math.ceil((th - span) / TAU * W), i1 = Math.floor((th + span) / TAU * W);
      for (let i = i0; i <= i1; i++) {
        const a = i / W * TAU - th, b = q.r * Math.sin(a), ds = top ? rim + R - CORNER - q.r * Math.cos(a) - s0 : d0, far = Math.abs(ds); if (far > LONG + 0.1) continue;
        const w = ss(WIDE * 1.6, WIDE * 0.35, Math.abs(b)) * ss(LONG + 0.09, LONG - 0.01, far); if (w <= 0) continue;
        const m = j * W + ((i % W) + W) % W, plane = lift + rough * (0.0048 * Math.sin(ds * 41 + 0.7) + 0.0034 * Math.sin(ds * 97) + 0.003 * wave(ds * 23 + n * 0.013, 6)) + 0.026 * Math.exp(-(((far - LONG) / 0.035) ** 2)), want = Math.max(0, plane - B[m]); C[m] += (want - C[m]) * w * k;
      }
    }
    this.dirty = true;
  }
  spread(a, b, k = 0.42) { const d = wrap(b.th - a.th), n = 4; for (let i = 1; i <= n; i++) this.touch(a.th + d * i / n, mix(a.s, b.s, i / n), k); }

  // chocolate: it lands, creeps outwards, and where it reaches the edge it runs down
  pour(q) { const r = q.s < this.rim ? R - 0.05 : Math.max(0, this.length - q.s), n = this.drops.length; this.drops.push({ x: Math.sin(q.th) * r, z: Math.cos(q.th) * r, t: 0, R: 0.27 + 0.13 * hash(n + 31) }); this.live = 6; }
  flow(dt) {
    if (this.live <= 0) return false; this.live -= dt; const { rows, B, C, G, cover, runs, rim, H } = this;
    for (const d of this.drops) {
      if (d.t > 2.2) continue; d.t += dt; const rad = d.R * (1 - Math.exp(-d.t * 2.6)), dr = Math.hypot(d.x, d.z), dth = Math.atan2(d.x, d.z);
      for (let j = 0; j < ROWS; j++) {
        const q = rows[j]; if (q.v < V1 || Math.abs(q.r - dr) > rad) continue; const span = q.r < rad * 1.3 ? Math.PI : Math.min(Math.PI, Math.asin(Math.min(1, rad / q.r)) + 0.02), i0 = Math.ceil((dth - span) / TAU * W), i1 = Math.floor((dth + span) / TAU * W);
        for (let i = i0; i <= i1; i++) { const a = i / W * TAU, e = rad - Math.hypot(Math.sin(a) * q.r - d.x, Math.cos(a) * q.r - d.z); if (e <= 0) continue; const m = j * W + ((i % W) + W) % W, k = ss(0, 0.05, e), g = k * (0.036 * Math.sqrt(1 - (1 - Math.min(1, e / 0.07)) ** 2) + clamp(0.088 - B[m] - C[m], -0.018, 0.05) * ss(0.02, 0.12, e) * 0.85); if (g > G[m]) G[m] = g; }
      }
      if (dr + rad > R - 0.03) { for (let i = 0; i < W; i++) { const a = i / W * TAU; if (Math.hypot(Math.sin(a) * (R - 0.03) - d.x, Math.cos(a) * (R - 0.03) - d.z) < rad) cover[i] = Math.min(1, cover[i] + dt * 1.6); }
        for (const u of runs) if (Math.hypot(Math.sin(u.th) * (R - 0.03) - d.x, Math.cos(u.th) * (R - 0.03) - d.z) < rad) u.vol = Math.min(1, u.vol + dt * 0.5); }
    }
    for (const u of runs) u.len += (u.vol * u.far * (H - 0.12) - u.len) * (1 - Math.exp(-dt * 1.5));
    for (let i = 0; i < W; i++) if (cover[i] > 0) { const a = i / W * TAU, hang = cover[i] * (0.105 + 0.045 * ring(a, 17, 21)); for (let j = 0; j < ROWS && rows[j].s < rim; j++) { const e = hang - (rim - rows[j].s); if (e <= 0) continue; const m = j * W + i, g = 0.036 * ss(0, 0.04, e) * Math.sqrt(1 - (1 - Math.min(1, e / 0.05)) ** 2); if (g > G[m]) G[m] = g; } }
    for (const u of runs) { if (u.len < 0.04 || u.len - u.was < 0.002) continue; u.was = u.len; const c = u.th / TAU * W, n = Math.ceil((u.w + 0.09) / R / TAU * W);
      for (let i = Math.ceil(c - n); i <= c + n; i++) { const x = Math.abs(i - c) / W * TAU * R; for (let j = 0; j < ROWS && rows[j].s < rim; j++) {
        const d = rim - rows[j].s; if (d > u.len + 0.1) continue; const w = u.w * (1 + 0.32 * Math.exp(-(((d - u.len) / 0.07) ** 2))) + 0.06 * Math.exp(-Math.max(0, d - 0.07) / 0.05), e = d < u.len ? w - x : w - Math.hypot(x, d - u.len); if (e <= 0) continue;
        const m = j * W + ((i % W) + W) % W, g = (0.03 + 0.016 * Math.exp(-(((d - u.len) / 0.08) ** 2))) * ss(0, 0.024, e) * Math.sqrt(1 - (1 - Math.min(1, e / u.w)) ** 2); if (g > G[m]) G[m] = g; } } }
    return this.dirty = true;
  }

  // how thick everything is at one place
  skin(th, s) { let lo = 0, hi = ROWS - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (this.rows[m].s < s) lo = m + 1; else hi = m; } const m = lo * W + ((Math.round(th / TAU * W) % W) + W) % W; return { q: this.rows[lo], t: this.B[m] + this.C[m] + this.G[m] }; }
  put(kind, q) {
    if (this.tops.length >= MOST) return null; const { q: o, t } = this.skin(q.th, q.s), name = KINDS[kind], r = o.r + o.nr * t, me = { kind, th: q.th, s: q.s, n: this.tops.length, x: Math.sin(q.th) * r, z: Math.cos(q.th) * r, y: o.y + o.ny * t, nr: o.nr, ny: o.ny };
    if (o.ny > 0.7) for (const u of this.tops) { if (u.ny < 0.7) continue; const need = (SIZE[name] + SIZE[KINDS[u.kind]]) * 0.86, d = Math.hypot(u.x - me.x, u.z - me.z); if (d < need) me.y = Math.max(me.y, u.y + TALL[KINDS[u.kind]] * ss(need, need * 0.45, d)); }
    this.tops.push(me); return me;
  }
  room(kind, q) { const { q: o } = this.skin(q.th, q.s), x = Math.sin(q.th) * o.r, z = Math.cos(q.th) * o.r, u = this.tops.at(-1); return !u || Math.hypot(u.x - x, u.z - z, (u.nr > 0.7 || o.nr > 0.7) ? u.y - o.y : 0) > (SIZE[KINDS[kind]] + SIZE[KINDS[u.kind]]) * 0.95; }

  // ----- the record of what the hands did -----
  snap(q) { return { th: Math.round(((q.th / TAU) % 1 + 1) % 1 * 256) % 256 / 256 * TAU, s: Math.round(clamp(q.s / this.length) * 254) / 254 * this.length }; }
  note(list, q) { if (list.length < LIMIT) list.push(q ? this.snap(q) : null); }
  pack(name, by, secs) {
    const out = [3, this.flavour, Math.round(this.baked * 255), this.creamKind, this.glazeKind, this.of, this.n, ...[0, 1].map((i) => Math.round(clamp(this.fill[i] ?? 0) * 100)), DISHES.indexOf(this.dish) + 1, this.moons ?? 0], two = (n) => out.push(n & 255, n >> 8), at = (q) => out.push(Math.round(q.th / TAU * 256) % 256, Math.round(q.s / this.length * 254));
    two(Math.min(65535, secs)); for (const l of [this.strokes, this.pours]) { two(l.length); for (const q of l) q ? at(q) : out.push(0, 255); } out.push(this.tops.length); for (const t of this.tops) { out.push(t.kind); at(t); }
    const E = new TextEncoder(); for (const s of [name, by]) { const b = E.encode(s.slice(0, 40)); out.push(b.length, ...b); } return Uint8Array.from(out);
  }
  static read(b) {   // a link can come from anyone: take only what makes sense
    let i = 0; const one = () => { if (i >= b.length) throw new Error('short'); return b[i++]; }, pick = (n) => { const x = one(); if (x >= n) throw new Error('unknown'); return x; }, v = one(); if (v === 4) return readOther(b); if (v !== 2 && v !== 3) throw new Error('version');
    const o = { flavour: pick(FLAVOURS.length), baked: one() / 255, creamKind: pick(CREAMS.length), glazeKind: pick(GLAZES.length), of: 3, n: 3, fill: [1, 1], ...(v === 3 ? { of: pick(4) || 1, n: pick(4) || 1, fill: [one() / 100, one() / 100], dish: DISHES[pick(DISHES.length + 1) - 1], moons: pick(6) } : {}), secs: one() + one() * 256 }, list = () => { const n = one() + one() * 256; if (n > LIMIT) throw new Error('long'); return Array.from({ length: n }, () => { const th = one() / 256 * TAU, s = one(); return s === 255 ? null : { th, s: s / 254 }; }); };
    o.strokes = list(); o.pours = list(); const n = one(); if (n > MOST) throw new Error('many'); o.tops = Array.from({ length: n }, () => ({ kind: pick(KINDS.length), th: one() / 256 * TAU, s: Math.min(1, one() / 254) })); const text = () => { const n = one(); if (i + n > b.length) throw new Error('short'); return new TextDecoder().decode(b.subarray(i, i += n)).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, 40); }; o.name = text(); o.by = text(); o.n = Math.min(o.n, o.of); return o;
  }
  get coveredTop() { let n = 0, all = 0; this.rows.forEach((q, j) => { if (q.v < V2) return; for (let i = 0; i < W; i += 4) { all += q.r; if (this.C[j * W + i] > 0.03) n += q.r; } }); return n / all; }
  get covered() { let n = 0, all = 0; this.rows.forEach((q, j) => { for (let i = 0; i < W; i += 4) { const a = q.r; all += a; if (this.C[j * W + i] > 0.03 || this.G[j * W + i] > 0.01) n += a; } }); return n / all; }
}
export const roomy = SIZE;
