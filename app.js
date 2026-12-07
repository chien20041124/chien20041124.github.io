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
let diaryKey = null, shown = [], musicItems = [], mFilter = '', cleanup = null, page = 1, SITE = {};

/* ---------- 主題切換系統（預設初音聖誕 ↔ 線條小狗日常） ---------- */
let currentTheme = 'default';
function applyTheme(theme, save) {
  currentTheme = theme === 'maltese' ? 'maltese' : 'default';
  const isMaltese = currentTheme === 'maltese';
  if (isMaltese) {
    document.documentElement.setAttribute('data-theme', 'maltese');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const btn = $('#themeBtn');
  if (btn) {
    btn.setAttribute('aria-pressed', isMaltese);
    btn.textContent = isMaltese ? '🎀' : '🐶';
    btn.title = isMaltese ? '切回初音粉藍主題' : '切換線條小狗主題';
    btn.classList.remove('spin');
    void btn.offsetWidth;
    btn.classList.add('spin');
  }
  // 更新頂部懸掛貼圖與頁尾雙人互動貼圖
  const hang = $('#hangStk');
  if (hang) {
    hang.src = isMaltese ? 'assets/stk-maltese-tap.gif' : 'assets/stk-wreath.webp';
  }
  const footPair = $('#footPair');
  if (footPair) {
    footPair.innerHTML = isMaltese
      ? `<img class="stk a-chomp" data-pair-role="tan" src="assets/stk-maltese-tan.webp" alt="" draggable="false"><img class="stk a-chomp d2" data-pair-role="white" src="assets/stk-maltese-white.webp" alt="" draggable="false">`
      : `<img class="stk a-chomp" data-pair-role="dog" src="assets/stk-dog-sushi.webp" alt="" draggable="false"><img class="stk a-chomp d2" data-pair-role="bear" src="assets/stk-bear-sushi.webp" alt="" draggable="false">`;
  }
  // 更新螢幕邊緣左側呼應角色（在所有分頁都顯示完整的線條小狗動態貼圖）
  const edgeLeft = $('#edgeImgLeft');
  if (edgeLeft) {
    edgeLeft.src = isMaltese ? 'assets/stk-maltese-care.webp' : 'assets/stk-maltese-laptop.webp';
    edgeLeft.className = 'stk ' + (isMaltese ? 'a-shiver' : 'a-float');
  }
  if (save) {
    try { localStorage.setItem('site_theme', currentTheme); } catch {}
  }
}

$('#themeBtn').onclick = () => {
  const next = currentTheme === 'maltese' ? 'default' : 'maltese';
  applyTheme(next, true);
  // 切換主題時觸發一次邊緣小狗拍打歡呼互動
  triggerPetInteraction('right', next === 'maltese' ? '汪！換新衣服啦 ✨' : '切回粉藍風格 ♪');
  route();
};

/* ---------- 動態貼圖與互相互動 ---------- */
const STK_DEFAULT = ['miku', 'dog-sushi', 'bear-sushi', 'wreath', 'bear-winter'];
const STK_MALTESE = ['maltese-plane', 'maltese-sleep', 'maltese-moon', 'maltese-care', 'maltese-hoodie', 'maltese-airport', 'maltese-beach', 'maltese-laptop'];

const ANIM = {
  miku: 'a-float',
  'dog-sushi': 'a-chomp',
  'bear-sushi': 'a-chomp d2',
  wreath: 'a-swing',
  'bear-winter': 'a-bounce',
  'maltese-tap': 'a-paw',
  'maltese-tan': 'a-chomp',
  'maltese-white': 'a-bounce',
  'maltese-pair': 'a-float',
  'maltese-plane': 'a-fly',
  'maltese-sleep': 'a-sleep',
  'maltese-moon': 'a-rock',
  'maltese-care': 'a-shiver',
  'maltese-hoodie': 'a-bounce',
  'maltese-airport': 'a-scoot',
  'maltese-beach': 'a-float',
  'maltese-laptop': 'a-type'
};

const stk = name => {
  if (currentTheme === 'maltese' && STK_DEFAULT.includes(name)) {
    const idx = STK_DEFAULT.indexOf(name);
    const mapped = ['maltese-plane', 'maltese-sleep', 'maltese-care', 'maltese-moon', 'maltese-hoodie'][idx] || 'maltese-plane';
    return `<img class="stk ${ANIM[mapped] || 'a-float'}" src="assets/stk-${mapped}.webp" alt="" draggable="false">`;
  }
  const ext = name === 'maltese-tap' ? 'gif' : 'webp';
  return `<img class="stk ${ANIM[name] || 'a-float'}" src="assets/stk-${name}.${ext}" alt="" draggable="false">`;
};

const randStk = () => {
  if (currentTheme === 'maltese') {
    return STK_MALTESE[Math.floor(Math.random() * STK_MALTESE.length)];
  }
  return STK_DEFAULT[Math.floor(Math.random() * STK_DEFAULT.length)];
};
const emptyMsg = t => `<div class="empty">${stk(randStk())}<p>${t}</p></div>`;

function burst(el, customIcons) {
  if (reduce) return;
  const r = el.getBoundingClientRect();
  const icons = customIcons || (currentTheme === 'maltese' ? ['♥', '🐾', '✦', '☀'] : ['♥', '✦', '♪', '✿']);
  const colors = currentTheme === 'maltese' ? ['#f59b42', '#59b8e6', '#ff85a1', '#ffd447'] : ['#ff74b8', '#35cdbf', '#ffd447', '#b49bff'];
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('span');
    s.className = 'spark'; s.textContent = icons[i % icons.length]; s.style.color = colors[i % colors.length];
    s.style.left = (r.left + r.width * (.2 + Math.random() * .6)) + 'px';
    s.style.top = (r.top + r.height * .35) + 'px';
    s.style.setProperty('--dx', (Math.random() * 130 - 65) + 'px');
    document.body.appendChild(s); setTimeout(() => s.remove(), 1100);
  }
}

/* 貼圖互相互動機制：點擊或靠近任一貼圖，螢幕邊緣的小雞毛與同組小夥伴會一起做出反應 */
let bubbleTimerL = 0, bubbleTimerR = 0;
function showBubble(side, text) {
  const el = side === 'left' ? $('#petBubbleLeft') : $('#petBubbleRight');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  if (side === 'left') {
    clearTimeout(bubbleTimerL);
    bubbleTimerL = setTimeout(() => el.classList.remove('show'), 2200);
  } else {
    clearTimeout(bubbleTimerR);
    bubbleTimerR = setTimeout(() => el.classList.remove('show'), 2200);
  }
}

const RIGHT_LINES = ['拍拍！看這裡 🐾', '汪汪！你好呀 ♥', '一起去旅行嗎 ✈', '拍拍螢幕～'];
const LEFT_LINES = ['收到！揮揮手 ✨', '小雞毛等等我～', '今天也要開心喔 ♥', '貼貼！🐾'];

function triggerPetInteraction(sourceSide, customText) {
  const leftPet = $('#edgePetLeft');
  const rightPet = $('#edgePetRight');
  if (!leftPet || !rightPet) return;

  const primary = sourceSide === 'left' ? leftPet : rightPet;
  const partner = sourceSide === 'left' ? rightPet : leftPet;

  primary.classList.remove('pat-react', 'wave-reply');
  void primary.offsetWidth;
  primary.classList.add('pat-react');
  burst(primary, ['🐾', '♥', '✦', '♪']);

  const rLine = customText || RIGHT_LINES[Math.floor(Math.random() * RIGHT_LINES.length)];
  const lLine = LEFT_LINES[Math.floor(Math.random() * LEFT_LINES.length)];
  showBubble(sourceSide, sourceSide === 'left' ? lLine : rLine);

  // 另一側的小夥伴延遲 260ms 做出呼應動作與愛心
  setTimeout(() => {
    partner.classList.remove('pat-react', 'wave-reply');
    void partner.offsetWidth;
    partner.classList.add('wave-reply');
    burst(partner, ['♥', '🐾', '✿', '✦']);
    showBubble(sourceSide === 'left' ? 'right' : 'left', sourceSide === 'left' ? rLine : lLine);
  }, 260);
}

$('#edgePetRight')?.addEventListener('click', e => {
  e.stopPropagation();
  triggerPetInteraction('right');
});
$('#edgePetLeft')?.addEventListener('click', e => {
  e.stopPropagation();
  triggerPetInteraction('left');
});

document.addEventListener('click', e => {
  if (e.target.closest('.edge-pet')) return;
  const s = e.target.closest('.stk'); if (!s) return;
  s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop');
  s.addEventListener('animationend', () => s.classList.remove('pop'), { once: true });
  burst(s);

  // 如果點擊的是成對貼圖（例如頁尾兩隻小狗），讓另一隻也跟著跳起來互動！
  const pair = s.closest('.pair');
  if (pair) {
    pair.querySelectorAll('.stk').forEach(sib => {
      if (sib !== s) {
        setTimeout(() => {
          sib.classList.remove('pop'); void sib.offsetWidth; sib.classList.add('pop');
          burst(sib, ['♥', '🐾']);
        }, 180);
      }
    });
  }
  // 同時讓螢幕邊緣的小雞毛拍打呼應
  triggerPetInteraction('right', '嘿嘿，被發現了 🐾');
});

/* ---------- 下雪 / 飄落粒子動畫 ---------- */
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
    r: 2 + Math.random() * 4, vy: .6 + Math.random() * 1.3, sw: Math.random() * 6.28, sa: .3 + Math.random() * .7, star: Math.random() < .25 };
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
  const isMaltese = currentTheme === 'maltese';
  for (const f of flakes) {
    f.y += f.vy; f.sw += .02; f.x += Math.sin(f.sw) * f.sa;
    if (f.y > innerHeight + 10) Object.assign(f, newFlake(false));
    if (f.x > innerWidth + 10) f.x = -10; else if (f.x < -10) f.x = innerWidth + 10;
    if (f.star) {
      ctx.lineWidth = 3.6; ctx.strokeStyle = isMaltese ? 'rgba(245,155,66,.75)' : 'rgba(70,120,190,.85)'; star(f.x, f.y, f.r);
      ctx.lineWidth = 1.5; ctx.strokeStyle = isMaltese ? '#fff5cc' : '#fff'; star(f.x, f.y, f.r);
    } else {
      ctx.lineWidth = 1.5; ctx.fillStyle = isMaltese ? '#fff9e6' : '#fff'; ctx.strokeStyle = isMaltese ? 'rgba(89,184,230,.75)' : 'rgba(70,120,190,.8)';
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
  let savedTheme = 'default'; try { savedTheme = localStorage.getItem('site_theme') || 'default'; } catch {}
  applyTheme(savedTheme, false);
})();

/* ---------- 路由 ---------- */
async function init() {
  try {
    const s = await load('site'); SITE = s;
    $('#siteTitle').textContent = s.title; $('#siteSub').textContent = s.subtitle || '';
    document.title = s.title;
    $('#foot').textContent = `© ${new Date().getFullYear()} ${s.title}`;
  } catch {}
  route();
}
const ROUTE_LEFT_STK = {
  posts: ['maltese-care', 'a-shiver', '感冒要多喝溫水喔 ☕'],
  diary: ['maltese-sleep', 'a-sleep', '寫完日記準備睡覺 Zzz'],
  music: ['maltese-hoodie', 'a-bounce', '跟著節奏一起搖擺 ♪'],
  works: ['maltese-beach', 'a-float', '幫作品拍張照 📷'],
  guest: ['maltese-airport', 'a-scoot', '歡迎來留言板玩 🧳']
};

function route() {
  stopBoard(); if (cleanup) { cleanup(); cleanup = null; }
  const r = (location.hash.replace('#/', '') || 'posts').split('?')[0];
  document.querySelectorAll('nav a[data-r]').forEach(a => {
    if (a.dataset.r === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const edgeLeft = $('#edgeImgLeft');
  const pair = ROUTE_LEFT_STK[r] || ROUTE_LEFT_STK.posts;
  if (edgeLeft) {
    edgeLeft.src = `assets/stk-${pair[0]}.webp`;
    edgeLeft.className = `stk ${pair[1]}`;
  }
  ({ posts: showPosts, diary: showDiary, music: showMusic, works: showWorks, guest: showGuest }[r] || showPosts)();
}
window.addEventListener('hashchange', route);

/* ---------- 廣告牆：每 5 秒自動輪播最新貼文 ---------- */
let board = null;
function stopBoard() { if (board) { cancelAnimationFrame(board.raf); board = null; } }
function boardHTML(list) {
  const pool = currentTheme === 'maltese' ? STK_MALTESE : STK_DEFAULT;
  if (!list.length) return `<section class="board"><div class="viewport"><div class="slide sl0 on"><div class="sl-body"><span class="chip">歡迎光臨</span><h2 class="sl-title">${esc($('#siteTitle').textContent)}</h2><p class="sl-text">還沒有貼文，到後台發佈第一則吧。</p></div>${stk(pool[0])}</div></div></section>`;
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
      ${stk(pool[i % pool.length])}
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
    shown = items; page = 1;
    const top = items.slice(0, 5);
    view.innerHTML = boardHTML(top) + (items.length ? `<h2 class="sec-t" id="allT">全部貼文<small>共 ${items.length} 則</small></h2><div id="wallBox"></div>` : '');
    if (items.length) renderWall();
    startBoard(top.length);
  } catch { view.innerHTML = '<p class="empty">貼文載入失敗，請稍後再試。</p>'; }
}
const PER = 8;
function pagerHTML(pages, cur = page, attr = 'pg') {
  if (pages < 2) return '';
  const a = Math.max(1, Math.min(cur - 2, pages - 4)), b = Math.min(pages, a + 4), nums = [];
  for (let i = a; i <= b; i++) nums.push(i);
  return `<div class="pager" role="navigation" aria-label="分頁">
    <button class="round" data-${attr}="prev" aria-label="上一頁" ${cur === 1 ? 'disabled' : ''}>‹</button>
    ${nums.map(n => `<button class="pgn${n === cur ? ' on' : ''}" data-${attr}="${n}" ${n === cur ? 'aria-current="page"' : ''}>${n}</button>`).join('')}
    <button class="round" data-${attr}="next" aria-label="下一頁" ${cur === pages ? 'disabled' : ''}>›</button>
  </div>`;
}
function renderWall() {
  const pages = Math.ceil(shown.length / PER); page = Math.min(Math.max(page, 1), pages);
  const start = (page - 1) * PER;
  $('#wallBox').innerHTML = `<div class="wall">${shown.slice(start, start + PER).map((p, i) => cardHTML(p, start + i)).join('')}</div>${pagerHTML(pages)}`;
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
  const gp = e.target.closest('[data-gp]');
  if (gp) { const v = gp.dataset.gp; gbPage = v === 'prev' ? gbPage - 1 : v === 'next' ? gbPage + 1 : +v; renderGuestList(); $('#gbT').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return; }
  const o = e.target.closest('[data-open]'); if (o) { openPost(+o.dataset.open); return; }
  const c = e.target.closest('[data-i]'); if (c) { openPost(+c.dataset.i); return; }
  const pg = e.target.closest('[data-pg]');
  if (pg) {
    const v = pg.dataset.pg; page = v === 'prev' ? page - 1 : v === 'next' ? page + 1 : +v;
    renderWall(); $('#allT').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); return;
  }
  const dr = e.target.closest('[data-dr]');
  if (dr) {
    const sec = dr.closest('.drawer'), open = !sec.classList.contains('open');
    if (open && !multiOpen) view.querySelectorAll('.drawer.open').forEach(o => setDrawer(o, false));
    setDrawer(sec, open);
    if (open) setTimeout(() => sec.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 340);
  }
});
view.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('[data-i]'); if (c) { e.preventDefault(); openPost(+c.dataset.i); } } });

/* ---------- 日記 ---------- */
async function showDiary() {
  view.innerHTML = emptyMsg('載入中…');
  let data;
  try { data = await load('diary'); } catch { view.innerHTML = '<p class="empty">日記載入失敗。</p>'; return; }
  if (!data.salt || !data.entries.length) { view.innerHTML = emptyMsg('這本日記還是空白的。'); return; }
  if (diaryKey) return renderDiary(data);
  try { localStorage.removeItem('diary_lock'); } catch {}
  const hint = SITE.diaryHint === undefined ? '最重要的人的生日' : String(SITE.diaryHint || '').trim();
  view.innerHTML = `
    <form class="cover gingham" id="lockForm">
      ${stk('bear-winter')}
      <div class="hint-pop" id="hintPop" role="status" hidden></div>
      <div class="panel">
        <h2>我的日記</h2>
        <p>輸入通關密語，才能翻開這一本。</p>
        <input type="password" id="pass" placeholder="通關密語" autocomplete="off" aria-label="通關密語">
        <button id="go">翻開</button>
        <div class="err" id="lockErr" role="alert"></div>
      </div>
    </form>`;
  $('#lockForm').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#go'), pop = $('#hintPop'); btn.disabled = true; btn.textContent = '驗證中…'; $('#lockErr').textContent = ''; pop.hidden = true;
    try {
      const key = await deriveKey($('#pass').value, data.salt, data.iter);
      await decryptJSON(key, data.check);
      diaryKey = key; renderDiary(data);
    } catch {
      $('#lockErr').textContent = '密語不正確，再試一次。';
      if (hint) { pop.textContent = '提示：' + hint; pop.hidden = false; pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show'); }
      btn.disabled = false; btn.textContent = '翻開'; $('#pass').select();
    }
  };
}
function weekdayOf(date) {
  const [y, m, d] = (date || '').split('-').map(Number);
  const t = new Date(y, (m || 1) - 1, d || 1);
  return isNaN(t) ? '' : t.toLocaleDateString('zh-TW', { weekday: 'long' });
}
async function renderDiary(data) {
  const list = [];
  for (const en of data.entries) { try { list.push({ id: en.id, ...(await decryptJSON(diaryKey, en)) }); } catch {} }
  if (!list.length) { view.innerHTML = emptyMsg('這本日記還是空白的。'); return; }
  list.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.id.localeCompare(b.id));
  const days = new Map();
  for (const d of list) { const k = d.date || '未標日期'; if (!days.has(k)) days.set(k, []); days.get(k).push(d); }
  const pages = [...days.entries()].map(([date, items]) => ({ date, items }));
  let cur = pages.length - 1, busy = false;
  const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d), ts = d => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
  const real = pages.filter(p => isDate(p.date)), minD = real.length ? real[0].date : '', maxD = real.length ? real[real.length - 1].date : '';
  const opt = pages.map((p, i) => {
    const [, m, d] = p.date.split('-'); const t = (p.items[0].title || p.items[0].text || '').replace(/\s+/g, ' ').slice(0, 12);
    return `<option value="${i}">${esc(m && d ? m + '/' + d : p.date)}（${esc(weekdayOf(p.date).replace('星期', '週'))}）${esc(t)}</option>`;
  }).join('');
  view.innerHTML = `
    <div class="book"><div class="leaf" id="leaf" tabindex="0" aria-live="polite"></div></div>
    <div class="bookbar">
      <button class="round" id="dPrev" aria-label="上一頁（較早的日記）">‹</button>
      <div class="bk-mid"><select id="dJump" aria-label="跳到某一天">${opt}</select><span id="dNum"></span></div>
      <button class="round" id="dNext" aria-label="下一頁（較新的日記）">›</button>
    </div>
    <div class="bookfind">
      <label>跳到日期<input type="date" id="dDate" min="${minD}" max="${maxD}"></label>
      <button class="ghost" id="dFirst">最早</button><button class="ghost" id="dLast">最新</button>
      <span id="dMsg" role="status"></span>
    </div>
    <p class="tip">一天一頁：按左右箭頭、左右滑動或用鍵盤方向鍵就能翻頁</p><div class="pair" style="justify-content:center;margin-top:14px">${stk('maltese-sleep')}${stk('maltese-moon')}</div>`;
  const leaf = $('#leaf');
  const fill = () => {
    const p = pages[cur], [y, m, d] = p.date.split('-');
    leaf.innerHTML = `
      <div class="pg-head"><b>${esc(d || '')}</b><span>${esc(y || '')} 年 ${esc(m || '')} 月 · ${esc(weekdayOf(p.date))}</span></div>
      <div class="pg-body">${p.items.map(e => `<div class="pg-entry">${e.title ? `<h3>${esc(e.title)}</h3>` : ''}<div class="text">${esc(e.text)}</div></div>`).join('')}</div>
      <div class="pg-no">— ${cur + 1} —</div>`;
    $('#dJump').value = cur; if (isDate(p.date)) $('#dDate').value = p.date; $('#dNum').textContent = `第 ${cur + 1} 頁 / 共 ${pages.length} 頁`;
    $('#dPrev').disabled = cur === 0; $('#dNext').disabled = cur === pages.length - 1;
  };
  const flip = to => {
    if (busy || to === cur || to < 0 || to >= pages.length) return;
    busy = true; const fwd = to > cur;
    leaf.classList.add(fwd ? 'out-next' : 'out-prev');
    setTimeout(() => {
      cur = to; fill();
      leaf.classList.remove('out-next', 'out-prev');
      leaf.classList.add(fwd ? 'in-next' : 'in-prev'); void leaf.offsetWidth; leaf.classList.remove('in-next', 'in-prev');
      busy = false; window.scrollTo({ top: Math.max(0, view.getBoundingClientRect().top + scrollY - 80), behavior: 'auto' });
    }, 240);
  };
  $('#dPrev').onclick = () => flip(cur - 1);
  $('#dNext').onclick = () => flip(cur + 1);
  $('#dJump').onchange = e => flip(+e.target.value);
  $('#dFirst').onclick = () => { $('#dMsg').textContent = ''; flip(0); };
  $('#dLast').onclick = () => { $('#dMsg').textContent = ''; flip(pages.length - 1); };
  $('#dDate').onchange = e => {
    const v = e.target.value, msg = $('#dMsg'); if (!isDate(v)) return;
    const hit = pages.findIndex(p => p.date === v);
    if (hit >= 0) { msg.textContent = ''; flip(hit); return; }
    let best = -1, bd = Infinity;
    pages.forEach((p, i) => { if (!isDate(p.date)) return; const dd = Math.abs(ts(p.date) - ts(v)); if (dd < bd || (dd === bd && ts(p.date) < ts(pages[best].date))) { bd = dd; best = i; } });
    if (best < 0) return;
    const f = d => d.slice(5).replace('-', '/');
    msg.textContent = `${f(v)} 沒有寫日記，已跳到最接近的 ${f(pages[best].date)}。`;
    if (best === cur) $('#dDate').value = pages[best].date; else flip(best);
  };
  const bk = view.querySelector('.book'); let sx = null, sy = null;
  bk.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  bk.addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 55 && Math.abs(e.clientY - sy) < 45) flip(cur + (e.clientX < sx ? 1 : -1)); sx = null; });
  const key = e => { if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return; if (e.key === 'ArrowLeft') flip(cur - 1); else if (e.key === 'ArrowRight') flip(cur + 1); };
  document.addEventListener('keydown', key); cleanup = () => document.removeEventListener('keydown', key);
  fill();
}

/* ---------- 音樂（依曲風分類） ---------- */
async function showMusic() {
  view.innerHTML = emptyMsg('載入中…');
  try { musicItems = (await load('music')).items; renderMusic(); }
  catch { view.innerHTML = '<p class="empty">音樂載入失敗。</p>'; }
}
let multiOpen = false;
function setDrawer(sec, open) {
  if (sec.classList.contains('open') === open) return;
  sec.classList.toggle('open', open);
  sec.querySelector('.dr-btn').setAttribute('aria-expanded', open);
  sec.querySelector('.dr-in').inert = !open;
  if (!open) sec.classList.add('seen');
}
function renderMusic() {
  multiOpen = false;
  const head = `<div class="mhead"><div><h2>音樂分享</h2><p>點開抽屜看歌，看完可以收起來。</p></div><div class="pair">${stk('maltese-hoodie')}${stk('miku')}</div></div>`;
  if (!musicItems.length) { view.innerHTML = head + emptyMsg('還沒有分享的音樂。'); return; }
  const groups = new Map();
  for (const s of musicItems) { const g = (s.genre || '').trim() || '未分類'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s); }
  const names = [...groups.keys()].sort((a, b) => (a === '未分類') - (b === '未分類'));
  const song = s => `
    <section class="song">
      <header><span class="ic" aria-hidden="true">♪</span><div>${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.note ? `<p class="note-t">${esc(s.note)}</p>` : ''}</div></header>
      <iframe src="https://open.spotify.com/embed/${esc(s.kind)}/${esc(s.sid)}" height="${s.kind === 'track' || s.kind === 'episode' ? 80 : 152}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(s.title || 'Spotify')}"></iframe>
      <a class="alt" href="https://open.spotify.com/${esc(s.kind)}/${esc(s.sid)}" target="_blank" rel="noopener">看不到播放鍵？在 Spotify 開啟</a>
    </section>`;
  const drawer = (g, i) => `
    <section class="drawer${i === 0 ? ' open' : ''}">
      <h2 class="dr-h"><button class="dr-btn" data-dr aria-expanded="${i === 0}" aria-controls="dr-${i}">
        <span class="ic" aria-hidden="true">♪</span><span class="dr-name">${esc(g)}</span><small>${groups.get(g).length} 首</small>
        <span class="dr-right"><span class="dr-seen">✓ 已看過</span><span class="chev" aria-hidden="true">⌄</span></span>
      </button></h2>
      <div class="dr-body" id="dr-${i}"><div class="dr-in"${i === 0 ? '' : ' inert'}><div class="songs">${groups.get(g).map(song).join('')}</div></div></div>
    </section>`;
  view.innerHTML = head + `
    <div class="dr-tools">
      <button class="ghost" id="drAll">全部展開</button><button class="ghost" id="drNone">全部收合</button>
      <label class="multi"><input type="checkbox" id="drMulti"> 同時展開多個</label>
    </div>` + names.map(drawer).join('')
    + '<p class="tip">登入 Spotify 的瀏覽器可以在這裡聽完整歌曲；未登入時只能試聽 30 秒。收起抽屜時，正在播放的歌不會中斷。</p>';
  $('#drAll').onclick = () => { multiOpen = true; $('#drMulti').checked = true; view.querySelectorAll('.drawer').forEach(d => setDrawer(d, true)); };
  $('#drNone').onclick = () => view.querySelectorAll('.drawer').forEach(d => setDrawer(d, false));
  $('#drMulti').onchange = e => { multiOpen = e.target.checked; };
}
/* ---------- 我的作品 ---------- */
async function showWorks() {
  view.innerHTML = emptyMsg('作品載入中…');
  try {
    const data = await load('works');
    const items = data.items || [];
    if (!items.length) { view.innerHTML = `<div class="mhead"><div><h2>我的作品</h2><p>收藏每一份創作與靈感。</p></div>${stk('miku')}</div>` + emptyMsg('目前還沒有作品。'); return; }
    view.innerHTML = `<div class="mhead"><div><h2>我的作品</h2><p>畫下的每一筆，都是值得收藏的作品。</p></div><div class="pair">${stk('maltese-beach')}${stk('maltese-laptop')}</div></div>
      <div class="art-grid">${items.map((w,i)=>`<article class="art-card" data-art="${i}">
        <button class="art-image" type="button" aria-label="查看作品：${esc(w.title || '未命名作品')}"><img src="${esc(w.src)}" alt="${esc(w.title || '作品圖片')}" loading="lazy"></button>
        <div class="art-caption"><h3>${esc(w.title || '未命名作品')}</h3>${w.description ? `<p>${esc(w.description)}</p>` : ''}</div>
      </article>`).join('')}</div>`;
    view.querySelectorAll('[data-art]').forEach(el => el.onclick = () => {
      const w = items[+el.dataset.art];
      $('#dlgBody').innerHTML = `<h2>${esc(w.title || '未命名作品')}</h2>${w.description ? `<p class="text">${esc(w.description)}</p>` : ''}<div class="media"><img src="${esc(w.src)}" alt="${esc(w.title || '作品圖片')}"></div>`;
      $('#dlg').showModal();
    });
  } catch { view.innerHTML = emptyMsg('作品載入失敗。'); }
}
/* ---------- 留言板 ---------- */
const GB_PER = 10;
let gbItems = [], gbPage = 1;
const fmtDT = iso => { const t = new Date(iso); return isNaN(t) ? esc(iso) : t.toLocaleString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); };
async function gbCall(body) {
  const api = SITE.guestbookApi, ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = body
      ? await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctrl.signal })
      : await fetch(api + (api.includes('?') ? '&' : '?') + 't=' + Date.now(), { signal: ctrl.signal });
    return await r.json();
  } finally { clearTimeout(to); }
}
function renderGuestList() {
  const box = $('#gbList'); if (!box) return;
  const n = gbItems.length, pages = Math.max(1, Math.ceil(n / GB_PER)); gbPage = Math.min(Math.max(gbPage, 1), pages);
  const nEl = $('#gbN'); if (nEl) nEl.textContent = `共 ${n} 則`;
  if (!n) { box.innerHTML = emptyMsg('還沒有留言，當第一個留言的人吧！'); return; }
  const start = (gbPage - 1) * GB_PER;
  box.innerHTML = gbItems.slice(start, start + GB_PER).map((m, i) => {
    const who = (m.name || '').trim(), anon = !who;
    return `<article class="gb-card c${(start + i) % 4}">
      <header><span class="gb-av" aria-hidden="true">${anon ? '?' : esc([...who][0])}</span>
        <div><b class="gb-who">${anon ? '匿名' : esc(who)}</b><time datetime="${esc(m.time)}">${fmtDT(m.time)}</time></div></header>
      <p class="text">${esc(m.message)}</p>
    </article>`;
  }).join('') + pagerHTML(pages, gbPage, 'gp');
}
async function showGuest() {
  const head = `<div class="mhead"><div><h2>留言板</h2><p>歡迎留下想說的話，可以署名，也可以匿名。</p></div><div class="pair">${stk('maltese-care')}${stk('maltese-airport')}</div></div>`;
  if (!SITE.guestbookApi) { view.innerHTML = head + emptyMsg('留言板還在準備中，稍後再來看看。'); return; }
  let savedName = ''; try { savedName = localStorage.getItem('gb_name') || ''; } catch {}
  view.innerHTML = head + `
    <form class="gb-form" id="gbForm" autocomplete="off">
      <div class="gb-row">
        <label class="gb-name">你是誰<input id="gbName" maxlength="20" placeholder="暱稱（可不填）" value="${esc(savedName)}"></label>
        <label class="gb-anon"><input type="checkbox" id="gbAnon"> 匿名留言</label>
      </div>
      <label>想說的話<textarea id="gbMsg" maxlength="500" placeholder="寫下你想說的話…"></textarea></label>
      <input class="hp" id="gbHp" tabindex="-1" aria-hidden="true" autocomplete="off">
      <div class="gb-foot"><span id="gbCount">0 / 500</span><button id="gbSend">送出留言</button></div>
      <div class="err" id="gbErr" role="alert"></div><div class="ok" id="gbOk" role="status"></div>
    </form>
    <h2 class="sec-t" id="gbT">所有留言<small id="gbN"></small></h2>
    <div id="gbList">${emptyMsg('載入中…')}</div>`;
  const form = $('#gbForm');
  $('#gbAnon').onchange = e => { $('#gbName').disabled = e.target.checked; };
  $('#gbMsg').oninput = e => { $('#gbCount').textContent = `${e.target.value.length} / 500`; };
  form.onsubmit = async e => {
    e.preventDefault();
    const err = $('#gbErr'), ok = $('#gbOk'); err.textContent = ''; ok.textContent = '';
    const msg = $('#gbMsg').value.trim();
    if (!msg) { err.textContent = '請先寫點內容再送出。'; return; }
    let last = 0; try { last = Number(localStorage.getItem('gb_last') || 0); } catch {}
    const wait = Math.ceil((last + 15000 - Date.now()) / 1000);
    if (wait > 0) { err.textContent = `請等 ${wait} 秒後再留言。`; return; }
    const btn = $('#gbSend'); btn.disabled = true; btn.textContent = '送出中…';
    try {
      const anon = $('#gbAnon').checked, name = anon ? '' : $('#gbName').value.trim();
      const r = await gbCall({ action: 'post', name, message: msg, hp: $('#gbHp').value });
      if (!r.ok) throw new Error(r.error || '送出失敗');
      try { localStorage.setItem('gb_last', String(Date.now())); if (!anon) localStorage.setItem('gb_name', name); } catch {}
      $('#gbMsg').value = ''; $('#gbCount').textContent = '0 / 500'; ok.textContent = '已送出，謝謝你的留言！';
      const st = view.querySelector('.mhead .stk'); if (st) st.click();
      if (r.item) { gbItems.unshift(r.item); gbPage = 1; renderGuestList(); }
    } catch (ex) {
      err.textContent = ex.message && !/fetch|abort|network/i.test(ex.message) ? ex.message : '送出失敗，請稍後再試。';
    }
    btn.disabled = false; btn.textContent = '送出留言';
  };
  try {
    const r = await gbCall(); if (!r.ok) throw new Error();
    gbItems = r.items || []; gbPage = 1; renderGuestList();
  } catch { const box = $('#gbList'); if (box) box.innerHTML = '<p class="empty">留言載入失敗，請稍後再試。</p>'; }
}
init();
