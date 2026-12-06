// Black Hole Dots · shared bits for the game and the track chopper.
// Neon palette from the Born in Town boards, the default song setup, and where the chopper saves its work.
(function () {
  const P = { cream:'#FDE8B9', peach:'#FEAC83', gold:'#FDC626', pink:'#FD80C3', mag:'#F525C4', plum:'#BE14BB',
              violet:'#AC4FFB', indigo:'#6D3BF8', blue2:'#4541D6', blue:'#47ACFE', deep:'#4A0E6D', bg:'#100122' };

  // The four kinds of decision. Each one has its own visual element that explodes at the drop when answered right.
  const CHOICES = {
    yesno:    { a:'Yes',  b:'No',    element:'ring'    },
    gostay:   { a:'Go',   b:'Stay',  element:'ribbon'  },
    lietruth: { a:'Lie',  b:'Truth', element:'crystal' },
    playwork: { a:'Play', b:'Work',  element:'orbit'   },
  };

  // A section is a run of chops: chop = which 4-bar chop it starts on (0 = bars 1-4), len = how many chops long.
  const DEFAULT = {
    title: 'Black Hole Dots',
    bpm: 175,          // beats per minute of the song
    offset: 0,         // seconds from the start of the file to the first downbeat (bar 1)
    chopBars: 4,       // bars per chop
    drops: [ { chop: 8, len: 1 }, { chop: 20, len: 1 } ],
    levels: [
      { name: 'Level 1', element: 'dot', twin: true,     build: { chop: 2,  len: 1 }, drop: 0, clean: { chop: 9,  len: 2 },
        wavesToDrop: 5, burst: 600, bonus: 60, timer: 150, zoom: 1,   zoomTo: .8,
        decisions: [ { kind: 'yesno', afterWave: 1, correct: 'a' }, { kind: 'gostay', afterWave: 3, correct: 'a' } ] },
      { name: 'Level 2', element: 'dot',     build: { chop: 14, len: 1 }, drop: 1, clean: { chop: 21, len: 2 },
        wavesToDrop: 5, burst: 900, bonus: 80, timer: 180, zoom: .8,  zoomTo: .62,
        decisions: [ { kind: 'lietruth', afterWave: 1, correct: 'b' }, { kind: 'playwork', afterWave: 3, correct: 'a' } ] },
      { name: 'Level 3', element: 'crystal', build: { chop: 4,  len: 1 }, drop: 0, clean: { chop: 9,  len: 2 },
        wavesToDrop: 5, burst: 900, bonus: 80, timer: 200, zoom: .4,  zoomTo: .3, 
        decisions: [ { kind: 'gostay', afterWave: 1, correct: 'b' }, { kind: 'yesno', afterWave: 3, correct: 'b' } ] },
    ],
  };

  const KEY = 'bhd.config.v1';
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function loadLocalConfig() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function saveLocalConfig(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }

  // The song file itself is kept in IndexedDB so the chopper can hand it to the game without uploading anywhere.
  function db() { return new Promise((res, rej) => { const r = indexedDB.open('bhd', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  // Every storage call has a time limit: some viewers block IndexedDB and never answer.
  const within = (ms, p) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), ms))]);
  async function saveSong(blob, name) { return within(3000, saveSongNow(blob, name)).catch(() => null); }
  async function saveSongNow(blob, name) { const d = await db(); return new Promise((res, rej) => {
    const t = d.transaction('files', 'readwrite'); t.objectStore('files').put({ blob, name }, 'song'); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
  async function loadSong() { return within(1500, loadSongNow()).catch(() => null); }
  async function loadSongNow() { try { const d = await db(); return await new Promise((res) => {
    const r = d.transaction('files').objectStore('files').get('song'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }
  async function clearSong() { try { localStorage.removeItem(KEY); const d = await within(1500, db()); if (d) d.transaction('files', 'readwrite').objectStore('files').delete('song'); } catch (e) {} }

  function chopSec(c) { return c.chopBars * 240 / c.bpm; }
  function secTime(c, s) { const cs = chopSec(c); return { off: c.offset + s.chop * cs, dur: s.len * cs }; }
  function barLabel(c, s) { const b0 = s.chop * c.chopBars + 1; return `bars ${b0}-${b0 + s.len * c.chopBars - 1}`; }

  window.BHD = { P, CHOICES, DEFAULT, clone, loadLocalConfig, saveLocalConfig, saveSong, loadSong, clearSong, chopSec, secTime, barLabel };
})();
