// SPDX-License-Identifier: AGPL-3.0-or-later
/* Små spel – core: settings, voice (mp3), synthesized sfx, stars, router, parent panel.
   Games register themselves in KG.games (see games/*.js). */
(function () {
  'use strict';
  const KG = window.KG = { games: {}, lines: {}, state: { lang: 'sv', sound: true, levels: {} }, current: 'home' };
  const $ = (s) => document.querySelector(s);
  const BUILD = (document.querySelector('meta[name=build]') || {}).content || 'dev';
  const stage = $('#stage'), caption = $('#caption');

  /* ---------- settings (best-effort persistence) ---------- */
  try { Object.assign(KG.state, JSON.parse(localStorage.getItem('kg-settings') || '{}')); } catch (e) { /* ignore */ }
  if (!KG.state.levels) KG.state.levels = {};
  /** Difficulty 1..3 of a game (stored per game). */
  KG.level = (id) => Math.min(3, Math.max(1, KG.state.levels[id] || 1));
  /* URL query wins over saved settings: ?lang=sv|en  &fs=1 (fullscreen) */
  const QS = new URLSearchParams(location.search);
  if (QS.get('lang') === 'sv' || QS.get('lang') === 'en') KG.state.lang = QS.get('lang');
  function syncUrl(key, val) {
    try { const u = new URL(location.href); if (val) u.searchParams.set(key, val); else u.searchParams.delete(key); history.replaceState(null, '', u); } catch (e) { /* ignore */ }
  }
  KG.save = () => { try { localStorage.setItem('kg-settings', JSON.stringify(KG.state)); } catch (e) { /* ignore */ } };

  /* ---------- voice: pre-recorded mp3, browser speech as fallback ---------- */
  let cur = null, curDone = null, speakToken = 0;
  KG.stopSpeech = function () {
    speakToken++;
    if (cur) { try { cur.pause(); } catch (e) { /* ignore */ } cur = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (curDone) { const d = curDone; curDone = null; d(false); }
  };
  function pickVoice(lang) {
    const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    const p = lang.slice(0, 2);
    return vs.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()) ||
      vs.find((v) => v.lang.toLowerCase().indexOf(p) === 0) || null;
  }
  /** Say a line by id. Resolves true when it finished, false if interrupted. */
  KG.say = function (id) {
    KG.stopSpeech();
    const line = KG.lines[id];
    if (!line) return Promise.resolve(false);
    const lang = KG.state.lang;
    caption.textContent = line[lang];
    if (!KG.state.sound) return Promise.resolve(true);
    const my = speakToken;
    return new Promise((resolve) => {
      let finished = false;
      const fin = (ok) => { if (finished) return; finished = true; if (curDone === fin) curDone = null; resolve(ok); };
      curDone = fin;
      const tts = () => {
        if (my !== speakToken) return fin(false);
        if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return fin(true);
        const l = lang === 'sv' ? 'sv-SE' : 'en-US';
        const u = new SpeechSynthesisUtterance(line[lang]);
        u.lang = l; u.rate = 0.8;
        const v = pickVoice(l); if (v) u.voice = v;
        u.onend = () => fin(my === speakToken);
        u.onerror = () => fin(true);
        // some browsers never fire end/error when no voice is installed: never let a game wait forever
        setTimeout(() => fin(my === speakToken), 2500 + line[lang].length * 90);
        speechSynthesis.speak(u);
      };
      const a = new Audio('audio/' + id + '-' + lang + '.mp3');
      cur = a;
      a.onended = () => fin(my === speakToken);
      a.onerror = tts;
      setTimeout(() => fin(my === speakToken), 20000);   // safety net for a stalled download
      a.play().catch(tts);
    });
  };
  KG.wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- sfx: synthesized, never harsh ---------- */
  let ac = null;
  function ctx() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, t0, dur, type, vol, f2) {
    if (!KG.state.sound) return;
    const c = ctx(); if (!c) return;
    const t = c.currentTime + t0, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t0, dur, vol, freq) {
    if (!KG.state.sound) return;
    const c = ctx(); if (!c) return;
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq || 900; g.gain.value = vol || 0.15;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + t0);
  }
  KG.sfx = {
    pop() { tone(500, 0, 0.12, 'sine', 0.25, 900); },
    splash() { noise(0, 0.35, 0.18, 1200); tone(300, 0, 0.2, 'sine', 0.12, 160); },
    wobble() { tone(330, 0, 0.14, 'triangle', 0.16, 260); tone(290, 0.14, 0.16, 'triangle', 0.14, 230); },
    chime() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.4, 'sine', 0.2)); },
    star() { [784, 988, 1319].forEach((f, i) => tone(f, i * 0.08, 0.35, 'triangle', 0.18)); },
    jingle() { [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.45, 'sine', 0.2)); },
    thud() { tone(140, 0, 0.12, 'sine', 0.3, 70); noise(0, 0.08, 0.1, 400); }
  };
  document.addEventListener('pointerdown', ctx, { passive: true });

  /* ---------- confetti ---------- */
  KG.confetti = function (n) {
    const cols = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#f48fb1'];
    for (let i = 0; i < (n || 40); i++) {
      const d = document.createElement('div');
      d.className = 'confetti';
      d.style.left = Math.random() * 100 + 'vw';
      d.style.background = cols[i % cols.length];
      d.style.setProperty('--x', (Math.random() * 160 - 80) + 'px');
      d.style.setProperty('--r', (360 + Math.random() * 720) + 'deg');
      d.style.setProperty('--t', (1.8 + Math.random() * 1.4) + 's');
      d.style.animationDelay = Math.random() * 0.4 + 's';
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 4000);
    }
  };

  /* ---------- "play again?" offer: big picture buttons, no reading ---------- */
  const OFFER_ICONS = {
    again: '<svg viewBox="0 0 48 48" width="100%" height="100%"><circle cx="24" cy="24" r="22" fill="#43a047"/><path d="M19 14l16 10-16 10z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>',
    new: '<svg viewBox="0 0 48 48" width="100%" height="100%"><circle cx="24" cy="24" r="22" fill="#ff7043"/><g fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><path d="M33 24a9 9 0 1 1-2.7-6.4"/><path d="M33 12v6h-6"/></g></svg>'
  };
  KG.offer = function (lineId, buttons) {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'offer';
      ov.innerHTML = '<div class="offer-box">' + buttons.map((b) => '<button class="offer-btn" data-id="' + b + '" aria-label="' + b + '">' + OFFER_ICONS[b] + '</button>').join('') + '</div>';
      stage.appendChild(ov);
      let rem = null;
      const done = (id) => { clearInterval(rem); KG._offerCleanup = null; ov.remove(); resolve(id); };
      KG._offerCleanup = () => { KG.stopSpeech(); done('cancel'); };
      ov.addEventListener('click', (e) => {
        const b = e.target.closest('.offer-btn'); if (!b) return;
        KG.sfx.pop(); KG.stopSpeech(); done(b.dataset.id);
      });
      KG.say(lineId);
      rem = setInterval(() => KG.say(lineId), 20000);
    });
  };

  /* ---------- router ---------- */
  const homeBtn = $('#home'), langEl = $('#lang'), lvlEl = $('#lvl'), suggestEl = $('#suggest');
  const SUGGEST = { sv: '💡 Förslagslåda (för vuxna)', en: '💡 Suggestion box (for grown-ups)' };
  function renderLevels(id) {
    lvlEl.innerHTML = [1, 2, 3].map((n) => '<button class="lv' + (KG.level(id) === n ? ' on' : '') + '" data-n="' + n + '" aria-label="' + n + '">' + '<i></i>'.repeat(n) + '</button>').join('');
  }
  lvlEl.addEventListener('click', (e) => {
    const b = e.target.closest('.lv'); if (!b || KG.current === 'home') return;
    KG.state.levels[KG.current] = +b.dataset.n; KG.save(); KG.sfx.pop(); KG.go(KG.current);
  });
  function syncFlags() { langEl.querySelectorAll('.flag').forEach((f) => f.classList.toggle('on', f.dataset.l === KG.state.lang)); }
  langEl.addEventListener('click', (e) => {
    const f = e.target.closest('.flag'); if (!f) return;
    KG.state.lang = f.dataset.l; KG.save(); syncUrl('lang', f.dataset.l); KG.sfx.pop();
    KG.go('home'); KG.say('lang_' + f.dataset.l);
  });
  KG.go = function (id) {
    if (KG._offerCleanup) KG._offerCleanup();
    const prev = KG.games[KG.current];
    if (prev && prev.stop) prev.stop();
    KG.stopSpeech();
    caption.textContent = '';
    stage.innerHTML = '';
    KG.current = id;
    const inGame = id !== 'home';
    homeBtn.hidden = !inGame;
    langEl.hidden = inGame; lvlEl.hidden = !inGame; syncFlags();
    suggestEl.hidden = inGame; suggestEl.textContent = SUGGEST[KG.state.lang];
    if (inGame) renderLevels(id);
    if (inGame) KG.games[id].start(stage); else renderHome();
  };
  homeBtn.addEventListener('click', () => { KG.sfx.pop(); KG.go('home'); });

  function renderHome() {
    const wrap = document.createElement('div');
    wrap.className = 'home';
    const grid = document.createElement('div');
    grid.className = 'grid';
    wrap.appendChild(grid);
    Object.values(KG.games).forEach((g) => {
      const b = document.createElement('button');
      b.className = 'card';
      b.style.setProperty('--c', g.color); b.style.setProperty('--d', g.dark);
      b.setAttribute('aria-label', (KG.lines[g.nameLine] || {})[KG.state.lang] || g.id);
      b.innerHTML = g.icon;
      b.addEventListener('click', () => { KG.sfx.pop(); KG.go(g.id); });
      grid.appendChild(b);
    });
    stage.appendChild(wrap);
    const frame = document.createElement('div'); frame.className = 'home-frame'; stage.appendChild(frame);
  }

  /* ---------- parent corner: tap the faint gear ---------- */
  const gear = $('#gear'), panel = $('#parent');
  const UI = {
    sv: { title: 'Föräldrapanel', lang: 'Språk', sound: 'Ljud', on: 'På', off: 'Av',
      how: 'Så spelar man', close: 'Stäng', source: 'Källkod (AGPL-3.0)',
      note: 'Allt som sägs är förinspelade mp3-filer. Texten längst ner visar vad som sägs. Spelen har tre nivåer (prickarna uppe till vänster). Det finns inga poäng eller tider – fel svar gör bara att man får prova igen.' },
    en: { title: 'Parent panel', lang: 'Language', sound: 'Sound', on: 'On', off: 'Off',
      how: 'How to play', close: 'Close', source: 'Source code (AGPL-3.0)',
      note: 'Everything spoken is a pre-recorded mp3. The text at the bottom shows what is being said. Each game has three levels (the dots at the top left). There are no scores or timers – a wrong answer just means trying again.' }
  };
  function openPanel() {
    KG.stopSpeech();
    const t = UI[KG.state.lang];
    const seg = (on, id, label) => '<button class="seg' + (on ? ' on' : '') + '" data-a="' + id + '">' + label + '</button>';
    let h = '<div class="sheet"><h2>' + t.title + '</h2>';
    h += '<h3>' + t.lang + '</h3><div class="row">' + seg(KG.state.lang === 'sv', 'sv', '🇸🇪 Svenska') + seg(KG.state.lang === 'en', 'en', '🇬🇧 English') + '</div>';
    h += '<h3>' + t.sound + '</h3><div class="row">' + seg(KG.state.sound, 'son', t.on) + seg(!KG.state.sound, 'soff', t.off) + '</div>';
    h += '<h3>' + t.how + '</h3><ul>';
    Object.values(KG.games).forEach((g) => { h += '<li><b>' + ((KG.lines[g.nameLine] || {})[KG.state.lang] || g.id) + ':</b> ' + g.howto[KG.state.lang] + '</li>'; });
    h += '</ul><p>' + t.note + '</p><p><a href="https://github.com/byLenny/kids-games" target="_blank" rel="noopener">' + t.source + '</a> · <small>v ' + BUILD.slice(0, 7) + '</small></p><button class="close" data-a="close">' + t.close + '</button></div>';
    panel.innerHTML = h; panel.hidden = false;
  }
  panel.addEventListener('click', (e) => {
    const a = e.target.dataset && e.target.dataset.a;
    if (e.target === panel || a === 'close') { panel.hidden = true; KG.go(KG.current); return; }
    if (!a) return;
    if (a === 'sv' || a === 'en') { KG.state.lang = a; syncUrl('lang', a); }
    if (a === 'son' || a === 'soff') KG.state.sound = a === 'son';
    KG.save(); openPanel();
  });
  gear.addEventListener('click', openPanel);
gear.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- fullscreen toggle (hidden where the browser has no fullscreen API) ---------- */
  const fsBtn = $('#fs'), docEl = document.documentElement;
  const fsActive = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const fsRequest = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
  const fsExit = document.exitFullscreen || document.webkitExitFullscreen;
  fsBtn.hidden = !(fsRequest && fsExit && (document.fullscreenEnabled || document.webkitFullscreenEnabled));
  fsBtn.addEventListener('click', () => {
    KG.sfx.pop();
    try {
      const p = fsActive() ? fsExit.call(document) : fsRequest.call(docEl);
      if (p && p.catch) p.catch(() => { /* refused, e.g. inside a sandboxed frame: nothing to do */ });
    } catch (e) { /* ignore */ }
  });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((ev) => document.addEventListener(ev, () => { fsBtn.classList.toggle('on', fsActive()); syncUrl('fs', fsActive() ? '1' : ''); }));
  // Browsers only allow fullscreen after a tap, so ?fs=1 goes fullscreen on the first touch of the page.
  if (QS.get('fs') === '1' && !fsBtn.hidden) {
    const once = () => { document.removeEventListener('pointerdown', once, true); if (!fsActive()) { try { const p = fsRequest.call(docEl); if (p && p.catch) p.catch(() => { /* refused */ }); } catch (e) { /* ignore */ } } };
    document.addEventListener('pointerdown', once, true);
  }

  /* ---------- boot ---------- */
  KG.start = function () {
    fetch('lines.json?v=' + BUILD).then((r) => r.json()).catch(() => ({})).then((l) => { KG.lines = l; KG.go('home'); });
    if (window.speechSynthesis) speechSynthesis.getVoices();
  };
})();
