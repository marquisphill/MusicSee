// STACK FALL APP SCREENS (Dec 20, Screen Designer): the storyboard's boot, tap to start, intro, menus, pause and end screens,
// styled with Dot's "Violet Signal" design system. Gameplay and mechanics live in toy.js and are unchanged; this file only
// talks to the game through window.SF (start, pause, quit, restart/next/replay world, endless, volume, state).
// Storyboard: https://claude.ai/artifact/4eShtdSiWwQcXRQBLXwGBf . Items the storyboard marked SUGGESTED are switchable in
// Settings > Test options (pause button, boss warning, short repeat intro) so Phill can decide on the test link.
(() => {
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => (Math.round(n) || 0).toLocaleString();
  const store = { get(k, d) { try { const v = localStorage.getItem('bhd.sf.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('bhd.sf.' + k, JSON.stringify(v)); } catch (e) {} } };
  const WORLDS = [['First Light', 'C Ionian', '#BFF3FF'], ['Bank Shot Alley', 'D Mixolydian', '#AC4FFB'], ['Prism Garden', 'E Lydian', '#7CFFCB'],
    ['Odd Angles', 'F# Dorian', '#FD80C3'], ['Blue Hour', 'G# Major pentatonic', '#3D9BFF'], ['Welding Hall', 'Bb Phrygian', '#FDC626'],
    ['Minor Moon', 'C Aeolian', '#B4A5FF'], ['Mirror Grid', 'D Harmonic minor', '#BFF3FF'], ['Rainbow Drift', 'E Whole tone', '#FEAC83'], ['Event Horizon', 'F# Phrygian dominant', '#AC4FFB']];
  const OPTS = { allWorlds: true, pause: true, boss: true, shortIntro: true };   // SUGGESTED items, on by default for the test link
  const opt = (k) => store.get('opt.' + k, OPTS[k]);
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let screen = null, inGame = false, pausedByMe = false, prevScreen = null;

  function show(id) {   // one app screen at a time; null hides them all
    document.querySelectorAll('.sfs').forEach((el) => { el.hidden = el.id !== id; });
    screen = id; if (id) { const el = $(id), f = el.querySelector('[data-focus]') || el.querySelector('a,button'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30); }
  }
  const reached = () => Math.max(1, Math.min(10, store.get('reached', 1)));
  const bests = () => store.get('bests', {});

  // ---------- boot -> tap to start -> intro -> menu ----------
  // The page opens on the boot screen (logo + tap to start). The first tap MUST come before any sound (phones block audio until a
  // touch), so it unlocks audio, then shows real loading progress, then the intro, then the main menu.
  function boot() {
    show('sfBoot');
    const go = () => { $('sfTap').hidden = true; $('sfLoad').hidden = false; $('startBtn').click(); };
    $('sfTap').onclick = go;
  }
  window.SFS = {
    opt,
    loading(p) { const b = $('sfLoadBar'); if (b) b.style.width = Math.round(p * 100) + '%'; },
    ready() { SF.volume(store.get('vol', 1)); intro(); },
    tutDone() { inGame = true; },
    onWorld(w) { if (w > reached()) store.set('reached', w); },
    outOfLives(info) { $('sfOutBody').textContent = `${WORLDS[info.world - 1][0]} starts again from Level 1.`;
      $('sfOutScore').textContent = fmt(info.score); $('sfOutBest').textContent = fmt(info.best); $('sfOutReached').textContent = `Reached Level ${info.reached} of 10`;
      show('sfOut'); },
    worldDone(st) { const w = st.world, b = bests(), nb = st.score > (b[w] || 0); if (nb || b[w] == null) { b[w] = Math.max(st.score, b[w] || 0); store.set('bests', b); }
      if (w + 1 > reached()) store.set('reached', Math.min(10, w + 1));
      $('sfWdEyebrow').textContent = 'WORLD ' + w; $('sfWdTitle').textContent = WORLDS[w - 1][0] + ' complete';
      $('sfWdScore').textContent = fmt(st.score); $('sfWdBest').textContent = fmt(Math.max(st.score, b[w] || 0)); $('sfWdNew').hidden = !nb;
      $('sfWdNext').textContent = w < 10 ? `World ${w + 1} · ${WORLDS[w][0]} unlocked` : ''; show('sfWd'); },
    win(info) { store.set('won', true); $('sfWinScore').textContent = fmt(info.score); $('sfWinBest').textContent = fmt(info.best); show('sfWin'); },
  };

  function intro() {
    const seen = store.get('introSeen', false), short = seen && opt('shortIntro'), el = $('sfIntro');
    el.classList.toggle('short', short); el.classList.toggle('play', !reduced());
    show('sfIntro'); store.set('introSeen', true);
    const dur = reduced() ? 900 : short ? 1400 : 4200; let done = false;
    const end = () => { if (done) return; done = true; clearTimeout(tm); menu(); };
    const tm = setTimeout(end, dur); el.onclick = end;
  }

  // ---------- menus ----------
  function menu() {
    inGame = false; const w = reached(); $('sfPlaySub').textContent = `World ${w} · ${WORLDS[w - 1][0]}`;
    $('sfMenuBest').textContent = fmt((SF.state.best || 0)); show('sfMenu');
  }
  function play(w) { show(null); inGame = true; const first = !store.get('tutSeen', false); store.set('tutSeen', true); SF.start(w, first); syncHud(); }
  function worlds() {
    const list = $('sfWorldList'), r = reached(), b = bests(); list.innerHTML = '';
    WORLDS.forEach(([name, key, acc], i) => { const n = i + 1, lock = n > r && !opt('allWorlds'), cur = n === r, el = document.createElement(lock ? 'div' : 'button');
      el.className = 'sfw' + (cur ? ' cur' : '') + (lock ? ' lock' : ''); el.style.setProperty('--acc', acc);
      el.innerHTML = `<span class="bar"></span><span class="nm"><b>${n}. ${name}</b><small>${key}</small></span>` +
        (lock ? '<svg class="lk" viewBox="0 0 24 24" aria-label="Locked"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
          : b[n] != null ? `<span class="st done">✓ ${fmt(b[n])}</span>` : cur ? '<span class="st">Play</span>' : '');
      if (!lock) el.onclick = () => play(n); list.appendChild(el); });
    show('sfWorlds');
  }
  function settings(from) {
    prevScreen = from; const vol = store.get('vol', 1); $('sfVol').value = vol; $('sfVolVal').textContent = Math.round(vol * 100) + '%';
    const src = $('gAimMode'), sel = $('sfJoy'); if (src && sel && !sel.options.length) { sel.innerHTML = src.innerHTML; } if (src && sel) sel.value = src.value;
    const as = $('gAssist'); if (as) $('sfAssist').checked = as.checked;
    for (const k of Object.keys(OPTS)) $('sfOpt_' + k).checked = opt(k);
    show('sfSettings');
  }
  function syncHud() { const pb = $('gPauseBtn'), on = opt('pause'); if (pb) pb.hidden = !on; document.querySelectorAll('#gbar .fsToggle').forEach((b) => { b.style.display = on ? 'none' : ''; }); }

  // ---------- pause ----------
  function pause() { const st = SF.state; if (!st.on || st.over || screen) return; SF.pause(true); pausedByMe = true;
    $('sfPauseInfo').innerHTML = st.camp ? `${WORLDS[st.world - 1][0]} · Level ${st.lvl} · <span class="lv">${'●'.repeat(Math.max(0, st.lives))}${'○'.repeat(Math.max(0, 3 - st.lives))}</span>` : 'Endless';
    show('sfPause'); }
  function resume() { show(null); if (pausedByMe) { pausedByMe = false; SF.pause(false); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden && inGame && !screen) pause(); });   // leaving the app or a call pauses

  // ---------- wiring ----------
  const on = (id, f) => { const el = $(id); if (el) el.onclick = f; };
  on('sfPlay', () => play(reached())); on('sfWorldsBtn', worlds); on('sfHowBtn', () => { show(null); SF.start(reached(), true); inGame = true; syncHud(); });
  on('sfSetBtn', () => settings('sfMenu')); on('sfCreditsBtn', () => show('sfCredits'));
  document.querySelectorAll('[data-back]').forEach((b) => b.onclick = () => { if (b.dataset.back === 'prev') { if (prevScreen === 'sfPause') show('sfPause'); else menu(); } else menu(); });
  on('gPauseBtn', pause); on('sfResume', resume);
  on('sfRestart', () => { show(null); pausedByMe = false; SF.restartWorld(); });
  on('sfPauseSet', () => settings('sfPause'));
  on('sfQuit', () => { pausedByMe = false; SF.quit(); menu(); });
  on('sfOutRetry', () => { show(null); SF.pause(false); });
  on('sfOutMenu', () => { SF.quit(); menu(); });
  on('sfWdNextBtn', () => { show(null); SF.nextWorld(); });
  on('sfWdReplay', () => { show(null); SF.replayWorld(); });
  on('sfWdMenu', () => { SF.quit(); menu(); });
  on('sfWinKeep', () => { show(null); SF.endless(); });
  on('sfWinCredits', () => { SF.quit(); show('sfCredits'); });
  on('sfWinMenu', () => { SF.quit(); menu(); });
  $('sfVol').oninput = (e) => { const v = +e.target.value; store.set('vol', v); $('sfVolVal').textContent = Math.round(v * 100) + '%'; SF.volume(v); };
  $('sfJoy').onchange = (e) => { const src = $('gAimMode'); if (src) { src.value = e.target.value; src.dispatchEvent(new Event('change')); } };
  $('sfAssist').onchange = (e) => { const src = $('gAssist'); if (src) { src.checked = e.target.checked; src.dispatchEvent(new Event('change')); } };
  for (const k of Object.keys(OPTS)) $('sfOpt_' + k).onchange = (e) => { store.set('opt.' + k, e.target.checked); syncHud(); };
  on('sfReset', () => { if (!$('sfReset').dataset.armed) { $('sfReset').dataset.armed = '1'; $('sfReset').textContent = 'Tap again to reset'; return; }
    store.set('reached', 1); store.set('bests', {}); store.set('won', false); delete $('sfReset').dataset.armed; $('sfReset').textContent = 'Progress reset'; });
  syncHud();
  if (new URLSearchParams(location.search).get('screens') === '0') { window.SFS = undefined; return; }   // ?screens=0: the old straight-in start
  $('title').hidden = true; boot();
})();
