// SPDX-License-Identifier: AGPL-3.0-or-later
/* Game: Rören / The pipes.
   A tap on the left, a basin on the right. Five random pipe pieces lie in a tray; drag one onto the
   board (tap a piece to turn it) so that water can run from the tap into the basin. Connected pipes
   fill with water as you go. When the tray is empty five new pieces arrive. Placing a piece on an
   occupied square replaces it, so the game can never get stuck. No scores, no failure. */
(function () {
  'use strict';
  const KG = window.KG;
  const N = 1, E = 2, S = 4, W = 8;
  const DIRS = [[N, 0, -1, S], [E, 1, 0, W], [S, 0, 1, N], [W, -1, 0, E]];
  const LEVELS = [
    { cols: 4, rows: 3, jog: false, rocks: 0 },
    { cols: 5, rows: 3, jog: true, rocks: 0 },
    { cols: 5, rows: 4, jog: true, rocks: 4 }
  ];
  const ICON = '<svg viewBox="0 0 200 200"><g fill="none" stroke-linejoin="round"><path d="M12 70H70V130H130V70H188" stroke="#5d4a78" stroke-width="30"/>' +
    '<path d="M12 70H70V130H130V70H188" stroke="#4fc3f7" stroke-width="18"/></g><circle cx="22" cy="70" r="12" fill="#fff" opacity=".7"/></svg>';

  let el = null, gen = 0, idleT = null, played = 0;
  const rotMask = (m) => ((m << 1) | (m >> 3)) & 15;
  const clearIdle = () => { clearTimeout(idleT); idleT = null; };
  const rnd = (n) => Math.floor(Math.random() * n);
  const pt = (m) => ({ [N]: '50 0', [E]: '100 50', [S]: '50 100', [W]: '0 50' }[m]);

  function injectCss() {
    if (document.getElementById('pipes-css')) return;
    const s = document.createElement('style'); s.id = 'pipes-css';
    s.textContent = `
.pipes{height:100%;display:grid;grid-template-rows:1fr auto;position:relative;--cs:min(12vmin,100px)}
.pipes .play{display:flex;align-items:center;justify-content:center;gap:1vmin}
.pipes .board{display:grid;gap:3px;padding:6px;border-radius:24px;background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 4px rgba(255,255,255,.7)}
.pipes .cell{width:var(--cs);height:var(--cs);border-radius:12px;background:rgba(120,100,150,.12);position:relative}
.pipes .cell.rock{background:none;display:grid;place-items:center;font-size:calc(var(--cs)*.7)}
.pipes .cell.over{background:rgba(126,87,194,.35)}
.pipes .pc{width:100%;height:100%;display:block;touch-action:none;cursor:pointer;transition:transform .22s}
.pipes .pc svg{width:100%;height:100%;display:block;overflow:visible}
.pipes .water{opacity:0;transition:opacity .35s}
.pipes .pc.wet .water{opacity:1}
.pipes .tap,.pipes .basin{width:calc(var(--cs)*1.3);display:grid;place-items:center;font-size:calc(var(--cs)*.95);line-height:1;position:relative}
.pipes .basin .tub{width:100%;height:calc(var(--cs)*1.1);border:5px solid #7e57c2;border-top-width:9px;border-radius:14px 14px 40% 40%;background:#fff;position:relative;overflow:hidden}
.pipes .basin .lvl{position:absolute;left:0;right:0;bottom:0;height:0;background:#4fc3f7;transition:height 1.6s ease-out}
.pipes .basin.full .lvl{height:100%}
.pipes .tray{display:flex;justify-content:center;gap:2.5vmin;padding:1.5vmin 3vmin 2.5vmin;min-height:calc(var(--cs)*1.3)}
.pipes .slot{width:calc(var(--cs)*1.1);height:calc(var(--cs)*1.1);border-radius:16px;background:rgba(255,255,255,.7);padding:4px;
  animation:pin .45s cubic-bezier(.3,1.6,.5,1) backwards}
.pipes .slot:nth-child(2){animation-delay:.07s}.pipes .slot:nth-child(3){animation-delay:.14s}.pipes .slot:nth-child(4){animation-delay:.21s}.pipes .slot:nth-child(5){animation-delay:.28s}
@keyframes pin{from{transform:scale(0)}}
.pipes .slot.hint .pc{animation:phint .9s ease-in-out infinite}
@keyframes phint{50%{transform:scale(1.14)}}
.pipes .ghost{position:absolute;width:calc(var(--cs)*1.05);height:calc(var(--cs)*1.05);pointer-events:none;z-index:9;filter:drop-shadow(0 10px 8px rgba(60,40,80,.3))}
`;
    document.head.appendChild(s);
  }

  /** Shape: 'S' straight (E-W at rotation 0) or 'C' corner (N-E at rotation 0). */
  function svgFor(kind) {
    const d = kind === 'S' ? 'M0 50L100 50' : 'M50 0L50 50L100 50';
    return '<svg viewBox="0 0 100 100"><path d="' + d + '" fill="none" stroke="#5d4a78" stroke-width="40" stroke-linejoin="round"/>' +
      '<path d="' + d + '" fill="none" stroke="#b9a7d6" stroke-width="26" stroke-linejoin="round"/>' +
      '<path class="water" d="' + d + '" fill="none" stroke="#29b6f6" stroke-width="26" stroke-linejoin="round"/></svg>';
  }
  function makePiece(kind, rot) {
    const b = document.createElement('div');
    b.className = 'pc'; b.dataset.k = kind; b.dataset.rot = rot;
    b.innerHTML = svgFor(kind); b.style.transform = 'rotate(' + rot * 90 + 'deg)';
    b._angle = rot * 90;
    return b;
  }
  function maskOf(b) {
    let m = b.dataset.k === 'S' ? E | W : N | E;
    for (let i = 0; i < (+b.dataset.rot % 4 + 4) % 4; i++) m = rotMask(m);
    return m;
  }
  function turn(b) {
    b.dataset.rot = +b.dataset.rot + 1; b._angle += 90;
    b.style.transform = 'rotate(' + b._angle + 'deg)';
  }

  /** Random board: source row, basin row and rocks that stay off one guaranteed route. */
  function makeBoard(cfg) {
    const sr = rnd(cfg.rows);
    let br = sr;
    if (cfg.jog) { do { br = rnd(cfg.rows); } while (br === sr); }
    const route = new Set(); let r = sr;
    const turnCol = cfg.jog ? 1 + rnd(cfg.cols - 2) : 0;
    for (let c = 0; c < cfg.cols; c++) {
      route.add(c + ',' + r);
      if (c === turnCol && r !== br) { const st = br > r ? 1 : -1; while (r !== br) { r += st; route.add(c + ',' + r); } }
    }
    const rocks = new Set();
    let guard = 0;
    while (rocks.size < cfg.rocks && guard++ < 200) {
      const k = rnd(cfg.cols) + ',' + rnd(cfg.rows);
      if (!route.has(k)) rocks.add(k);
    }
    return { sr, br, rocks };
  }

  async function round() {
    const my = ++gen; clearIdle();
    const cfg = LEVELS[KG.level('pipes') - 1], bd = makeBoard(cfg);
    el.innerHTML = '<div class="pipes"><div class="play"><div class="tap">🚰</div><div class="board"></div>' +
      '<div class="basin"><div class="tub"><div class="lvl"></div></div></div></div><div class="tray"></div></div>';
    const root = el.firstChild, board = root.querySelector('.board'), tray = root.querySelector('.tray'),
      basin = root.querySelector('.basin'), tapEl = root.querySelector('.tap');
    board.style.gridTemplateColumns = 'repeat(' + cfg.cols + ',var(--cs))';
    const cells = [];
    for (let r = 0; r < cfg.rows; r++) for (let c = 0; c < cfg.cols; c++) {
      const d = document.createElement('div'); d.className = 'cell'; d.dataset.c = c; d.dataset.r = r;
      if (bd.rocks.has(c + ',' + r)) { d.classList.add('rock'); d.textContent = '🪨'; d.dataset.rock = '1'; }
      board.appendChild(d); cells.push(d);
    }
    const cellAt = (c, r) => (c < 0 || r < 0 || c >= cfg.cols || r >= cfg.rows) ? null : cells[r * cfg.cols + c];
    // align tap and basin with their rows
    tapEl.style.alignSelf = basin.style.alignSelf = 'flex-start';
    const place = () => {
      const bt = board.getBoundingClientRect(), pr = root.querySelector('.play').getBoundingClientRect();
      const c0 = cellAt(0, bd.sr).getBoundingClientRect(), c1 = cellAt(cfg.cols - 1, bd.br).getBoundingClientRect();
      tapEl.style.marginTop = (c0.top - pr.top + c0.height / 2 - tapEl.offsetHeight / 2) + 'px';
      basin.style.marginTop = (c1.top - pr.top + c1.height / 2 - basin.offsetHeight / 2) + 'px';
      void bt;
    };
    requestAnimationFrame(place);

    let won = false;
    function flow() {
      const wet = new Set(); let reached = false;
      const start = cellAt(0, bd.sr);
      const pcOf = (c) => c && c.querySelector('.pc');
      if (pcOf(start) && (maskOf(pcOf(start)) & W)) {
        const q = [start]; wet.add(start);
        while (q.length) {
          const cur = q.shift(), m = maskOf(pcOf(cur)), c = +cur.dataset.c, r = +cur.dataset.r;
          if (c === cfg.cols - 1 && r === bd.br && (m & E)) reached = true;
          DIRS.forEach(([bit, dx, dy, opp]) => {
            if (!(m & bit)) return;
            const nb = cellAt(c + dx, r + dy);
            if (!nb || wet.has(nb) || !pcOf(nb)) return;
            if (maskOf(pcOf(nb)) & opp) { wet.add(nb); q.push(nb); }
          });
        }
      }
      cells.forEach((c) => { const p = pcOf(c); if (p) p.classList.toggle('wet', wet.has(c)); });
      return reached;
    }
    async function check() {
      arm();
      if (won || my !== gen) return;
      if (!flow()) return;
      won = true; clearIdle();
      KG.sfx.splash(); basin.classList.add('full');
      await KG.wait(900); if (my !== gen) return;
      KG.sfx.chime(); KG.confetti(40);
      await KG.say('pipes_win'); if (my !== gen) return;
      await KG.wait(1200); if (my !== gen) return;
      if (++played % 3 === 0) { await KG.offer('play_again', ['again']); if (my !== gen) return; }
      round();
    }

    function arm() {
      clearIdle();
      idleT = setTimeout(async () => {
        if (my !== gen || won) return;
        const s = tray.querySelector('.slot'); if (s) s.classList.add('hint');
        await KG.say(Math.random() < 0.5 ? 'pipes_intro' : 'pipes_turn');
        if (my === gen) arm();
      }, 16000);
    }

    /* ---- tray: five random pieces at a time ---- */
    function deal() {
      tray.innerHTML = '';
      const kinds = KG.level('pipes') === 1 ? ['S', 'S', 'S', 'S', 'C'] : ['S', 'C', 'S', 'C', Math.random() < 0.5 ? 'S' : 'C'];
      kinds.sort(() => Math.random() - 0.5).forEach((k) => {
        const slot = document.createElement('div'); slot.className = 'slot';
        const pc = makePiece(k, rnd(4)); slot.appendChild(pc); tray.appendChild(slot); drag(pc, slot);
      });
    }
    const cellUnder = (x, y) => {
      let best = null, bdist = 1e9;
      cells.forEach((c) => {
        if (c.dataset.rock) return;
        const r = c.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (d < r.width * 0.7 && d < bdist) { bdist = d; best = c; }
      });
      return best;
    };
    function drag(pc, slot) {
      let id = null, sx = 0, sy = 0, ghost = null;
      pc.addEventListener('pointerdown', (e) => {
        if (won || id !== null) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; pc.setPointerCapture(id); arm();
        slot.classList.remove('hint');
      });
      pc.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        if (!ghost && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) {
          ghost = makePiece(pc.dataset.k, +pc.dataset.rot); ghost.classList.add('ghost'); ghost.style.transition = 'none';
          root.appendChild(ghost); pc.style.visibility = 'hidden'; KG.sfx.pop();
        }
        if (ghost) {
          const sr = root.getBoundingClientRect(), w = ghost.offsetWidth;
          ghost.style.left = (e.clientX - sr.left - w / 2) + 'px'; ghost.style.top = (e.clientY - sr.top - w / 2) + 'px';
          const c = cellUnder(e.clientX, e.clientY); cells.forEach((x) => x.classList.toggle('over', x === c));
        }
      });
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null; cells.forEach((x) => x.classList.remove('over'));
        if (!ghost) { turn(pc); KG.sfx.pop(); return; }          // a tap turns the piece
        const g = ghost; ghost = null; g.remove(); pc.style.visibility = '';
        const c = e.type === 'pointercancel' ? null : cellUnder(e.clientX, e.clientY);
        if (!c) return;
        const old = c.querySelector('.pc'); if (old) old.remove();
        const np = makePiece(pc.dataset.k, +pc.dataset.rot); np.style.transition = 'none';
        c.appendChild(np); np.offsetWidth; np.style.transition = '';
        np.addEventListener('click', () => { if (won) return; turn(np); KG.sfx.pop(); setTimeout(check, 250); });
        slot.remove(); KG.sfx.thud();
        if (!tray.querySelector('.slot')) deal();
        check();
      };
      pc.addEventListener('pointerup', end); pc.addEventListener('pointercancel', end);
    }
    deal(); arm();
    await KG.say('pipes_intro'); if (my !== gen) return;
  }

  KG.games.pipes = {
    id: 'pipes', nameLine: 'game_pipes', color: '#80deea', dark: '#4bacb8', icon: ICON,
    howto: {
      sv: 'En kran till vänster och en bassäng till höger. Fem slumpade rörbitar ligger längst ner. Barnet drar en bit till brädet och trycker på en bit för att vrida den, så att vattnet kan rinna från kranen till bassängen. Rör som är kopplade till kranen fylls med vatten. Är alla fem använda kommer fem nya. Man kan lägga en bit ovanpå en annan för att byta ut den. Nivå 1: raka rör på en rad. Nivå 2: bassängen ligger på en annan rad, så vattnet måste svänga. Nivå 3: större bräde med stenar i vägen.',
      en: 'A tap on the left and a basin on the right. Five random pipe pieces wait at the bottom. The child drags a piece onto the board and taps a piece to turn it, so water can run from the tap to the basin. Pipes connected to the tap fill with water. When all five are used, five new ones arrive. A piece can be dropped on top of another to replace it. Level 1: straight pipes in one row. Level 2: the basin is on another row, so the water must turn. Level 3: a bigger board with rocks in the way.'
    },
    start(root) { el = root; injectCss(); played = 0; round(); },
    stop() { gen++; clearIdle(); }
  };
})();
