// Tiny Standard MIDI File reader: notes (time, length, pitch, velocity) in seconds, using the file's tempo map.
export function parseMidi(buf, name = 'MIDI') {
  const d = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer);
  let o = 0;
  const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(o + i)); return s; };
  const u32 = () => { const v = d.getUint32(o); o += 4; return v; };
  const u16 = () => { const v = d.getUint16(o); o += 2; return v; };
  const vlq = () => { let v = 0, b; do { b = d.getUint8(o++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
  if (str(4) !== 'MThd') throw new Error('not a MIDI file');
  o += 4;
  const hlen = u32();
  const fmt = u16(), ntr = u16(), div = u16();
  o = 8 + hlen;
  if (div & 0x8000) throw new Error('SMPTE timing is not supported');
  const tempos = [{ tick: 0, us: 500000 }];
  const raw = []; // { tick, end, n, v, ch, track }
  const names = [];
  for (let tr = 0; tr < ntr && o < d.byteLength - 8; tr++) {
    while (o < d.byteLength - 8 && str(4) !== 'MTrk') { o += 4; o += u32(); }
    o += 4;
    const len = u32(), end = o + len;
    let tick = 0, status = 0;
    const open = new Map();
    while (o < end) {
      tick += vlq();
      let b = d.getUint8(o);
      if (b & 0x80) { status = b; o++; } else b = status; // running status
      const type = status & 0xf0, ch = status & 0x0f;
      if (status === 0xff) {
        const mt = d.getUint8(o++), ml = vlq();
        if (mt === 0x51 && ml === 3) tempos.push({ tick, us: (d.getUint8(o) << 16) | (d.getUint8(o + 1) << 8) | d.getUint8(o + 2) });
        if (mt === 0x03 && !names[tr]) names[tr] = str(ml);
        o += ml;
        if (mt === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) { o += vlq(); }
      else if (type === 0x90 || type === 0x80) {
        const n = d.getUint8(o), v = d.getUint8(o + 1); o += 2;
        const key = ch * 128 + n;
        if (type === 0x90 && v > 0) { if (!open.has(key)) open.set(key, []); open.get(key).push({ tick, v }); }
        else { const st = open.get(key); if (st && st.length) { const s = st.shift(); raw.push({ tick: s.tick, end: tick, n, v: s.v, ch, track: tr }); } }
      } else if (type === 0xc0 || type === 0xd0) o += 1;
      else o += 2;
    }
    for (const [key, st] of open) for (const s of st) raw.push({ tick: s.tick, end: s.tick + div / 4, n: key % 128, v: s.v, ch: (key / 128) | 0, track: tr });
    o = end;
  }
  // ticks -> seconds through the tempo map
  tempos.sort((a, b) => a.tick - b.tick);
  const segs = [];
  let sec = 0;
  for (let i = 0; i < tempos.length; i++) {
    const t = tempos[i];
    if (i) sec += ((t.tick - tempos[i - 1].tick) * tempos[i - 1].us) / 1e6 / div;
    segs.push({ tick: t.tick, sec, us: t.us });
  }
  const toSec = (tick) => {
    let s = segs[0];
    for (const x of segs) { if (x.tick <= tick) s = x; else break; }
    return s.sec + ((tick - s.tick) * s.us) / 1e6 / div;
  };
  const notes = raw.map((r) => { const t = toSec(r.tick); return { t, d: Math.max(0.03, toSec(r.end) - t), n: r.n, v: r.v / 127, ch: r.ch }; }).sort((a, b) => a.t - b.t);
  let lo = 127, hi = 0;
  for (const x of notes) { lo = Math.min(lo, x.n); hi = Math.max(hi, x.n); }
  if (!notes.length) { lo = 48; hi = 72; }
  // the longest note, so drawing can find every note still sounding at the left edge
  let maxDur = 0;
  for (const x of notes) maxDur = Math.max(maxDur, x.d);
  const bpm = 60e6 / tempos[Math.min(1, tempos.length - 1)].us;
  return { name, notes, lo, hi, fmt, bpm, maxDur, trackName: names.find(Boolean) || '' };
}

// first note index whose start is at or after time t
export function firstNoteAt(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (notes[m].t < t) lo = m + 1; else hi = m; }
  return lo;
}
