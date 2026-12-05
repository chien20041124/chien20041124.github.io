const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load = async name => {
  const r = await fetch(`data/${name}.json?v=${Date.now()}`);
  if (!r.ok) throw new Error(name);
  return r.json();
};
const fmtDate = d => { const t = new Date(d); return isNaN(t) ? d : t.toLocaleDateString('zh-TW', {year:'numeric',month:'long',day:'numeric'}); };
let diaryKey = null, shown = [];
const AV = ['assets/av-white.jpg', 'assets/av-tan.jpg'];
const emptyMsg = t => `<div class="empty"><img src="${AV[Math.floor(Math.random() * 2)]}" alt="">${t}</div>`;

/* ---------- 下雪動畫 ---------- */
const cv = $('#snow'), ctx = cv.getContext('2d');
let flakes = [], raf = 0, snowOn = false;
function sizeSnow() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = innerWidth * d; cv.height = innerHeight * d;
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
function newFlake(rand) {
  return { x: Math.random() * innerWidth, y: rand ? Math.random() * innerHeight : -16,
    r: 2 + Math.random() * 4, vy: .6 + Math.random() * 1.3, sw: Math.random() * 6.28, sa: .3 + Math.random() * .7, star: Math.random() < .22 };
}
function makeFlakes() { flakes = Array.from({ length: innerWidth < 640 ? 45 : 90 }, () => newFlake(true)); }
function star(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 1.7); ctx.lineTo(x - Math.cos(a) * r * 1.7, y - Math.sin(a) * r * 1.7); }
  ctx.stroke();
}
function tick() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  ctx.lineCap = 'round';
  for (const f of flakes) {
    f.y += f.vy; f.sw += .02; f.x += Math.sin(f.sw) * f.sa;
    if (f.y > innerHeight + 10) Object.assign(f, newFlake(false));
    if (f.x > innerWidth + 10) f.x = -10; else if (f.x < -10) f.x = innerWidth + 10;
    if (f.star) {
      ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(80,125,190,.85)'; star(f.x, f.y, f.r);
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; star(f.x, f.y, f.r);
    } else {
      ctx.lineWidth = 1.5; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(80,125,190,.8)';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.3); ctx.fill(); ctx.stroke();
    }
  }
  raf = requestAnimationFrame(tick);
}
function setSnow(on, save) {
  snowOn = on;
  $('#snowBtn').setAttribute('aria-pressed', on);
  if (save) { try { localStorage.setItem('snow', on ? '1' : '0'); } catch {} }
  cancelAnimationFrame(raf);
  if (on) { sizeSnow(); if (!flakes.length) makeFlakes(); raf = requestAnimationFrame(tick); }
  else ctx.clearRect(0, 0, cv.width, cv.height);
}
$('#snowBtn').onclick = () => setSnow(!snowOn, true);
window.addEventListener('resize', () => { if (snowOn) { sizeSnow(); makeFlakes(); } });
document.addEventListener('visibilitychange', () => { if (snowOn) { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick); } });
(function () {
  let pref = null; try { pref = localStorage.getItem('snow'); } catch {}
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setSnow(pref === null ? !reduce : pref === '1', false);
})();

/* ---------- 路由 ---------- */
async function init() {
  try {
    const s = await load('site');
    $('#siteTitle').textContent = s.title; $('#siteSub').textContent = s.subtitle || '';
    document.title = s.title;
    $('#foot').textContent = `© ${new Date().getFullYear()} ${s.title}`;
  } catch {}
  route();
}
function route() {
  const r = (location.hash.replace('#/', '') || 'posts').split('?')[0];
  document.querySelectorAll('nav a[data-r]').forEach(a => {
    if (a.dataset.r === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  ({ posts: showPosts, diary: showDiary, music: showMusic }[r] || showPosts)();
}
window.addEventListener('hashchange', route);

/* ---------- 貼文 ---------- */
function thumbOf(m) {
  if (m.type === 'image') return `<img src="${esc(m.src)}" loading="lazy" alt="">`;
  if (m.type === 'video') return `<video src="${esc(m.src)}#t=0.1" preload="metadata" muted playsinline></video><span class="play">▶</span>`;
  if (m.type === 'youtube') return `<img src="https://img.youtube.com/vi/${esc(m.id)}/hqdefault.jpg" loading="lazy" alt=""><span class="play">▶</span>`;
  return '';
}
function cardHTML(p, i) {
  const media = p.media || [], first = media[0], r = 'r' + (i % 3);
  const label = esc(p.title || '查看貼文');
  if (first) return `
    <article class="polaroid ${r}" tabindex="0" role="button" data-i="${i}" aria-label="${label}">
      <div class="ph">${thumbOf(first)}${media.length > 1 ? `<span class="count">+${media.length - 1}</span>` : ''}</div>
      <div class="cap"><time>${fmtDate(p.date)}</time>${p.title ? `<h2>${esc(p.title)}</h2>` : ''}${p.text ? `<p class="ex">${esc(p.text)}</p>` : ''}</div>
    </article>`;
  return `
    <article class="note c${i % 4} ${r}" tabindex="0" role="button" data-i="${i}" aria-label="${label}">
      <time>${fmtDate(p.date)}</time>${p.title ? `<h2>${esc(p.title)}</h2>` : ''}${p.text ? `<p class="ex">${esc(p.text)}</p>` : ''}
    </article>`;
}
async function showPosts() {
  view.innerHTML = emptyMsg('載入中…');
  try {
    const { items } = await load('posts');
    if (!items.length) { view.innerHTML = emptyMsg('還沒有貼文，到後台發佈第一則吧。'); return; }
    items.sort((a, b) => new Date(b.date) - new Date(a.date));
    shown = items;
    view.innerHTML = `<div class="wall">${items.map(cardHTML).join('')}</div>`;
  } catch { view.innerHTML = '<p class="empty">貼文載入失敗，請稍後再試。</p>'; }
}
function mediaHTML(list) {
  if (!list.length) return '';
  return `<div class="media">${list.map(m =>
    m.type === 'image' ? `<img src="${esc(m.src)}" loading="lazy" alt="">` :
    m.type === 'video' ? `<video src="${esc(m.src)}" controls playsinline preload="metadata"></video>` :
    m.type === 'youtube' ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(m.id)}" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="影片"></iframe></div>` : ''
  ).join('')}</div>`;
}
const dlg = $('#dlg');
function openPost(i) {
  const p = shown[i]; if (!p) return;
  $('#dlgBody').innerHTML = `<time>${fmtDate(p.date)}</time>${p.title ? `<h2>${esc(p.title)}</h2>` : ''}${p.text ? `<div class="text">${esc(p.text)}</div>` : ''}${mediaHTML(p.media || [])}`;
  dlg.showModal(); $('#dlgBody').scrollTop = 0;
}
const closeDlg = () => { dlg.close(); $('#dlgBody').innerHTML = ''; };
$('#dlgX').onclick = closeDlg;
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });
dlg.addEventListener('close', () => { $('#dlgBody').innerHTML = ''; });
view.addEventListener('click', e => { const c = e.target.closest('[data-i]'); if (c) openPost(+c.dataset.i); });
view.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('[data-i]'); if (c) { e.preventDefault(); openPost(+c.dataset.i); } } });

/* ---------- 日記 ---------- */
async function showDiary() {
  view.innerHTML = emptyMsg('載入中…');
  let data;
  try { data = await load('diary'); } catch { view.innerHTML = '<p class="empty">日記載入失敗。</p>'; return; }
  if (!data.salt || !data.entries.length) { view.innerHTML = emptyMsg('這本日記還是空白的。'); return; }
  if (diaryKey) return renderDiary(data);
  view.innerHTML = `
    <form class="cover gingham" id="lockForm">
      <figure><img src="assets/xmas-night.jpg" alt="雪夜裡坐在長椅上的兩隻小狗"></figure>
      <div class="panel">
        <h2>我的日記</h2>
        <p>輸入通關密語，才能翻開這一本。</p>
        <input type="password" id="pass" placeholder="通關密語" autocomplete="off" aria-label="通關密語">
        <button id="go">翻開</button>
        <div class="err" id="lockErr"></div>
      </div>
    </form>`;
  $('#lockForm').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#go'); btn.disabled = true; btn.textContent = '驗證中…'; $('#lockErr').textContent = '';
    try {
      const key = await deriveKey($('#pass').value, data.salt, data.iter);
      await decryptJSON(key, data.check);
      diaryKey = key; renderDiary(data);
    } catch {
      $('#lockErr').textContent = '密語不正確，請再試一次。';
      btn.disabled = false; btn.textContent = '翻開';
    }
  };
}
async function renderDiary(data) {
  const list = [];
  for (const en of data.entries) { try { list.push({ id: en.id, ...(await decryptJSON(diaryKey, en)) }); } catch {} }
  list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  if (!list.length) { view.innerHTML = emptyMsg('這本日記還是空白的。'); return; }
  view.innerHTML = `<div class="notebook">${list.map(d => {
    const [y, m, day] = (d.date || '').split('-');
    return `<article class="entry">
      <div class="d"><b>${esc(day || '')}</b><span>${esc(y || '')} / ${esc(m || '')}</span></div>
      <div class="body">${d.title ? `<h3>${esc(d.title)}</h3>` : ''}<div class="text">${esc(d.text)}</div></div>
    </article>`;
  }).join('')}</div>`;
}

/* ---------- 音樂 ---------- */
async function showMusic() {
  view.innerHTML = emptyMsg('載入中…');
  const strip = '<figure class="strip"><img src="assets/xmas-tree.jpg" alt="聖誕樹下拆禮物的兩隻小狗"></figure>';
  try {
    const { items } = await load('music');
    if (!items.length) { view.innerHTML = strip + emptyMsg('還沒有分享的音樂。'); return; }
    view.innerHTML = strip + '<div class="songs">' + items.map((s, i) => `
      <section class="song">
        ${s.title || s.note ? `<header><img src="${AV[i % 2]}" alt=""><div>${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.note ? `<p class="note-t">${esc(s.note)}</p>` : ''}</div></header>` : ''}
        <iframe src="https://open.spotify.com/embed/${esc(s.kind)}/${esc(s.sid)}" height="${s.kind === 'track' || s.kind === 'episode' ? 152 : 352}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(s.title || 'Spotify')}"></iframe>
      </section>`).join('') + '</div><p class="tip">登入 Spotify 的瀏覽器可以在這裡聽完整歌曲；未登入時只能試聽 30 秒。</p>';
  } catch { view.innerHTML = '<p class="empty">音樂載入失敗。</p>'; }
}
init();
