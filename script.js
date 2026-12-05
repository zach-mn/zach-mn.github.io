// ════════════════════════════════════════════════════
// zachmn.com — light interaction layer
// ════════════════════════════════════════════════════

// ── Scroll reveal (staggered via --rd in CSS) ────────
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.15 }
);

document.querySelectorAll('[data-reveal]').forEach((el) => revealObserver.observe(el));

// ── Header hairline on scroll ────────────────────────
const header = document.querySelector('.site-header');
let scrollTicking = false;

function updateHeader() {
  header.classList.toggle('scrolled', window.scrollY > 8);
  scrollTicking = false;
}

window.addEventListener('scroll', () => {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(updateHeader);
  }
}, { passive: true });
updateHeader();

// ── Mobile menu ──────────────────────────────────────
const navToggle = document.querySelector('.nav-toggle');

navToggle.addEventListener('click', () => {
  const open = document.body.classList.toggle('menu-open');
  navToggle.setAttribute('aria-expanded', String(open));
});

document.querySelectorAll('.nav-links a').forEach((link) => {
  link.addEventListener('click', () => {
    document.body.classList.remove('menu-open');
    navToggle.setAttribute('aria-expanded', 'false');
  });
});

// ── Hero contours ────────────────────────────────────
// Topographic lines traced with marching squares over a slowly drifting
// field; the pointer raises a hill. Animates only while visible, and draws
// one still frame under prefers-reduced-motion.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

(() => {
  const panel = document.querySelector('.hero-panel');
  const canvas = panel && panel.querySelector('.hero-topo');
  if (!canvas || !canvas.getContext) return;

  const ctx = canvas.getContext('2d');
  const styles = getComputedStyle(document.documentElement);
  const lineColor = styles.getPropertyValue('--line-strong').trim();
  const majorColor = styles.getPropertyValue('--accent').trim();
  const CELL = 9;        // grid spacing in CSS px
  const STEP = 0.22;     // field units between contour levels

  let W = 0, H = 0, t = 0, last = 0, visible = false, running = false;
  let hill = 0, hillTarget = 0, hx = 0, hy = 0, tx = 0, ty = 0;

  function field(x, y) {
    let v = Math.sin(x * 0.0072 + t * 0.15) * 0.9
      + Math.sin(y * 0.011 - t * 0.11 + x * 0.003) * 0.8
      + Math.sin((x + y) * 0.0049 + t * 0.07) * 1.1
      + Math.sin(x * 0.019 - y * 0.013 + t * 0.2) * 0.35;
    if (hill > 0.001) {
      const dx = x - hx, dy = y - hy;
      v += hill * 2.4 * Math.exp(-(dx * dx + dy * dy) / 9000);
    }
    return v;
  }

  function draw() {
    const nx = Math.ceil(W / CELL) + 1, ny = Math.ceil(H / CELL) + 1;
    const g = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) g[j * nx + i] = field(i * CELL, j * CELL);
    }
    ctx.clearRect(0, 0, W, H);

    for (let L = -14; L <= 18; L++) {
      const lv = L * STEP, major = L % 5 === 0;
      ctx.strokeStyle = major ? majorColor : lineColor;
      ctx.globalAlpha = major ? 0.55 : 0.9;
      ctx.lineWidth = major ? 1.1 : 0.8;
      ctx.beginPath();
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const a = g[j * nx + i], b = g[j * nx + i + 1];
          const c = g[(j + 1) * nx + i + 1], d = g[(j + 1) * nx + i];
          const k = (a > lv) | ((b > lv) << 1) | ((c > lv) << 2) | ((d > lv) << 3);
          if (k === 0 || k === 15) continue;
          const x = i * CELL, y = j * CELL;
          const f = (p, q) => (lv - p) / (q - p);
          const top = [x + CELL * f(a, b), y], right = [x + CELL, y + CELL * f(b, c)];
          const bottom = [x + CELL * f(d, c), y + CELL], left = [x, y + CELL * f(a, d)];
          const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
          switch (k) {
            case 1: case 14: seg(left, top); break;
            case 2: case 13: seg(top, right); break;
            case 3: case 12: seg(left, right); break;
            case 4: case 11: seg(right, bottom); break;
            case 6: case 9: seg(top, bottom); break;
            case 7: case 8: seg(left, bottom); break;
            case 5: seg(left, top); seg(right, bottom); break;
            case 10: seg(top, right); seg(left, bottom); break;
          }
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    const r = panel.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function frame(now) {
    if (!visible) { running = false; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;
    hill += (hillTarget - hill) * Math.min(dt * 3, 1);
    hx += (tx - hx) * Math.min(dt * 6, 1);
    hy += (ty - hy) * Math.min(dt * 6, 1);
    draw();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduceMotion) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  const topoResize = new ResizeObserver(resize);
  topoResize.observe(panel);

  const topoVisibility = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) start();
  });
  topoVisibility.observe(panel);

  if (!reduceMotion) {
    panel.addEventListener('pointermove', (e) => {
      const r = panel.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (hill < 0.01) { hx = tx; hy = ty; }
      hillTarget = 1;
    });
    panel.addEventListener('pointerleave', () => { hillTarget = 0; });
  }
})();

// ── Swinging carabiner logo ──────────────────────────
// Damped pendulum on the header logo: drag or flick it and it swings back.
// Only the <img> is transformed, never an ancestor of .nav-links.
(() => {
  const logo = document.querySelector('.wordmark-logo');
  if (!logo || reduceMotion) return;

  const STIFFNESS = 38, DAMPING = 3, MAX_ANGLE = 1.3;
  let angle = 0, speed = 0, dragging = false, moved = false, running = false;
  let last = 0, prevAngle = 0, prevTime = 0;

  function pivot() {
    const r = logo.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height * 0.04];
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.033);
    last = now;
    if (!dragging) {
      speed += (-STIFFNESS * Math.sin(angle) - DAMPING * speed) * dt;
      angle += speed * dt;
    }
    if (!dragging && Math.abs(angle) < 0.002 && Math.abs(speed) < 0.01) {
      angle = speed = 0;
      logo.style.transform = '';
      running = false;
      return;
    }
    logo.style.transform = `rotate(${angle}rad)`;
    requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  logo.addEventListener('pointerdown', (e) => {
    dragging = true;
    moved = false;
    prevAngle = angle;
    prevTime = performance.now();
    logo.setPointerCapture(e.pointerId);
    logo.classList.add('is-dragging');
    start();
  });

  logo.addEventListener('pointermove', (e) => {
    if (dragging) {
      // getBoundingClientRect includes the rotation, so measure from the
      // untransformed box: temporarily clear it.
      logo.style.transform = '';
      const [px, py] = pivot();
      const a = Math.atan2(-(e.clientX - px), e.clientY - py + 20);
      const now = performance.now();
      angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, a));
      speed = (angle - prevAngle) / Math.max((now - prevTime) / 1000, 0.008);
      if (Math.abs(angle) > 0.08) moved = true;
      prevAngle = angle;
      prevTime = now;
      logo.style.transform = `rotate(${angle}rad)`;
    } else if (e.pointerType === 'mouse' && Math.abs(e.movementX) > 2) {
      // A quick pass of the mouse gives it a nudge
      const push = Math.max(-15, Math.min(15, e.movementX));
      speed = Math.max(-6, Math.min(6, speed - push * 0.12));
      start();
    }
  });

  function release() {
    if (!dragging) return;
    dragging = false;
    logo.classList.remove('is-dragging');
    speed = Math.max(-14, Math.min(14, speed));
    start();
  }
  logo.addEventListener('pointerup', release);
  logo.addEventListener('pointercancel', release);

  // A drag shouldn't also follow the wordmark's link to #top
  logo.closest('a').addEventListener('click', (e) => {
    if (moved) { e.preventDefault(); moved = false; }
  });
})();

// ── Footer year ──────────────────────────────────────
document.getElementById('year').textContent = new Date().getFullYear();
