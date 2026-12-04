// A floating plot of land, seen in isometric view. Scrolling builds an extension on it course by course
// (foundations, blocks, bricks), then a stone wall, a patio, repointing on the old house, and the finished room.
// Plain 2D canvas, no libraries.
(() => {
  const cv = document.getElementById('scene'), story = document.querySelector('.story');
  const caps = [...document.querySelectorAll('.cap')];
  if (!cv || !cv.getContext || !story || !caps.length) { document.documentElement.classList.remove('has-scene'); return; }
  const stage = cv.parentElement, main = cv.getContext('2d');
  // each stage's crew is drawn on its own layer so it can fade as a whole
  const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
  let ctx = main;
  const N = caps.length;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const words = [...document.querySelectorAll('.words span')];
  const rail = [...document.querySelectorAll('.rail button')];

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const hx = (h) => (h[0] === '#' ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.match(/[\d.]+/g).slice(0, 3).map(Number));
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const memo = new Map();
  // k < 0 darkens, k > 0 lightens; cached because faces ask for the same shades every frame
  const shade = (h, k) => { const key = h + k; let v = memo.get(key); if (!v) { v = rgb(hx(h).map((x) => (k < 0 ? x * (1 + k) : x + (255 - x) * k))); memo.set(key, v); } return v; };
  const mix = (a, b, t) => rgb(hx(a).map((v, i) => v + (hx(b)[i] - v) * t));

  // ---------- colour ----------
  const OR = '#d9480f', MORTAR = '#f3e4d2', BLOCK = '#c9cdd4', EDGE = 'rgba(70,40,20,0.28)';
  const BR = ['#d9541c', '#c84a19', '#e2672c', '#cf5a22', '#bf4316', '#dd6024'];
  const BRD = BR.map((c) => shade(c, -0.16));
  const OLD = '#e3c9a0', NEW = '#f6e7cb', JOLD = '#86603f', JNEW = '#fffaf0';
  const SLATE = '#56667d', LAWN = '#7fd66a', LAWN2 = '#70cb5c', CLAY = '#d27a3f', SOIL = '#8a4f2c', ROCK = '#a7623a', ROCK2 = '#86492a';
  const CONC = '#d3d7dc', TRENCH = '#6b4128', SAND = '#f2d6a0', WOOD = '#dcaa63';
  const SLABS = ['#efe5d4', '#e4d6c0', '#f7efe2', '#e9dfcf'];
  const STONES = ['#cfc4b1', '#b9ad98', '#ddd3c2', '#ab9f8b', '#c8b596', '#d4c0a0'];
  const GLASS = '#a3dbf6', LIT = '#ffc768';
  const COAT = '#ff7a1a', COAT2 = '#e5640d', PANTS = '#363b47', PANTS2 = '#2a2e38', HELM = '#ffffff', STRIPE = '#eef2f7', BOOT = '#1d1f24';
  const SKIN = ['#c98d63', '#8a5a3b', '#e5b48f'];

  // ---------- isometric projection: metres in, 2D units out (z is up) ----------
  const C = 0.866;
  const P = (x, y, z = 0) => [(x - y) * C, (x + y) * 0.5 - z];
  // camera per caption: centre x, centre y, width, height (projected units) that must stay in view
  const VIEW = [
    [1.3, 4.2, 23, 21.5], [-0.4, 4.6, 16, 11.5], [0.2, 4.2, 17, 12], [-0.4, 3.8, 15.5, 11.5],
    [1.3, 9.0, 11.5, 8.5], [-3.0, 6.4, 13.5, 9.5], [4.2, 2.8, 11.5, 11], [0.6, 3.9, 21, 18.5],
  ];

  // ---------- plot geometry (metres) ----------
  const IX = 14, IY = 11, ID = 1.6, EH = 2.7;
  const HOLES = { F: [[2.9, 5.6, 0, 2.25]], R: [[4.3, 5.7, 0.9, 2.25]] };
  // units of a wall in laying order: course by course, along the right face then the front face, cut around openings
  function courses(runs, ch, ul, H) {
    const out = [];
    for (let k = 0; k * ch < H - 1e-6; k++) {
      const z0 = k * ch, z1 = z0 + ch, off = (k % 2) * ul / 2;
      for (const r of runs) {
        const dir = Math.sign(r.b - r.a), len = Math.abs(r.b - r.a);
        for (let s = -off; s < len - 1e-6; s += ul) {
          let u0 = r.a + dir * Math.max(0, s), u1 = r.a + dir * Math.min(len, s + ul);
          if (u0 > u1) [u0, u1] = [u1, u0];
          for (const [h0, h1, hz0, hz1] of HOLES[r.s]) {
            if (z1 <= hz0 + 1e-6 || z0 >= hz1 - 1e-6 || u1 <= h0 || u0 >= h1) continue;
            if (u0 >= h0 && u1 <= h1) u1 = u0; else if (u0 < h0) u1 = Math.min(u1, h0); else u0 = Math.max(u0, h1);
          }
          if (u1 - u0 > 0.06) out.push({ s: r.s, u0, u1, z0, z1, k, c: Math.floor(hash(out.length * 1.37 + ch * 9) * 6) });
        }
      }
    }
    return out;
  }
  const BLOCKS = courses([{ s: 'R', a: 3, b: 6.7 }, { s: 'F', a: 6.5, b: 2 }], 0.45, 0.9, EH);
  BLOCKS.forEach((b, i) => { b.i = i; b.d = b.s === 'R' ? 6.35 + (b.u0 + b.u1) / 2 : 6.85 + (b.u0 + b.u1) / 2; });
  const BLOCK_DRAW = [...BLOCKS].sort((p, q) => p.k - q.k || p.d - q.d);
  const BRICKS = courses([{ s: 'R', a: 3, b: 7 }, { s: 'F', a: 6.5, b: 2 }], 0.15, 0.45, EH);
  // dry stone garden wall: rough courses, then a row of upright coping stones
  const SW = [];
  {
    let z = 0, k = 0;
    for (const h of [0.3, 0.27, 0.25, 0.24]) {
      let x = 8.4;
      while (x < 13.38) {
        const x1 = Math.min(13.4, x + 0.36 + hash(SW.length * 3.1 + 5) * 0.42 - (k === 0 && x === 8.4 ? 0 : 0));
        if (x1 - x > 0.14) SW.push({ x0: x + 0.02, x1: x1 - 0.02, z0: z, z1: z + h - 0.02 - hash(SW.length + 9) * 0.05, y0: 9.12 + hash(SW.length + 2) * 0.06, y1: 9.68 - hash(SW.length + 4) * 0.06, c: STONES[Math.floor(hash(SW.length + 7) * 6)] });
        x = x1;
      }
      z += h; k++;
    }
    for (let x = 8.4; x < 13.35; x += 0.2) SW.push({ x0: x + 0.015, x1: x + 0.185, z0: z, z1: z + 0.27 + hash(x * 7) * 0.07, y0: 9.2, y1: 9.6, c: STONES[Math.floor(hash(x * 3) * 6)] });
  }
  const SLAB = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) SLAB.push({ x0: 1.6 + c * 0.98, y0: 7.35 + r * 0.98, c: SLABS[Math.floor(hash(r * 7 + c) * 4)] });
  // the old house's front wall, cut stone in courses
  const HW = [];
  for (let k = 0; k < 10; k++) for (let x = 0.5 - (k % 2) * 0.42; x < 8.5; x += 0.85) HW.push({ x0: Math.max(0.5, x), x1: Math.min(8.5, x + 0.85), z0: k * 0.42, z1: k * 0.42 + 0.42, k, h: hash(HW.length * 1.7) });
  const HWIN = [[0.9, 1.8, 2.7, 3.8], [3.6, 4.5, 3.2, 4.0], [7.2, 8.0, 2.7, 3.8], [0.9, 1.8, 0.7, 1.9]];
  const HEAP = Array.from({ length: 9 }, (_, i) => [12.6 + (hash(i + 1) - 0.5) * 0.9, 7.6 + (hash(i + 3) - 0.5) * 0.8, i < 5 ? 0 : 0.28, 0.42 + hash(i) * 0.2, 0.3 + hash(i + 5) * 0.15, hash(i + 8) * 3, STONES[i % 6]]);
  const PEB = Array.from({ length: 40 }, (_, i) => [hash(i + 11), 0.3 + hash(i + 13) * 0.65, 0.05 + hash(i + 17) * 0.06, i % 2]);

  // ---------- layout ----------
  let W = 0, H = 0, dpr = 1, S = 1, CXW = 0, CYW = 0, AX = 0, AY = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    W = stage.clientWidth; H = stage.clientHeight;
    for (const c of [cv, layer]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  }
  const world = (c) => c.setTransform(dpr * S, 0, 0, dpr * S, dpr * (AX - CXW * S), dpr * (AY - CYW * S));

  // ---------- drawing helpers ----------
  const line = (a, b, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
  const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const path = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  const fillPts = (pts, c, edge) => { path(pts); ctx.fillStyle = c; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.022; ctx.stroke(); } };
  const Q = (pts3, c, edge) => fillPts(pts3.map((p) => P(...p)), c, edge);
  // axis-aligned box; the two faces turned to the viewer are +y (left, lit) and +x (right, shaded)
  function box(x0, y0, z0, x1, y1, z1, col, edge = EDGE, top) {
    Q([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], col, edge);
    Q([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], shade(col, -0.16), edge);
    Q([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top || shade(col, 0.22), edge);
  }
  // box turned by angle a around its centre: draw only the side faces that face the viewer
  function rbox(cx, cy, z0, lx, ly, lz, a, col) {
    const c = Math.cos(a), s = Math.sin(a);
    const k = [[-lx, -ly], [lx, -ly], [lx, ly], [-lx, ly]].map(([u, v]) => [cx + (u * c - v * s) / 2, cy + (u * s + v * c) / 2]);
    for (let i = 0; i < 4; i++) {
      const p = k[i], q = k[(i + 1) % 4], nx = q[1] - p[1], ny = p[0] - q[0];
      if (nx + ny <= 0) continue;
      const t = (nx - ny) / (Math.abs(nx) + Math.abs(ny));
      Q([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z0 + lz], [p[0], p[1], z0 + lz]], shade(col, -0.08 - 0.08 * t), EDGE);
    }
    Q(k.map(([x, y]) => [x, y, z0 + lz]), shade(col, 0.22), EDGE);
  }

  // ---------- people (side view, standing on projected ground points) ----------
  function ik(s, t, l1, l2, bend) {
    const dx = t[0] - s[0], dy = t[1] - s[1], d = Math.max(1e-4, Math.hypot(dx, dy)), dd = Math.min(d, l1 + l2 - 1e-3);
    const a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1));
    return [[s[0] + Math.cos(a + bend * b) * l1, s[1] + Math.sin(a + bend * b) * l1], [s[0] + (dx / d) * dd, s[1] + (dy / d) * dd]];
  }
  const walk = (ph, amp = 1) => [0.34 * amp * Math.sin(ph), -0.5 * amp * Math.max(0, Math.sin(ph + 1.4)), 0.34 * amp * Math.sin(ph + Math.PI), -0.5 * amp * Math.max(0, Math.sin(ph + Math.PI + 1.4))];
  const STAND = [-0.07, -0.02, 0.09, -0.04], KNEEL = [0.15, -1.55, 1.2, -1.2];
  // feet at screen point (x, y); hands are absolute screen points
  function person(x, y, o) {
    const f = o.face || 1, hy = y - (o.hip ?? 0.93) + (o.bob || 0), lean = o.lean || 0, skin = o.skin || SKIN[0];
    const hip = [x, hy], sh = [x + Math.sin(lean) * 0.56 * f, hy - Math.cos(lean) * 0.56];
    const legs = o.legs || STAND;
    const leg = (a, b) => { const k = [hip[0] + Math.sin(a) * 0.47 * f, hip[1] + Math.cos(a) * 0.47]; return [k, [k[0] + Math.sin(a + b) * 0.47 * f, k[1] + Math.cos(a + b) * 0.47]]; };
    const [bk, bf] = leg(legs[0], legs[1]), [fk, ff] = leg(legs[2], legs[3]);
    const hands = o.hands || [[sh[0] - 0.05 * f, sh[1] + 0.58], [sh[0] + 0.08 * f, sh[1] + 0.57]];
    const [be, bh] = ik(sh, hands[0], 0.3, 0.29, f), [fe, fh] = ik(sh, hands[1], 0.3, 0.29, f);
    const drawLeg = (k, ft, c) => { line(hip, k, 0.17, c); line(k, ft, 0.145, c); line([ft[0] - 0.05 * f, ft[1] - 0.04], [ft[0] + 0.13 * f, ft[1] - 0.04], 0.1, BOOT); };
    const drawArm = (e, h, c) => { line(sh, e, 0.12, c); line(e, h, 0.105, c); dot(h[0], h[1], 0.058, skin); };
    drawLeg(bk, bf, PANTS2); drawArm(be, bh, COAT2);
    line(hip, sh, 0.32, PANTS);
    line([lerp(hip[0], sh[0], 0.3), lerp(hip[1], sh[1], 0.3)], sh, 0.36, COAT);
    const m = [lerp(hip[0], sh[0], 0.58), lerp(hip[1], sh[1], 0.58)];
    line([m[0] - 0.17, m[1]], [m[0] + 0.17, m[1]], 0.045, STRIPE);
    const nod = o.nod || 0, hd = [sh[0] + Math.sin(lean + nod) * 0.22 * f, sh[1] - Math.cos(lean + nod) * 0.22];
    line(sh, hd, 0.11, skin); dot(hd[0], hd[1], 0.118, skin);
    ctx.fillStyle = HELM; ctx.strokeStyle = 'rgba(40,30,20,0.35)'; ctx.lineWidth = 0.02;
    ctx.beginPath(); ctx.arc(hd[0], hd[1] - 0.03, 0.138, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    line([hd[0] - 0.12 * f, hd[1] - 0.025], [hd[0] + 0.2 * f, hd[1] - 0.025], 0.04, HELM);
    drawLeg(fk, ff, PANTS); drawArm(fe, fh, COAT);
    return { sh, hands: [bh, fh] };
  }
  // pose from how high the hands must reach above the feet (metres): kneel low, bend in the middle, stand tall
  const pose = (dz) => (dz < 0.5 ? { hip: 0.55, legs: KNEEL, lean: 0.35 } : { lean: clamp((1.15 - dz) * 0.9, 0, 0.7), hip: 0.93 - clamp((1.0 - dz) * 0.25, 0, 0.12) });
  function trowel(h, f, a = 0) {
    ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate(a); ctx.scale(f, 1);
    line([0, 0], [0.1, -0.02], 0.05, '#7a4a25');
    ctx.fillStyle = '#b9c2cc'; path([[0.1, -0.05], [0.36, 0.02], [0.1, 0.06]]); ctx.fill();
    ctx.restore();
  }
  function barrow(x, y, f, tip, load) {
    ctx.save(); ctx.translate(x + 0.75 * f, y - 0.18); ctx.rotate(-tip * f * 0.7);
    line([0, 0], [-0.55 * f, 0.18], 0.05, '#5b6270');
    path([[-0.75 * f, -0.42], [0.15 * f, -0.5], [0.02 * f, -0.12], [-0.55 * f, -0.1]]); ctx.fillStyle = '#21a35a'; ctx.fill();
    if (load) { ctx.fillStyle = load; ctx.beginPath(); ctx.ellipse(-0.3 * f, -0.48, 0.42, 0.1, 0, 0, Math.PI * 2); ctx.fill(); }
    line([-0.62 * f, -0.3], [-1.3 * f, -0.48], 0.05, '#5b6270');
    ctx.restore();
    dot(x + 0.75 * f, y - 0.18, 0.18, '#2b2f39'); dot(x + 0.75 * f, y - 0.18, 0.07, '#9aa3ad');
    const c = Math.cos(-tip * f * 0.7), s = Math.sin(-tip * f * 0.7), hx0 = -1.3 * f, hy0 = -0.48;
    return [x + 0.75 * f + hx0 * c - hy0 * s, y - 0.18 + hx0 * s + hy0 * c];
  }
  // stateless particles: each one's path is a function of time, so nothing to store
  function spray(t, n, rate, x, y, vx, vy, spread, g, life, size, color, key) {
    ctx.fillStyle = color;
    for (let k = 0; k < n; k++) {
      const ph = (t * rate + hash(k + key)) % 1, age = ph * life;
      const px = x + (vx + (hash(k * 3 + key) - 0.5) * spread) * age, py = y + (vy + (hash(k * 7 + key) - 0.5) * spread) * age + 0.5 * g * age * age;
      ctx.globalAlpha = 1 - ph; ctx.fillRect(px - size / 2, py - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }
  // walking legs when a worker is being moved by the scroll, standing legs when not
  const gait = {};
  function stepping(id, x, dt) {
    const g = gait[id] || (gait[id] = { x, ph: 0, a: 0 });
    const v = Math.abs(x - g.x) / Math.max(dt, 1e-3); g.x = x;
    g.a += (clamp(v * 0.6) - g.a) * 0.15; g.ph += Math.min(v, 4) * dt * 6;
    return g.a > 0.05 ? walk(g.ph, g.a) : STAND;
  }

  // ---------- the plot ----------
  const JAG = (() => {
    const tip = P(9.4, 8.2, -6.6), A = P(0, IY, -ID), B = P(IX, IY, -ID), Cc = P(IX, 0, -ID);
    const jag = (p, q, n, key) => Array.from({ length: n - 1 }, (_, i) => { const s = (i + 1) / n, j = (hash(i + key) - 0.5) * 0.9; return [lerp(p[0], q[0], s) + j, lerp(p[1], q[1], s) + j * 0.4]; });
    const mid = jag(B, tip, 6, 3);
    return { left: [A, B, ...mid, tip, ...jag(tip, A, 7, 7)], right: [B, Cc, ...jag(Cc, tip, 7, 11), tip, ...[...mid].reverse()] };
  })();
  function island() {
    fillPts(JAG.left, ROCK); fillPts(JAG.right, ROCK2);
    // cut faces: grass lip, topsoil, then orange clay with pebbles
    const bands = [[0, -0.12, LAWN2], [-0.12, -0.55, SOIL], [-0.55, -ID, CLAY]];
    for (const [a, b, c] of bands) {
      Q([[0, IY, a], [IX, IY, a], [IX, IY, b], [0, IY, b]], c);
      Q([[IX, 0, a], [IX, IY, a], [IX, IY, b], [IX, 0, b]], shade(c, -0.15));
    }
    for (const [u, v, r, side] of PEB) {
      const p = side ? P(u * IX, IY, -0.55 - v * (ID - 0.6)) : P(IX, u * IY, -0.55 - v * (ID - 0.6));
      ctx.fillStyle = side ? '#e9a46e' : '#c98552'; ctx.beginPath(); ctx.ellipse(p[0], p[1], r * 1.6, r, 0, 0, Math.PI * 2); ctx.fill();
    }
    // lawn with mowing stripes
    for (let i = 0; i < IX; i++) Q([[i, 0, 0], [i + 1, 0, 0], [i + 1, IY, 0], [i, IY, 0]], i % 2 ? LAWN : LAWN2);
  }
  function tree(x, y, s, t) {
    const b = P(x, y, 0);
    line(b, [b[0], b[1] - 1.4 * s], 0.18 * s, '#8a5a35');
    const sway = Math.sin(t * 0.9 + x) * 0.05;
    dot(b[0] + sway, b[1] - 2.0 * s, 0.85 * s, '#3fae4a'); dot(b[0] - 0.45 * s + sway, b[1] - 1.6 * s, 0.6 * s, '#36a142');
    dot(b[0] + 0.5 * s + sway, b[1] - 1.7 * s, 0.62 * s, '#4cbc55'); dot(b[0] + 0.2 * s + sway, b[1] - 2.5 * s, 0.5 * s, '#62cc62');
  }

  // footings under the three new walls, dug then filled with concrete along one path
  const TR = [[2.15, 3, 2.15, 6.85], [2.15, 6.85, 6.35, 6.85], [6.35, 6.85, 6.35, 3]];
  const TRL = TR.reduce((a, [x0, y0, x1, y1]) => a + Math.hypot(x1 - x0, y1 - y0), 0);
  function trenchTo(s, col) {
    let left = s;
    for (const [x0, y0, x1, y1] of TR) {
      const L = Math.hypot(x1 - x0, y1 - y0), k = clamp(left / L); if (k <= 0) break;
      const ex = lerp(x0, x1, k), ey = lerp(y0, y1, k), w = 0.36;
      const ax = Math.min(x0, ex) - (x0 === x1 ? w : 0), bx = Math.max(x0, ex) + (x0 === x1 ? w : 0);
      const ay = Math.min(y0, ey) - (y0 === y1 ? w : 0), by = Math.max(y0, ey) + (y0 === y1 ? w : 0);
      Q([[ax, ay, 0.005], [bx, ay, 0.005], [bx, by, 0.005], [ax, by, 0.005]], col);
      left -= L;
    }
  }
  const trenchPoint = (s) => {
    let left = s;
    for (const [x0, y0, x1, y1] of TR) { const L = Math.hypot(x1 - x0, y1 - y0); if (left <= L) return [lerp(x0, x1, left / L), lerp(y0, y1, left / L)]; left -= L; }
    return [6.35, 3];
  };

  function oldHouse(u6, lit) {
    // gable end (+x face) with its triangle, crossfading from weathered to cleaned
    const g = [P(8.5, 0.5, 0), P(8.5, 3, 0), P(8.5, 3, 4.2), P(8.5, 1.75, 6.2), P(8.5, 0.5, 4.2)];
    fillPts(g, shade(mix(OLD, NEW, ss(0.6, 1, u6)), -0.13));
    ctx.save(); path(g); ctx.clip();
    for (let z = 0.42; z < 6.2; z += 0.42) line(P(8.5, 0.5, z), P(8.5, 3, z), 0.04, mix(JOLD, JNEW, ss(0.7, 1, u6)));
    ctx.restore();
    // front face: stone by stone; joints are raked out and repointed by the crew in the right-hand panel
    const c = u6 * 10, cDone = Math.floor(c), xf = lerp(8.5, 6.6, c - cDone);
    for (const b of HW) {
      const fromTop = 9 - b.k, mx = (b.x0 + b.x1) / 2;
      const fresh = b.x0 >= 6.55 ? (fromTop < cDone || (fromTop === cDone && mx > xf) ? 1 : 0) : ss(0.7 + 0.25 * b.h, 0.75 + 0.25 * b.h, u6);
      const pts = [P(b.x0, 3, b.z0), P(b.x1, 3, b.z0), P(b.x1, 3, b.z1), P(b.x0, 3, b.z1)];
      fillPts(pts, mix(shade(OLD, -0.06 * b.h), NEW, fresh));
      ctx.strokeStyle = mix(JOLD, JNEW, fresh); ctx.lineWidth = lerp(0.055, 0.07, fresh); ctx.stroke();
      if (fresh < 0.5 && b.h < 0.3) fillPts([P(b.x1 - 0.18, 3, b.z0 + 0.04), P(b.x1 - 0.02, 3, b.z0 + 0.04), P(b.x1 - 0.02, 3, b.z0 + 0.2)], JOLD);
    }
    // weather streaks wash off as the wall is cleaned
    if (u6 < 1) for (let i = 0; i < 6; i++) {
      const x = 0.9 + i * 1.3, a = (1 - ss(0.2, 1, u6)) * 0.16;
      ctx.fillStyle = `rgba(90,70,50,${a})`; path([P(x, 3, 4.2), P(x + 0.35, 3, 4.2), P(x + 0.2, 3, 2.2), P(x + 0.1, 3, 2.2)]); ctx.fill();
    }
    for (const [x0, x1, z0, z1] of HWIN) {
      fillPts([P(x0, 3, z0), P(x1, 3, z0), P(x1, 3, z1), P(x0, 3, z1)], '#ffffff', EDGE);
      fillPts([P(x0 + 0.08, 3, z0 + 0.08), P(x1 - 0.08, 3, z0 + 0.08), P(x1 - 0.08, 3, z1 - 0.08), P(x0 + 0.08, 3, z1 - 0.08)], mix(GLASS, LIT, lit));
      line(P((x0 + x1) / 2, 3, z0 + 0.08), P((x0 + x1) / 2, 3, z1 - 0.08), 0.05, '#ffffff');
      fillPts([P(x0 - 0.06, 3.08, z0 - 0.08), P(x1 + 0.06, 3.08, z0 - 0.08), P(x1 + 0.06, 3.08, z0), P(x0 - 0.06, 3.08, z0)], '#f2efe9');
    }
    // door, half hidden later by the new extension
    fillPts([P(7.2, 3, 0), P(8.0, 3, 0), P(8.0, 3, 2.1), P(7.2, 3, 2.1)], '#1c8f88', EDGE);
    dot(...P(7.85, 3, 1.0), 0.05, '#ffd166');
    // roof: front slope with tile courses, ridge, chimney
    const R = (s, x) => P(x, lerp(3.25, 1.75, s), lerp(4.05, 6.2, s));
    fillPts([R(0, 0.3), R(0, 8.7), R(1, 8.7), R(1, 0.3)], SLATE, EDGE);
    for (let s = 0.12; s < 1; s += 0.12) line(R(s, 0.3), R(s, 8.7), 0.03, shade(SLATE, -0.18));
    line(R(1, 0.3), R(1, 8.7), 0.12, shade(SLATE, -0.25));
    line(R(0, 0.3), R(0, 8.7), 0.06, '#ffffff');
    box(1.2, 1.45, 5.3, 1.9, 2.05, 7.0, '#c9542a');
    box(1.3, 1.6, 7.0, 1.5, 1.85, 7.3, '#e0763a', EDGE); box(1.6, 1.6, 7.0, 1.8, 1.85, 7.3, '#e0763a', EDGE);
  }

  function extension(u2, u3, u7, lit) {
    const nb = Math.floor(u2 * BLOCKS.length);
    // interior floor slab, then the left wall (only its top and inside face show)
    if (u2 > 0) Q([[2.3, 3, 0.02], [6.2, 3, 0.02], [6.2, 6.7, 0.02], [2.3, 6.7, 0.02]], mix(CONC, '#ffe2b0', lit));
    const hl = nb >= BLOCKS.length ? EH : (BLOCKS[nb] ? BLOCKS[nb].k * 0.45 : 0);
    if (hl > 0) {
      box(2, 3, 0, 2.3, 6.7, hl, BLOCK);
      for (let z = 0.45; z < hl - 0.01; z += 0.45) line(P(2.3, 3, z), P(2.3, 6.7, z), 0.025, EDGE);
    }
    for (const b of BLOCK_DRAW) if (b.i < nb) blockUnit(b, 0);
    const n = Math.floor(u3 * BRICKS.length);
    for (let i = 0; i < n; i++) brick(BRICKS[i], 0);
    if (u7 > 0) {
      // glass doors and window, then the roof drops into place
      ctx.globalAlpha = ss(0, 0.5, u7);
      const g = mix(GLASS, LIT, lit);
      fillPts([P(2.9, 7.02, 0), P(5.6, 7.02, 0), P(5.6, 7.02, 2.25), P(2.9, 7.02, 2.25)], '#3a4150');
      for (let i = 0; i < 3; i++) { const a = 2.9 + i * 0.9; fillPts([P(a + 0.07, 7.02, 0.07), P(a + 0.83, 7.02, 0.07), P(a + 0.83, 7.02, 2.18), P(a + 0.07, 7.02, 2.18)], g); }
      fillPts([P(6.52, 4.3, 0.9), P(6.52, 5.7, 0.9), P(6.52, 5.7, 2.25), P(6.52, 4.3, 2.25)], '#3a4150');
      fillPts([P(6.52, 4.37, 0.97), P(6.52, 5.63, 0.97), P(6.52, 5.63, 2.18), P(6.52, 4.37, 2.18)], shade(g, -0.1));
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; path([P(3.0, 7.03, 0.4), P(3.4, 7.03, 0.4), P(3.9, 7.03, 2.0), P(3.5, 7.03, 2.0)]); ctx.fill();
      ctx.globalAlpha = 1;
      const d = (1 - ss(0.25, 1, u7)) * 5, a = ss(0.25, 0.6, u7);
      if (a > 0) {
        ctx.globalAlpha = a;
        box(1.85, 3.0, EH + d, 6.65, 7.15, EH + 0.3 + d, '#ffffff', EDGE, '#5d6676');
        box(3.3, 4.2, EH + 0.3 + d, 5.0, 5.7, EH + 0.75 + d, shade(g, 0.1), 'rgba(255,255,255,0.8)', mix('#d8f1ff', LIT, lit));
        ctx.globalAlpha = 1;
      }
    }
  }
  function blockUnit(b, dz) {
    if (b.s === 'F') box(b.u0 + 0.015, 6.7, b.z0 + dz, b.u1 - 0.015, 7, b.z1 - 0.03 + dz, BLOCK);
    else box(6.2, b.u0 + 0.015, b.z0 + dz, 6.5, b.u1 - 0.015, b.z1 - 0.03 + dz, BLOCK);
  }
  const face = (s, u, z) => (s === 'F' ? P(u, 7.012, z) : P(6.512, u, z));
  function brick(b, dz) {
    const g = 0.022;
    fillPts([face(b.s, b.u0, b.z0 + dz), face(b.s, b.u1, b.z0 + dz), face(b.s, b.u1, b.z1 + dz), face(b.s, b.u0, b.z1 + dz)], MORTAR);
    fillPts([face(b.s, b.u0 + g, b.z0 + g + dz), face(b.s, b.u1 - g, b.z0 + g + dz), face(b.s, b.u1 - g, b.z1 - g + dz), face(b.s, b.u0 + g, b.z1 - g + dz)], b.s === 'F' ? BR[b.c] : BRD[b.c]);
  }

  // material stacks shrink as the crew uses them up
  function stack(x0, y0, x1, y1, h, col, ch) {
    box(x0, y0, 0, x1, y1, 0.14, WOOD);
    if (h < 0.03) return;
    box(x0 + 0.04, y0 + 0.04, 0.14, x1 - 0.04, y1 - 0.04, 0.14 + h, col);
    for (let z = 0.14 + ch; z < 0.14 + h - 0.01; z += ch) { line(P(x0 + 0.04, y1 - 0.04, z), P(x1 - 0.04, y1 - 0.04, z), 0.02, EDGE); line(P(x1 - 0.04, y0 + 0.04, z), P(x1 - 0.04, y1 - 0.04, z), 0.02, EDGE); }
  }
  function mixer(t, spin) {
    const [x, y] = P(9.6, 7.6, 0);
    line([x - 0.5, y], [x - 0.1, y - 0.7], 0.07, '#5b6270'); line([x + 0.5, y], [x + 0.1, y - 0.7], 0.07, '#5b6270');
    dot(x + 0.62, y - 0.17, 0.17, '#2b2f39');
    ctx.save(); ctx.translate(x, y - 1.05); ctx.rotate(-0.45);
    ctx.beginPath(); ctx.ellipse(0, 0, 0.66, 0.46, 0, 0, Math.PI * 2); ctx.fillStyle = OR; ctx.fill();
    ctx.save(); ctx.clip();
    for (let k = 0; k < 4; k++) { const sx = ((t * spin * 0.7 + k * 0.42) % 1.68) - 0.84; ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillRect(sx, -0.5, 0.1, 1); }
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-0.7, 0.12, 1.4, 0.4);
    ctx.restore();
    ctx.fillStyle = '#3a2a20'; ctx.beginPath(); ctx.ellipse(0.64, 0, 0.09, 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------- crews, one per caption ----------
  function layWorker(list, u, t, dt, unit, id, skin) {
    const n = Math.min(list.length - 1, Math.floor(u * list.length)), b = list[n];
    const uc = (b.u0 + b.u1) / 2, zc = (b.z0 + b.z1) / 2, high = b.z0 > 1.3;
    const zf = high ? 0.9 : 0;
    const fw = b.s === 'F' ? [uc + 0.35, 7.8] : [7.3, uc - 0.35];
    if (high) trestle(fw[0], fw[1], zf);
    const foot = P(fw[0], fw[1], zf), tgt = b.s === 'F' ? P(uc, 7.05, zc) : P(6.55, uc, zc);
    const f = tgt[0] > foot[0] ? 1 : -1, hover = 0.1 + 0.08 * Math.max(0, Math.sin(t * 3.2));
    unit(b, hover);
    const tr = b.s === 'F' ? P(uc + 0.25 + 0.2 * Math.sin(t * 2.6), 7.05, b.z1 + 0.05) : P(6.55, uc - 0.25 - 0.2 * Math.sin(t * 2.6), b.z1 + 0.05);
    const ps = pose(zc - zf);
    const legs = ps.legs || stepping(id, foot[0], dt);
    const r = person(foot[0], foot[1], { face: f, ...ps, legs, skin, hands: [[tgt[0], tgt[1] - hover - 0.04], tr], nod: 0.25 });
    trowel(r.hands[1], f, 0.3 * Math.sin(t * 2.6));
  }

  function crew(i, t, dt, st) {
    if (i === 0) {
      // the owner and the foreman going over the plan
      const a = P(10.6, 9.3), b = P(11.6, 9.8);
      const r = person(a[0], a[1], { face: -1, skin: SKIN[2], hands: [[a[0] - 0.35, a[1] - 1.2], [a[0] - 0.05, a[1] - 1.15]], nod: 0.2 });
      ctx.fillStyle = '#ffffff'; path([[r.hands[0][0] - 0.12, r.hands[0][1] - 0.32], [r.hands[1][0] + 0.12, r.hands[1][1] - 0.3], [r.hands[1][0] + 0.1, r.hands[1][1] + 0.04], [r.hands[0][0] - 0.1, r.hands[0][1] + 0.04]]); ctx.fill();
      ctx.strokeStyle = '#7fb6e8'; ctx.lineWidth = 0.02; ctx.stroke();
      const pt = 0.5 + 0.5 * Math.sin(t * 1.3);
      person(b[0], b[1], { face: -1, skin: SKIN[1], hands: [[b[0] - 0.3, b[1] - 1.0], [b[0] - 0.75, b[1] - 1.55 - pt * 0.1]], nod: -0.15 });
      return;
    }
    if (i === 1) {
      const s = st.u1 < 0.3 ? (st.u1 / 0.3) * TRL : ((st.u1 - 0.3) / 0.7) * TRL;
      const [px, py] = trenchPoint(Math.min(s, TRL - 0.01));
      if (st.u1 < 0.3) {
        // digging with a spade at the front of the trench
        const foot = P(px + 0.55, py + 0.45), ph = (t * 0.9) % 1, dig = Math.sin(ph * Math.PI * 2);
        const blade = [foot[0] - 0.55, foot[1] - 0.1 - Math.max(0, dig) * 0.5];
        const r = person(foot[0], foot[1], { face: -1, skin: SKIN[0], lean: 0.35 + dig * 0.15, hip: 0.86, hands: [[blade[0] + 0.55, blade[1] - 0.85], [blade[0] + 0.3, blade[1] - 0.45]], legs: stepping('dig', foot[0], dt) });
        line(r.hands[0], blade, 0.05, '#8a5a35'); fillPts([[blade[0] - 0.1, blade[1]], [blade[0] + 0.1, blade[1] - 0.04], [blade[0] + 0.06, blade[1] + 0.2], [blade[0] - 0.08, blade[1] + 0.2]], '#9aa3ad');
        if (dig < 0) spray(t, 10, 1.2, blade[0], blade[1], 0.6, -1.6, 0.8, 5, 0.5, 0.06, TRENCH, 3);
      } else {
        // concrete tipped from a wheelbarrow, levelled with a rake behind
        const foot = P(px + 0.9, py + 1.1), tip = 0.5 + 0.35 * Math.sin(t * 2.2);
        const hnd = barrow(foot[0] - 0.9, foot[1], -1, tip, CONC);
        person(foot[0], foot[1], { face: -1, skin: SKIN[1], lean: 0.25, hands: [hnd, [hnd[0] + 0.05, hnd[1] + 0.02]], legs: stepping('barrow', foot[0], dt) });
        spray(t, 12, 1.6, foot[0] - 1.95, foot[1] - 0.55, -0.5, 0.4, 0.5, 6, 0.4, 0.07, '#bfc5cc', 5);
        const [qx, qy] = trenchPoint(Math.max(0, s - 1.6)), f2 = P(qx - 0.6, qy + 0.7), sw = Math.sin(t * 2.4) * 0.35;
        const head = [f2[0] + 0.9 + sw, f2[1] - 0.05];
        const r = person(f2[0], f2[1], { face: 1, skin: SKIN[2], lean: 0.3, hands: [[head[0] - 0.55, head[1] - 0.75], [head[0] - 0.85, head[1] - 1.0]] });
        line([head[0] - 1.05, head[1] - 1.2], head, 0.045, '#8a5a35'); line([head[0], head[1] - 0.04], [head[0], head[1] + 0.06], 0.18, '#5b6270');
      }
      return;
    }
    if (i === 2) {
      layWorker(BLOCKS, st.u2, t, dt, blockUnit, 'blk', SKIN[0]);
      // labourer shovelling sand into the mixer
      const m = P(9.6, 7.6), foot = [m[0] - 1.35, m[1] + 0.25], ph = (t * 0.55) % 1;
      const k = ph < 0.5 ? ss(0, 0.5, ph) : 1 - ss(0.5, 1, ph);
      const blade = [lerp(foot[0] - 0.7, m[0] + 0.25, k), lerp(foot[1] - 0.12, m[1] - 1.25, k)];
      ctx.fillStyle = SAND; ctx.beginPath(); ctx.ellipse(foot[0] - 0.85, foot[1], 0.5, 0.2, 0, Math.PI, 0); ctx.fill();
      const r = person(foot[0], foot[1], { face: 1, skin: SKIN[1], lean: lerp(0.45, 0.1, k), hands: [[blade[0] - 0.45, blade[1] - 0.25 - k * 0.2], [blade[0] - 0.2, blade[1] - 0.1]] });
      line([blade[0] - 0.7, blade[1] - 0.4], blade, 0.045, '#8a5a35');
      fillPts([[blade[0] - 0.05, blade[1] - 0.08], [blade[0] + 0.18, blade[1] - 0.02], [blade[0] + 0.12, blade[1] + 0.12], [blade[0] - 0.08, blade[1] + 0.07]], '#9aa3ad');
      if (k > 0.85) spray(t, 10, 2, m[0] + 0.25, m[1] - 1.2, 0.3, 0.3, 0.4, 4, 0.35, 0.05, SAND, 9);
      return;
    }
    if (i === 3) {
      layWorker(BRICKS, st.u3, t, dt, brick, 'brk', SKIN[2]);
      // a second hand runs bricks from the pallet with a barrow
      const ph = (t * 0.12) % 1, k = ph < 0.5 ? ss(0.05, 0.45, ph) : 1 - ss(0.55, 0.95, ph), dir = ph < 0.5 ? -1 : 1;
      const w = [lerp(10.9, 8.1, k), lerp(4.6, 5.4, k)], foot = P(w[0], w[1]);
      const hnd = barrow(foot[0] + 0.9 * (dir < 0 ? -1 : 1) - (dir < 0 ? 0 : 0), foot[1], dir, 0, dir < 0 ? '#d9541c' : null);
      person(foot[0], foot[1], { face: dir, skin: SKIN[0], lean: 0.2, hands: [hnd, [hnd[0] - 0.05 * dir, hnd[1] + 0.02]], legs: walk(t * 6, 0.8) });
      return;
    }
    if (i === 4) {
      const n = Math.min(SW.length - 1, Math.floor(st.u4 * SW.length)), b = SW[n];
      const hover = 0.12 + 0.1 * Math.max(0, Math.sin(t * 2.4));
      box(b.x0, b.y0, b.z0 + hover, b.x1, b.y1, b.z1 + hover, b.c);
      const zc = b.z1 + hover, foot = P((b.x0 + b.x1) / 2 + 0.5, 10.25), tg = P((b.x0 + b.x1) / 2, 9.75, zc - 0.05);
      const ps = pose(zc - 0.3);
      person(foot[0], foot[1], { face: tg[0] > foot[0] ? 1 : -1, ...ps, legs: ps.legs || stepping('stone', foot[0], dt), skin: SKIN[1], hands: [[tg[0] - 0.12, tg[1]], [tg[0] + 0.12, tg[1] + 0.02]], nod: 0.3 });
      return;
    }
    if (i === 5) {
      const n = Math.min(SLAB.length - 1, Math.max(0, Math.floor(st.u5 * SLAB.length) - 1)), s = SLAB[n];
      const tap = Math.max(0, Math.sin(t * 5)), foot = P(s.x0 + 1.1, s.y0 + 1.3);
      const hit = P(s.x0 + 0.47, s.y0 + 0.47, 0.1);
      const head = [hit[0] + 0.1, hit[1] - 0.12 - tap * 0.35];
      const r = person(foot[0], foot[1], { face: -1, hip: 0.55, legs: KNEEL, lean: 0.5, skin: SKIN[2], hands: [[head[0] + 0.25, head[1] - 0.05], [hit[0] - 0.2, hit[1] - 0.05]], nod: 0.35 });
      line(r.hands[0], head, 0.045, '#8a5a35');
      ctx.save(); ctx.translate(head[0], head[1]); ctx.rotate(-0.3); ctx.fillStyle = '#2b2f39'; ctx.fillRect(-0.11, -0.09, 0.22, 0.16); ctx.restore();
      line([hit[0] - 0.5, hit[1] + 0.02], [hit[0] + 0.15, hit[1] - 0.1], 0.06, '#f4c430');
      return;
    }
    if (i === 6) {
      // repointing from a mobile tower; the platform follows the working course
      const c = st.u6 * 10, cd = Math.min(9, Math.floor(c)), zf = (9 - cd) * 0.42 + 0.21, xf = lerp(8.5, 6.6, c - cd);
      const zp = clamp(zf - 1.2, 0, 3), px = clamp(xf + 0.55, 7.0, 8.3);
      tower(zp);
      const foot = P(px, 3.75, zp), tg = P(xf, 3.0, zf);
      const f = tg[0] > foot[0] ? 1 : -1;
      const r = person(foot[0], foot[1], { face: f, ...pose(zf - zp), legs: pose(zf - zp).legs || stepping('pt', foot[0], dt), skin: SKIN[0], hands: [[tg[0] + 0.05 * Math.sin(t * 6), tg[1]], [foot[0] + 0.1 * f, foot[1] - 1.05]], nod: -0.1 });
      trowel(r.hands[0], f, -0.4);
      fillPts([[r.hands[1][0] - 0.25, r.hands[1][1] - 0.05], [r.hands[1][0] + 0.25, r.hands[1][1] - 0.05], [r.hands[1][0] + 0.25, r.hands[1][1]], [r.hands[1][0] - 0.25, r.hands[1][1]]], '#8a5a35');
      ctx.fillStyle = JNEW; ctx.beginPath(); ctx.ellipse(r.hands[1][0], r.hands[1][1] - 0.07, 0.15, 0.05, 0, 0, Math.PI * 2); ctx.fill();
      spray(t, 14, 1.4, tg[0], tg[1], 0.2 * f, 0.2, 0.7, 2.5, 0.8, 0.05, 'rgba(160,130,100,0.9)', 13);
      return;
    }
    if (i === 7) {
      // the crew on the finished patio; one waves
      const spots = [[3.1, 8.9, 1, SKIN[0]], [4.6, 9.4, -1, SKIN[2]], [6.0, 8.6, -1, SKIN[1]]];
      spots.forEach(([x, y, f, sk], j) => {
        const p = P(x, y), wave = j === 1;
        const sh = [p[0], p[1] - 1.49];
        const hands = wave ? [[sh[0] - 0.05 * f, sh[1] + 0.58], [sh[0] + 0.35 * f + Math.sin(t * 7) * 0.12, sh[1] - 0.5]] : undefined;
        person(p[0], p[1], { face: f, skin: sk, hands, nod: Math.sin(t * 1.5 + j) * 0.05 });
      });
    }
  }
  // a bricklayer's trestle: four splayed legs and a plank
  function trestle(x, y, z) {
    for (const [dx, dy] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) line(P(x + dx * 1.15, y + dy * 1.15, 0), P(x + dx, y + dy, z - 0.05), 0.05, '#7d8794');
    box(x - 0.6, y - 0.32, z - 0.07, x + 0.6, y + 0.32, z, WOOD);
  }
  function tower(zp) {
    const a = 7.0, b = 8.3, y0 = 3.35, y1 = 4.15, top = zp + 1.1;
    for (const [x, y] of [[a, y0], [b, y0], [a, y1], [b, y1]]) line(P(x, y, 0), P(x, y, top), 0.05, '#7d8794');
    for (let z = 0.5; z < zp; z += 0.5) { line(P(a, y1, z), P(b, y1, z), 0.035, '#9aa3ad'); line(P(b, y0, z), P(b, y1, z), 0.035, '#9aa3ad'); }
    box(a, y0, zp - 0.06, b, y1, zp, WOOD);
    line(P(a, y1, top), P(b, y1, top), 0.05, '#ffb21a'); line(P(b, y0, top), P(b, y1, top), 0.05, '#ffb21a');
  }

  // materials floating above the plot at the top of the page, then dropping onto their stacks
  const FLOAT = [
    { p0: [5.5, 0.5, 9.8], p1: [9.95, 1.5, 1.14], sz: [0.9, 0.45, 0.45], c: BLOCK },
    { p0: [10.5, -1.5, 9.2], p1: [11.75, 1.45, 1.04], sz: [0.45, 0.22, 0.15], c: BR[0] },
    { p0: [13.5, 4.5, 7.6], p1: [12.6, 7.6, 0.55], sz: [0.6, 0.45, 0.35], c: STONES[0] },
    { p0: [2.5, 9.5, 7.0], p1: [12.75, 5.83, 0.84], sz: [0.9, 0.9, 0.08], c: SLABS[0] },
    { p0: [0.5, 4.5, 10.2], p1: [11.75, 1.45, 1.04], sz: [0.45, 0.22, 0.15], c: BR[2] },
  ];

  // ---------- scroll position ----------
  function progress() {
    const r = story.getBoundingClientRect(), span = r.height - innerHeight;
    return span > 0 ? clamp(-r.top / span) * (N - 1) : 0;
  }
  rail.forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.i), top = story.getBoundingClientRect().top + scrollY, span = story.offsetHeight - innerHeight;
    scrollTo({ top: top + (i / (N - 1)) * span + 2, behavior: still ? 'auto' : 'smooth' });
  }));

  let camF = 0, bF = 0, last = performance.now(), active = -1;
  const t0 = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !W) return;
    const sr = story.getBoundingClientRect();
    if (sr.bottom < 0 || sr.top > innerHeight) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const time = still ? 2.5 : now / 1000;
    // the camera rests on each caption; the build keeps moving with the scroll
    const f = progress(), k = Math.min(Math.floor(f), N - 2), target = k + ss(0.3, 0.7, f - k);
    const ease = still ? 1 : 1 - Math.exp(-dt * 5);
    camF += (target - camF) * ease; bF += (f - bF) * ease;
    const u = (i) => (i === 7 ? clamp((bF - 6.5) / 0.5) : clamp(bF - i + 0.6));
    const st = { u1: u(1), u2: u(2), u3: u(3), u4: u(4), u5: u(5), u6: u(6), u7: u(7) };
    const lit = st.u7 * 0.9, enter = still ? 1 : ss(0, 1, (now - t0) / 1300);

    // camera: desktop keeps the left side for the caption card, phones keep the bottom
    const mob = W < 860;
    const k0 = Math.min(Math.floor(camF), N - 2), a = camF - k0;
    const v = VIEW[k0].map((x, j) => lerp(x, VIEW[k0 + 1][j], a));
    AX = mob ? W / 2 : W * 0.6; AY = mob ? H * 0.36 : H * 0.48;
    S = Math.min((mob ? W * 0.98 : W * 0.74) / v[2], (mob ? H * 0.56 : H * 0.84) / v[3]);
    CXW = v[0]; CYW = v[1] + (1 - enter) * 4 + Math.sin(time * 0.7) * 0.08;

    main.setTransform(1, 0, 0, 1, 0, 0); main.clearRect(0, 0, cv.width, cv.height);
    ctx = main; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; main.globalAlpha = enter;
    world(main);
    // golden-hour sun behind the plot at the end
    if (st.u7 > 0) {
      const c = P(9, 2, 8), g = main.createRadialGradient(c[0], c[1], 0, c[0], c[1], 9);
      g.addColorStop(0, `rgba(255,170,90,${0.75 * st.u7})`); g.addColorStop(0.45, `rgba(255,190,120,${0.35 * st.u7})`); g.addColorStop(1, 'rgba(255,220,170,0)');
      main.fillStyle = g; main.fillRect(c[0] - 10, c[1] - 10, 20, 20);
      dot(c[0], c[1], 2.6, `rgba(255,140,60,${0.9 * st.u7})`);
    }
    const sh = P(7, 5.5, -9);
    main.fillStyle = 'rgba(217,72,15,0.10)'; main.beginPath(); main.ellipse(sh[0], sh[1], 9, 1.6, 0, 0, Math.PI * 2); main.fill();

    island();
    // ground work: string lines, footings, the patio
    if (st.u1 < 0.35) {
      main.globalAlpha = enter * (1 - ss(0.2, 0.35, st.u1));
      const sl = [[2, 3], [2, 7], [6.5, 7], [6.5, 3]];
      sl.forEach((p, j) => { const q = sl[(j + 1) % 4]; line(P(p[0], p[1], 0.25), P(q[0], q[1], 0.25), 0.025, OR); line(P(p[0], p[1], 0), P(p[0], p[1], 0.3), 0.06, WOOD); });
      main.globalAlpha = enter;
    }
    trenchTo(Math.min(1, st.u1 / 0.3) * TRL, TRENCH);
    if (st.u1 > 0.3) trenchTo(((st.u1 - 0.3) / 0.7) * TRL, CONC);
    if (st.u5 > 0) {
      main.globalAlpha = enter * ss(0, 0.12, st.u5);
      Q([[1.55, 7.3, 0.01], [7.5, 7.3, 0.01], [7.5, 10.3, 0.01], [1.55, 10.3, 0.01]], SAND);
      main.globalAlpha = enter;
      const n = Math.floor(st.u5 * SLAB.length);
      for (let i = 0; i < n; i++) { const s = SLAB[i]; box(s.x0, s.y0, 0, s.x0 + 0.93, s.y0 + 0.93, 0.08, s.c, 'rgba(120,90,60,0.25)'); }
    }

    oldHouse(st.u6, lit);
    extension(st.u2, st.u3, st.u7, lit);
    tree(13.3, 0.9, 1.1, time);
    stack(9.4, 1.0, 10.5, 2.0, lerp(1.0, 0.12, st.u2), BLOCK, 0.25);
    stack(11.2, 1.0, 12.3, 1.9, lerp(0.9, 0.08, st.u3), BR[1], 0.15);
    mixer(time, ss(0, 0.2, st.u2) * (1 - ss(0.8, 1, st.u3)) + 0.15);
    stack(12.3, 5.4, 13.2, 6.25, lerp(0.7, 0.08, st.u5), SLABS[1], 0.1);
    const hn = Math.round(lerp(9, 1, st.u4));
    for (let i = 0; i < hn; i++) { const [x, y, z, lx, ly, a2, c] = HEAP[i]; rbox(x, y, z, lx, ly, 0.28, a2, c); }
    const ns = Math.floor(st.u4 * SW.length);
    for (let i = 0; i < ns; i++) { const b = SW[i]; box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.c); }
    tree(0.9, 10.1, 1.0, time); tree(13.3, 10.4, 0.85, time);

    // floating materials
    const drop = ss(0.05, 0.95, camF), fa = 1 - ss(0.88, 1, camF);
    if (fa > 0) {
      main.globalAlpha = enter * fa;
      FLOAT.forEach((o, i) => {
        const bob = Math.sin(time * 0.8 + i * 1.7) * 0.3 * (1 - drop), sc = lerp(2.6, 1, drop);
        const p = o.p0.map((x, j) => lerp(x, o.p1[j], j === 2 ? drop * drop : drop));
        rbox(p[0], p[1], p[2] + bob, o.sz[0] * sc, o.sz[1] * sc, o.sz[2] * sc, (time * 0.35 + i * 1.3) * (1 - drop), o.c);
      });
      main.globalAlpha = enter;
    }

    // crews, each on its own layer, faded in and out with the camera
    for (let i = 0; i < N; i++) {
      const w = clamp(1 - Math.abs(camF - i) * 2.2) * (i === 0 ? ss(0.5, 1, enter) : 1);
      if (w <= 0.01) continue;
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height);
      ctx = lctx; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; world(lctx);
      crew(i, time + i * 1.3, dt, st);
      ctx = main;
      main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = w; main.drawImage(layer, 0, 0); main.globalAlpha = 1;
    }
    main.globalAlpha = 1;

    // the giant word behind the plot slides with the camera
    words.forEach((el, i) => {
      const d = i - camF;
      el.style.opacity = clamp(1 - Math.abs(d) * 1.4).toFixed(3);
      el.style.transform = `translate(calc(-50% + ${(d * 55).toFixed(2)}vw), -50%)`;
    });
    const now2 = Math.round(camF);
    if (now2 !== active) {
      active = now2;
      caps.forEach((c, i) => c.classList.toggle('on', i === active));
      rail.forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === active));
      if (now - t0 > 1500) window.zSound?.blip();
    }
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage); else addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
