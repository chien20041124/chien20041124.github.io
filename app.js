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
const PUP = { green: 'assets/puppy-green.jpg', blue: 'assets/puppy-blue.jpg' };
const theme = () => document.documentElement.dataset.theme === 'blue' ? 'blue' : 'green';
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch {}
  const other = t === 'green' ? 'blue' : 'green';
  $('#heroPup').src = PUP[t]; $('#footPup').src = PUP[t]; $('#toggleImg').src = PUP[other];
  document.querySelector('link[rel=icon]').href = `assets/puppy-${t}-icon.png`;
}
$('#toggle').onclick = () => { applyTheme(theme() === 'green' ? 'blue' : 'green'); route(); };
const emptyMsg = t => `<div class="empty"><img src="${PUP[theme()]}" alt="">${t}</div>`;

async function init() {
  applyTheme(theme());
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
      <img class="pup" src="assets/puppy-blue.jpg" alt="">
      <h2>我的日記</h2>
      <p>輸入通關密語，才能翻開這一本。</p>
      <input type="password" id="pass" placeholder="通關密語" autocomplete="off" aria-label="通關密語">
      <button id="go">翻開</button>
      <div class="err" id="lockErr"></div>
    </form>`;
  $('#pass').focus({ preventScroll: true });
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
  try {
    const { items } = await load('music');
    if (!items.length) { view.innerHTML = emptyMsg('還沒有分享的音樂。'); return; }
    view.innerHTML = '<div class="songs">' + items.map((s, i) => `
      <section class="song">
        ${s.title || s.note ? `<header><img src="${i % 2 ? PUP.blue : PUP.green}" alt=""><div>${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.note ? `<p class="note-t">${esc(s.note)}</p>` : ''}</div></header>` : ''}
        <iframe src="https://open.spotify.com/embed/${esc(s.kind)}/${esc(s.sid)}" height="${s.kind === 'track' || s.kind === 'episode' ? 152 : 352}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(s.title || 'Spotify')}"></iframe>
      </section>`).join('') + '</div><p class="tip">登入 Spotify 的瀏覽器可以在這裡聽完整歌曲；未登入時只能試聽 30 秒。</p>';
  } catch { view.innerHTML = '<p class="empty">音樂載入失敗。</p>'; }
}
init();
