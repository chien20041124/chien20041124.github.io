const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load = async name => {
  const r = await fetch(`data/${name}.json?v=${Date.now()}`);
  if (!r.ok) throw new Error(name);
  return r.json();
};
const fmtDate = d => { const t = new Date(d); return isNaN(t) ? d : t.toLocaleDateString('zh-TW', {year:'numeric',month:'long',day:'numeric'}); };
let diaryKey = null;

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
async function showPosts() {
  view.innerHTML = '<p class="empty">載入中…</p>';
  try {
    const { items } = await load('posts');
    if (!items.length) { view.innerHTML = '<p class="empty">還沒有貼文。</p>'; return; }
    items.sort((a, b) => new Date(b.date) - new Date(a.date));
    view.innerHTML = items.map(p => `
      <article class="post">
        <time datetime="${esc(p.date)}">${fmtDate(p.date)}</time>
        ${p.title ? `<h2>${esc(p.title)}</h2>` : ''}
        ${p.text ? `<div class="text">${esc(p.text)}</div>` : ''}
        ${mediaHTML(p.media || [])}
      </article>`).join('');
  } catch { view.innerHTML = '<p class="empty">貼文載入失敗，請稍後再試。</p>'; }
}
function mediaHTML(list) {
  if (!list.length) return '';
  const inner = list.map(m =>
    m.type === 'image' ? `<img src="${esc(m.src)}" loading="lazy" alt="">` :
    m.type === 'video' ? `<video src="${esc(m.src)}" controls playsinline preload="metadata"></video>` :
    m.type === 'youtube' ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(m.id)}" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="影片"></iframe></div>` : ''
  ).join('');
  return `<div class="media ${list.length > 1 ? 'multi' : ''}">${inner}</div>`;
}
const lb = $('#lightbox');
document.addEventListener('click', e => {
  if (e.target.matches('.media img')) { lb.querySelector('img').src = e.target.src; lb.classList.add('on'); }
  else if (lb.contains(e.target)) lb.classList.remove('on');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });

/* ---------- 日記 ---------- */
async function showDiary() {
  view.innerHTML = '<p class="empty">載入中…</p>';
  let data;
  try { data = await load('diary'); } catch { view.innerHTML = '<p class="empty">日記載入失敗。</p>'; return; }
  if (!data.salt || !data.entries.length) { view.innerHTML = '<p class="empty">這裡還沒有日記。</p>'; return; }
  if (diaryKey) return renderDiary(data);
  view.innerHTML = `
    <form class="lock" id="lockForm">
      <p>這裡的日記需要通關密語才能閱讀。</p>
      <div class="row"><input type="password" id="pass" placeholder="通關密語" autocomplete="off" autofocus aria-label="通關密語"><button id="go">解鎖</button></div>
      <div class="err" id="lockErr"></div>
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
      btn.disabled = false; btn.textContent = '解鎖';
    }
  };
}
async function renderDiary(data) {
  const list = [];
  for (const en of data.entries) { try { list.push({ id: en.id, ...(await decryptJSON(diaryKey, en)) }); } catch {} }
  list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  view.innerHTML = list.map(d => `
    <article class="entry">
      <time>${fmtDate(d.date)}</time>
      ${d.title ? `<h3>${esc(d.title)}</h3>` : ''}
      <div class="text">${esc(d.text)}</div>
    </article>`).join('') || '<p class="empty">這裡還沒有日記。</p>';
}

/* ---------- 音樂 ---------- */
async function showMusic() {
  view.innerHTML = '<p class="empty">載入中…</p>';
  try {
    const { items } = await load('music');
    if (!items.length) { view.innerHTML = '<p class="empty">還沒有分享的音樂。</p>'; return; }
    view.innerHTML = '<div class="songs">' + items.map(s => `
      <section class="song">
        ${s.title ? `<h3>${esc(s.title)}</h3>` : ''}
        ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
        <iframe src="https://open.spotify.com/embed/${esc(s.kind)}/${esc(s.sid)}" height="${s.kind === 'track' || s.kind === 'episode' ? 152 : 352}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(s.title || 'Spotify')}"></iframe>
      </section>`).join('') + '</div><p class="tip">登入 Spotify 帳號的瀏覽器可以在這裡聽完整歌曲；未登入時只能試聽 30 秒。</p>';
  } catch { view.innerHTML = '<p class="empty">音樂載入失敗。</p>'; }
}
init();
