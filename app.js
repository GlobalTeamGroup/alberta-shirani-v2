// ============================================================
//  ТОЧКА СБОРКИ — Alberta Shirani v2
//  Single-video ScrollCanvas Engine
//  240 frames · 6 sections · Woman_transforms1.mp4
// ============================================================

const TOTAL_FRAMES  = 240;
const FRAME_LERP    = 0.055;       // плавность догона кадра
const CONCURRENCY   = 32;
const SNAP_DURATION = 1500;
const SNAP_COOLDOWN = 200;
const WHEEL_THRESH  = 30;
const isMobile      = innerWidth < 768;
const FRAME_DIR     = isMobile ? 'frames-mobile' : 'frames-webp';

// ── DOM ──
const canvas  = document.getElementById('gl-canvas');
const ctx     = canvas.getContext('2d');
const pCanvas = document.getElementById('particle-canvas');
const pCtx    = pCanvas.getContext('2d');
const pages   = Array.from(document.querySelectorAll('.page'));
const navLinks    = document.querySelectorAll('#nav-links .nav-link');
const drawerLinks = document.querySelectorAll('#drawer-links .drawer-link');

// ── Resize ──
function resizeCanvases() {
  canvas.width   = innerWidth;  canvas.height  = innerHeight;
  pCanvas.width  = innerWidth;  pCanvas.height = innerHeight;
}
resizeCanvases();
window.addEventListener('resize', () => {
  resizeCanvases();
  snapToPage(currentPage, false);
});

// ── Frame state ──
const frames = new Array(TOTAL_FRAMES);
let loadedCount  = 0;
let isReady      = false;
let canvasFrame  = 0;
let targetFrame  = 0;

// ── Snap state ──
let currentPage    = 0;
let isSnapping     = false;
let snapFrom       = 0;
let snapTo         = 0;
let snapStartTime  = 0;
let lastSnapTime   = 0;
let wheelAccum     = 0;

// ============================================================
//  LOADER
// ============================================================
const loaderEl = document.createElement('div');
loaderEl.id = 'loader';
loaderEl.innerHTML = `
  <div class="loader-inner">
    <div class="loader-mono">AS</div>
    <div class="loader-title">ТОЧКА СБОРКИ</div>
    <div class="loader-bar-wrap"><div class="loader-bar" id="loader-bar"></div></div>
    <div class="loader-pct" id="loader-pct">0%</div>
  </div>`;
document.body.appendChild(loaderEl);

const loaderCSS = document.createElement('style');
loaderCSS.textContent = `
  #loader {
    position:fixed; inset:0; z-index:9999;
    background:#08060a;
    display:flex; align-items:center; justify-content:center;
    transition:opacity 0.9s ease;
  }
  #loader.fade-out { opacity:0; pointer-events:none; }
  .loader-inner { text-align:center; display:flex; flex-direction:column; align-items:center; gap:16px; }
  .loader-mono {
    font-family:'Cormorant Garamond',serif;
    font-size:2.8rem; font-weight:300; letter-spacing:0.08em;
    color:#c9a84c; width:80px; height:80px; border-radius:50%;
    border:1px solid rgba(201,168,76,0.3);
    display:flex; align-items:center; justify-content:center;
    animation:lpulse 2s ease-in-out infinite;
  }
  .loader-title { font-family:'Jost',sans-serif; font-size:0.58rem; font-weight:300; letter-spacing:0.45em; text-transform:uppercase; color:rgba(201,168,76,0.5); }
  .loader-bar-wrap { width:220px; height:1px; background:rgba(201,168,76,0.15); border-radius:1px; overflow:hidden; }
  .loader-bar { height:100%; width:0%; background:linear-gradient(90deg,#c9a84c,#e8c97a); border-radius:1px; transition:width 0.12s; }
  .loader-pct { font-size:0.65rem; font-weight:300; color:rgba(201,168,76,0.5); letter-spacing:0.15em; }
  @keyframes lpulse { 0%,100%{opacity:.5;transform:scale(.96)} 50%{opacity:1;transform:scale(1)} }
`;
document.head.appendChild(loaderCSS);

// ── Scroll-hint new style ──
const shCSS = document.createElement('style');
shCSS.textContent = `
  .scroll-hint {
    position:absolute; bottom:2.5rem; left:50%;
    transform:translateX(-50%);
    display:flex; flex-direction:column; align-items:center; gap:0.5rem;
    opacity:0; animation:fadeHint 1s ease 2s forwards;
  }
  .scroll-line {
    width:1px; height:60px;
    background:linear-gradient(to bottom, rgba(201,168,76,0.8), transparent);
    animation:scrollLine 1.8s ease-in-out infinite;
  }
  .scroll-hint span {
    font-family:'Jost',sans-serif; font-size:0.5rem;
    letter-spacing:0.35em; text-transform:uppercase;
    color:rgba(201,168,76,0.5);
  }
  @keyframes scrollLine { 0%{transform:scaleY(0);transform-origin:top} 50%{transform:scaleY(1);transform-origin:top} 51%{transform:scaleY(1);transform-origin:bottom} 100%{transform:scaleY(0);transform-origin:bottom} }
  @keyframes fadeHint { to{opacity:1} }
  .page.is-active:not([data-index="0"]) .scroll-hint { display:none; }
`;
document.head.appendChild(shCSS);

// ============================================================
//  FRAME LOADING
// ============================================================
function frameName(i) {
  return `${FRAME_DIR}/frame_${String(i + 1).padStart(6, '0')}.webp`;
}

async function loadFrame(idx) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      frames[idx] = img;
      loadedCount++;
      if (loadedCount === 1) { isReady = true; drawFrame(0); }
      const pct   = Math.round((loadedCount / TOTAL_FRAMES) * 100);
      const bar   = document.getElementById('loader-bar');
      const pctEl = document.getElementById('loader-pct');
      if (bar)   bar.style.width   = pct + '%';
      if (pctEl) pctEl.textContent = pct + '%';
      resolve();
    };
    img.onerror = () => { frames[idx] = null; loadedCount++; resolve(); };
    img.src = frameName(idx);
  });
}

async function loadAllFrames() {
  const queue = Array.from({ length: TOTAL_FRAMES }, (_, i) => i);
  async function worker() {
    while (queue.length > 0) await loadFrame(queue.shift());
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
}

loadAllFrames().then(() => {
  isReady = true;
  const loader = document.getElementById('loader');
  if (loader) {
    loader.classList.add('fade-out');
    setTimeout(() => loader.remove(), 1000);
  }
});

// ============================================================
//  DRAW FRAME
// ============================================================
function drawFrame(idx) {
  const img = frames[Math.max(0, Math.min(idx, TOTAL_FRAMES - 1))];
  if (!img) return;
  const W = canvas.width, H = canvas.height;
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;
  const x = (W - iw) / 2, y = (H - ih) / 2;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, x, y, iw, ih);

  // Виньет — радиальный
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, H * 0.1, W * 0.5, H * 0.5, H * 0.9);
  vig.addColorStop(0, 'rgba(8,6,10,0)');
  vig.addColorStop(1, 'rgba(8,6,10,0.78)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

  // Градиент снизу
  const bot = ctx.createLinearGradient(0, H * 0.5, 0, H);
  bot.addColorStop(0, 'rgba(8,6,10,0)');
  bot.addColorStop(1, 'rgba(8,6,10,0.90)');
  ctx.fillStyle = bot; ctx.fillRect(0, H * 0.5, W, H * 0.5);

  // Градиент сверху
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.2);
  top.addColorStop(0, 'rgba(8,6,10,0.65)');
  top.addColorStop(1, 'rgba(8,6,10,0)');
  ctx.fillStyle = top; ctx.fillRect(0, 0, W, H * 0.2);
}

// ============================================================
//  EASING
// ============================================================
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ============================================================
//  CUSTOM SNAP SCROLL
// ============================================================
function getPageY(idx) {
  return pages[idx] ? pages[idx].getBoundingClientRect().top + window.scrollY : 0;
}

function snapToPage(idx, animate = true) {
  const clipped = Math.max(0, Math.min(idx, pages.length - 1));
  const targetY = getPageY(clipped);
  if (!animate) {
    window.scrollTo({ top: targetY, behavior: 'instant' });
    currentPage = clipped;
    updateFrameTarget();
    activatePage(clipped);
    return;
  }
  snapFrom      = window.scrollY;
  snapTo        = targetY;
  snapStartTime = performance.now();
  isSnapping    = true;
  currentPage   = clipped;
  lastSnapTime  = performance.now();
  activatePage(clipped);
}

function tickSnap(now) {
  if (!isSnapping) return;
  const elapsed  = now - snapStartTime;
  const progress = Math.min(elapsed / SNAP_DURATION, 1);
  const eased    = easeInOutCubic(progress);
  window.scrollTo({ top: snapFrom + (snapTo - snapFrom) * eased, behavior: 'instant' });
  updateFrameTarget();
  if (progress >= 1) {
    isSnapping = false;
    window.scrollTo({ top: snapTo, behavior: 'instant' });
    updateFrameTarget();
  }
}

function updateFrameTarget() {
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  const progress  = maxScroll > 0 ? window.scrollY / maxScroll : 0;
  targetFrame     = progress * (TOTAL_FRAMES - 1);
}

function activatePage(idx) {
  pages.forEach((p, i) => p.classList.toggle('is-active', i === idx));
  navLinks.forEach((l, i)    => l.classList.toggle('active', i === idx - 1));
  drawerLinks.forEach((l, i) => l.classList.toggle('active', i === idx - 1));
}

// ── Wheel ──
window.addEventListener('wheel', (e) => {
  e.preventDefault();
  const now = performance.now();
  if (now - lastSnapTime < SNAP_COOLDOWN) return;
  wheelAccum += e.deltaY;
  if (Math.abs(wheelAccum) >= WHEEL_THRESH) {
    const dir  = wheelAccum > 0 ? 1 : -1;
    wheelAccum = 0;
    const next = Math.max(0, Math.min(currentPage + dir, pages.length - 1));
    if (next !== currentPage) snapToPage(next, true);
    else lastSnapTime = now;
  }
}, { passive: false });

// ── Touch ──
let touchStartY = 0;
window.addEventListener('touchstart', e => { touchStartY = e.touches[0].clientY; }, { passive: true });
window.addEventListener('touchend', e => {
  const delta = touchStartY - e.changedTouches[0].clientY;
  if (Math.abs(delta) < 40) return;
  const next = Math.max(0, Math.min(currentPage + (delta > 0 ? 1 : -1), pages.length - 1));
  if (next !== currentPage) snapToPage(next, true);
}, { passive: true });

// ── Keyboard ──
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); if (currentPage < pages.length - 1) snapToPage(currentPage + 1, true); }
  else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); if (currentPage > 0) snapToPage(currentPage - 1, true); }
  else if (e.key === 'Home') { e.preventDefault(); snapToPage(0, true); }
  else if (e.key === 'End')  { e.preventDefault(); snapToPage(pages.length - 1, true); }
});

window.addEventListener('scroll', () => { if (!isSnapping) updateFrameTarget(); }, { passive: true });

// ============================================================
//  PARTICLES
// ============================================================
const PARTICLE_COUNT = 40;
const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
  x:     Math.random() * innerWidth,
  y:     Math.random() * innerHeight,
  vx:    (Math.random() - 0.5) * 0.18,
  vy:   -(Math.random() * 0.25 + 0.04),
  r:     Math.random() * 1.5 + 0.3,
  alpha: Math.random() * 0.35 + 0.07,
  gold:  Math.random() > 0.35,
}));

function drawParticles() {
  pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
  particles.forEach(p => {
    p.x += p.vx; p.y += p.vy;
    if (p.x < 0) p.x = pCanvas.width;
    if (p.x > pCanvas.width) p.x = 0;
    if (p.y < 0) { p.y = pCanvas.height; p.vy = -(Math.random() * 0.25 + 0.04); }
    pCtx.beginPath();
    pCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    pCtx.fillStyle = p.gold ? `rgba(201,168,76,${p.alpha})` : `rgba(255,248,235,${p.alpha * 0.45})`;
    pCtx.fill();
  });
}

// ============================================================
//  RAF LOOP
// ============================================================
function animate(now) {
  requestAnimationFrame(animate);
  tickSnap(now);
  canvasFrame += (targetFrame - canvasFrame) * FRAME_LERP;
  if (isReady) drawFrame(Math.round(canvasFrame));
  drawParticles();
}
requestAnimationFrame(animate);

// ============================================================
//  INTERSECTION OBSERVER
// ============================================================
const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (!entry.isIntersecting || isSnapping) return;
    const idx = pages.indexOf(entry.target);
    if (idx !== currentPage) { currentPage = idx; activatePage(idx); }
  });
}, { root: null, rootMargin: '-45% 0px -45% 0px' });
pages.forEach(p => observer.observe(p));

// ============================================================
//  NAV CLICKS
// ============================================================
document.querySelectorAll('[data-scroll]').forEach(el => {
  el.addEventListener('click', e => {
    e.preventDefault();
    snapToPage(parseInt(el.dataset.scroll), true);
    document.getElementById('nav-drawer').hidden = true;
    document.getElementById('nav-scrim').hidden  = true;
    wheelAccum = 0;
  });
});

// ── Burger ──
document.getElementById('burger').addEventListener('click', () => {
  document.getElementById('nav-drawer').hidden = false;
  document.getElementById('nav-scrim').hidden  = false;
});
document.getElementById('drawer-close').addEventListener('click', () => {
  document.getElementById('nav-drawer').hidden = true;
  document.getElementById('nav-scrim').hidden  = true;
});
document.getElementById('nav-scrim').addEventListener('click', () => {
  document.getElementById('nav-drawer').hidden = true;
  document.getElementById('nav-scrim').hidden  = true;
});

// ── Navbar opacity ──
window.addEventListener('scroll', () => {
  document.getElementById('navbar').style.background =
    window.scrollY > 80 ? 'rgba(8,6,10,0.97)' : 'rgba(8,6,10,0.85)';
}, { passive: true });

// ── FAQ ──
document.querySelectorAll('.faq-q').forEach(btn => {
  btn.addEventListener('click', () => {
    const isOpen = btn.getAttribute('aria-expanded') === 'true';
    document.querySelectorAll('.faq-q').forEach(b => {
      b.setAttribute('aria-expanded', 'false');
      const a = b.nextElementSibling; if (a) a.classList.remove('open');
    });
    if (!isOpen) {
      btn.setAttribute('aria-expanded', 'true');
      const a = btn.nextElementSibling; if (a) a.classList.add('open');
    }
  });
});

// ── INIT ──
activatePage(0);
