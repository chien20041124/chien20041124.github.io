const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load = async name => {
  const r = await fetch(`data/${name}.json?v=${Date.now()}`);
  if (!r.ok) throw new Error(name);
  return r.json();
};
const fmtDate = d => { const t = new Date(d); return isNaN(t) ? d : t.toLocaleDateString('zh-TW', {year:'numeric',month:'long',day:'numeric'}); };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let diaryKey = null, shown = [], musicItems = [], mFilter = '';

/* ---------- 動態貼圖 ---------- */
const STK = ['miku', 'dog-sushi', 'bear-sushi', 'wreath', 'bear-winter'];
const ANIM = { miku: 'a-float', 'dog-sushi': 'a-chomp', 'bear-sushi': 'a-chomp d2', wreath: 'a-swing', 'bear-winter': 'a-bounce' };
const stk = name => `<img class="stk ${ANIM[name]}" src="assets/stk-${name}.webp" alt="" draggable="false">`;
const randStk = () => STK[Math.floor(Math.random() * STK.length)];
const emptyMsg = t => `<div class="empty">${stk(randStk())}<p>${t}</p></div>`;
function burst(el) {
  if (reduce) return;
  const r = el.getBoundingClientRect(), icons = ['♥', '✦', '♪', '✿'], colors = ['#ff74b8', '#35cdbf', '#ffd447', '#b49bff'];
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('span');
    s.className = 'spark'; s.textContent = icons[i % 4]; s.style.color = colors[i % 4];
    s.style.left = (r.left + r.width * (.2 + Math.random() * .6)) + 'px';
    s.style.top = (r.top + r.height * .35) + 'px';
    s.style.setProperty('--dx', (Math.random() * 130 - 65) + 'px');
    document.body.appendChild(s); setTimeout(() => s.remove(), 1100);
  }
}
document.addEventListener('click', e => {
  const s = e.target.closest('.stk'); if (!s) return;
  s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop');
  s.addEventListener('animationend', () => s.classList.remove('pop'), { once: true });
  burst(s);
});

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
      ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(70,120,190,.85)'; star(f.x, f.y, f.r);
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; star(f.x, f.y, f.r);
    } else {
      ctx.lineWidth = 1.5; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(70,120,190,.8)';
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
  stopBoard();
  const r = (location.hash.replace('#/', '') || 'posts').split('?')[0];
  document.querySelectorAll('nav a[data-r]').forEach(a => {
    if (a.dataset.r === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  ({ posts: showPosts, diary: showDiary, music: showMusic }[r] || showPosts)();
}
window.addEventListener('hashchange', route);

/* ---------- 廣告牆：每 5 秒自動輪播最新貼文 ---------- */
let board = null;
function stopBoard() { if (board) { cancelAnimationFrame(board.raf); board = null; } }
function boardHTML(list) {
  if (!list.length) return `<section class="board"><div class="viewport"><div class="slide sl0 on"><div class="sl-body"><span class="chip">歡迎光臨</span><h2 class="sl-title">${esc($('#siteTitle').textContent)}</h2><p class="sl-text">還沒有貼文，到後台發佈第一則吧。</p></div>${stk('miku')}</div></div></section>`;
  const slides = list.map((p, i) => {
    const lines = (p.text || '').split('\n');
    const title = p.title || lines[0].slice(0, 30) || '新貼文';
    const text = p.title ? (p.text || '') : lines.slice(1).join('\n').trim();
    const n = (p.media || []).length;
    return `<article class="slide sl${i % 5}${i === 0 ? ' on' : ''}" aria-hidden="${i !== 0}" role="group" aria-roledescription="slide" aria-label="第 ${i + 1} 則，共 ${list.length} 則">
      <div class="sl-body">
        <span class="chip">最新貼文 · ${fmtDate(p.date)}</span>
        <h2 class="sl-title">${esc(title)}</h2>
        ${text ? `<p class="sl-text">${esc(text)}</p>` : ''}
        <div class="sl-foot"><button class="sl-btn" data-open="${i}">看全文</button>${n ? `<span class="sl-meta">含 ${n} 個照片／影片</span>` : ''}</div>
      </div>
      ${stk(STK[i % 5])}
    </article>`;
  }).join('');
  const ctrl = list.length > 1 ? `
    <div class="ctrl">
      <button class="round" id="bPrev" aria-label="上一則">‹</button>
      <div class="dots">${list.map((_, i) => `<button class="dot" data-dot="${i}" aria-label="第 ${i + 1} 則"></button>`).join('')}</div>
      <button class="round" id="bNext" aria-label="下一則">›</button>
      <button class="round" id="bPause" aria-pressed="false" aria-label="暫停輪播">❚❚</button>
    </div>` : '';
  return `<section class="board" aria-roledescription="carousel" aria-label="最新貼文"><div class="viewport" id="vp">${slides}${list.length > 1 ? '<div class="prog"><i id="prog"></i></div>' : ''}</div>${ctrl}</section>`;
}
function startBoard(n) {
  if (n < 2) return;
  const vp = $('#vp'), slides = [...vp.querySelectorAll('.slide')], dots = [...document.querySelectorAll('.dot')], prog = $('#prog');
  let idx = 0, elapsed = 0, last = performance.now(), hold = false, paused = reduce;
  const b = { raf: 0 }; board = b;
  slides.forEach((s, i) => { s.inert = i !== 0; });
  dots[0].setAttribute('aria-current', 'true');
  const go = k => {
    slides[idx].classList.remove('on'); slides[idx].setAttribute('aria-hidden', 'true'); slides[idx].inert = true; dots[idx].removeAttribute('aria-current');
    idx = (k + n) % n;
    slides[idx].classList.add('on'); slides[idx].setAttribute('aria-hidden', 'false'); slides[idx].inert = false; dots[idx].setAttribute('aria-current', 'true');
    elapsed = 0; prog.style.width = '0';
  };
  $('#bPrev').onclick = () => go(idx - 1);
  $('#bNext').onclick = () => go(idx + 1);
  dots.forEach((d, i) => d.onclick = () => go(i));
  const pb = $('#bPause');
  const setP = v => { paused = v; pb.setAttribute('aria-pressed', v); pb.textContent = v ? '▶' : '❚❚'; pb.setAttribute('aria-label', v ? '播放輪播' : '暫停輪播'); };
  setP(paused); pb.onclick = () => setP(!paused);
  vp.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold = true; });
  vp.addEventListener('pointerleave', () => { hold = false; });
  vp.addEventListener('focusin', () => { hold = true; });
  vp.addEventListener('focusout', () => { hold = false; });
  let sx = null;
  vp.addEventListener('pointerdown', e => { sx = e.clientX; hold = true; });
  vp.addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 45) go(idx + (e.clientX < sx ? 1 : -1)); sx = null; hold = false; });
  vp.addEventListener('pointercancel', () => { sx = null; hold = false; });
  const loop = t => {
    const dt = Math.min(t - last, 100); last = t;
    if (!paused && !hold && !document.hidden) {
      elapsed += dt; prog.style.width = Math.min(elapsed / 5000, 1) * 100 + '%';
      if (elapsed >= 5000) go(idx + 1);
    }
    b.raf = requestAnimationFrame(loop);
  };
  b.raf = requestAnimationFrame(loop);
}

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
    items.sort((a, b) => new Date(b.date) - new Date(a.date));
    shown = items;
    const top = items.slice(0, 5);
    view.innerHTML = boardHTML(top) + (items.length ? `<h2 class="sec-t">全部貼文</h2><div class="wall">${items.map(cardHTML).join('')}</div>` : '');
    startBoard(top.length);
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
view.addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o) { openPost(+o.dataset.open); return; }
  const c = e.target.closest('[data-i]'); if (c) { openPost(+c.dataset.i); return; }
  const g = e.target.closest('[data-g]'); if (g) { mFilter = g.dataset.g; renderMusic(); }
});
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
      ${stk('bear-winter')}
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

/* ---------- 音樂（依曲風分類） ---------- */
async function showMusic() {
  view.innerHTML = emptyMsg('載入中…');
  try { musicItems = (await load('music')).items; mFilter = ''; renderMusic(); }
  catch { view.innerHTML = '<p class="empty">音樂載入失敗。</p>'; }
}
function renderMusic() {
  const head = `<div class="mhead"><div><h2>音樂分享</h2><p>依曲風分類，點開就能在這裡直接播放。</p></div>${stk('miku')}</div>`;
  if (!musicItems.length) { view.innerHTML = head + emptyMsg('還沒有分享的音樂。'); return; }
  const groups = new Map();
  for (const s of musicItems) { const g = (s.genre || '').trim() || '未分類'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s); }
  const names = [...groups.keys()].sort((a, b) => (a === '未分類') - (b === '未分類'));
  if (mFilter && !groups.has(mFilter)) mFilter = '';
  const chips = `<div class="genres" role="group" aria-label="曲風分類">
    <button class="gchip${mFilter ? '' : ' on'}" data-g="" aria-pressed="${!mFilter}">全部<b>${musicItems.length}</b></button>
    ${names.map(g => `<button class="gchip${mFilter === g ? ' on' : ''}" data-g="${esc(g)}" aria-pressed="${mFilter === g}">${esc(g)}<b>${groups.get(g).length}</b></button>`).join('')}
  </div>`;
  const song = s => `
    <section class="song">
      <header><span class="ic" aria-hidden="true">♪</span><div>${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.note ? `<p class="note-t">${esc(s.note)}</p>` : ''}</div></header>
      <iframe src="https://open.spotify.com/embed/${esc(s.kind)}/${esc(s.sid)}" height="${s.kind === 'track' || s.kind === 'episode' ? 152 : 352}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(s.title || 'Spotify')}"></iframe>
    </section>`;
  const shownNames = mFilter ? [mFilter] : names;
  view.innerHTML = head + chips + shownNames.map(g => `
    <div class="grp"><h2 class="gh">${esc(g)}<small>${groups.get(g).length} 首</small></h2><div class="songs">${groups.get(g).map(song).join('')}</div></div>`).join('')
    + '<p class="tip">登入 Spotify 的瀏覽器可以在這裡聽完整歌曲；未登入時只能試聽 30 秒。</p>';
}
init();
