// SPDX-License-Identifier: AGPL-3.0-or-later
/* Game: Bygg ett torn / Build a tower.
   2D side view on Matter.js (real rigid-body physics). Drag a piece from the shelf and let go;
   tap a shelf piece to turn it 45 degrees. Placed pieces can be picked up again. There is no
   game over: a fallen tower just lies there. A dotted goal line rises each time the tower
   stands still above it for 3 seconds. */
(function () {
  'use strict';
  const KG = window.KG, M = window.Matter;
  const { Engine, Bodies, Body, Composite, Query, Events } = M;
  const PAL = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#f06292'];

  const ICON = '<svg viewBox="0 0 200 200"><rect x="40" y="150" width="120" height="32" rx="6" fill="#e53935"/>' +
    '<rect x="55" y="112" width="90" height="32" rx="6" fill="#1e88e5"/><rect x="70" y="74" width="60" height="32" rx="6" fill="#43a047"/>' +
    '<path d="M100 22l26 46H74z" fill="#fdd835"/>' +
    '<g fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"><rect x="40" y="150" width="120" height="32" rx="6"/><rect x="55" y="112" width="90" height="32" rx="6"/><rect x="70" y="74" width="60" height="32" rx="6"/><path d="M100 22l26 46H74z"/></g></svg>';

  let el, cv, cx, eng, W, H, u, groundY, raf = 0, alive = false, gen = 0;
  let shelf, held, placed, level, restT, lastH, won, idleT, lastThud = 0, resizeT = 0;
  let dragCand = null, dragging = false, asking = false, fx = null, hold = 0;
  const slotX = () => [0.3, 0.5, 0.7].map((f) => W * f);

  /* ---------- shapes (sizes in units of u) ---------- */
  const OPT = { friction: 0.9, frictionStatic: 1, restitution: 0.05, density: 0.002, slop: 0.02 };
  const rect = (x, y, w, h) => Bodies.rectangle(x * u, y * u, w * u, h * u);
  function compound(parts) { return Body.create(Object.assign({ parts }, OPT)); }
  function hull(pts) { return Bodies.fromVertices(0, 0, [pts.map(([x, y]) => ({ x: x * u, y: y * u }))], OPT); }
  const SHAPES = {
    square: () => Bodies.rectangle(0, 0, 1.3 * u, 1.3 * u, OPT),
    plank: () => Bodies.rectangle(0, 0, 2.6 * u, 0.55 * u, OPT),
    tall: () => Bodies.rectangle(0, 0, 0.7 * u, 1.7 * u, OPT),
    triangle: () => { const b = Bodies.polygon(0, 0, 3, 1.0 * u, OPT); Body.rotate(b, -Math.PI / 2); return b; },
    semi: () => {
      const pts = []; for (let k = 0; k <= 8; k++) { const t = Math.PI * k / 8; pts.push([1.0 * Math.cos(t), -1.0 * Math.sin(t)]); }
      return hull(pts);
    },
    ell: () => compound([rect(0.2, 0.5, 1.5, 0.5), rect(-0.3, 0, 0.5, 1.5)]),
    arch: () => compound([rect(-0.7, 0.25, 0.5, 1.0), rect(0.7, 0.25, 0.5, 1.0), rect(0, -0.5, 1.9, 0.5)]),
    cross: () => compound([rect(0, 0, 1.7, 0.5), rect(0, 0, 0.5, 1.7)]),
    wonky: () => hull([[-0.7, 0.5], [0.6, 0.6], [0.8, -0.2], [0.1, -0.8], [-0.8, -0.3]]),
    circle: () => Bodies.circle(0, 0, 0.7 * u, OPT)
  };
  const EASY = ['square', 'plank', 'tall'], ODD = ['triangle', 'semi', 'ell', 'arch', 'cross', 'wonky', 'circle'];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function newPiece(slot) {
    const b = SHAPES[Math.random() < [1, 0.6, 0.25][KG.level('tower') - 1] ? pick(EASY) : pick(ODD)]();
    b.plugin.color = pick(PAL);
    Body.setPosition(b, { x: slotX()[slot], y: groundY + (H - groundY) / 2 });
    if (Math.random() < 0.5) Body.rotate(b, Math.PI / 4 * Math.floor(Math.random() * 4));
    b.plugin.born = performance.now();
    return b;
  }

  /* ---------- drawing ---------- */
  function partsOf(b) { return b.parts.length > 1 ? b.parts.slice(1) : [b]; }
  function path(v) { cx.beginPath(); cx.moveTo(v[0].x, v[0].y); for (let i = 1; i < v.length; i++) cx.lineTo(v[i].x, v[i].y); cx.closePath(); }
  function drawBody(b, lift) {
    const col = b.plugin.color, parts = partsOf(b);
    cx.save();
    if (lift) { cx.shadowColor = 'rgba(60,40,80,.35)'; cx.shadowBlur = 24; cx.shadowOffsetY = 14; }
    cx.lineJoin = 'round';
    cx.strokeStyle = 'rgba(0,0,0,.32)'; cx.lineWidth = 9;
    parts.forEach((p) => { path(p.vertices); cx.stroke(); });
    cx.restore();
    cx.fillStyle = col; cx.strokeStyle = col; cx.lineWidth = 2; cx.lineJoin = 'round';
    parts.forEach((p) => { path(p.vertices); cx.fill(); cx.stroke(); });
    cx.fillStyle = 'rgba(255,255,255,.28)';   // soft highlight on the top-left of each part
    parts.forEach((p) => {
      const bb = p.bounds, w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y;
      if (p.circleRadius || Math.abs(p.angle % (Math.PI / 2)) < 0.05) cx.fillRect(bb.min.x + w * 0.1, bb.min.y + h * 0.1, Math.max(4, w * 0.12), h * 0.5);
    });
  }
  function goalY() { const d = KG.level('tower') - 1; return Math.max(H * 0.1, groundY - ([1.8, 2.2, 2.6][d] + level * [0.8, 0.95, 1.1][d]) * u); }
  function drawFx() {
    if (!fx) return;
    const t = (performance.now() - fx.t0) / 1000;
    if (t > 2) { fx = null; return; }
    const a = t > 1.5 ? 1 - (t - 1.5) / 0.5 : 1, pop = Math.min(1, t / 0.3);
    cx.save(); cx.globalAlpha = a; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.translate(W / 2, H * 0.36);
    if (fx.kind === 'win') {
      cx.scale(pop * (1 + 0.06 * Math.sin(t * 12)), pop * (1 + 0.06 * Math.sin(t * 12)));
      cx.font = Math.round(u * 3.4) + 'px serif'; cx.fillText('⭐', 0, 0);
      cx.font = Math.round(u * 1.3) + 'px serif'; cx.fillText('🎉', -u * 2.2, -u * 1.1); cx.fillText('🎉', u * 2.2, -u * 1.1);
    } else {
      cx.rotate(Math.sin(t * 14) * 0.12 * (1 - Math.min(1, t)));
      cx.scale(pop, pop); cx.font = Math.round(u * 3) + 'px serif'; cx.fillText('😮', 0, 0);
    }
    cx.restore();
  }
  function draw() {
    const shaking = fx && fx.kind === 'fall' && performance.now() - fx.t0 < 500;
    cx.save();
    if (shaking) cx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    drawScene();
    cx.restore();
    drawFx();
  }
  function drawScene() {
    cx.clearRect(-20, -20, W + 40, H + 40);
    // goal line
    const gy = goalY();
    cx.save(); cx.setLineDash([16, 14]); cx.lineWidth = 6; cx.strokeStyle = hold > 0 ? '#43a047' : '#ffb300'; cx.lineCap = 'round';
    cx.beginPath(); cx.moveTo(40, gy); cx.lineTo(W - 90, gy); cx.stroke(); cx.restore();
    cx.font = Math.round(u * (0.7 + 0.25 * hold)) + 'px serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText('⭐', W - 52, gy);
    if (hold > 0) {   // "hold still" ring fills while the tower stands above the line
      cx.save(); cx.strokeStyle = '#43a047'; cx.lineWidth = 9; cx.lineCap = 'round';
      cx.beginPath(); cx.arc(W - 52, gy, u * 0.62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hold); cx.stroke(); cx.restore();
    }
    // floor + shelf
    cx.fillStyle = '#c9a26b'; cx.fillRect(0, groundY, W, H - groundY);
    cx.fillStyle = '#e0bd88'; cx.fillRect(0, groundY, W, 10);
    cx.fillStyle = '#a77f4a'; cx.fillRect(0, groundY + 10, W, 4);
    placed.forEach((b) => drawBody(b, false));
    shelf.forEach((b) => {
      if (!b) return;
      const t = Math.min(1, (performance.now() - b.plugin.born) / 300), s = 0.4 + 0.6 * (1 - Math.pow(1 - t, 3));
      if (s < 1) { cx.save(); cx.translate(b.position.x, b.position.y); cx.scale(s, s); cx.translate(-b.position.x, -b.position.y); drawBody(b, false); cx.restore(); } else drawBody(b, false);
    });
    if (held) drawBody(held, true);
  }

  /* ---------- world ---------- */
  function build() {
    eng = Engine.create({ positionIterations: 10, velocityIterations: 8 });
    eng.gravity.y = 1.2;
    const floor = Bodies.rectangle(W / 2, groundY + 50, W * 3, 100, { isStatic: true, friction: 1, frictionStatic: 1, restitution: 0 });
    const wl = Bodies.rectangle(-40, H / 2, 80, H * 3, { isStatic: true });
    const wr = Bodies.rectangle(W + 40, H / 2, 80, H * 3, { isStatic: true });
    eng.statics = [floor, wl, wr];
    Composite.add(eng.world, eng.statics);
    Events.on(eng, 'collisionStart', (e) => {
      const now = performance.now(); if (now - lastThud < 140) return;
      for (const p of e.pairs) {
        const v = Math.abs(p.bodyA.speed - p.bodyB.speed) + Math.max(p.bodyA.speed, p.bodyB.speed);
        if (v > 2.5) { lastThud = now; KG.sfx.thud(); break; }
      }
    });
    placed = []; shelf = [newPiece(0), newPiece(1), newPiece(2)]; held = null;
  }

  function overlaps(b) {
    return Query.collides(b, eng.statics.concat(placed)).length > 0;
  }
  function drop(b, fromShelf, slot) {
    let tries = 0;
    while (overlaps(b) && tries++ < 60) Body.translate(b, { x: 0, y: -8 });
    Body.setVelocity(b, { x: 0, y: 0 }); Body.setAngularVelocity(b, 0);
    Composite.add(eng.world, b); placed.push(b);
    restT = 0; won = false; KG.sfx.pop();
    if (fromShelf) setTimeout(() => { if (alive && !shelf[slot]) shelf[slot] = newPiece(slot); }, 350);
  }

  /* ---------- input ---------- */
  function pt(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hitShelf(p) {
    for (let i = 0; i < 3; i++) {
      const b = shelf[i]; if (!b) continue;
      if (Query.point([b], p).length || Math.hypot(p.x - b.position.x, p.y - b.position.y) < u * 0.9) return i;
    }
    return -1;
  }
  function onDown(e) {
    if (dragCand || !alive) return;
    const p = pt(e); arm();
    const i = hitShelf(p);
    if (i >= 0) dragCand = { src: 'shelf', slot: i, body: shelf[i], id: e.pointerId, sx: p.x, sy: p.y };
    else {
      const hit = Query.point(placed, p);
      if (hit.length) dragCand = { src: 'placed', body: hit[hit.length - 1], id: e.pointerId, sx: p.x, sy: p.y };
    }
    if (dragCand) { cv.setPointerCapture(e.pointerId); dragging = false; }
  }
  function onMove(e) {
    if (!dragCand || e.pointerId !== dragCand.id) return;
    const p = pt(e);
    if (!dragging && Math.hypot(p.x - dragCand.sx, p.y - dragCand.sy) > 10) {
      dragging = true;
      const b = dragCand.body;
      dragCand.off = { x: b.position.x - dragCand.sx, y: b.position.y - dragCand.sy };
      if (dragCand.src === 'shelf') shelf[dragCand.slot] = null;
      else { Composite.remove(eng.world, b); placed.splice(placed.indexOf(b), 1); }
      held = b; restT = 0; KG.sfx.pop();
    }
    if (dragging) Body.setPosition(held, { x: p.x + dragCand.off.x, y: p.y + dragCand.off.y });
  }
  function onUp(e) {
    if (!dragCand || e.pointerId !== dragCand.id) return;
    const c = dragCand; dragCand = null;
    if (!dragging) {   // a tap: turn a shelf piece
      if (c.src === 'shelf') { Body.rotate(c.body, Math.PI / 4); KG.sfx.pop(); }
      return;
    }
    dragging = false;
    const b = held; held = null;
    const overShelf = b.position.y > groundY - u * 0.2;
    if (overShelf && c.src === 'shelf') {     // let go over the shelf: put it back
      Body.setPosition(b, { x: slotX()[c.slot], y: groundY + (H - groundY) / 2 }); shelf[c.slot] = b; return;
    }
    if (overShelf) return;                    // a placed piece dropped on the shelf: tidy it away
    Body.setPosition(b, { x: Math.min(W - u * 0.8, Math.max(u * 0.8, b.position.x)), y: Math.min(b.position.y, groundY - u * 0.7) });
    drop(b, c.src === 'shelf', c.slot);
  }

  /* ---------- loop ---------- */
  let prev = 0, acc = 0;
  async function afterWin() {
    asking = true; hold = 0;
    fx = { kind: 'win', t0: performance.now() };
    KG.sfx.chime(); KG.confetti(50);
    const my = gen;
    await KG.say('tower_win'); if (!alive || my !== gen) return;
    const r = await KG.offer('tower_more', ['again', 'new']);
    if (!alive || my !== gen || r === 'cancel') return;
    asking = false;
    if (r === 'new') reset(); else restT = 0;      // 'again': keep building, the line is already higher
  }
  async function afterFall() {
    asking = true; hold = 0;
    fx = { kind: 'fall', t0: performance.now() };
    KG.sfx.wobble();
    const my = gen;
    await KG.say('tower_fall'); if (!alive || my !== gen) return;
    const r = await KG.offer('tower_again', ['new']);
    if (!alive || my !== gen || r === 'cancel') return;
    asking = false; reset();
  }
  function restCheck(dt) {
    if (asking) return;
    if (held) { restT = 0; hold = 0; return; }
    let moving = false, top = Infinity;
    for (let i = placed.length - 1; i >= 0; i--) {
      const b = placed[i];
      if (b.position.y > H + 300) { Composite.remove(eng.world, b); placed.splice(i, 1); continue; }
      if (b.speed > 0.25 || Math.abs(b.angularSpeed) > 0.02) moving = true;
      if (b.bounds.min.y < top) top = b.bounds.min.y;
    }
    if (moving) { restT = 0; hold = 0; return; }
    const before = restT; restT += dt;
    const height = placed.length ? groundY - top : 0;
    const needed = groundY - goalY();
    hold = !won && height >= needed ? Math.min(1, restT / 3000) : 0;
    if (before < 1000 && restT >= 1000) {
      const fell = lastH > 1.8 * u && height < lastH - 0.9 * u;
      lastH = height;
      if (fell) { afterFall(); return; }
    }
    if (restT >= 3000 && !won && height >= needed) { won = true; level++; afterWin(); }
  }
  function frame(t) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(50, t - (prev || t)); prev = t; acc += dt;
    while (acc >= 1000 / 60) { Engine.update(eng, 1000 / 60); acc -= 1000 / 60; }
    restCheck(dt); draw();
  }

  /* ---------- setup ---------- */
  function arm() {
    clearTimeout(idleT);
    idleT = setTimeout(async () => {
      if (!alive) return;
      await KG.say(Math.random() < 0.5 ? 'tower_turn' : 'tower_goal');
      if (alive) arm();
    }, 25000);
  }
  function layout() {
    const r = el.getBoundingClientRect();
    W = Math.floor(r.width); H = Math.floor(r.height);
    groundY = Math.round(H * 0.78);
    u = Math.min(W / 12, H * 0.105);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function reset() {
    level = 0; restT = 0; lastH = 0; won = false; dragCand = null; dragging = false; asking = false; fx = null; hold = 0;
    if (eng) { Events.off(eng); Engine.clear(eng); }
    build();
  }
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { if (alive) { layout(); reset(); } }, 250);
  }

  KG.games.tower = {
    id: 'tower', nameLine: 'game_tower', color: '#ffcc80', dark: '#d9993f', icon: ICON,
    howto: {
      sv: 'Dra en bit från hyllan och släpp den – fysiken är på riktigt, så bitar kan tippa och rasa. Tryck på en bit i hyllan för att vrida den ett åttondels varv. Bitar som är placerade går att ta upp igen (släpp en bit på hyllan för att ta bort den). Det finns inget "game over": bygg upp till den streckade linjen och stå still i tre sekunder så flyttas linjen högre. Cirkelrunda och spetsiga bitar är svårast. Nivå 1 har bara enkla klossar, nivå 2 blandar in konstiga former, nivå 3 har mest konstiga former och ett högre mål.',
      en: 'Drag a piece from the shelf and let go – the physics is real, so pieces can tip and topple. Tap a shelf piece to turn it an eighth of a turn. Placed pieces can be picked up again (drop one on the shelf to remove it). There is no game over: build up to the dotted line and hold still for three seconds and the line moves higher. Round and pointy pieces are the hardest. Level 1 has only simple blocks, level 2 mixes in odd shapes, level 3 has mostly odd shapes and a higher goal.'
    },
    start(root) {
      el = root; alive = true; gen++;
      el.innerHTML = '<canvas class="tower-cv" style="display:block;touch-action:none"></canvas>' +
        '<button class="btn-round tower-reset" aria-label="Börja om" style="position:absolute;left:16px;top:16px;background:#ff7043;box-shadow:0 6px 0 #c4492a">' +
        '<svg viewBox="0 0 48 48" width="38" height="38" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M38 24a14 14 0 1 1-4.1-9.9"/><path d="M38 8v8h-8"/></svg></button>';
      cv = el.querySelector('canvas'); layout(); reset();
      cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
      cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
      el.querySelector('.tower-reset').addEventListener('click', () => { KG.sfx.pop(); reset(); });
      window.addEventListener('resize', onResize);
      prev = 0; acc = 0; raf = requestAnimationFrame(frame); arm();
      const my = gen;
      KG.say('tower_intro').then((ok) => { if (ok && my === gen) KG.say('tower_goal'); });
    },
    stop() {
      alive = false; gen++; cancelAnimationFrame(raf); clearTimeout(idleT); clearTimeout(resizeT);
      window.removeEventListener('resize', onResize);
      if (eng) { Events.off(eng); Engine.clear(eng); eng = null; }
    }
  };
})();
