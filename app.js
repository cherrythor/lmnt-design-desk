{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The page runs on GitHub Pages. The "LMNT Design Desk" Chrome extension injects a small bridge
// (extension/bridge.js) that marks <html data-desk-ext> and relays embed-check requests.
const hasExt = () => document.documentElement.dataset.deskExt === '1';
const EXT = false; // storage lives in this browser's localStorage
let reqId = 0; const pending = {};
window.addEventListener('message', e => { if (e.source !== window || !e.data || e.data.desk !== 'reply') return; const f = pending[e.data.id]; if (f) { delete pending[e.data.id]; f(e.data.result); } });
function ext(type, url) { return new Promise(res => { if (!hasExt()) return res(null); const id = ++reqId; pending[id] = res; window.postMessage({ desk: 'req', id, type, url }, location.origin); setTimeout(() => { if (pending[id]) { delete pending[id]; res(null); } }, 15000); }); }
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmt = d => { if (!d) return ''; const [y,m,dd] = d.split('-'); return dd ? `${+dd} ${MON[m-1]} ${y}` : m ? `${MON[m-1]} ${y}` : y; };
// Recency key: the newest date the studio page or the press shows (full, month or year), else the day the
// project first appeared on a studio's work page as seen by this dashboard (firstSeen) — except the projects loaded
// in the first bulk import (firstSeen = baseline), whose first-seen day says nothing about age. Ties keep file order,
// which follows each studio's own work-page order.
const eff = p => { const ds = [p.date.published, ...(p.date.press || []).map(x => x && x.date)].filter(d => /^\d{4}(-\d{2}){0,2}$/.test(d || '')).sort(); return ds.length ? ds[ds.length - 1] : (p.firstSeen && p.firstSeen > ((P && P.baseline) || '') ? p.firstSeen : ''); };
const daysBetween = (a, b) => (new Date(b) - new Date(a)) / 864e5;

let P = null, N = null, S = {}, byStudio = {};
const store = {
  async get() { if (EXT) return await chrome.storage.local.get(['read','readNews','alerts','firstSeen']); try { return JSON.parse(localStorage.desk || '{}'); } catch { return {}; } },
  async set(o) { Object.assign(S, o); if (EXT) return chrome.storage.local.set(o); try { localStorage.desk = JSON.stringify(S); } catch {} }
};

function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }
function tick() { $('#clock').innerHTML = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()) + '<br>Seoul, ' + new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()); }

function isNew(p) {
  if ((S.alerts || {})[p.studio] === false) return false;
  if ((S.read || {})[p.id]) return false;
  const f = (S.firstSeen || {})[p.id];
  return !!f && f !== 'baseline' && daysBetween(f, new Date().toISOString().slice(0,10)) <= 14;
}
// "New" on thumbnails: the newest full date (studio publish or press report) is within the last 30 days.
// Year- or month-only dates can't be checked, so they never count.
function isRecent(p) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  const ds = [p.date.published, ...(p.date.press || []).map(x => x && x.date)].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d || ''));
  return ds.some(d => d <= today && daysBetween(d, today) <= 30);
}
function dateLine(p) {
  const out = [];
  if (p.date.published) out.push(`Published ${fmt(p.date.published)}`);
  p.date.press.forEach(x => out.push(`Reported ${x.date ? fmt(x.date) : '(date not shown)'} · ${x.outlet}`));
  if (!out.length) out.push('Date not confirmed');
  return out.join(' — ');
}
function sorted() {
  return [...P.projects].sort((a, b) => { const A = eff(a), B = eff(b); if (A && B) return B.localeCompare(A); if (A) return -1; if (B) return 1; return 0; });
}

/* ---------- left column: news cards ---------- */
function alertCount() {
  const unread = N.items.filter(n => !(S.readNews || {})[n.id]).length;
  return unread + P.projects.filter(isNew).length;
}
let moreNews = false;
// News comes out as issues (Mon & Thu). news.json holds the latest issue and, under "previous", the one before.
// The toggle always starts on Latest; it is not remembered between visits.
let issue = 'latest';
const ISS = () => (issue === 'previous' && N.previous) ? N.previous : N;
const issueOf = id => N.items.some(x => x.id === id) ? 'latest' : (N.previous && N.previous.items.some(x => x.id === id)) ? 'previous' : null;
const findNews = id => N.items.find(x => x.id === id) || (N.previous ? N.previous.items.find(x => x.id === id) : null);
const issueDate = d => { if (!d) return ''; const t = new Date(d + 'T00:00:00'); return `${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][t.getDay()]} ${t.getDate()} ${MON[t.getMonth()]}`; };
const issueTog = () => N.previous ? `<span class="langtog issuetog" role="group" aria-label="News issue"><button type="button" data-issue="latest" class="${issue === 'latest' ? 'is-on' : ''}">Latest</button><button type="button" data-issue="previous" class="${issue === 'previous' ? 'is-on' : ''}">Previous</button></span>` : '';
let newsCat = 'all';
const catColor = id => ((N.categories || []).find(c => c.id === id) || {}).color || '';
const catPill = id => id ? `<button type="button" class="catpill" data-ncat="${esc(id)}" style="background:${esc(catColor(id))}">${esc(catName(id))}</button>` : '';
const catName = id => ((N.categories || []).find(c => c.id === id) || {}).name || '';
function renderNav(activeId) {
  const cur = ISS(), all = cur.items;
  if (newsCat !== 'all' && !all.some(it => it.category === newsCat)) newsCat = 'all';
  const items = newsCat === 'all' ? all : all.filter(it => it.category === newsCat);
  const n = alertCount();
  let h = `<div class="card card--info"><div class="info__text"><div>Settings</div><div class="mute">Sources checked ${fmt(N.checked)}</div></div>
    <button class="pill pill--white" id="alertsBtn" type="button">Alerts <span class="mute">${n}</span></button></div>`;
  h += `<div class="card card--issue"><div>Design news <span class="mute">· ${esc(issueDate(cur.issue || (cur.brief || {}).date || cur.checked))}</span></div>${issueTog()}</div>`;
  // Three picks from today's news, shown as small square thumbnails.
  const picks = ((cur.brief || {}).picks || []).map(id => all.find(x => x.id === id)).filter(Boolean).slice(0, 3);
  if (picks.length) h += `<div class="card card--picks"><div class="picks__head">Recommended</div>${picks.map(it => `<a class="pick${(S.readNews || {})[it.id] ? ' is-read' : ''}" href="#n/${it.id}" title="${esc(it.headline || it.title.en)}"><img src="${esc(it.thumb)}" alt="" loading="lazy"><span>${esc(it.headline || it.title.en)}</span></a>`).join('')}</div>`;
  const cats = (N.categories || []).filter(c => all.some(it => it.category === c.id));
  if (cats.length) h += `<div class="newscats">${[{ id: 'all', name: 'All' }, ...cats].map(c => `<button type="button" class="chip${newsCat === c.id ? ' is-on' : ''}" data-ncat="${c.id}"${c.color && newsCat !== c.id ? ` style="background:${esc(c.color)}"` : ''}>${esc(c.name)}${c.id === 'all' ? '' : ` <span>${all.filter(it => it.category === c.id).length}</span>`}</button>`).join('')}</div>`;
  items.forEach((it, i) => {
    const read = (S.readNews || {})[it.id];
    h += `<a class="card${read ? ' is-read' : ''}${it.id === activeId ? ' is-active' : ''}${i >= 4 && !moreNews ? ' m-hide' : ''}" href="#n/${it.id}">
      <div class="card__img"><img src="${esc(it.thumb)}" alt="" loading="lazy"></div>
      <div class="card__body"><div class="card__meta">${it.category ? `<b class="cattag" style="background:${esc(catColor(it.category))}">${esc(catName(it.category))}</b> ` : ''}${esc(it.sources.map(s => s.outlet).join(' · '))} · ${fmt(it.date)}</div><div class="card__title" lang="${esc(it.headlineLang || 'en')}">${esc(it.headline || it.title.en)}</div><span class="ko why">${esc(it.why || it.title.ko)}</span>${(it.lens || []).length ? `<span class="lens">${it.lens.map(esc).join(' · ')}</span>` : ''}</div>
      ${read ? '' : '<span class="dot" title="Unread"></span>'}</a>`;
  });
  if (!moreNews && items.length > 4) h += `<button class="card card--more" id="moreNews" type="button">More news · ${items.length - 4}</button>`;
  $('#newsCards').innerHTML = h;
  const np = P.projects.filter(p => isRecent(p) && !(S.read || {})[p.id]).length;
  const sa = $('#showAll'); let bd = sa.querySelector('.pbadge'); if (!bd) { bd = document.createElement('span'); bd.className = 'pbadge'; sa.appendChild(bd); }
  bd.textContent = np; bd.hidden = !np; sa.title = np ? `${np} new project${np > 1 ? 's' : ''}` : '';
  $('#navFoot').textContent = '';
}

/* ---------- home ---------- */
/* Gap-free masonry: real measured heights, shortest column first.
   A "big" card (2 columns) is placed only where two neighbouring columns can be evened out
   by stretching the shorter column's last image, so no holes are left. Bottoms are evened at the end. */
function masonry(box, list, cols, opt = {}) {
  const gap = 8, W = box.clientWidth, cw = (W - gap * (cols - 1)) / cols;
  const H = new Array(cols).fill(0), last = new Array(cols).fill(null);
  box.innerHTML = '';
  const stretch = (el, d) => { const im = el.querySelector('.m-img'); const h = im.getBoundingClientRect().height; im.style.aspectRatio = 'auto'; im.style.height = (h + d) + 'px'; };
  let prevBig = false;
  for (const it of list) {
    const el = document.createElement('a'); el.className = 'm-item' + (it.cls ? ' ' + it.cls : ''); el.href = it.href; el.innerHTML = it.html;
    let span = 1, c = H.indexOf(Math.min(...H));
    if (opt.spans && it.big && cols >= 3 && !prevBig) {
      let best = null;
      for (let k = 0; k < cols - 1; k++) {
        const d = Math.abs(H[k] - H[k + 1]); const lo = H[k] < H[k + 1] ? k : k + 1;
        if (d > 140 || (d > 0 && !last[lo])) continue;
        const top = Math.max(H[k], H[k + 1]);
        if (!best || top < best.top) best = { k, top, d, lo };
      }
      if (best && best.top - Math.min(...H) <= 220) {
        if (best.d > 0) { stretch(last[best.lo], best.d); H[best.lo] += best.d; }
        span = 2; c = best.k;
      }
    }
    const w = cw * span + gap * (span - 1), top = span === 1 ? H[c] : Math.max(H[c], H[c + 1]);
    el.style.cssText = `left:${c * (cw + gap)}px;top:${top}px;width:${w}px`;
    box.appendChild(el);
    const h = el.offsetHeight;
    for (let k = c; k < c + span; k++) { H[k] = top + h + gap; last[k] = span === 1 ? el : null; }
    prevBig = span === 2;
  }
  const max = Math.max(...H);
  if (opt.flush) H.forEach((v, k) => { const d = max - v; const el = last[k]; if (el && d > 0) { const ih = el.querySelector('.m-img').getBoundingClientRect().height; if (d < ih * 0.45) { stretch(el, d); H[k] = max; } } });
  box.style.height = Math.max(0, Math.max(...H) - gap) + 'px';
}
const RATIOS = ['4/3', '3/4', '1/1', '4/5', '3/2', '5/4', '2/3'];
function card(p, i, opts = {}) {
  const st = byStudio[p.studio];
  const ratio = opts.big ? (i % 2 ? '16/10' : '3/2') : RATIOS[i % RATIOS.length];
  return {
    href: '#p/' + p.id, big: !!opts.big, cls: (S.read || {})[p.id] ? 'is-read' : '',
    html: `<div class="m-img" style="aspect-ratio:${ratio}">${badge(st, p)}<img src="${esc(p.images[0])}" alt="" loading="lazy">${vid(p)}</div>
      <div class="m-cap"><span class="m-title">${esc(p.title)}</span>
      ${p.headline ? `<span class="m-desc" lang="${esc(p.headlineLang || 'en')}">${esc(p.headline)}</span>` : `<span class="m-desc">${esc(p.sum.ko)}</span>`}</div>`
  };
}
const homeCols = () => innerWidth <= 768 ? 1 : innerWidth <= 1100 ? 2 : 3;
function layoutHome() {
  const box = $('#homeGrid'); if (!box) return;
  masonry(box, sorted().slice(1).map((p, i) => card(p, i)), homeCols(), { flush: true });
}
function renderHome() {
  const list = sorted(), hero = list[0];
  const st = byStudio[hero.studio];
  $('#content').innerHTML = `
  <a class="pcard hero" href="#p/${hero.id}"><div class="hero__img">${badge(st, hero)}<img src="${esc(hero.images[0])}" alt="">${vid(hero)}</div>
    <div class="hero__cap"><div><p class="label">Latest project</p><h2>${esc(hero.title)}</h2><p class="hero__head" lang="${esc(hero.headline ? hero.headlineLang : 'ko')}">${esc(hero.headline || hero.sum.ko)}</p><span class="mute">${esc(dateLine(hero))}</span></div></div></a>
  <p class="sect">Earlier work from followed studios <span class="mute">· ${list.length - 1}</span></p>
  <div class="masonry" id="homeGrid"></div>`;
  layoutHome();
}

/* ---------- shared bits for detail pages ---------- */
// Summaries (written for this dashboard): Korean leads, English follows smaller.
const bi = (t) => `<p class="k-main">${esc(t.ko)}</p><p class="e-sub" lang="en">${esc(t.en)}</p>`;
const langTog = () => `<span class="langtog" role="group" aria-label="Text language"><button type="button" data-lang="ko" class="${S.en ? '' : 'is-on'}">KO</button><button type="button" data-lang="en" class="${S.en ? 'is-on' : ''}">KO+EN</button></span>`;
const applyLang = () => document.body.classList.toggle('en-off', !S.en);
const h1cls = t => (t || '').length > 70 ? ' class="h1--long"' : '';
const biLi = (t) => `<li><span class="k-main">${esc(t.ko)}</span><span class="e-sub" lang="en">${esc(t.en)}</span></li>`;
const LANG = { en: ['English', '영어 원문'], ko: ['한국어', '한국어 원문'] };
const badge = (st, p) => `<span class="badges"><span class="badge" style="background:${esc(st.color || '#eee')}">${esc(st.short || st.name)}</span>${p && isRecent(p) ? '<span class="badge badge--new">New</span>' : ''}</span>`;
async function frameable(url, fallback) {
  const r = await ext('frameable', url);
  if (r) return r;
  return { ok: !!fallback, why: fallback ? 'checked 2026-12-01' : 'blocks embedding (checked 2026-12-01)' };
}
// The original page itself, live, in its own language. Nothing from it is copied into this site.
// A shield sits over the page until it is clicked, so scrolling the dashboard never gets caught inside it.
function mountFrame(w) {
  if (w.querySelector('iframe')) return;
  w.innerHTML = `<iframe class="frame" src="${esc(w.dataset.src)}" referrerpolicy="no-referrer" allow="translator" lang="${esc(w.dataset.lang)}"></iframe><button class="frameshield" type="button"><span>Click to scroll the original</span></button><button class="framedone" type="button">Done</button>`;
  w.addEventListener('mouseleave', () => w.classList.remove('is-live'));
}

/* ---------- video thumbnails ----------
   Only projects whose own page leads with a video carry p.video. The cover image stays underneath;
   the video loads only while the thumbnail is on screen, plays muted on loop, and pauses off screen. */
const vid = p => p.video ? `<div class="vid" data-kind="${esc(p.video.type)}" data-src="${esc(p.video.type === 'vimeo' ? p.video.id : p.video.src)}" data-ratio="${esc(p.video.ratio || '')}"></div>` : '';
const noMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
function fitFrame(box) {
  const f = box.querySelector('iframe'); if (!f) return;
  const r = +box.dataset.ratio || 16 / 9, W = box.clientWidth, H = box.clientHeight;
  const w = Math.max(W, H * r), h = Math.max(H, W / r);
  f.style.width = w + 'px'; f.style.height = h + 'px';
}
function startVid(box) {
  if (box.dataset.on === '1') {
    const v = box.querySelector('video'); if (v) v.play().catch(() => {});
    const f = box.querySelector('iframe'); if (f) f.contentWindow.postMessage('{"method":"play"}', '*');
    return;
  }
  box.dataset.on = '1';
  if (box.dataset.kind === 'mp4') {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto' });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.addEventListener('playing', () => box.classList.add('is-ready'), { once: true });
    v.src = box.dataset.src; box.appendChild(v); v.play().catch(() => {});
  } else {
    const f = document.createElement('iframe');
    f.src = `https://player.vimeo.com/video/${encodeURIComponent(box.dataset.src)}?background=1&autoplay=1&muted=1&loop=1&dnt=1`;
    f.allow = 'autoplay; fullscreen; picture-in-picture'; f.tabIndex = -1; f.title = '';
    // Reveal only once Vimeo reports real playback; an unavailable or blocked video never covers the cover image.
    f.addEventListener('load', () => { try { ['play', 'playProgress', 'timeupdate'].forEach(ev => f.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: ev }), 'https://player.vimeo.com')); } catch (e) {} });
    box.appendChild(f); fitFrame(box);
  }
}
function stopVid(box) {
  if (box.dataset.on !== '1') return;
  const v = box.querySelector('video'); if (v) v.pause();
  const f = box.querySelector('iframe'); if (f && f.contentWindow) f.contentWindow.postMessage('{"method":"pause"}', '*');
}
window.addEventListener('message', e => {
  if (e.origin !== 'https://player.vimeo.com') return;
  let d = e.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (x) { return; } }
  if (!d || !d.event) return;
  const f = [...document.querySelectorAll('.vid iframe')].find(x => x.contentWindow === e.source); if (!f) return;
  if (d.event === 'ready') ['play', 'playProgress', 'timeupdate'].forEach(ev => f.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: ev }), 'https://player.vimeo.com'));
  else if (d.event === 'play' || d.event === 'playProgress' || d.event === 'timeupdate') f.parentElement.classList.add('is-ready');
  else if (d.event === 'error') f.parentElement.classList.remove('is-ready');
});
const vidIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? startVid(e.target) : stopVid(e.target)), { threshold: 0.35 }) : null;
function watchVids(root = document) { if (noMotion || !vidIO) return; root.querySelectorAll('.vid:not([data-w])').forEach(b => { b.dataset.w = '1'; vidIO.observe(b); }); }
new MutationObserver(() => watchVids()).observe(document.body, { childList: true, subtree: true });
window.addEventListener('resize', () => document.querySelectorAll('.vid[data-on="1"]').forEach(fitFrame));

/* ---------- original sources (shared by project and news pages) ----------
   One row per source: "+" opens the original right underneath (only when the site allows embedding),
   "Open site" always opens it in a new tab. */
const sourcesCard = list => `<div class="pcard"><div class="text" style="padding-bottom:8px"><h3>Original sources</h3></div>
  ${list.map((s, i) => `<div class="srcitem orig" data-i="${i}"><div class="src"><div>${esc(s.outlet)}${s.note ? ` <span class="mute">· ${esc(s.note)}</span>` : ''}${s.date ? ' · ' + fmt(s.date) : ''} <span class="mute">· ${LANG[s.lang || 'en'][0]}</span>${s.dek ? `<span class="src__dek" lang="${esc(s.lang || 'en')}">“${esc(s.dek)}”</span>` : ''}</div>
    <div class="row" style="display:flex;gap:8px;flex-shrink:0"><a class="btn btn--dark" href="${esc(s.url)}" target="_blank" rel="noopener">Open site</a></div></div>
    <div class="framewrap" data-src="${esc(s.url)}" data-lang="${esc(s.lang || 'en')}"></div></div>`).join('')}</div>`;
async function wireSources(list) {
  for (const [i, s] of list.entries()) {
    const r = await frameable(s.url, s.embed);
    const item = document.querySelector(`.srcitem[data-i="${i}"]`);
    if (!item || !item.isConnected) return;
    if (r && r.ok && !s.subscriber) {
      const b = document.createElement('button'); b.className = 'btn btn--icon'; b.dataset.toggleOrig = ''; b.textContent = '+';
      b.setAttribute('aria-label', 'Show or hide the original here');
      item.querySelector('.row').prepend(b);
      // Translate the embedded original in place (needs the extension and Chrome's on-device translator).
      if (hasExt() && 'Translator' in self && (s.lang || 'en') !== 'ko') {
        const t = document.createElement('button'); t.className = 'btn btn--tr'; t.dataset.trbtn = s.lang || 'en'; t.textContent = 'Translate';
        b.after(t);
      }
    }
  }
}
// ---- in-frame translation ----
const trSend = (wrap, on) => { const f = wrap.querySelector('iframe'); if (f && f.contentWindow) f.contentWindow.postMessage({ desk: 'tr', on, from: wrap.dataset.lang || 'en', to: 'ko' }, '*'); };
async function trToggle(btn) {
  const item = btn.closest('.srcitem'), wrap = item.querySelector('.framewrap');
  if (wrap.dataset.trs === 'on') { wrap.dataset.trs = 'off'; trSend(wrap, false); btn.textContent = 'Translate'; btn.classList.remove('is-on'); return; }
  try {
    const opt = { sourceLanguage: btn.dataset.trbtn, targetLanguage: 'ko' };
    const a = await Translator.availability(opt);
    if (a === 'unavailable') { toast('This language can’t be translated on this computer · 이 언어는 번역할 수 없어요'); return; }
    if (a !== 'available') { btn.textContent = 'Downloading…'; await Translator.create(opt); }
  } catch (e) { toast('Translation unavailable · 번역을 쓸 수 없어요'); btn.textContent = 'Translate'; return; }
  if (!item.classList.contains('is-open')) { item.classList.add('is-open'); const tg = item.querySelector('[data-toggle-orig]'); if (tg) tg.textContent = '−'; mountFrame(wrap); }
  wrap.dataset.trs = 'on'; btn.textContent = 'Translating…'; btn.classList.add('is-on');
  // Send once: now if the page inside is already listening, otherwise when it says "ready".
  const f = wrap.querySelector('iframe'); if (f && f.dataset.ready === '1') trSend(wrap, true);
}
window.addEventListener('message', e => {
  if (!e.data || e.data.desk !== 'tr-status') return;
  const f = [...document.querySelectorAll('.framewrap iframe')].find(x => x.contentWindow === e.source); if (!f) return;
  const wrap = f.closest('.framewrap'), btn = wrap.closest('.srcitem').querySelector('[data-trbtn]'); if (!btn) return;
  const st = e.data.state;
  if (st === 'ready') { f.dataset.ready = '1'; if (wrap.dataset.trs === 'on') trSend(wrap, true); }
  if (st === 'working') btn.textContent = 'Translating…';
  if (st === 'done') btn.textContent = 'Show original';
  if (st === 'unsupported' || st === 'error') { wrap.dataset.trs = 'off'; btn.textContent = 'Translate'; btn.classList.remove('is-on'); toast('This page couldn’t be translated here — use Open site and Chrome’s translate · 여기서는 번역이 안 돼요. Open site에서 크롬 번역을 써 주세요'); }
});

/* ---------- project detail ---------- */
async function markRead(id) { S.read = { ...(S.read || {}), [id]: Date.now() }; await store.set({ read: S.read }); }
async function renderProject(id) {
  const p = P.projects.find(x => x.id === id); if (!p) return renderHome();
  const st = byStudio[p.studio];
  const srcs = [{ outlet: p.source === 'press' ? ((p.date.press[p.date.press.length - 1] || {}).outlet || 'Source') : st.name, note: p.source === 'press' ? '' : 'Studio page', url: p.url, lang: p.lang, embed: p.embed },
    ...p.date.press.filter(x => x.url && x.url !== p.url).map(x => ({ outlet: x.outlet, date: x.date, url: x.url, lang: x.lang || (/design\.co\.kr|brandb|samseoul|plus-ex/.test(x.url) ? 'ko' : 'en'), embed: false }))];
  $('#content').innerHTML = `<div class="stack">
    <div class="pcard"><div class="hero__img">${badge(st, p)}<img src="${esc(p.images[0])}" alt="">${vid(p)}</div></div>
    <div class="pcard"><div class="text"><div class="labelrow"><p class="label">Summary</p>${langTog()}</div>
      <h1${h1cls(p.title)}>${esc(p.title)}</h1>${p.titleKo ? `<span class="ko ko--title">${esc(p.titleKo)}</span>` : '<span class="spacer"></span>'}
      <div class="lead-wrap">${bi(p.sum)}</div></div>
      <div class="meta"><div><span>Brand</span>${esc(p.brand)}</div><div><span>Studio</span>${esc(st.name)}</div>
      <div><span>Published</span>${p.date.published ? fmt(p.date.published) : 'Not confirmed'}<span class="ko">${esc(p.date.basis)}</span></div>
      <div><span>Reported</span>${p.date.press.length ? p.date.press.map(x => `${esc(x.outlet)} ${x.date ? fmt(x.date) : ''}`).join('<br>') : '—'}</div></div></div>
    <div class="two">
      <div class="pcard text"><h3>Background</h3>${bi(p.context)}</div>
      <div class="pcard text"><h3>Design decisions</h3><ul>${p.decisions.map(biLi).join('')}</ul></div>
    </div>
    <div class="figs">${p.images.slice(1).map((s, i) => `<div class="pcard${i % 3 === 2 ? ' wide' : ''}"><img src="${esc(s)}" alt="" loading="lazy"></div>`).join('')}</div>
    ${sourcesCard(srcs)}
  </div>`;
  markRead(p.id);
  wireSources(srcs);
}

/* ---------- news detail ---------- */
async function renderNews(id) {
  const n = findNews(id); if (!n) return renderHome();
  issue = issueOf(id) || 'latest';
  S.readNews = { ...(S.readNews || {}), [n.id]: Date.now() }; store.set({ readNews: S.readNews });
  renderNav(n.id);
  const rel = n.project ? P.projects.find(p => p.id === n.project) : null;
  $('#content').innerHTML = `<div class="stack">
    <div class="pcard"><div class="hero__img"><img src="${esc(n.images[0])}" alt=""></div></div>
    <div class="pcard"><div class="text">
      <div class="labelrow"><p class="label">${esc(n.sources.map(s => s.outlet).join(' · '))} · ${fmt(n.date)}</p><span class="labelrow__r">${catPill(n.category)}${langTog()}</span></div>
      <h1 lang="${esc(n.headlineLang || 'en')}"${h1cls(n.headline || n.title.en)}>${esc(n.headline || n.title.en)}</h1>${n.why ? `<div class="why-line"><span class="mute">Why it matters</span><p>${esc(n.why)}</p></div>` : `<span class="ko ko--title">${esc(n.title.ko)}</span>`}
      <h3 class="h3--gap">What happened</h3>${bi(n.happened)}
    </div></div>
    <div class="two">
      <div class="pcard text"><h3>What changed</h3><ul>${n.changed.map(biLi).join('')}</ul></div>
      <div class="pcard text notice"><h3>Worth noticing</h3>${bi(n.notice)}
      ${n.debate ? `<h3 style="margin-top:28px">How the coverage differs</h3>${bi(n.debate)}` : ''}
      ${rel ? `<p style="margin-top:20px"><a class="btn" href="#p/${rel.id}">Studio project: ${esc(rel.title)} · ${esc(byStudio[rel.studio].name)}</a></p>` : ''}</div>
    </div>
    <div class="figs">${n.images.slice(1).map(s => `<div class="pcard"><img src="${esc(s)}" alt="" loading="lazy"></div>`).join('')}</div>
    ${sourcesCard(n.sources.map(x => ({ ...x, dek: n.outletSummary && n.outletSummary.outlet === x.outlet ? n.outletSummary.text : '' })))}
  </div>`;
  window.scrollTo(0, 0);
  wireSources(n.sources);
}

/* ---------- all projects (masonry) ---------- */
let filter = 'all';
function renderAll() {
  const q = ($('#q').value || '').trim().toLowerCase();
  $('#filters').innerHTML = [['all','All'],['global','Global'],['asia','Korea & Asia'],['new','New']].map(([k, l]) => `<button class="chip${filter === k ? ' on' : ''}" data-f="${k}">${l}</button>`).join('');
  let list = sorted().filter(p => {
    const st = byStudio[p.studio];
    if (filter === 'global' && st.region !== 'global') return false;
    if (filter === 'asia' && st.region !== 'asia') return false;
    if (filter === 'new' && !isRecent(p)) return false;
    return !q || (p.title + ' ' + p.brand + ' ' + st.name + ' ' + (p.titleKo || '') + ' ' + p.sum.en + ' ' + p.sum.ko).toLowerCase().includes(q);
  });
  const box = $('#masonry');
  const cols = innerWidth <= 768 ? 2 : box.clientWidth >= 1200 ? 4 : 3;
  let gi = 0;
  const cards = list.map((p, i) => { const g = byStudio[p.studio].region === 'global'; const c = card(p, i, { desc: true, big: g && gi % 3 === 0 }); if (g) gi++; return c; });
  if (!cards.length) { box.style.height = 'auto'; box.innerHTML = '<p class="mute">Nothing matches.</p>'; return; }
  masonry(box, cards, cols, { spans: true, flush: true });
}

/* ---------- studios sheet ---------- */
function renderStudios() {
  const newP = P.projects.filter(isNew), unread = N.items.filter(n => !(S.readNews || {})[n.id]);
  $('#alertList').innerHTML = (newP.length || unread.length) ? `<p class="sheet__label">New projects · ${newP.length}</p>${newP.map(p => `<a class="srow" href="#p/${p.id}"><span>${esc(p.title)} <span class="mute">· ${esc(byStudio[p.studio].name)}</span></span><span class="new">New</span></a>`).join('') || '<p class="sheet__note">None since your last visit.</p>'}
    <p class="sheet__label">Unread news · ${unread.length}</p>${unread.map(n => `<a class="srow" href="#n/${n.id}"><span>${esc(n.headline || n.title.en)}</span></a>`).join('')}` : '<p class="sheet__note">You are all caught up.</p>';
  const counts = {}; P.projects.forEach(p => counts[p.studio] = (counts[p.studio] || 0) + 1);
  $('#studioList').innerHTML = P.studios.map(s => `<div class="srow"><div><a href="${esc(s.work)}" target="_blank" rel="noopener">${esc(s.name)}</a> <span class="mute">· ${counts[s.id] || 0} in view</span>${s.note ? `<span class="ko">${esc(s.note)}</span>` : ''}</div>
    <button class="switch" role="switch" aria-checked="${(S.alerts || {})[s.id] !== false}" data-studio="${s.id}" aria-label="Alerts for ${esc(s.name)}"></button></div>`).join('');
  $('#sourceNote').innerHTML = `Brand New is a shortcut only — it opens with your own subscriber login and is never summarised here.`;
}

/* ---------- embed check (#check) ---------- */
async function renderCheck() {
  const rows = [];
  N.items.forEach(n => n.sources.forEach(s => rows.push({ n, s })));
  P.projects.forEach(p => rows.push({ n: { title: { en: 'PROJECT ' + p.id } }, s: { outlet: p.studio, url: p.url, embed: false } }));
  $('#content').innerHTML = `<div class="pcard text"><h1>Embed check</h1><span class="ko">원문을 대시보드 안에 띄울 수 있는지 매체별 확인</span><ul id="chk"></ul></div>`;
  for (const { n, s } of rows) {
    const r = await frameable(s.url, s.embed);
    const li = document.createElement('li');
    li.textContent = `${r && r.ok ? 'EMBEDS' : 'BLOCKED'} — ${s.outlet} — ${n.title.en}${r && !r.ok ? ' (' + r.why + ')' : ''}`;
    li.dataset.ok = r && r.ok ? '1' : '0';
    $('#chk') && $('#chk').append(li);
  }
  const done = document.createElement('li'); done.id = 'chkdone'; done.textContent = 'Done.'; $('#chk') && $('#chk').append(done);
}

/* ---------- router & events ---------- */
function route() {
  const h = location.hash.slice(1);
  const all = h === 'all';
  $('#wrapper').hidden = all; $('#allView').hidden = !all;
  if (all) { renderAll(); window.scrollTo(0, 0); return; }
  document.body.classList.toggle('is-detail', h.startsWith('p/') || h.startsWith('n/'));
  // Old links to items that were removed or moved (e.g. a news story that became a studio project) go somewhere sensible.
  const MOVED = { 'n/visa': 'p/base-visa', 'n/nubank-nusans': 'p/koto-nubank' };
  if (MOVED[h]) { location.replace('#' + MOVED[h]); return; }
  if (h.startsWith('p/') && !P.projects.some(p => p.id === h.slice(2))) { location.replace('#home'); return; }
  if (h.startsWith('n/') && !findNews(h.slice(2))) { location.replace('#home'); return; }
  if (h.startsWith('p/')) { renderNav(); renderProject(h.slice(2)); window.scrollTo(0, 0); return; }
  if (h.startsWith('n/')) { renderNews(h.slice(2)); return; }
  if (h === 'check') { renderNav(); renderCheck(); return; }
  renderNav(); renderHome();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-toggle-orig]');
  if (t) { const card = t.closest('.orig'); const open = !card.classList.contains('is-open'); card.classList.toggle('is-open', open); t.textContent = open ? '−' : '+'; if (open) mountFrame(card.querySelector('.framewrap')); return; }
  const sh = e.target.closest('.frameshield'); if (sh) { sh.parentElement.classList.add('is-live'); return; }
  const dn = e.target.closest('.framedone'); if (dn) dn.parentElement.classList.remove('is-live');
});
document.addEventListener('click', async e => {
  const trb = e.target.closest('[data-trbtn]'); if (trb) { trToggle(trb); return; }
  const lb = e.target.closest('.langtog [data-lang]');
  if (lb) { S.en = lb.dataset.lang === 'en'; store.set({ en: S.en }); applyLang(); document.querySelectorAll('.langtog [data-lang]').forEach(x => x.classList.toggle('is-on', x.dataset.lang === lb.dataset.lang)); return; }
  if (e.target.closest('#alertsBtn')) { renderStudios(); $('#sheet').hidden = false; return; }
  const ib = e.target.closest('[data-issue]');
  if (ib) { if (issue !== ib.dataset.issue) { issue = ib.dataset.issue; newsCat = 'all'; moreNews = false; if (/^#n\//.test(location.hash)) location.hash = '#home'; else renderNav(); } return; }
  if (e.target.closest('#moreNews')) { moreNews = true; renderNav(); return; }
  if (e.target.closest('[data-allnew]')) { filter = 'new'; if (location.hash === '#all') renderAll(); else location.hash = '#all'; return; }
  const nc = e.target.closest('[data-ncat]'); if (nc) { newsCat = nc.dataset.ncat; moreNews = false; renderNav((location.hash.match(/^#n\/(.+)/) || [])[1]); return; }
  if (e.target.closest('.sheet .srow[href]')) { $('#sheet').hidden = true; }
  const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; renderAll(); return; }
  const sw = e.target.closest('[data-studio]');
  if (sw) { const on = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', on); S.alerts = { ...(S.alerts || {}), [sw.dataset.studio]: on }; await store.set({ alerts: S.alerts }); return; }
});
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') { const c = e.target.closest('.figs .pcard'); if (c) c.remove(); else e.target.style.visibility = 'hidden'; } }, true);
$('#studiosBtn').onclick = () => { renderStudios(); $('#sheet').hidden = false; };
$('#sheetClose').onclick = () => { $('#sheet').hidden = true; route(); };
$('#sheet').onclick = e => { if (e.target.id === 'sheet') { $('#sheet').hidden = true; route(); } };
$('#q').oninput = () => renderAll();
let rz, lastW = innerWidth; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (innerWidth === lastW) return; lastW = innerWidth; if (location.hash === '#all') renderAll(); else layoutHome(); }, 120); });
window.addEventListener('hashchange', route);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && location.hash === '#all') location.hash = '#home'; });

(async () => {
  [P, N] = await Promise.all([fetch('data/projects.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()), fetch('data/news.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json())]);
  P.studios.forEach(s => byStudio[s.id] = s);
  S = await store.get() || {};
  applyLang();
  const fs = { ...(S.firstSeen || {}) }, first = !S.firstSeen, today = new Date().toISOString().slice(0, 10);
  for (const p of P.projects) if (!fs[p.id]) {
    const d = eff(p);
    fs[p.id] = !first ? today : (d.length === 10 && daysBetween(d, P.checked) <= 14 ? d : 'baseline');
  }
  await store.set({ firstSeen: fs });
  tick(); setInterval(tick, 1000);
  route();
})();
}
