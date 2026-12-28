/* The quiet background: faint dots that light up in the logo's colours near the pointer, and a soft ripple on a press.
   It sits behind everything, never takes a click, and draws nothing while the pointer is still. */
(function () {
  const c = document.getElementById('bg'), g = c.getContext('2d'), base = document.createElement('canvas');
  const GAP = 28, REACH = 210, LIFE = 900, COLOURS = ['91,141,239', '94,178,60', '240,190,20', '240,110,40'];
  const dark = matchMedia('(prefers-color-scheme:dark)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  let w = 0, h = 0, r = 1, x = 0, y = 0, tx = 0, ty = 0, glow = 0, want = 0, waves = [], running = false, last = 0;

  function size() {
    r = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight;
    [c, base].forEach((k) => { k.width = Math.ceil(w * r); k.height = Math.ceil(h * r); });
    const b = base.getContext('2d'); b.scale(r, r);
    b.fillStyle = dark.matches ? 'rgba(255,255,255,.07)' : 'rgba(40,60,50,.10)';
    b.beginPath();
    for (let i = GAP / 2; i < w; i += GAP) for (let j = GAP / 2; j < h; j += GAP) { b.moveTo(i + 1.2, j); b.arc(i, j, 1.2, 0, 7); }
    b.fill(); paint(performance.now());
  }

  function paint(now) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(base, 0, 0); g.setTransform(r, 0, 0, r, 0, 0);
    const spots = waves.map((v) => { const t = (now - v.t) / LIFE; return { x: v.x, y: v.y, d: 20 + 200 * t, band: 44, s: 0.85 * (1 - t) }; });
    if (glow > 0.01) spots.push({ x, y, d: 0, band: REACH, s: glow });
    const lit = new Map();
    spots.forEach((s) => {
      const far = s.d + s.band, i0 = Math.max(0, Math.ceil((s.x - far) / GAP - 0.5)), i1 = Math.min(Math.ceil(w / GAP), (s.x + far) / GAP), j0 = Math.max(0, Math.ceil((s.y - far) / GAP - 0.5)), j1 = Math.min(Math.ceil(h / GAP), (s.y + far) / GAP);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = 1 - Math.abs(Math.hypot((i + 0.5) * GAP - s.x, (j + 0.5) * GAP - s.y) - s.d) / s.band;
        if (k > 0) { const id = i * 4096 + j; lit.set(id, Math.max(lit.get(id) || 0, k * k * s.s)); }
      }
    });
    lit.forEach((p, id) => {
      const i = Math.floor(id / 4096), j = id % 4096;
      g.fillStyle = `rgba(${COLOURS[(Math.floor(i / 3) + Math.floor(j / 3)) % 4]},${(p * 0.85).toFixed(3)})`;
      g.beginPath(); g.arc((i + 0.5) * GAP, (j + 0.5) * GAP, 1.2 + 3.2 * p, 0, 7); g.fill();
    });
  }

  function step(now) {
    const e = 1 - Math.exp(-Math.min(now - last, 50) / 90); last = now;
    x += (tx - x) * e; y += (ty - y) * e; glow += (want - glow) * e;
    waves = waves.filter((v) => now - v.t < LIFE);
    paint(now);
    if (waves.length || Math.abs(tx - x) + Math.abs(ty - y) > 0.3 || Math.abs(want - glow) > 0.01) requestAnimationFrame(step); else running = false;
  }
  function go() { if (!running && !calm.matches && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(step); } }

  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; tx = e.clientX; ty = e.clientY; if (glow < 0.02) { x = tx; y = ty; } want = 1; go(); }, { passive: true });
  addEventListener('pointerdown', (e) => { if (calm.matches) return; waves = [...waves.slice(-2), { x: e.clientX, y: e.clientY, t: performance.now() }]; go(); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { want = 0; go(); });
  addEventListener('resize', size);
  dark.addEventListener('change', size);
  calm.addEventListener('change', () => { waves = []; glow = want = 0; size(); });
  size();
})();
