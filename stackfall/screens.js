// Stack Fall release screens (Dec 20, from the 18-screen storyboard, styled with Dot's Violet Signal report).
// Boot -> tap to start (unlocks sound) -> intro -> main menu -> world map / settings / credits / how to play -> play.
// In play: pause, out of lives, world complete, boss warning; the existing game complete card gets Menu and Credits.
// The game's mechanics are untouched: this file only listens to events from toy.js (window.SF) and pauses/starts it.
// Items the storyboard marked SUGGESTED are switches under Settings > Suggested, on by default so they can be judged.
(() => {
  'use strict';
  const SF = window.SF; if (!SF) return;
  const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search);
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : Object.assign(Array.isArray(d) ? [] : {}, d, v); } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const SONG = window.SF_SONG_BASE || '../';   // where the song world pages sit (the test link bundles them under ./)
  const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');

  // ---------- options and progress ----------
  const DEF = { sound: true, volume: 1, angles: true, vibrate: false, reduce: 'auto', shortIntro: true, pauseForFs: true, bossWarn: true, calm: true, smoothAudio: true, unlockAll: false };
  const O = load('sf.opts', DEF);
  const P = load('sf.progress', { reached: 1, worlds: {}, opens: 0, tutSeen: false });
  const saveO = () => save('sf.opts', O), saveP = () => save('sf.progress', P);
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  function applyOpts() {
    const reduce = O.reduce === 'on' || (O.reduce === 'auto' && mq.matches);
    Object.assign(window.SF_OPTS, { calm: O.calm, smoothAudio: O.smoothAudio, noAngles: !O.angles, vibrate: O.vibrate, reduce, volume: O.volume });
    document.documentElement.classList.toggle('sf-reduce', reduce);
    document.body.classList.toggle('sf-pause-fs', O.pauseForFs);
    SF.setVolume(O.volume); SF.setMuted(!O.sound);
  }
  mq.addEventListener ? mq.addEventListener('change', applyOpts) : mq.addListener(applyOpts);
  const unlocked = (w) => O.unlockAll || w <= P.reached;
  const wName = (w) => SF.WORLD_TITLE[w - 1];
  const wKey = (w) => `${SF.PCN[SF.WORLD_HOME(w)]} ${SF.WORLDS[w - 1].scaleName}`;
  const acc = (w) => SF.WORLD_LOOK[w - 1].accent;

  // ---------- Dot's assets (StackFall-Visual-Assets-v1): the title mark and icons, inline ----------
  const MARK = '<svg class="vs-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 7 12 3 4 7.5v9L12 21l8-4.5v-4" stroke="#AC4FFB" stroke-width="1.75" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="m1 17 9-7 4 3 9-7" stroke="#FFF4EA" stroke-width="1.75" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ic = (d, col = '#FFF4EA') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" stroke="${col}" stroke-width="1.75" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const IC = { pause: ic('M9 5v14m6-14v14'), sound: ic('M4 10v4h4l5 4V6l-5 4H4m12-1q4 3 0 6'), fs: ic('M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5'),
    lock: ic('M7 11h10v9H7zM9 11V8a3 3 0 1 1 6 0v3', '#BAAAC7'), back: ic('M15 5l-7 7 7 7'), check: ic('M5 12.5l4.5 4.5L19 7', '#7CFFCB') };

  // ---------- markup ----------
  const html = `
<section id="sBoot" class="vs-scr vs-boot" aria-label="Loading">
  <p class="vs-eyebrow">MusicSee</p>
  <div class="vs-brand big">${MARK}<span class="vs-word">Stack Fall</span></div>
  <div class="vs-track" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="bootBar"></i></div>
  <p class="vs-meta">Tip: banked shots still count. Bounce off the walls.</p>
</section>
<button id="sTap" class="vs-scr vs-tap" hidden>
  <span class="vs-eyebrow">MusicSee</span>
  <span class="vs-brand big">${MARK}<span class="vs-word">Stack Fall</span></span>
  <span class="vs-prompt" id="tapPrompt">Tap to start</span>
  <span class="vs-meta">Best with sound on</span>
</button>
<section id="sIntro" class="vs-scr vs-intro" hidden aria-label="Intro. Tap to skip">
  <svg class="stage" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g class="beat12">
      <g class="sh-dim">
        <g class="sh-fall" style="animation-delay:0s"><path d="M258 118h-22v28h28v-28h-2" transform="translate(0 0)" stroke="#3D9BFF" stroke-width="2" fill="none"/></g>
        <g class="sh-fall" style="animation-delay:.25s"><path d="M250 236l-15 26h30l-15-26" stroke="#FD80C3" stroke-width="2" fill="none" stroke-dasharray="26 8 60"/></g>
        <g class="sh-fall" style="animation-delay:.45s"><path d="M80 372l19 14-7 22H68l-7-22 19-14" stroke="#FDC626" stroke-width="2" fill="none" stroke-dasharray="70 9 50"/></g>
      </g>
      <g class="sh-fall" style="animation-delay:.1s">
        <path class="hexfill" d="M130 165.4L150 200L130 234.6H90L70 200L90 165.4Z" fill="#BFF3FF"/>
        <path d="M122 234.6H130L150 200L130 165.4H90L70 200L90 234.6H98" stroke="#AC4FFB" stroke-width="2.2" fill="none" stroke-linejoin="round"/>
        <path class="hexcrest" d="M122 234.6H130L150 200L130 165.4H90L70 200L90 234.6H98" stroke="#FFF4EA" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
      </g>
      <g class="beamfade">
        <path class="beam" pathLength="100" d="M180 600L350 449L110 236L110 206" stroke="#F525C4" stroke-opacity=".13" stroke-width="7" fill="none" stroke-linejoin="round"/>
        <path class="beam" pathLength="100" d="M180 600L350 449L110 236L110 206" stroke="#F525C4" stroke-opacity=".72" stroke-width="3" fill="none" stroke-linejoin="round"/>
        <path class="beam" pathLength="100" d="M180 600L350 449L110 236L110 206" stroke="#FFF4EA" stroke-opacity=".95" stroke-width="1.25" fill="none" stroke-linejoin="round"/>
      </g>
      <g class="cannonup"><circle cx="180" cy="604" r="22" fill="#2A0F48" stroke="#FDC626" stroke-opacity=".8"/><path d="M180 604l28-25" stroke="#FDC626" stroke-width="5" stroke-linecap="round"/><circle cx="180" cy="604" r="5" fill="#FDC626"/></g>
    </g>
  </svg>
  <div class="namecard"><div class="vs-brand big">${MARK}<span class="vs-word">Stack Fall</span></div><div class="vs-accent"></div></div>
  <p class="skip">Tap to skip</p>
</section>
<section id="sMenu" class="vs-scr vs-menu" hidden aria-label="Main menu">
  <div class="vs-col">
    <div class="vs-title"><div class="vs-brand big">${MARK}<h1 class="vs-word">Stack Fall</h1></div></div>
    <button id="mPlay" class="vs-btn primary"><span>Play</span><small id="mPlaySub">World 1 · First Light</small></button>
    <button id="mWorlds" class="vs-btn">Worlds</button>
    <div class="vs-row2"><button id="mHow" class="vs-btn">How to play</button><button id="mSettings" class="vs-btn">Settings</button></div>
    <p class="vs-best">Best <b id="mBest">0</b></p>
    <button id="mCredits" class="vs-link">Credits</button>
  </div>
</section>
<section id="sWorlds" class="vs-scr" hidden aria-label="Worlds">
  <div class="vs-col">
    <div class="vs-head"><button class="vs-back" data-back aria-label="Back">${IC.back}</button><h2 class="vs-h2">Worlds</h2></div>
    <div id="wList" class="vs-list"></div>
    <p class="vs-sub">Song worlds (test pages)</p>
    <div class="vs-list">
      <a class="vs-world" href="${SONG}stackfall-buzz/"><span class="num">♪</span><span class="nm">Buzz Town<small>G♯ minor · 175 BPM</small></span><span class="st">Open</span></a>
      <a class="vs-world" href="${SONG}stackfall-salad/"><span class="num">♪</span><span class="nm">Salad Faces<small>E♭ major house</small></span><span class="st">Open</span></a>
    </div>
  </div>
</section>
<section id="sSettings" class="vs-scr" hidden aria-label="Settings">
  <div class="vs-col">
    <div class="vs-head"><button class="vs-back" data-back aria-label="Back">${IC.back}</button><h2 class="vs-h2">Settings</h2></div>
    <p class="vs-sub">Sound</p>
    <div class="vs-set">
      <div class="row"><span class="lab">Sound</span><button class="vs-switch" role="switch" data-opt="sound" aria-label="Sound"></button></div>
      <div class="row"><label for="oVol">Volume</label><input id="oVol" type="range" min="0" max="1" step="0.05"></div>
      <div class="row"><span class="lab">Smoother sound<small>A bigger sound buffer so the phone doesn't crackle. Takes effect next time the game opens</small></span><button class="vs-switch" role="switch" data-opt="smoothAudio" aria-label="Smoother sound"></button></div>
      <div class="row"><span class="lab">Ball sound and controls<small>Sound, sustain, joystick, aim assist</small></span><button id="oPanel" class="vs-btn" style="width:auto;min-height:44px">Open</button></div>
    </div>
    <p class="vs-sub">Play</p>
    <div class="vs-set">
      <div class="row"><span class="lab">Angle readout<small>Degrees by the band and grid bounces</small></span><button class="vs-switch" role="switch" data-opt="angles" aria-label="Angle readout"></button></div>
      <div class="row"><span class="lab">Vibration<small>A short buzz when a shape clears</small></span><button class="vs-switch" role="switch" data-opt="vibrate" aria-label="Vibration"></button></div>
      <div class="row"><span class="lab">Reduce motion<small>Auto follows your phone</small></span><span class="vs-chips" id="oReduce"><button data-v="auto">Auto</button><button data-v="on">On</button></span></div>
    </div>
    <p class="vs-sub">Suggested <span class="vs-meta">(ideas from the storyboard, yours to keep or cut)</span></p>
    <div class="vs-set">
      <div class="row"><span class="lab">Short intro on later opens<small>Full intro the first time, then just the name</small></span><button class="vs-switch" role="switch" data-opt="shortIntro" aria-label="Short intro on later opens"></button></div>
      <div class="row"><span class="lab">Pause button in place of full screen<small>Off shows both buttons</small></span><button class="vs-switch" role="switch" data-opt="pauseForFs" aria-label="Pause button in place of full screen"></button></div>
      <div class="row"><span class="lab">Boss warning<small>Faint "Black hole" text as level 10 starts</small></span><button class="vs-switch" role="switch" data-opt="bossWarn" aria-label="Boss warning"></button></div>
      <div class="row"><span class="lab">Calm game look<small>Flat, quiet shapes and controls like these screens. Off shows the neon look</small></span><button class="vs-switch" role="switch" data-opt="calm" aria-label="Calm game look"></button></div>
    </div>
    <p class="vs-sub">Testing</p>
    <div class="vs-set">
      <div class="row"><span class="lab">Unlock all worlds</span><button class="vs-switch" role="switch" data-opt="unlockAll" aria-label="Unlock all worlds"></button></div>
      <div class="row"><span class="lab">Reset progress<small>Worlds, levels and the first-play tutorial</small></span><button id="oReset" class="vs-btn vs-danger" style="width:auto;min-height:44px">Reset</button></div>
    </div>
  </div>
</section>
<section id="sCredits" class="vs-scr vs-credits" hidden aria-label="Credits">
  <div class="vs-col">
    <div class="vs-head"><button class="vs-back" data-back aria-label="Back">${IC.back}</button><h2 class="vs-h2">Credits</h2></div>
    <div class="vs-panel">
      <div class="vs-brand">${MARK}<span class="vs-h2">Stack Fall</span></div>
      <dl>
        <div><dt>Game and design</dt><dd>[YOUR NAME]</dd></div>
        <div><dt>Music</dt><dd>Chillistick</dd></div>
        <div><dt>Visual design</dt><dd>Violet Signal, with Dot</dd></div>
        <div><dt>Thanks</dt><dd>[TESTERS AND FRIENDS]</dd></div>
      </dl>
      <p class="vs-meta" style="text-align:center">Version 0.1 · release test</p>
    </div>
  </div>
</section>
<section id="sPause" class="vs-scr vs-veil" hidden aria-label="Paused">
  <div class="vs-panel">
    <h2 class="vs-h2">Paused</h2>
    <p class="vs-p" id="pInfo"></p>
    <button id="pResume" class="vs-btn primary">Resume</button>
    <button id="pRestart" class="vs-btn">Restart world</button>
    <div class="vs-row2"><button id="pSettings" class="vs-btn">Settings</button><button id="pQuit" class="vs-btn">Quit to menu</button></div>
  </div>
</section>
<section id="sOut" class="vs-scr vs-veil" hidden aria-label="Out of lives">
  <div class="vs-panel">
    <div class="vs-lives" aria-label="No lives left"><i></i><i></i><i></i></div>
    <h2 class="vs-h2">Out of lives</h2>
    <p class="vs-p" id="oInfo"></p>
    <div class="vs-stats"><div><small>Score</small><b id="oScore">0</b></div><div><small>Best</small><b id="oBest">0</b></div></div>
    <p class="vs-meta" id="oReach" style="text-align:center"></p>
    <button id="oTry" class="vs-btn primary">Try again</button>
    <button id="oMenu" class="vs-btn">Main menu</button>
  </div>
</section>
<section id="sDone" class="vs-scr vs-veil" hidden aria-label="World complete">
  <div class="vs-panel">
    <p class="vs-eyebrow" id="dWorld">World 1</p>
    <h2 class="vs-h2" id="dTitle">First Light complete</h2>
    <div class="vs-accent" id="dRule"></div>
    <div class="vs-stats"><div><small>Score</small><b id="dScore">0</b></div><div><small>Best</small><b id="dBest">0</b></div></div>
    <p class="vs-new" id="dNew" hidden>New best</p>
    <p class="vs-p" id="dUnlock"></p>
    <button id="dNext" class="vs-btn primary">Next world</button>
    <div class="vs-row2"><button id="dReplay" class="vs-btn">Replay</button><button id="dMenu" class="vs-btn">Menu</button></div>
  </div>
</section>
<div id="sBoss" aria-hidden="true"><small>LEVEL 10</small><b>Black hole</b></div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  if (!document.querySelector('link[data-sf-font]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.sfFont = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&display=swap'; document.head.appendChild(l); }

  // game bar: Dot's icons, and the pause button (before the full screen button)
  { const bar = $('gbar'), fs = bar.querySelector('.fsToggle'), sb = $('gSoundBtn');
    const pb = document.createElement('button'); pb.id = 'gPauseBtn'; pb.className = 'icon'; pb.title = 'Pause'; pb.setAttribute('aria-label', 'Pause'); pb.innerHTML = IC.pause;
    bar.insertBefore(pb, fs || $('gExit')); pb.onclick = () => pauseOpen();
    if (sb) { sb.innerHTML = IC.sound; sb.setAttribute('aria-label', 'Ball sound and controls'); }
    const fsIcon = () => document.querySelectorAll('#gbar .fsToggle').forEach((b) => { b.innerHTML = IC.fs; b.setAttribute('aria-label', b.title || 'Full screen'); });
    fsIcon(); document.addEventListener('fullscreenchange', fsIcon); document.addEventListener('webkitfullscreenchange', fsIcon); }

  // ---------- screen switching ----------
  const SCR = ['sBoot', 'sTap', 'sIntro', 'sMenu', 'sWorlds', 'sSettings', 'sCredits', 'sPause', 'sOut', 'sDone'];
  let cur = null, settingsFrom = 'sMenu';
  function show(id) {
    for (const k of SCR) $(k).hidden = k !== id; cur = id; if (id) { $(id).scrollTop = 0; if (['sSettings', 'sWorlds', 'sCredits'].includes(id)) $(id).classList.toggle('vs-veil', !!SF.G.on); }
    if ((id === 'sMenu' || id === 'sWorlds' || id === 'sSettings' || id === 'sCredits') && !SF.G.on) SF.setMenu(true, Math.min(P.reached, 10));
    if (id === 'sMenu') renderMenu(); if (id === 'sWorlds') renderWorlds(); if (id === 'sSettings') renderSettings();
    const f = id && $(id).querySelector('.primary, .vs-back, .vs-btn'); if (f && id !== 'sBoot') try { f.focus({ preventScroll: true }); } catch (e) {}
  }
  document.querySelectorAll('[data-back]').forEach((b) => b.onclick = () => show(b.closest('#sSettings') ? settingsFrom : 'sMenu'));

  // ---------- 01 boot: real progress only (the title font and the cannon's sound sample) ----------
  $('title').hidden = true; SF.setMenu(true, Math.min(P.reached, 10)); applyOpts(); show('sBoot');
  const parts = [0, 0];
  const bar = (k, v) => { parts[k] = v; const p = (parts[0] + parts[1]) / 2; $('bootBar').style.width = (p * 100).toFixed(1) + '%'; $('sBoot').querySelector('.vs-track').setAttribute('aria-valuenow', Math.round(p * 100)); };
  const fontP = (document.fonts && document.fonts.load ? document.fonts.load('700 32px "Space Grotesk"') : Promise.resolve()).catch(() => {}).then(() => bar(0, 1));
  window.SF_PREFETCH = (async () => { try {
    const r = await fetch('sounds/toy-pluck-C4.wav'); if (!r.ok) throw 0; const len = +r.headers.get('content-length') || 0;
    if (!r.body || !len) { const b = await r.arrayBuffer(); bar(1, 1); return b; }
    const rd = r.body.getReader(), chunks = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; bar(1, Math.min(1, got / len)); }
    const out = new Uint8Array(got); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } bar(1, 1); return out.buffer;
  } catch (e) { bar(1, 1); return null; } })();
  Promise.race([Promise.all([fontP, window.SF_PREFETCH]), new Promise((r) => setTimeout(r, 5000))]).then(() => setTimeout(() => show('sTap'), 120));

  // ---------- 02 tap to start: this first tap unlocks sound, then the intro ----------
  let starting = false;
  $('sTap').onclick = async () => {
    if (starting) return; starting = true; $('tapPrompt').textContent = 'Starting…';
    await SF.audioStart();
    P.opens = (P.opens || 0) + 1; saveP();
    if (qs.get('world') || qs.get('lv')) { startWorld(+qs.get('world') || 1); return; }   // test links (?world=N&lv=L) go straight into play, as before
    playIntro();
  };

  // ---------- 03-05 intro: shapes fall, one bank shot fills the hexagon, the name ----------
  let introT = 0;
  function playIntro() {
    const el = $('sIntro'), short = O.shortIntro && P.opens > 1, rm = document.documentElement.classList.contains('sf-reduce');
    el.classList.toggle('short', short); show('sIntro');
    el.querySelectorAll('.stage *, .namecard').forEach((n) => { n.style.animationName = 'none'; void n.offsetWidth; n.style.animationName = ''; });   // replay from the start
    introT = setTimeout(introEnd, rm ? 1400 : short ? 1300 : 4300);
  }
  function introEnd() { clearTimeout(introT); if (cur === 'sIntro') show('sMenu'); }
  $('sIntro').onclick = introEnd;

  // ---------- 06 main menu ----------
  function renderMenu() {
    const w = Math.min(P.reached, 10); $('mPlaySub').textContent = `World ${w} · ${wName(w)}`; $('mBest').textContent = fmt(SF.G.best);
  }
  $('mPlay').onclick = () => startWorld(Math.min(P.reached, 10));
  $('mWorlds').onclick = () => show('sWorlds');
  $('mSettings').onclick = () => { settingsFrom = 'sMenu'; show('sSettings'); };
  $('mCredits').onclick = () => show('sCredits');
  $('mHow').onclick = () => { tutFromMenu = true; $('gTutGo').textContent = 'Got it'; for (const k of SCR) $(k).hidden = true; $('gtut').hidden = false; $('gTutGo').focus(); };
  let tutFromMenu = false;
  $('gTutGo').addEventListener('click', () => { P.tutSeen = true; saveP(); if (tutFromMenu) { tutFromMenu = false; $('gTutGo').textContent = 'Play'; $('gtut').hidden = true; show('sMenu'); } });

  // ---------- 07 world map ----------
  function renderWorlds() {
    const list = $('wList'); list.innerHTML = '';
    for (let w = 1; w <= 10; w++) {
      const st = P.worlds[w] || {}, open = unlocked(w), here = w === Math.min(P.reached, 10) && !st.done, b = document.createElement('button');
      b.className = 'vs-world' + (st.done ? ' done' : '') + (here ? ' cur' : ''); b.style.setProperty('--acc', acc(w)); b.disabled = !open;
      const right = st.done ? `${IC.check}<span>Best ${fmt(st.best)}</span>` : here && st.lvl ? `Level ${st.lvl} of 10` : !open ? IC.lock : '';
      b.innerHTML = `<span class="num">${w}</span><span class="nm">${wName(w)}<small>${wKey(w)}</small></span><span class="st">${right}</span>`;
      b.setAttribute('aria-label', `World ${w}, ${wName(w)}, ${wKey(w)}${st.done ? ', done' : !open ? ', locked' : here ? ', current' : ''}`);
      if (open) b.onclick = () => startWorld(w);
      list.appendChild(b);
    }
  }

  // ---------- 08 settings ----------
  function renderSettings() {
    document.querySelectorAll('#sSettings .vs-switch').forEach((s) => s.setAttribute('aria-checked', !!O[s.dataset.opt]));
    $('oVol').value = O.volume; document.querySelectorAll('#oReduce button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === O.reduce));
    $('oReset').textContent = 'Reset'; resetArm = false;
  }
  document.querySelectorAll('#sSettings .vs-switch').forEach((s) => s.onclick = () => { O[s.dataset.opt] = !O[s.dataset.opt]; saveO(); applyOpts(); renderSettings(); });
  $('oVol').oninput = (e) => { O.volume = +e.target.value; saveO(); applyOpts(); };
  document.querySelectorAll('#oReduce button').forEach((b) => b.onclick = () => { O.reduce = b.dataset.v; saveO(); applyOpts(); renderSettings(); });
  $('oPanel').onclick = () => { SF.soundPanel(true); };
  $('gSoundDone').addEventListener('click', () => { if (cur === 'sSettings') $('gsound').hidden = true; });
  let resetArm = false;
  $('oReset').onclick = () => { if (!resetArm) { resetArm = true; $('oReset').textContent = 'Tap again to reset'; return; }
    P.reached = 1; P.worlds = {}; P.tutSeen = false; saveP(); renderSettings(); };

  // ---------- play ----------
  function startWorld(w) {
    for (const k of SCR) $(k).hidden = true; cur = null; $('gameover').hidden = true; $('gameover').classList.remove('win');
    SF.play(w);
    if (!P.tutSeen) SF.tut(true);   // the two-thumb card the first time only (How to play replays it)
  }
  SF.on('world', ({ world }) => { if (world > P.reached && !O.unlockAll) P.reached = world; saveP(); });
  SF.on('level', ({ world, n }) => { const st = P.worlds[world] = P.worlds[world] || {}; st.lvl = Math.max(st.lvl || 0, n); saveP(); });

  // ---------- 13 pause (pause button, Escape, or by itself when the app goes to the background) ----------
  function pauseOpen() {
    const G = SF.G; if (!G.on || G.over || cur === 'sPause' || !$('gtut').hidden || !$('gsound').hidden) return;
    SF.pause(true); const lv = '●'.repeat(Math.max(0, G.lives || 0)) + '○'.repeat(Math.max(0, 3 - (G.lives || 0)));
    $('pInfo').textContent = G.camp ? `${wName(G.world)} · Level ${G.lvlNow || 1} · ${lv}` : `Score ${fmt(G.score)}`; show('sPause');
  }
  const resume = () => { for (const k of SCR) $(k).hidden = true; cur = null; SF.setMenu(false); SF.pause(false); };
  $('pResume').onclick = resume;
  $('pRestart').onclick = () => startWorld(SF.G.camp ? SF.G.world : 1);
  $('pSettings').onclick = () => { settingsFrom = 'sPause'; show('sSettings'); };
  $('pQuit').onclick = () => { SF.quit(); show('sMenu'); };
  SF.on('autopause', pauseOpen);
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (cur === 'sPause') resume(); else if (!cur) pauseOpen(); });

  // ---------- 16 out of lives: the world has already restarted at level 1 (the game's rule); this panel waits for a tap ----------
  SF.on('outOfLives', ({ world, reached, score, best }) => {
    SF.pause(true); $('oInfo').textContent = `${wName(world)} starts again from Level 1.`;
    $('oScore').textContent = fmt(score); $('oBest').textContent = fmt(Math.max(best, score)); $('oReach').textContent = `Reached Level ${reached} of 10`; show('sOut');
  });
  $('oTry').onclick = resume;
  $('oMenu').onclick = () => { SF.quit(); show('sMenu'); };

  // ---------- 17 world complete ----------
  let doneWorld = 1;
  SF.on('worldDone', ({ world, score, best }) => {
    const st = P.worlds[world] = P.worlds[world] || {}, nb = score > (st.best || 0); st.done = true; st.best = Math.max(st.best || 0, score); st.lvl = 10;
    if (world < 10) P.reached = Math.max(P.reached, world + 1); saveP();
    if (world >= 10) return;   // world 10 goes on to the game complete card
    doneWorld = world; SF.pause(true);
    $('dWorld').textContent = `World ${world}`; $('dTitle').textContent = `${wName(world)} complete`; $('dRule').style.setProperty('--acc', acc(world));
    $('dScore').textContent = fmt(score); $('dBest').textContent = fmt(st.best); $('dNew').hidden = !nb;
    $('dUnlock').textContent = `World ${world + 1} · ${wName(world + 1)} unlocked`; show('sDone');
  });
  $('dNext').onclick = resume;   // the game's own break then brings in the next world
  $('dReplay').onclick = () => startWorld(doneWorld);
  $('dMenu').onclick = () => { SF.quit(); show('sMenu'); };

  // ---------- 15 boss warning (SUGGESTED) ----------
  SF.on('boss', () => { if (!O.bossWarn) return; const b = $('sBoss'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); });

  // ---------- 18 game complete: the existing card, with Credits and Menu ----------
  { const go = $('gameover'), row = document.createElement('div'); row.className = 'vs-row2'; row.hidden = true;
    row.innerHTML = '<button id="goCredits" class="vs-btn">Credits</button><button id="goMenu" class="vs-btn">Menu</button>'; go.querySelector('.card').appendChild(row);
    SF.on('win', () => { go.classList.add('win'); row.hidden = false; });
    $('goCredits').onclick = () => { go.hidden = true; SF.quit(); show('sCredits'); };
    $('goMenu').onclick = () => { go.hidden = true; SF.quit(); show('sMenu'); };
    $('goRetry').addEventListener('click', () => { go.classList.remove('win'); row.hidden = true; }); }
})();
