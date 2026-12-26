import { TEXT, LANGS, CAKES, TELEGRAM, PHOTO_OF_HER, NOTICE_DAYS, DAYS_SHOWN } from './config.js';

// Words, language and the order. Works on its own, so it still works when the 3D cannot run.
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], store = { get: (k) => { try { return localStorage[k]; } catch { return null; } }, set: (k, v) => { try { localStorage[k] = v; } catch { /* private window */ } } };
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const listeners = new Set(), MOST = 20, slip = $('#slip'), form = $('#slip form'), cake = (id) => CAKES.find((c) => c.id === id);
export let lang = [store.get('didiLang'), ...(navigator.languages ?? [])].map((l) => String(l ?? '').slice(0, 2)).find((l) => LANGS.includes(l)) ?? 'uz';
export const say = (k) => TEXT[lang][k];
export const onChange = (f) => listeners.add(f);

// ----- what is in the order: cake id -> how many. Remembered on this device; names and addresses are not. -----
export const picked = new Map();
try { for (const [id, n] of Object.entries(JSON.parse(store.get('didiOrder') ?? '{}'))) if (cake(id) && Number.isInteger(n) && n > 0) picked.set(id, Math.min(n, MOST)); } catch { /* start empty */ }
export function setCount(id, n) { n = Math.max(0, Math.min(MOST, n)); if (n) picked.set(id, n); else picked.delete(id); store.set('didiOrder', JSON.stringify(Object.fromEntries(picked))); if (n) complain('cakes', ''); draw(); listeners.forEach((f) => f()); }
export const toggle = (id) => setCount(id, picked.has(id) ? 0 : 1);
export function setLang(l) { lang = l; store.set('didiLang', l); draw(); listeners.forEach((f) => f()); }

// ----- less, how many, more. With an "add" button in place of a zero where there is room for one. -----
function counter(id, add) {
  const box = make('span', { className: 'count' }); box.dataset.count = id; box.setAttribute('role', 'group');
  const less = make('button', { type: 'button', className: 'step', textContent: '−' }), n = make('output'), more = make('button', { type: 'button', className: 'step', textContent: '+' });
  less.addEventListener('click', () => { const now = picked.get(id) ?? 0; setCount(id, now - 1); if (now === 1) (add ? box.querySelector('.send') : more).focus(); }); more.addEventListener('click', () => setCount(id, (picked.get(id) ?? 0) + 1)); box.append(less, n, more);
  if (add) { const b = make('button', { type: 'button', className: 'send' }); b.addEventListener('click', () => { setCount(id, 1); more.focus({ focusVisible: false }); }); box.append(b); }
  return box;
}
const checkout = () => { const b = make('button', { type: 'button', className: 'link finish' }); b.dataset.say = 'finish'; b.addEventListener('click', openSlip); return b; };
const photo = (c) => make('img', { src: `assets/photo-${c.photo}.webp`, alt: '', width: 900, height: 723, loading: 'lazy' });
const words = (c) => { const d = make('div', { className: 'words' }), t = make('h2'), p = make('p'), i = make('p', { className: 'inside' }); t.dataset.of = p.dataset.of = i.dataset.of = c.id; t.dataset.word = 'name'; p.dataset.word = 'about'; i.dataset.word = 'inside'; t.tabIndex = -1; d.append(t, p, i); return d; };

// the names under the full moon
for (const c of CAKES) { const b = make('button', { type: 'button' }); b.dataset.cake = c.id; b.addEventListener('click', () => toggle(c.id)); $('#pick .names').append(b); }
// the plain page
for (const c of CAKES) $('.photos').append(make('article', {}, photo(c), words(c), counter(c.id, true)));
// the rows of the order window
for (const c of CAKES) { const n = make('span'); n.dataset.of = c.id; n.dataset.word = 'name'; $('#rows').append(make('li', {}, photo(c), n, counter(c.id))); }
if (PHOTO_OF_HER) for (const e of $$('#story, .tale')) e.prepend(make('img', { className: 'hers', src: PHOTO_OF_HER, alt: 'Didi' }));
for (const b of $$('[data-open]')) b.addEventListener('click', openSlip);
for (const l of LANGS) { const b = make('button', { type: 'button', textContent: l[0].toUpperCase() + l[1], lang: l }); b.dataset.lang = l; b.setAttribute('aria-label', { uz: 'O‘zbekcha', ru: 'Русский', en: 'English' }[l]); b.addEventListener('click', () => setLang(l)); $('#lang').append(b); }

// ----- the words that open beside a cake -----
export function fillAbout(id) {
  const c = cake(id), shut = make('button', { type: 'button', className: 'link' }); shut.dataset.say = 'close'; shut.dataset.shut = '';
  $('#about').replaceChildren(words(c), make('div', { className: 'do' }, counter(id, true), checkout(), shut)); draw();
}

// ----- the days: counted in Tashkent, wherever the reader is -----
const today = () => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date()).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const LONG = { weekday: 'long', day: 'numeric', month: 'long' }, when = (iso, o) => new Intl.DateTimeFormat({ uz: 'uz-Latn-UZ', ru: 'ru-RU', en: 'en-GB' }[lang], { timeZone: 'UTC', ...o }).format(new Date(`${iso}T00:00Z`));
function days() {
  const was = form.elements.day?.value, box = $('#days'), start = today() + NOTICE_DAYS * 864e5;
  box.replaceChildren(...Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const iso = new Date(start + i * 864e5).toISOString().slice(0, 10), r = make('input', { type: 'radio', name: 'day', value: iso, checked: iso === was }); r.setAttribute('aria-label', when(iso, LONG));
    return make('label', {}, r, make('span', {}, make('small', { textContent: when(iso, { weekday: 'short' }) }), make('b', { textContent: String(+iso.slice(8)) })));
  }));
}

// ----- the order window -----
const value = (k) => String(form.elements[k]?.value ?? '').trim();
function message() {
  const day = value('day'), way = value('get'), lines = [say('hello'), ...[...picked].map(([id, n]) => `${cake(id).name[lang]}: ${n}`), ''];
  lines.push(`${say('mDay')}: ${when(day, LONG)}`, `${say('mGet')}: ${say(way)}${way === 'taxi' ? `, ${value('address')}` : ''}`);
  if (value('name')) lines.push(`${say('mName')}: ${value('name')}`); if (value('wish')) lines.push(`${say('mWish')}: ${value('wish')}`);
  return lines.join('\n');
}
function complain(part, key) { const e = slip.querySelector(`[data-error=${part}]`); if (!e) return; e.dataset.key = key; e.textContent = key ? say(key) : ''; }
function check() {
  const bad = { cakes: !picked.size && 'needCake', day: !value('day') && 'needDay', get: !value('get') && 'needGet', address: value('get') === 'taxi' && !value('address') && 'needAddress' };
  for (const [k, v] of Object.entries(bad)) complain(k, v || '');
  const first = Object.keys(bad).find((k) => bad[k]); if (!first) return true;
  const el = { cakes: $('#rows .step:last-child'), day: $('#days input'), get: form.elements.get[0], address: form.elements.address }[first]; el.focus({ preventScroll: true }); slip.querySelector(`[data-part=${first}]`).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return false;
}
const how = () => TELEGRAM ? 'send' : navigator.share && matchMedia('(pointer: coarse)').matches ? 'share' : 'copy';
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { const t = make('textarea', { value: text }); slip.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; }
}
let result = '';
async function hand() {
  const text = message(), way = how(); let next = 'doneSend';
  if (way === 'send') open(`https://t.me/${TELEGRAM}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  else if (way === 'share') { try { await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; next = await copy(text) ? 'doneCopy' : 'doneFail'; } }
  else next = await copy(text) ? 'doneCopy' : 'doneFail';
  result = next; slip.classList.add('done'); $('#message').textContent = text; draw(); slip.querySelector('.after h2').focus();
}
const back = () => { slip.classList.remove('done'); result = ''; draw(); };
export function openSlip() { if (slip.open) return; back(); days(); draw(); slip.showModal(); slip.querySelector('.sheet').scrollTop = 0; document.documentElement.classList.add('ordering'); }
slip.addEventListener('close', () => document.documentElement.classList.remove('ordering'));
slip.addEventListener('click', (e) => { if (e.target === slip || e.target.closest('[data-shut]')) slip.close(); if (e.target.closest('[data-edit]')) { back(); slip.querySelector('.before h2').focus(); } if (e.target.closest('[data-again]')) hand(); });
form.addEventListener('submit', (e) => { e.preventDefault(); if (check()) hand(); });
form.addEventListener('input', (e) => { const k = e.target.name; if (k === 'day' || k === 'get' || k === 'address') complain(k, ''); if (k === 'get') complain('address', ''); if (k === 'get' || k === 'day') $('#address').hidden = value('get') !== 'taxi', $('#chosen').textContent = value('day') ? when(value('day'), LONG) : ''; });

function draw() {
  document.documentElement.lang = lang;
  $$('[data-say]').forEach((e) => { e.textContent = say(e.dataset.say); });
  $$('[data-word]').forEach((e) => { const w = cake(e.dataset.of)[e.dataset.word][lang]; if (e.dataset.word !== 'inside') e.textContent = w; else e.replaceChildren(make('span', { textContent: say('inside') }), ` ${w.join(', ')}`); });
  $$('[data-cake]').forEach((b) => { b.textContent = cake(b.dataset.cake).name[lang]; b.setAttribute('aria-pressed', picked.has(b.dataset.cake)); });
  $$('[data-count]').forEach((box) => { const id = box.dataset.count, n = picked.get(id) ?? 0, add = box.querySelector('.send'), [less, more] = box.querySelectorAll('.step'); box.setAttribute('aria-label', cake(id).name[lang]); box.classList.toggle('none', !n); box.querySelector('output').textContent = n; less.disabled = !n; more.disabled = n >= MOST; less.setAttribute('aria-label', say('less')); more.setAttribute('aria-label', say('more')); if (add) add.textContent = say('add'); });
  $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  const total = [...picked.values()].reduce((a, b) => a + b, 0); $('#order').textContent = total ? `${say('slip')} ${total}` : say('order');
  if ($('#days').childElementCount) days(); $('#chosen').textContent = value('day') ? when(value('day'), LONG) : '';
  $('#address').hidden = value('get') !== 'taxi'; $$('[data-error]').forEach((e) => { e.textContent = e.dataset.key ? say(e.dataset.key) : ''; });
  $$('[data-send]').forEach((b) => { b.textContent = say(how()); }); if (result) { $('#result').textContent = say(result); $('#message').textContent = message(); }
}
draw();
