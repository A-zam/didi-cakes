// The music player on the kitchen wall. The songs are the artists' own videos, played by YouTube's player: nothing is copied here,
// and nothing is asked of YouTube before someone picks a song. Its rules: the video stays in sight while it plays, 200 by 200 at least.
export const SONGS = [
  ['cswfR85D7jM', 'Love Me Not', 'Ravyn Lenae'], ['gset79KMmt0', 'Snowman', 'Sia'], ['CwGbMYLjIpQ', 'My Love Mine All Mine', 'Mitski'], ['GxldQ9eX2wo', 'Until I Found You', 'Stephen Sanchez'], ['PEM0Vs8jf1w', 'golden hour', 'JVKE'],
  ['d5gf9dXbPi0', 'Birds of a Feather', 'Billie Eilish'], ['GDND88fqt1o', 'Those Eyes', 'New West'], ['W8a4sUabCUo', 'Dandelions', 'Ruth B.'], ['RBtlPT23PTM', 'Space Song', 'Beach House'], ['sElE_BfQ67s', 'Apocalypse', 'Cigarettes After Sex'],
];
const $ = (s) => document.querySelector(s), ICON = { play: 'M5 3v14l11-7z', pause: 'M5 3h3.4v14H5zM11.6 3H15v14h-3.4z', next: 'M3 3.5v13l9-6.5zM13.4 3.5h2.8v13h-2.8z', list: 'M3 4.2h14v1.9H3zM3 9h14v1.9H3zM3 13.9h14v1.9H3z', off: 'M4.2 5.6 5.6 4.2 10 8.6l4.4-4.4 1.4 1.4L11.4 10l4.4 4.4-1.4 1.4L10 11.4l-4.4 4.4-1.4-1.4L8.6 10z' };

export function makeMusic({ say, onSound }) {
  const box = $('#music'), list = $('#songs'), told = $('#musicsay'), bar = { play: $('#muplay'), next: $('#munext'), list: $('#mulist'), off: $('#muoff') };
  let api = null, player = null, ready = false, cur = -1, playing = false, open = false, failed = 0, message = '', wait = 0;
  const icon = (b, k, name) => { if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${ICON[k]}"/></svg>`; } b.setAttribute('aria-label', say(name)); b.title = say(name); };
  const rows = SONGS.map(([, title, by], i) => { const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('span'), s = document.createElement('small'); b.type = 'button'; t.textContent = title; s.textContent = by; b.append(t, s); b.addEventListener('click', () => { failed = 0; if (i === cur && ready && !message) toggle(); else play(i); }); li.append(b); list.append(li); return b; });
  function draw() {
    const on = cur >= 0; box.hidden = !open && !on; box.classList.toggle('open', open); box.classList.toggle('on', on); icon(bar.play, playing ? 'pause' : 'play', playing ? 'muPause' : 'muPlay'); icon(bar.next, 'next', 'muNext'); icon(bar.list, 'list', 'muList'); icon(bar.off, 'off', open ? 'muHide' : 'muStop'); bar.play.disabled = !ready;
    bar.list.setAttribute('aria-expanded', open); rows.forEach((b, i) => { if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); told.textContent = message ? say(message) : ''; document.documentElement.classList.toggle('tuning', !box.hidden); document.documentElement.classList.toggle('songs', open);
  }
  const load = () => api ??= new Promise((yes, no) => { if (window.YT?.Player) { yes(window.YT); return; } window.onYouTubeIframeAPIReady = () => yes(window.YT); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = no; document.head.append(s); setTimeout(no, 12000); }).catch((e) => { api = null; throw e; });
  function sound(x) { if (playing === x) return; playing = x; onSound(x); draw(); }
  const lost = () => { message = 'muFail'; cur = -1; clear(); sound(false); draw(); }, clear = () => { clearTimeout(wait); try { player?.destroy(); } catch { /* it was never there */ } player = null; ready = false; };
  async function play(i) {
    cur = i; message = 'muWait'; draw(); let YT; try { YT = await load(); } catch { lost(); return; } if (cur !== i) return; if (ready) { player.loadVideoById(SONGS[i][0]); return; } if (player) return;
    const d = document.createElement('div'); $('#video').replaceChildren(d); clearTimeout(wait); wait = setTimeout(() => { if (!ready) lost(); }, 15000);
    player = new YT.Player(d, { width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com', videoId: SONGS[i][0], playerVars: { autoplay: 1, playsinline: 1, rel: 0 }, events: {
      onReady: () => { if (!player) return; ready = true; clearTimeout(wait); message = ''; player.setVolume(45); if (cur !== i) player.loadVideoById(SONGS[cur][0]); draw(); },
      onStateChange: ({ data }) => { if (cur < 0) return; if (data === 1) { failed = 0; message = ''; sound(true); draw(); } else if (data === 2) sound(false); else if (data === 0) next(); },
      onError: () => { if (++failed < SONGS.length) next(); else lost(); } } });
  }
  const next = () => play((cur + 1) % SONGS.length), toggle = () => { if (!ready) return; if (playing) player.pauseVideo(); else player.playVideo(); };
  function show(x) { open = x; if (!x && message === 'muFail') message = ''; draw(); if (x) (rows[Math.max(0, cur)]).focus({ preventScroll: true }); else if (box.contains(document.activeElement)) document.activeElement.blur(); }
  function stop() { cur = -1; open = false; message = ''; clear(); $('#video').replaceChildren(); sound(false); draw(); }
  bar.play.addEventListener('click', toggle); bar.next.addEventListener('click', () => { failed = 0; next(); }); bar.list.addEventListener('click', () => show(!open)); bar.off.addEventListener('click', () => { if (open) show(false); else stop(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); show(false); } });
  addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a?.tagName === 'IFRAME' && box.contains(a) && box.matches(':hover')) { a.blur(); window.focus(); } }, 250));   // a click on the video must not take the walking keys away
  draw(); return { show, stop, toggle, next, play, words: draw, get open() { return open; }, get playing() { return playing; }, get song() { return cur; } };
}
