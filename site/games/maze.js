// SPDX-License-Identifier: AGPL-3.0-or-later
/* Game: Labyrinten / The maze.
   Drag the mouse through a random maze to the cheese. The mouse follows the finger one square at a
   time and cannot pass walls (a gentle shake instead). Visited squares get a soft trail. No scores. */
(function () {
  'use strict';
  const KG = window.KG;
  const SIZES = [{ c: 4, r: 3 }, { c: 6, r: 4 }, { c: 8, r: 6 }];
  const ICON = '<svg viewBox="0 0 200 200"><path d="M24 24H176V176H24V70H130V130H70V100" fill="none" stroke="#7e57c2" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<text x="62" y="124" font-size="52" text-anchor="middle">🐭</text><text x="160" y="52" font-size="40" text-anchor="middle">🧀</text></svg>';
  let el = null, gen = 0, idleT = null, played = 0;
  const clearIdle = () => { clearTimeout(idleT); idleT = null; };
  const rnd = (n) => Math.floor(Math.random() * n);

  function injectCss() {
    if (document.getElementById('maze-css')) return;
    const s = document.createElement('style'); s.id = 'maze-css';
    s.textContent = `
.maze{height:100%;display:grid;place-items:center}
.maze .board{position:relative;display:grid;border:7px solid #7e57c2;border-radius:18px;background:#fff;box-shadow:0 10px 24px rgba(60,40,80,.2);touch-action:none}
.maze .mc{box-sizing:border-box;position:relative;transition:background .4s}
.maze .mc.seen{background:#e8def8}
.maze .mc.goal{background:#fff3c4}
.maze .mc.e{border-right:7px solid #7e57c2}.maze .mc.s{border-bottom:7px solid #7e57c2}
.maze .gl{position:absolute;display:grid;place-items:center;line-height:1;pointer-events:none}
.maze .mouse{position:absolute;display:grid;place-items:center;line-height:1;transition:left .12s linear,top .12s linear;touch-action:none;cursor:grab;
  filter:drop-shadow(0 4px 3px rgba(60,40,80,.3));z-index:3}
.maze .mouse.hint{animation:mhint .9s ease-in-out infinite}
@keyframes mhint{50%{transform:scale(1.18)}}
`;
    document.head.appendChild(s);
  }

  /** Perfect maze by iterative depth-first search. walls: per cell {e,s} (east / south wall present). */
  function carve(C, R) {
    const g = []; for (let y = 0; y < R; y++) { g.push([]); for (let x = 0; x < C; x++) g[y].push({ e: true, s: true, v: false }); }
    const st = [[0, 0]]; g[0][0].v = true;
    while (st.length) {
      const [x, y] = st[st.length - 1], nb = [];
      if (x > 0 && !g[y][x - 1].v) nb.push([x - 1, y, 'w']);
      if (x < C - 1 && !g[y][x + 1].v) nb.push([x + 1, y, 'e']);
      if (y > 0 && !g[y - 1][x].v) nb.push([x, y - 1, 'n']);
      if (y < R - 1 && !g[y + 1][x].v) nb.push([x, y + 1, 's']);
      if (!nb.length) { st.pop(); continue; }
      const [nx, ny, d] = nb[rnd(nb.length)];
      if (d === 'e') g[y][x].e = false; if (d === 'w') g[y][nx].e = false;
      if (d === 's') g[y][x].s = false; if (d === 'n') g[ny][x].s = false;
      g[ny][nx].v = true; st.push([nx, ny]);
    }
    return g;
  }
  const open = (g, x, y, nx, ny) => nx > x ? !g[y][x].e : nx < x ? !g[y][nx].e : ny > y ? !g[y][x].s : !g[ny][x].s;

  async function round() {
    const my = ++gen; clearIdle();
    const { c: C, r: R } = SIZES[KG.level('maze') - 1], g = carve(C, R);
    const sr = rnd(R); let gr = rnd(R);
    el.innerHTML = '<div class="maze"><div class="board"></div></div>';
    const root = el.firstChild, board = root.querySelector('.board');
    const box = el.getBoundingClientRect();
    const cs = Math.floor(Math.min((box.width - 40) / C, (box.height - 30) / R, 150));
    board.style.gridTemplateColumns = 'repeat(' + C + ',' + cs + 'px)'; board.style.gridTemplateRows = 'repeat(' + R + ',' + cs + 'px)';
    const cells = [];
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      const d = document.createElement('div'); d.className = 'mc' + (g[y][x].e && x < C - 1 ? ' e' : '') + (g[y][x].s && y < R - 1 ? ' s' : '');
      board.appendChild(d); cells.push(d);
    }
    cells[gr * C + C - 1].classList.add('goal');
    const mk = (cls, txt, x, y, f) => {
      const d = document.createElement('div'); d.className = cls; d.textContent = txt;
      d.style.width = d.style.height = cs * 0.8 + 'px'; d.style.fontSize = cs * f + 'px'; board.appendChild(d); return d;
    };
    const place = (d, x, y) => { d.style.left = x * cs + cs * 0.1 + 'px'; d.style.top = y * cs + cs * 0.1 + 'px'; };
    const cheese = mk('gl', '🧀', 0, 0, 0.62); place(cheese, C - 1, gr);
    const mouse = mk('mouse', '🐭', 0, 0, 0.62); mouse.setAttribute('aria-label', 'mouse');
    let cx = 0, cy = sr, won = false, queue = [], busy = false, id = null, lastBump = 0;
    mouse.style.transition = 'none'; place(mouse, cx, cy); mouse.offsetWidth; mouse.style.transition = '';
    cells[cy * C + cx].classList.add('seen');

    function arm() {
      clearIdle();
      idleT = setTimeout(async () => {
        if (my !== gen || won) return;
        mouse.classList.add('hint'); await KG.say('maze_intro'); if (my === gen) arm();
      }, 16000);
    }
    const pathTo = (tx, ty) => {   // short BFS over open passages
      const prev = new Map(), key = (x, y) => x + ',' + y, q = [[cx, cy, 0]]; prev.set(key(cx, cy), null);
      while (q.length) {
        const [x, y, d] = q.shift();
        if (x === tx && y === ty) { const p = []; let k = key(x, y); while (k) { const [a, b] = k.split(',').map(Number); p.unshift([a, b]); k = prev.get(k); } return p; }
        if (d >= 4) continue;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= C || ny >= R || prev.has(key(nx, ny)) || !open(g, x, y, nx, ny)) return;
          prev.set(key(nx, ny), key(x, y)); q.push([nx, ny, d + 1]);
        });
      }
      return null;
    };
    async function pump() {
      if (busy) return; busy = true;
      while (queue.length && my === gen && !won) {
        [cx, cy] = queue.shift(); place(mouse, cx, cy);
        cells[cy * C + cx].classList.add('seen'); KG.sfx.pop();
        await KG.wait(120);
        if (cx === C - 1 && cy === gr) { win(); break; }
      }
      busy = false;
    }
    async function win() {
      won = true; clearIdle(); queue = [];
      KG.sfx.chime(); KG.confetti(40);
      cheese.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 600 });
      await KG.say('maze_win'); if (my !== gen) return;
      await KG.wait(1000); if (my !== gen) return;
      if (++played % 3 === 0) { await KG.offer('play_again', ['again']); if (my !== gen) return; }
      round();
    }
    const cellOf = (e) => { const r = board.getBoundingClientRect(); return [Math.floor((e.clientX - r.left - 7) / cs), Math.floor((e.clientY - r.top - 7) / cs)]; };
    mouse.addEventListener('pointerdown', (e) => {
      if (won || id !== null) return; id = e.pointerId; mouse.setPointerCapture(id); mouse.classList.remove('hint'); arm();
    });
    mouse.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id || won) return;
      const [tx, ty] = cellOf(e);
      if (tx < 0 || ty < 0 || tx >= C || ty >= R) return;
      const last = queue.length ? queue[queue.length - 1] : [cx, cy];
      if (last[0] === tx && last[1] === ty) return;
      if (queue.length > 3) return;
      const p = pathTo(tx, ty);
      if (p && p.length > 1) { queue = p.slice(1); pump(); arm(); }
      else if (Math.abs(tx - cx) + Math.abs(ty - cy) === 1 && performance.now() - lastBump > 500) {
        lastBump = performance.now(); KG.sfx.wobble();
        mouse.animate([{ transform: 'translate(0)' }, { transform: 'translate(' + (tx - cx) * 8 + 'px,' + (ty - cy) * 8 + 'px)' }, { transform: 'translate(0)' }], { duration: 220 });
      }
    });
    const end = (e) => { if (e.pointerId === id) id = null; };
    mouse.addEventListener('pointerup', end); mouse.addEventListener('pointercancel', end);
    arm();
    await KG.say('maze_intro'); if (my !== gen) return;
    if (cx === 0 && cy === sr && !won) mouse.classList.add('hint');
  }

  KG.games.maze = {
    id: 'maze', nameLine: 'game_maze', color: '#ffcc80', dark: '#cc9a4f', icon: ICON,
    howto: {
      sv: 'Musen står i ena kanten av en labyrint och osten i den andra. Barnet drar musen genom gångarna fram till osten. Musen kan inte gå genom väggar – den skakar lite. Rutorna musen besökt får en ljus spårfärg. Nivå 1: liten labyrint (4×3), nivå 2: medel (6×4), nivå 3: stor (8×6).',
      en: 'The mouse stands at one side of a maze and the cheese at the other. The child drags the mouse through the corridors to the cheese. The mouse cannot go through walls – it shakes a little. Squares it has visited get a light trail. Level 1: small maze (4×3), level 2: medium (6×4), level 3: large (8×6).'
    },
    start(root) { el = root; injectCss(); played = 0; round(); },
    stop() { gen++; clearIdle(); }
  };
})();
