// SPDX-License-Identifier: AGPL-3.0-or-later
/* Game: Städa rummet / Tidy the room.
   Things lie scattered on the floor. Drag each one to the place where it belongs (toys to the toy box,
   clothes to the basket, books to the shelf, fruit to the bowl). A wrong place: it slides back.
   Level 1: 2 places, 4 things. Level 2: 3 places, 6 things. Level 3: 4 places, 12 things. */
(function () {
  'use strict';
  const KG = window.KG;
  const CATS = [
    { id: 'toys', home: '🧸', color: '#ffcc80', items: ['🚗', '⚽', '🎈', '🧩'] },
    { id: 'clothes', home: '🧺', color: '#90caf9', items: ['👕', '🧦', '👖', '👗'] },
    { id: 'books', home: '📚', color: '#ce93d8', items: ['📕', '📗', '📘', '📙'] },
    { id: 'fruit', home: '🥣', color: '#a5d6a7', items: ['🍌', '🍇', '🍓', '🍊'] }
  ];
  const ICON = '<svg viewBox="0 0 200 200"><rect x="20" y="30" width="160" height="90" rx="14" fill="#fff" opacity=".7"/><g font-size="52" text-anchor="middle"><text x="60" y="92">🧸</text><text x="140" y="92">📚</text></g>' +
    '<g font-size="40" text-anchor="middle"><text x="50" y="170">🚗</text><text x="100" y="180">📕</text><text x="150" y="168">⚽</text></g></svg>';
  let el = null, gen = 0, idleT = null, played = 0;
  const clearIdle = () => { clearTimeout(idleT); idleT = null; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function injectCss() {
    if (document.getElementById('room-css')) return;
    const s = document.createElement('style'); s.id = 'room-css';
    s.textContent = `
.room{height:100%;display:grid;grid-template-rows:auto 1fr;position:relative}
.room .homes{display:flex;justify-content:center;gap:4vmin;padding:1vmin 3vmin 0}
.room .home2{width:min(22vmin,190px);height:min(22vmin,190px);border-radius:28px;background:var(--c);display:grid;place-items:center;position:relative;
  font-size:min(14vmin,120px);line-height:1;box-shadow:0 8px 0 rgba(0,0,0,.14),0 12px 18px rgba(60,40,80,.15);transition:transform .15s}
.room .home2.over{transform:scale(1.1)}
.room .home2 .cnt{position:absolute;right:-6px;top:-6px;min-width:1.3em;padding:0 .3em;border-radius:999px;background:#43a047;color:#fff;border:3px solid #fff;
  font:900 min(4.5vmin,36px)/1.3 "Nunito",system-ui,sans-serif;text-align:center;transform:scale(0);transition:transform .25s cubic-bezier(.3,1.6,.5,1)}
.room .home2.has .cnt{transform:scale(1)}
.room .floor{position:relative;margin:2vmin 3vmin 2vmin;border-radius:32px;background:repeating-linear-gradient(90deg,#f3e0c3 0 60px,#ecd5b3 60px 62px);
  box-shadow:inset 0 0 0 6px rgba(255,255,255,.5)}
.room .thing{position:absolute;border:0;background:none;padding:0;line-height:1;transform:translate(-50%,-50%);touch-action:none;cursor:grab;
  filter:drop-shadow(0 6px 4px rgba(60,40,80,.25));animation:tin .45s cubic-bezier(.3,1.6,.5,1) backwards;z-index:5}
@keyframes tin{from{transform:translate(-50%,-50%) scale(0)}}
.room .thing.hint{animation:thint .9s ease-in-out infinite}
@keyframes thint{50%{transform:translate(-50%,-50%) scale(1.18)}}
.room .sparkle{position:absolute;inset:0;pointer-events:none;display:grid;place-items:center;font-size:min(30vmin,240px);animation:tin .6s cubic-bezier(.3,1.6,.5,1)}
`;
    document.head.appendChild(s);
  }

  async function round() {
    const my = ++gen; clearIdle();
    const lvl = KG.level('room'), nc = lvl + 1, per = lvl === 3 ? 3 : 2;
    const cats = shuffle(CATS.slice()).slice(0, nc);
    const things = shuffle(cats.flatMap((c) => shuffle(c.items.slice()).slice(0, per).map((e) => ({ e, c }))));
    el.innerHTML = '<div class="room"><div class="homes"></div><div class="floor"></div></div>';
    const homesEl = el.querySelector('.homes'), floor = el.querySelector('.floor');
    const homes = shuffle(cats.slice()).map((c) => {
      const d = document.createElement('div'); d.className = 'home2'; d.dataset.c = c.id; d.style.setProperty('--c', c.color);
      d.innerHTML = c.home + '<span class="cnt">0</span>'; homesEl.appendChild(d); return d;
    });
    const fb = floor.getBoundingClientRect();
    await KG.wait(30); if (my !== gen) return;
    const fr = floor.getBoundingClientRect(), W = fr.width || fb.width, H = fr.height || fb.height;
    const sz = Math.min(Math.max(48, Math.min(W / 8, H / 3)), 110);
    const cols = Math.ceil(Math.sqrt(things.length * W / H)), rows = Math.ceil(things.length / cols);
    const cells = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([r, c]);
    shuffle(cells);
    const els = things.map((t, i) => {
      const [r, c] = cells[i], b = document.createElement('button');
      b.className = 'thing'; b.textContent = t.e; b.dataset.c = t.c.id; b.setAttribute('aria-label', t.e);
      b.style.fontSize = sz * 0.85 + 'px'; b.style.width = b.style.height = sz + 'px'; b.style.animationDelay = i * 0.05 + 's';
      b.style.left = ((c + 0.5) / cols * 100 + (Math.random() - 0.5) * 30 / cols) + '%';
      b.style.top = ((r + 0.5) / rows * 100 + (Math.random() - 0.5) * 30 / rows) + '%';
      floor.appendChild(b); return b;
    });
    let left = els.length, locked = false; const counts = {};
    function arm() {
      clearIdle();
      idleT = setTimeout(async () => {
        if (my !== gen || locked) return;
        const f = els.find((x) => x.style.visibility !== 'hidden'); if (f) f.classList.add('hint');
        await KG.say('room_intro'); if (my === gen) arm();
      }, 16000);
    }
    const homeAt = (x, y) => {
      let best = null, bd = 1e9;
      homes.forEach((h) => { const r = h.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (d < r.width * 0.75 && d < bd) { bd = d; best = h; } });
      return best;
    };
    els.forEach((it) => {
      let id = null, sx = 0, sy = 0, dragging = false;
      const base = 'translate(-50%,-50%)';
      it.addEventListener('pointerdown', (e) => {
        if (locked || id !== null) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; dragging = false;
        it.setPointerCapture(id); els.forEach((x) => x.classList.remove('hint')); arm();
      });
      it.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (!dragging && Math.hypot(dx, dy) > 8) { dragging = true; KG.sfx.pop(); it.style.animation = 'none'; }
        if (dragging) { it.style.transform = base + ` translate(${dx}px,${dy}px) scale(1.15)`; const h = homeAt(e.clientX, e.clientY); homes.forEach((x) => x.classList.toggle('over', x === h)); }
      });
      const end = async (e) => {
        if (e.pointerId !== id) return;
        id = null; homes.forEach((h) => h.classList.remove('over'));
        if (!dragging) { it.style.transform = ''; KG.say('room_intro'); return; }
        dragging = false;
        const h = e.type === 'pointercancel' ? null : homeAt(e.clientX, e.clientY);
        if (h && h.dataset.c === it.dataset.c) {
          it.style.visibility = 'hidden'; KG.sfx.star(); left--;
          counts[h.dataset.c] = (counts[h.dataset.c] || 0) + 1;
          h.classList.add('has'); h.querySelector('.cnt').textContent = counts[h.dataset.c];
          h.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 400 });
          if (left === 0) {
            locked = true; clearIdle(); KG.sfx.chime(); KG.confetti(45);
            const sp = document.createElement('div'); sp.className = 'sparkle'; sp.textContent = '✨'; el.firstChild.appendChild(sp);
            await KG.say('room_win'); if (my !== gen) return;
            await KG.wait(1000); if (my !== gen) return;
            if (++played % 3 === 0) { await KG.offer('play_again', ['again']); if (my !== gen) return; }
            round();
          }
        } else {
          KG.sfx.wobble();
          await it.animate([{ transform: it.style.transform }, { transform: base }], { duration: 300, easing: 'ease-out' }).finished.catch(() => {});
          it.style.transform = '';
          if (h) h.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 400 });
        }
      };
      it.addEventListener('pointerup', end); it.addEventListener('pointercancel', end);
    });
    arm();
    await KG.say('room_intro'); if (my !== gen) return;
    const f = els[0]; if (f && !locked) f.classList.add('hint');
  }

  KG.games.room = {
    id: 'room', nameLine: 'game_room', color: '#ffab91', dark: '#cc7a60', icon: ICON,
    howto: {
      sv: 'Saker ligger utspridda på golvet. Barnet drar varje sak dit den hör hemma: leksaker till leksakslådan (nalle), kläder till tvättkorgen, böcker till bokhyllan och frukt till skålen. Fel ställe: saken glider tillbaka. Nivå 1: 2 platser och 4 saker, nivå 2: 3 platser och 6 saker, nivå 3: 4 platser och 12 saker.',
      en: 'Things lie scattered on the floor. The child drags each one to where it belongs: toys to the toy box (teddy), clothes to the laundry basket, books to the bookshelf and fruit to the bowl. The wrong place: the thing slides back. Level 1: 2 places and 4 things, level 2: 3 places and 6 things, level 3: 4 places and 12 things.'
    },
    start(root) { el = root; injectCss(); played = 0; round(); },
    stop() { gen++; clearIdle(); }
  };
})();
