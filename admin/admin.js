const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem('gh_cfg')); } catch {}

const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 3200); };
const busy = (btn, on, label) => { btn.disabled = on; if (on) { btn.dataset.l = btn.textContent; btn.textContent = label || '處理中…'; } else btn.textContent = btn.dataset.l || btn.textContent; };
const utf8b64 = s => bytesToB64(new TextEncoder().encode(s));
const b64utf8 = s => new TextDecoder().decode(b64ToBytes(s.replace(/\n/g, '')));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString();

/* ---------- GitHub API ---------- */
const gh = (path, opt = {}) => fetch('https://api.github.com/' + path, {
  ...opt, headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', ...(opt.headers || {}) }
});
async function readJSON(path, fallback) {
  const r = await gh(`repos/${cfg.repo}/contents/${path}?t=${Date.now()}`);
  if (r.status === 404) return { sha: null, data: fallback };
  if (!r.ok) throw new Error('讀取失敗（' + r.status + '）');
  const m = await r.json();
  let text = m.content ? b64utf8(m.content) : await (await gh(`repos/${cfg.repo}/contents/${path}`, { headers: { Accept: 'application/vnd.github.raw+json' } })).text();
  return { sha: m.sha, data: JSON.parse(text) };
}
async function putFile(path, b64, message, sha) {
  const body = { message, content: b64 }; if (sha) body.sha = sha;
  const r = await gh(`repos/${cfg.repo}/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.message || ('寫入失敗（' + r.status + '）')); }
}
async function deleteFile(path) {
  try {
    const r = await gh(`repos/${cfg.repo}/contents/${path}?t=${Date.now()}`); if (!r.ok) return;
    const m = await r.json();
    await gh(`repos/${cfg.repo}/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message: '刪除檔案', sha: m.sha }) });
  } catch {}
}
async function update(path, fn, message, fallback) {
  const { sha, data } = await readJSON(path, fallback);
  const next = await fn(data);
  await putFile(path, utf8b64(JSON.stringify(next, null, 1)), message, sha);
  return next;
}

/* ---------- 登入 ---------- */
function show() {
  $('#login').hidden = !!cfg; $('#panel').hidden = !cfg;
  if (cfg) { $('#who').textContent = cfg.repo; initPanel(); }
}
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const c = { repo: $('#repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''), token: $('#token').value.trim() };
  const btn = $('#loginBtn'); busy(btn, true, '驗證中…'); $('#loginErr').textContent = '';
  cfg = c;
  try {
    const r = await gh('repos/' + c.repo);
    if (!r.ok) throw new Error('找不到這個儲存庫，或權杖無效。');
    const j = await r.json();
    if (!j.permissions || !j.permissions.push) throw new Error('這個權杖沒有編輯此儲存庫的權限。');
    localStorage.setItem('gh_cfg', JSON.stringify(c)); show();
  } catch (err) { cfg = null; $('#loginErr').textContent = err.message; }
  busy(btn, false);
};
$('#logout').onclick = () => { localStorage.removeItem('gh_cfg'); cfg = null; dKey = null; show(); };

/* ---------- 分頁 ---------- */
function tab() {
  const t = location.hash.slice(1) || 'posts';
  document.querySelectorAll('[data-p]').forEach(s => s.hidden = s.dataset.p !== t);
  document.querySelectorAll('#tabs a').forEach(a => a.dataset.t === t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
window.addEventListener('hashchange', tab);

async function initPanel() {
  tab();
  try {
    await Promise.all([loadPosts(), loadMusic(), loadWorks(), loadSite(), loadDiaryMeta()]);
  } catch (e) { toast(e.message); }
  resetPost();
}

/* ---------- 貼文 ---------- */
let posts = [], editingPost = null, keep = [];
async function loadPosts() { posts = (await readJSON('data/posts.json', { items: [] })).data.items; renderPosts(); }
function renderPosts() {
  posts.sort((a, b) => new Date(b.date) - new Date(a.date));
  $('#pList').innerHTML = posts.map(p => `
    <div class="item"><div class="t">${esc(p.title || (p.text || '').slice(0, 24) || '（僅媒體）')}<small>${new Date(p.date).toLocaleString('zh-TW')}</small></div>
    <div class="ops"><button class="ghost" data-e="${p.id}">編輯</button><button class="danger" data-d="${p.id}">刪除</button></div></div>`).join('') || '<p class="hint">還沒有貼文。</p>';
}
function thumbs() {
  $('#pThumbs').innerHTML = keep.map((m, i) => `<div class="thumb">${
    m.type === 'image' ? `<img src="../${esc(m.src)}" alt="">` : m.type === 'video' ? `<video src="../${esc(m.src)}" muted></video>` : 'YouTube'
  }<b data-x="${i}" title="移除">×</b></div>`).join('');
}
function resetPost() {
  editingPost = null; keep = [];
  $('#pTitle').value = ''; $('#pText').value = ''; $('#pYt').value = ''; $('#pFiles').value = '';
  $('#pDate').value = localNow().slice(0, 16);
  $('#pTitleH').textContent = '新增貼文'; $('#pSave').textContent = '發佈'; $('#pCancel').hidden = true; $('#pErr').textContent = ''; thumbs();
}
$('#pThumbs').onclick = e => { if (e.target.dataset.x) { keep.splice(+e.target.dataset.x, 1); thumbs(); } };
$('#pCancel').onclick = resetPost;
$('#pList').onclick = async e => {
  const eid = e.target.dataset.e, did = e.target.dataset.d;
  if (eid) {
    const p = posts.find(x => x.id === eid); editingPost = p; keep = [...(p.media || [])];
    $('#pTitle').value = p.title || ''; $('#pText').value = p.text || ''; $('#pYt').value = ''; $('#pFiles').value = '';
    $('#pDate').value = new Date(new Date(p.date).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    $('#pTitleH').textContent = '編輯貼文'; $('#pSave').textContent = '儲存變更'; $('#pCancel').hidden = false; thumbs();
    location.hash = 'posts'; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (did && confirm('確定要刪除這則貼文嗎？')) {
    try {
      const p = posts.find(x => x.id === did);
      posts = (await update('data/posts.json', d => ({ items: d.items.filter(x => x.id !== did) }), '刪除貼文', { items: [] })).items;
      for (const m of p.media || []) if (m.src) await deleteFile(m.src);
      renderPosts(); toast('已刪除');
    } catch (err) { toast(err.message); }
  }
};
async function shrink(file) {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', .85));
  } catch { return file; }
}
const extOf = t => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }[t] || 'bin');
$('#pSave').onclick = async () => {
  const btn = $('#pSave'); $('#pErr').textContent = ''; busy(btn, true);
  try {
    const media = [...keep];
    const files = [...$('#pFiles').files];
    for (let i = 0; i < files.length; i++) {
      const f = files[i]; btn.textContent = `上傳中 ${i + 1}/${files.length}…`;
      const isVid = f.type.startsWith('video/');
      if (isVid && f.size > 25 * 1024 * 1024) throw new Error(`「${f.name}」超過 25MB，請改傳到 YouTube 再貼連結。`);
      const blob = isVid ? f : await shrink(f);
      const path = `uploads/${uid()}.${extOf(blob.type || f.type)}`;
      await putFile(path, bytesToB64(await blob.arrayBuffer()), '上傳媒體', null);
      media.push({ type: isVid ? 'video' : 'image', src: path });
    }
    const yt = $('#pYt').value.trim();
    if (yt) {
      const m = yt.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
      if (!m) throw new Error('看不懂這個 YouTube 連結。');
      media.push({ type: 'youtube', id: m[1] });
    }
    const title = $('#pTitle').value.trim(), text = $('#pText').value.trim();
    if (!title && !text && !media.length) throw new Error('請至少輸入標題、內容，或加入一個照片／影片。');
    const post = { id: editingPost?.id || uid(), title, text, media, date: new Date($('#pDate').value || Date.now()).toISOString() };
    btn.textContent = '儲存中…';
    posts = (await update('data/posts.json', d => {
      const items = d.items.filter(x => x.id !== post.id); items.push(post); return { items };
    }, editingPost ? '編輯貼文' : '新增貼文', { items: [] })).items;
    if (editingPost) for (const m of editingPost.media || []) if (m.src && !media.some(k => k.src === m.src)) await deleteFile(m.src);
    toast(editingPost ? '已儲存變更' : '已發佈'); resetPost(); renderPosts();
  } catch (err) { $('#pErr').textContent = err.message; }
  busy(btn, false);
};

/* ---------- 我的作品 ---------- */
let works = [], editingWork = null, keepWorkSrc = '';
async function loadWorks() { works=(await readJSON('data/works.json',{items:[]})).data.items||[]; renderWorks(); }
function renderWorks() {
 $('#wList').innerHTML=works.map(w=>`<div class="item"><div class="row" style="gap:10px;min-width:0;flex:1"><img src="../${esc(w.src)}" alt="" style="width:58px;height:58px;object-fit:cover;border-radius:8px"><div class="t">${esc(w.title||'未命名作品')}<small>${esc((w.description||'').slice(0,70))}</small></div></div><div class="ops"><button class="ghost" data-we="${esc(w.id)}">編輯</button><button class="danger" data-wd="${esc(w.id)}">刪除</button></div></div>`).join('')||'<p class="hint">還沒有作品。</p>';
}
function resetWork(){editingWork=null;keepWorkSrc='';$('#wFile').value='';$('#wTitle').value='';$('#wDesc').value='';$('#wTitleH').textContent='新增作品';$('#wSave').textContent='新增作品';$('#wCancel').hidden=true;$('#wErr').textContent='';$('#wThumb').innerHTML='';}
$('#wCancel').onclick=resetWork;
$('#wList').onclick=async e=>{
 const edit=e.target.dataset.we,del=e.target.dataset.wd;
 if(edit){editingWork=works.find(w=>w.id===edit);if(!editingWork)return;keepWorkSrc=editingWork.src;$('#wTitle').value=editingWork.title||'';$('#wDesc').value=editingWork.description||'';$('#wThumb').innerHTML=`<div class="thumb"><img src="../${esc(keepWorkSrc)}" alt=""></div>`;$('#wTitleH').textContent='編輯作品';$('#wSave').textContent='儲存變更';$('#wCancel').hidden=false;location.hash='works';window.scrollTo({top:0,behavior:'smooth'});}
 if(del&&confirm('確定要刪除這件作品嗎？')){try{const old=works.find(w=>w.id===del);works=(await update('data/works.json',d=>({items:d.items.filter(w=>w.id!==del)}),'刪除作品',{items:[]})).items;if(old?.src)await deleteFile(old.src);renderWorks();toast('作品已刪除');}catch(err){toast(err.message);}}
};
$('#wFile').onchange=()=>{const f=$('#wFile').files[0];$('#wThumb').innerHTML=f?`<div class="thumb">${esc(f.name)}</div>`:(keepWorkSrc?`<div class="thumb"><img src="../${esc(keepWorkSrc)}" alt=""></div>`:'');};
$('#wSave').onclick=async()=>{
 const btn=$('#wSave');$('#wErr').textContent='';busy(btn,true);
 try{
  const f=$('#wFile').files[0];let src=keepWorkSrc;
  if(f){if(!f.type.startsWith('image/'))throw new Error('請選擇圖片檔案。');const blob=await shrink(f);const path=`uploads/${uid()}.${extOf(blob.type||f.type)}`;await putFile(path,bytesToB64(await blob.arrayBuffer()),'上傳作品圖片',null);src=path;}
  if(!src)throw new Error('請選擇作品圖片。');
  const item={id:editingWork?.id||uid(),src,title:$('#wTitle').value.trim(),description:$('#wDesc').value.trim(),date:editingWork?.date||new Date().toISOString()};
  works=(await update('data/works.json',d=>({items:[...d.items.filter(w=>w.id!==item.id),item]}),editingWork?'編輯作品':'新增作品',{items:[]})).items;
  if(editingWork&&editingWork.src!==src)await deleteFile(editingWork.src);
  renderWorks();resetWork();toast('作品已儲存');
 }catch(err){$('#wErr').textContent=err.message;}busy(btn,false);
};

/* ---------- 日記 ---------- */
let dKey = null, dEntries = [], editingDiary = null;
const today = () => localNow().slice(0, 10);
async function loadDiaryMeta() {
  const { data } = await readJSON('data/diary.json', { v: 1, iter: 600000, salt: '', check: null, entries: [] });
  $('#dFirst').hidden = !!data.salt;
}

$('#dChangePass').onclick=async()=>{
 const btn=$('#dChangePass');$('#dPassErr').textContent='';
 const a=$('#dNewPass').value,b=$('#dNewPass2').value;
 if(a.length<6){$('#dPassErr').textContent='新密碼至少需要 6 個字元。';return;}
 if(a!==b){$('#dPassErr').textContent='兩次輸入的新密碼不一致。';return;}
 if(!confirm('確定要修改日記本密碼嗎？所有既有日記都會使用新密碼重新加密。'))return;
 busy(btn,true,'重新加密中…');
 try{
  const {data}=await readJSON('data/diary.json',{v:1,iter:600000,salt:'',check:null,entries:[]});
  if(!data.salt||!dKey)throw new Error('請先解鎖日記本後再修改密碼。');
  const plain=[];for(const en of data.entries)plain.push({id:en.id,value:await decryptJSON(dKey,en)});
  const salt=bytesToB64(crypto.getRandomValues(new Uint8Array(16))),iter=data.iter||600000,newKey=await deriveKey(a,salt,iter),check=await encryptJSON(newKey,'ok'),entries=[];
  for(const en of plain)entries.push({id:en.id,...await encryptJSON(newKey,en.value)});
  await update('data/diary.json',d=>({...d,salt,iter,check,entries}),'修改日記本密碼',data);
  dKey=newKey;$('#dNewPass').value='';$('#dNewPass2').value='';toast('日記本密碼已更新');
 }catch(err){$('#dPassErr').textContent=err.message;}busy(btn,false);
};
$('#dUnlock').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#dGo'); $('#dErr').textContent = ''; busy(btn, true, '驗證中…');
  try {
    const pass = $('#dPass').value; if (!pass) throw new Error('請輸入通關密語。');
    let { data } = await readJSON('data/diary.json', { v: 1, iter: 600000, salt: '', check: null, entries: [] });
    if (!data.salt) {
      const salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
      const key = await deriveKey(pass, salt, data.iter || 600000);
      const check = await encryptJSON(key, 'ok');
      data = await update('data/diary.json', d => ({ ...d, salt, check, iter: d.iter || 600000 }), '設定日記密語', data);
      dKey = key;
    } else {
      const key = await deriveKey(pass, data.salt, data.iter);
      try { await decryptJSON(key, data.check); } catch { throw new Error('密語不正確。'); }
      dKey = key;
    }
    $('#dUnlock').hidden = true; $('#dMain').hidden = false; $('#dPass').value = '';
    await loadDiary(); resetDiary();
  } catch (err) { $('#dErr').textContent = err.message; }
  busy(btn, false);
};
async function loadDiary() {
  const { data } = await readJSON('data/diary.json', { entries: [] });
  dEntries = [];
  for (const en of data.entries) { try { dEntries.push({ id: en.id, ...(await decryptJSON(dKey, en)) }); } catch {} }
  renderDiary();
}
function renderDiary() {
  dEntries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  $('#dList').innerHTML = dEntries.map(d => `
    <div class="item"><div class="t">${esc(d.title || d.text.slice(0, 24))}<small>${esc(d.date)}</small></div>
    <div class="ops"><button class="ghost" data-e="${d.id}">編輯</button><button class="danger" data-d="${d.id}">刪除</button></div></div>`).join('') || '<p class="hint">還沒有日記。</p>';
}
function resetDiary() {
  editingDiary = null; $('#dDate').value = today(); $('#dTitle').value = ''; $('#dText').value = '';
  $('#dTitleH').textContent = '寫日記'; $('#dSave').textContent = '儲存日記'; $('#dCancel').hidden = true; $('#dErr2').textContent = '';
}
$('#dCancel').onclick = resetDiary;
$('#dSave').onclick = async () => {
  const btn = $('#dSave'); $('#dErr2').textContent = ''; busy(btn, true, '加密並儲存中…');
  try {
    const text = $('#dText').value.trim(); if (!text) throw new Error('請先寫點內容。');
    const obj = { date: $('#dDate').value || today(), title: $('#dTitle').value.trim(), text };
    const id = editingDiary?.id || uid();
    const box = await encryptJSON(dKey, obj);
    await update('data/diary.json', d => ({ ...d, entries: [...d.entries.filter(x => x.id !== id), { id, ...box }] }), '更新日記', null);
    toast('已儲存'); await loadDiary(); resetDiary();
  } catch (err) { $('#dErr2').textContent = err.message; }
  busy(btn, false);
};
$('#dList').onclick = async e => {
  const eid = e.target.dataset.e, did = e.target.dataset.d;
  if (eid) {
    const d = dEntries.find(x => x.id === eid); editingDiary = d;
    $('#dDate').value = d.date; $('#dTitle').value = d.title || ''; $('#dText').value = d.text;
    $('#dTitleH').textContent = '編輯日記'; $('#dSave').textContent = '儲存變更'; $('#dCancel').hidden = false; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (did && confirm('確定要刪除這篇日記嗎？')) {
    try {
      await update('data/diary.json', d => ({ ...d, entries: d.entries.filter(x => x.id !== did) }), '刪除日記', null);
      await loadDiary(); toast('已刪除');
    } catch (err) { toast(err.message); }
  }
};

/* ---------- 音樂（含曲風分類） ---------- */
let songs = [], editingSong = null;
const PRESET_GENRES = ['流行', '嘻哈', '搖滾', '電子', 'R&B', '民謠', '爵士', '古典', '韓流', '日系', '動漫遊戲', '聖誕', '其他'];
async function loadMusic() { songs = (await readJSON('data/music.json', { items: [] })).data.items; renderMusic(); }
function genreOptions() {
  const used = [...new Set(songs.map(s => (s.genre || '').trim()).filter(Boolean))];
  return [...used, ...PRESET_GENRES.filter(g => !used.includes(g))];
}
function renderMusic() {
  const opts = genreOptions();
  $('#genreList').innerHTML = opts.map(g => `<option value="${esc(g)}">`).join('');
  $('#gQuick').innerHTML = opts.map(g => `<button type="button" class="ghost" data-g="${esc(g)}">${esc(g)}</button>`).join('');
  $('#mList').innerHTML = songs.map((s, i) => `
    <div class="item"><div class="t">${esc(s.title || s.kind + ' · ' + s.sid)}<small>${esc((s.genre || '').trim() || '未分類')}${s.note ? ' · ' + esc(s.note) : ''}</small></div>
    <div class="ops"><button class="ghost" data-u="${i}" ${i ? '' : 'disabled'}>↑</button><button class="ghost" data-n="${i}" ${i < songs.length - 1 ? '' : 'disabled'}>↓</button>
    <button class="ghost" data-e="${i}">編輯</button><button class="danger" data-d="${i}">刪除</button></div></div>`).join('') || '<p class="hint">還沒有音樂。</p>';
}
function resetSong() {
  editingSong = null;
  $('#mUrl').value = $('#mTitle').value = $('#mGenre').value = $('#mNote').value = '';
  $('#mTitleH').textContent = '新增音樂'; $('#mSave').textContent = '新增'; $('#mCancel').hidden = true; $('#mErr').textContent = '';
  $('#mUrlHint').textContent = '在 Spotify 對歌曲、專輯或播放清單按「分享 → 複製連結」，貼在這裡就可以。';
}
async function saveMusic(fn, msg) {
  songs = (await update('data/music.json', d => ({ items: fn(d.items) }), msg, { items: [] })).items; renderMusic();
}
$('#gQuick').onclick = e => { const g = e.target.dataset.g; if (g) $('#mGenre').value = g; };
$('#mCancel').onclick = resetSong;
$('#mSave').onclick = async () => {
  const btn = $('#mSave'); $('#mErr').textContent = ''; busy(btn, true);
  try {
    const url = $('#mUrl').value.trim();
    let kind, sid;
    if (url) {
      const m = url.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/);
      if (!m) throw new Error('請貼上 Spotify 的分享連結（open.spotify.com/...）。');
      kind = m[1]; sid = m[2];
    } else if (!editingSong) throw new Error('請貼上 Spotify 的分享連結（open.spotify.com/...）。');
    const base = { title: $('#mTitle').value.trim(), note: $('#mNote').value.trim(), genre: $('#mGenre').value.trim() };
    if (editingSong) {
      const id = editingSong.id;
      await saveMusic(a => a.map(o => o.id === id ? { ...o, ...base, ...(kind ? { kind, sid } : {}) } : o), '編輯音樂');
      toast('已儲存變更');
    } else {
      const item = { id: uid(), kind, sid, ...base };
      await saveMusic(a => [item, ...a], '新增音樂');
      toast('已新增');
    }
    resetSong();
  } catch (err) { $('#mErr').textContent = err.message; }
  busy(btn, false);
};
$('#mList').onclick = async e => {
  const t = e.target, id = i => songs[i].id;
  try {
    if (t.dataset.d !== undefined && confirm('確定要移除這首音樂嗎？')) { const x = id(+t.dataset.d); await saveMusic(a => a.filter(s => s.id !== x), '移除音樂'); }
    else if (t.dataset.u !== undefined || t.dataset.n !== undefined) {
      const up = t.dataset.u !== undefined, x = id(+(t.dataset.u ?? t.dataset.n));
      await saveMusic(a => { const i = a.findIndex(s => s.id === x), j = up ? i - 1 : i + 1; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; }, '調整順序');
    } else if (t.dataset.e !== undefined) {
      const s = songs[+t.dataset.e]; editingSong = s;
      $('#mUrl').value = ''; $('#mTitle').value = s.title || ''; $('#mGenre').value = s.genre || ''; $('#mNote').value = s.note || '';
      $('#mTitleH').textContent = '編輯音樂'; $('#mSave').textContent = '儲存變更'; $('#mCancel').hidden = false;
      $('#mUrlHint').textContent = '不想換歌的話，這一欄留空就好。';
      location.hash = 'music'; window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } catch (err) { toast(err.message); }
};

/* ---------- 網站設定 ---------- */
let gApi = '';
async function loadSite() {
  const { data } = await readJSON('data/site.json', { title: '我的小站', subtitle: '' });
  $('#sTitle').value = data.title || ''; $('#sSub').value = data.subtitle || '';
  $('#sHint').value = data.diaryHint === undefined ? '最重要的人的生日' : (data.diaryHint || '');
  $('#sApi').value = data.guestbookApi || '';
  gApi = (data.guestbookApi || '').trim(); showApiHint();
}
function showApiHint() {
  $('#gApiHint').textContent = gApi ? '留言板後端已設定，按「載入留言」就能看到所有留言。' : '還沒有設定留言板後端網址，請先到「網站設定」填入。';
}
$('#sSave').onclick = async () => {
  const btn = $('#sSave'); $('#sErr').textContent = ''; busy(btn, true);
  try {
    const api = $('#sApi').value.trim();
    if (api && !/^https:\/\//.test(api)) throw new Error('留言板後端網址要以 https:// 開頭。');
    await update('data/site.json', d => ({ ...d, title: $('#sTitle').value.trim() || '我的小站', subtitle: $('#sSub').value.trim(), diaryHint: $('#sHint').value.trim(), guestbookApi: api }), '更新網站設定', {});
    gApi = api; showApiHint(); toast('已儲存');
  } catch (err) { $('#sErr').textContent = err.message; }
  busy(btn, false);
};

/* ---------- 留言板管理 ---------- */
let gItems = [];
const gKeyGet = () => { try { return localStorage.getItem('gb_key') || ''; } catch { return ''; } };
$('#gKey').value = gKeyGet();
async function gCall(body) {
  const r = body
    ? await fetch(gApi, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
    : await fetch(gApi + (gApi.includes('?') ? '&' : '?') + 't=' + Date.now());
  return r.json();
}
function renderGuest() {
  $('#gList').innerHTML = gItems.map(m => {
    const who = (m.name || '').trim() || '匿名', t = new Date(m.time);
    return `<label class="gm"><input type="checkbox" value="${esc(m.id)}"><span class="b"><b>${esc(who)}</b><small>${isNaN(t) ? esc(m.time) : t.toLocaleString('zh-TW', { hour12: false })}</small><span class="t2">${esc(m.message)}</span></span></label>`;
  }).join('') || '<p class="hint">還沒有留言。</p>';
}
$('#gLoad').onclick = async () => {
  const btn = $('#gLoad'); $('#gErr').textContent = ''; busy(btn, true);
  try {
    if (!gApi) throw new Error('還沒有設定留言板後端網址，請先到「網站設定」填入。');
    const r = await gCall(); if (!r.ok) throw new Error('讀取失敗');
    gItems = r.items || []; renderGuest(); toast(`共 ${gItems.length} 則留言`);
  } catch (err) { $('#gErr').textContent = err.message === 'Failed to fetch' ? '連不上留言板後端，請確認網址是否正確。' : err.message; }
  busy(btn, false);
};
$('#gAll').onclick = () => {
  const boxes = [...document.querySelectorAll('#gList input[type=checkbox]')];
  const all = boxes.length && boxes.every(b => b.checked); boxes.forEach(b => b.checked = !all);
};
$('#gDel').onclick = async () => {
  const ids = [...document.querySelectorAll('#gList input:checked')].map(i => i.value);
  $('#gErr').textContent = '';
  if (!ids.length) { $('#gErr').textContent = '請先勾選要刪除的留言。'; return; }
  const key = $('#gKey').value; if (!key) { $('#gErr').textContent = '請輸入留言板管理密碼。'; return; }
  if (!confirm(`確定要刪除這 ${ids.length} 則留言嗎？刪除後無法復原。`)) return;
  const btn = $('#gDel'); busy(btn, true);
  try {
    const r = await gCall({ action: 'delete', key, ids });
    if (!r.ok) throw new Error(r.error || '刪除失敗');
    try { localStorage.setItem('gb_key', key); } catch {}
    gItems = gItems.filter(m => !ids.includes(m.id)); renderGuest(); toast(`已刪除 ${r.removed ?? ids.length} 則`);
  } catch (err) { $('#gErr').textContent = err.message === 'Failed to fetch' ? '連不上留言板後端。' : err.message; }
  busy(btn, false);
};

show();
