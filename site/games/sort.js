// SPDX-License-Identifier: AGPL-3.0-or-later
/* Game: Sortera efter storlek / Sort by size.
   Several copies of one picture in different sizes lie in a jumble at the bottom. Drag each one onto
   the empty outline of its size at the top (smallest to biggest, or the other way round on level 3).
   Wrong size: it slides back. No scores, no timer. Level 1: 3 sizes, level 2: 4, level 3: 5 + both directions. */
(function () {
  'use strict';
  const KG = window.KG;
  const PICS = ['🐱', '🐶', '🐥', '🐟', '🐸', '🍎', '🚗', '🐰', '🐻', '🐼'];
  const ICON = '<svg viewBox="0 0 200 200"><g font-size="40"><text x="26" y="150">🐱</text></g><g font-size="64"><text x="62" y="150">🐱</text></g><g font-size="96"><text x="108" y="150">🐱</text></g>' +
    '<path d="M24 172H176" stroke="#fff" stroke-width="8" stroke-linecap="round"/></svg>';
  let el = null, gen = 0, idleT = null, played = 0, last = '';
  const clearIdle = () => { clearTimeout(idleT); idleT = null; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function injectCss() {
    if (document.getElementById('sort-css')) return;
    const s = document.createElement('style'); s.id = 'sort-css';
    s.textContent = `
.sort{height:100%;display:grid;grid-template-rows:1fr 1fr;position:relative}
.sort .slots,.sort .tray{display:flex;justify-content:center;align-items:flex-end;gap:3vmin;padding:1vmin 3vmin 2.5vmin}
.sort .slots{border-bottom:6px dashed rgba(126,87,194,.25);margin:0 4vmin}
.sort .slot{border-radius:20px;background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 4px rgba(126,87,194,.22);display:grid;place-items:end center;
  line-height:1;transition:transform .15s,background .2s}
.sort .slot span{opacity:.0;transition:opacity .3s}
.sort .slot.over{transform:scale(1.06);background:#fff}
.sort .slot.ok{background:#fff;box-shadow:inset 0 0 0 5px #66bb6a}
.sort .slot.ok span{opacity:1}
.sort .it{border:0;background:none;padding:0;line-height:1;touch-action:none;cursor:grab;filter:drop-shadow(0 8px 6px rgba(60,40,80,.25));
  animation:sin .45s cubic-bezier(.3,1.6,.5,1) backwards;position:relative;z-index:5}
@keyframes sin{from{transform:scale(0)}}
.sort .it.hint{animation:shint2 .9s ease-in-out infinite}
@keyframes shint2{50%{transform:translateY(-10px) scale(1.08)}}
`;
    document.head.appendChild(s);
  }

  async function round() {
    const my = ++gen; clearIdle();
    const lvl = KG.level('sort'), n = lvl + 2, up = lvl < 3 || Math.random() < 0.5;
    let pic; do { pic = PICS[Math.floor(Math.random() * PICS.length)]; } while (pic === last); last = pic;
    const box = el.getBoundingClientRect();
    const big = Math.min(box.height * 0.36, box.width / (n * 0.7 + 0.6) * 0.95, 200);
    const sizes = Array.from({ length: n }, (_, i) => Math.round(big * (0.42 + 0.58 * i / (n - 1))));   // ascending
    const order = up ? sizes.slice() : sizes.slice().reverse();
    const askId = up ? 'sort_up' : 'sort_down';
    el.innerHTML = '<div class="sort"><div class="slots"></div><div class="tray"></div></div>';
    const slotsEl = el.querySelector('.slots'), tray = el.querySelector('.tray');
    const slots = order.map((z) => {
      const d = document.createElement('div'); d.className = 'slot'; d.dataset.z = z;
      d.style.width = d.style.height = z + 'px'; d.style.fontSize = z * 0.82 + 'px';
      d.innerHTML = '<span>' + pic + '</span>'; slotsEl.appendChild(d); return d;
    });
    const items = shuffle(sizes.slice()).map((z, i) => {
      const b = document.createElement('button'); b.className = 'it'; b.dataset.z = z; b.textContent = pic; b.setAttribute('aria-label', pic);
      b.style.fontSize = z * 0.82 + 'px'; b.style.width = b.style.height = z + 'px'; b.style.animationDelay = i * 0.07 + 's';
      tray.appendChild(b); return b;
    });
    let left = n, locked = false;
    function arm() {
      clearIdle();
      idleT = setTimeout(async () => {
        if (my !== gen || locked) return;
        const f = items.find((x) => x.style.visibility !== 'hidden'); if (f) f.classList.add('hint');
        await KG.say(askId); if (my === gen) arm();
      }, 16000);
    }
    const nearest = (x, y) => {
      let best = null, bd = 1e9;
      slots.forEach((s) => { if (s.classList.contains('ok')) return; const r = s.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (d < bd && d < Math.max(r.width, 90) * 0.8) { bd = d; best = s; } });
      return best;
    };
    items.forEach((it) => {
      let id = null, sx = 0, sy = 0, dragging = false;
      it.addEventListener('pointerdown', (e) => {
        if (locked || id !== null || it.style.visibility === 'hidden') return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY; dragging = false; it.setPointerCapture(id); items.forEach((x) => x.classList.remove('hint')); arm();
      });
      it.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (!dragging && Math.hypot(dx, dy) > 8) { dragging = true; KG.sfx.pop(); }
        if (dragging) { it.style.transform = `translate(${dx}px,${dy}px)`; const n2 = nearest(e.clientX, e.clientY); slots.forEach((s) => s.classList.toggle('over', s === n2)); }
      });
      const end = async (e) => {
        if (e.pointerId !== id) return;
        id = null; slots.forEach((s) => s.classList.remove('over'));
        if (!dragging) { it.style.transform = ''; KG.say(askId); return; }
        dragging = false;
        const t = e.type === 'pointercancel' ? null : nearest(e.clientX, e.clientY);
        if (t && t.dataset.z === it.dataset.z) {
          it.style.visibility = 'hidden'; it.style.transform = ''; t.classList.add('ok'); KG.sfx.star(); left--;
          if (left === 0) {
            locked = true; clearIdle(); KG.sfx.chime(); KG.confetti(40);
            slots.forEach((s, i) => s.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-16px)' }, { transform: 'translateY(0)' }], { duration: 450, delay: i * 90 }));
            await KG.say('sort_win'); if (my !== gen) return;
            await KG.wait(1000); if (my !== gen) return;
            if (++played % 3 === 0) { await KG.offer('play_again', ['again']); if (my !== gen) return; }
            round();
          }
        } else {
          KG.sfx.wobble();
          await it.animate([{ transform: it.style.transform }, { transform: 'translate(0,0)' }], { duration: 300, easing: 'ease-out' }).finished.catch(() => {});
          it.style.transform = '';
          if (t) t.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 400 });
        }
      };
      it.addEventListener('pointerup', end); it.addEventListener('pointercancel', end);
    });
    arm();
    await KG.say(askId); if (my !== gen) return;
    const f = items[0]; if (f && !locked) f.classList.add('hint');
  }

  KG.games.sort = {
    id: 'sort', nameLine: 'game_sort', color: '#aed581', dark: '#7da84e', icon: ICON,
    howto: {
      sv: 'Flera likadana bilder i olika storlek ligger blandade längst ner. Barnet drar varje bild till den tomma rutan med samma storlek högst upp, från minst till störst. Fel storlek glider tillbaka. Nivå 1: 3 storlekar, nivå 2: 4, nivå 3: 5 – och ibland från störst till minst.',
      en: 'Several copies of the same picture in different sizes lie jumbled at the bottom. The child drags each one to the empty box of the same size at the top, from smallest to biggest. The wrong size slides back. Level 1: 3 sizes, level 2: 4, level 3: 5 – and sometimes from biggest to smallest.'
    },
    start(root) { el = root; injectCss(); played = 0; last = ''; round(); },
    stop() { gen++; clearIdle(); }
  };
})();
