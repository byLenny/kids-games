// SPDX-License-Identifier: AGPL-3.0-or-later
/* Game: Hitta paren / Find the pairs (memory).
   Flip two cards; if the pictures match they stay face up, otherwise they flip back. No timer,
   no score. Level 1: 3 pairs, level 2: 6 pairs, level 3: 10 pairs. */
(function () {
  'use strict';
  const KG = window.KG;
  const PICS = ['🐱', '🐶', '🐥', '🐟', '🐸', '🍎', '🚗', '🐰', '🐻', '🦊', '🐼', '🐷', '🌻', '⭐'];
  const GRID = [{ c: 3, r: 2 }, { c: 4, r: 3 }, { c: 5, r: 4 }];
  const ICON = '<svg viewBox="0 0 200 200"><g transform="rotate(-8 60 100)"><rect x="22" y="48" width="76" height="104" rx="14" fill="#fff"/><text x="60" y="118" font-size="52" text-anchor="middle">🐱</text></g>' +
    '<g transform="rotate(8 140 100)"><rect x="102" y="48" width="76" height="104" rx="14" fill="#fff"/><text x="140" y="118" font-size="52" text-anchor="middle">🐱</text></g></svg>';
  let el = null, gen = 0, idleT = null, played = 0;
  const clearIdle = () => { clearTimeout(idleT); idleT = null; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function injectCss() {
    if (document.getElementById('match-css')) return;
    const s = document.createElement('style'); s.id = 'match-css';
    s.textContent = `
.match{height:100%;display:grid;place-items:center}
.match .board{display:grid;gap:1.6vmin}
.match .card2{position:relative;border:0;padding:0;background:none;perspective:700px;animation:min .4s cubic-bezier(.3,1.6,.5,1) backwards}
@keyframes min{from{transform:scale(0)}}
.match .in{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .4s}
.match .card2.up .in{transform:rotateY(180deg)}
.match .face,.match .back{position:absolute;inset:0;border-radius:22px;display:grid;place-items:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;
  box-shadow:0 6px 0 rgba(0,0,0,.14),0 10px 16px rgba(60,40,80,.15)}
.match .back{background:repeating-linear-gradient(45deg,#9575cd 0 14px,#7e57c2 14px 28px);color:#fff;font:900 var(--fs)/1 "Nunito",system-ui,sans-serif}
.match .face{background:#fff;transform:rotateY(180deg);font-size:var(--fs)}
.match .card2.done .face{background:#e8f5e9;box-shadow:0 0 0 5px #66bb6a}
.match .card2.hint .in{animation:mh .9s ease-in-out infinite}
@keyframes mh{50%{transform:scale(1.08)}}
`;
    document.head.appendChild(s);
  }

  async function round() {
    const my = ++gen; clearIdle();
    const { c: C, r: R } = GRID[KG.level('match') - 1], pairs = C * R / 2;
    const deck = shuffle(shuffle(PICS.slice()).slice(0, pairs).flatMap((p) => [p, p]));
    el.innerHTML = '<div class="match"><div class="board"></div></div>';
    const board = el.querySelector('.board'), box = el.getBoundingClientRect();
    const cs = Math.floor(Math.min((box.width - 30) / C, (box.height - 20) / R, 190) - 8);
    board.style.gridTemplateColumns = 'repeat(' + C + ',' + cs + 'px)'; board.style.gridTemplateRows = 'repeat(' + R + ',' + cs + 'px)';
    board.style.setProperty('--fs', cs * 0.55 + 'px');
    const cards = deck.map((p, i) => {
      const b = document.createElement('button'); b.className = 'card2'; b.dataset.p = p; b.setAttribute('aria-label', 'card');
      b.style.animationDelay = i * 0.04 + 's';
      b.innerHTML = '<div class="in"><div class="back">?</div><div class="face">' + p + '</div></div>';
      board.appendChild(b); return b;
    });
    let first = null, locked = false, found = 0;
    function arm() {
      clearIdle();
      idleT = setTimeout(async () => {
        if (my !== gen) return;
        const c = cards.find((x) => !x.classList.contains('up')); if (c) c.classList.add('hint');
        await KG.say('match_intro'); if (my === gen) arm();
      }, 16000);
    }
    cards.forEach((b) => b.addEventListener('click', async () => {
      if (locked || my !== gen || b.classList.contains('up')) return;
      cards.forEach((x) => x.classList.remove('hint')); arm();
      b.classList.add('up'); KG.sfx.pop();
      if (!first) { first = b; return; }
      const a = first; first = null; locked = true;
      await KG.wait(650); if (my !== gen) return;
      if (a.dataset.p === b.dataset.p) {
        a.classList.add('done'); b.classList.add('done'); KG.sfx.star(); found++;
        if (found === pairs) {
          clearIdle(); KG.sfx.chime(); KG.confetti(45);
          await KG.say('match_win'); if (my !== gen) return;
          await KG.wait(1000); if (my !== gen) return;
          if (++played % 3 === 0) { await KG.offer('play_again', ['again']); if (my !== gen) return; }
          round(); return;
        }
        KG.say('match_found'); locked = false;
      } else {
        KG.sfx.wobble(); await KG.wait(500); if (my !== gen) return;
        a.classList.remove('up'); b.classList.remove('up'); await KG.wait(400); if (my !== gen) return;
        locked = false;
      }
    }));
    arm();
    await KG.say('match_intro');
  }

  KG.games.match = {
    id: 'match', nameLine: 'game_match', color: '#f48fb1', dark: '#c06080', icon: ICON,
    howto: {
      sv: 'Kort med baksidan upp ligger på bordet. Barnet vänder två kort i taget. Är bilderna lika blir de kvar och barnet får beröm, annars vänds de tillbaka så att man kan minnas var de låg. Inga tider eller poäng. Nivå 1: 3 par, nivå 2: 6 par, nivå 3: 10 par.',
      en: 'Cards lie face down on the table. The child flips two at a time. If the pictures match they stay up and the child is praised, otherwise they flip back so the child can remember where they were. No timers or scores. Level 1: 3 pairs, level 2: 6 pairs, level 3: 10 pairs.'
    },
    start(root) { el = root; injectCss(); played = 0; round(); },
    stop() { gen++; clearIdle(); }
  };
})();
