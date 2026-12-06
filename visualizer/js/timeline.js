// Looks (full settings placed at points in the song) + Moves (single controls recorded while performing).
import { PARAMS, blendValue, isLookParam } from './params.js?v=13';

export class Timeline {
  constructor() {
    this.markers = []; // { id, t, name, fade, look: {...} }
    this.lanes = {}; // id -> [{t, v}]
    this.nextId = 1;
  }

  // ---------- looks ----------
  sortMarkers() { this.markers.sort((a, b) => a.t - b.t); }
  addMarker(t, look, name) {
    const m = { id: this.nextId++, t, name: name || `Look ${this.markers.length + 2}`, fade: 0, look: { ...look } };
    this.markers.push(m);
    this.sortMarkers();
    return m;
  }
  removeMarker(id) { this.markers = this.markers.filter((m) => m.id !== id); }
  markerAt(t) {
    let cur = null;
    for (const m of this.markers) if (m.t <= t + 1e-6) cur = m; else break;
    return cur;
  }
  // the look in force at time t (base look before the first marker), with fades between looks
  lookAt(t, base) {
    if (!this.markers.length) return base;
    let i = -1;
    for (let k = 0; k < this.markers.length; k++) if (this.markers[k].t <= t + 1e-6) i = k;
    if (i < 0) return base;
    const m = this.markers[i];
    const prev = i > 0 ? this.markers[i - 1].look : base;
    const k = m.fade > 0 ? (t - m.t) / m.fade : 1;
    if (k >= 1) return m.look;
    const out = {};
    for (const id in m.look) out[id] = blendValue(id, prev[id], m.look[id], k);
    return out;
  }

  // ---------- moves ----------
  has(id) { return !!(this.lanes[id] && this.lanes[id].length); }
  clearLane(id) { delete this.lanes[id]; }
  clearLanes() { this.lanes = {}; }
  laneIds() { return Object.keys(this.lanes).filter((id) => this.lanes[id].length); }

  // record value v at time t; prevT is when this control was last written in this pass (overwrites what was between)
  write(id, t, v, prevT) {
    const lane = (this.lanes[id] ||= []);
    if (prevT != null && prevT <= t && t - prevT < 0.6) {
      for (let i = lane.length - 1; i >= 0; i--) if (lane[i].t > prevT && lane[i].t <= t) lane.splice(i, 1);
    } else {
      for (let i = lane.length - 1; i >= 0; i--) if (Math.abs(lane[i].t - t) < 1 / 120) lane.splice(i, 1);
    }
    let i = lane.findIndex((pt) => pt.t > t);
    if (i < 0) i = lane.length;
    lane.splice(i, 0, { t, v });
  }

  nextPointAfter(id, t) {
    const lane = this.lanes[id];
    if (!lane) return Infinity;
    for (const pt of lane) if (pt.t > t + 1e-6) return pt.t;
    return Infinity;
  }

  value(id, t) {
    const lane = this.lanes[id];
    if (!lane || !lane.length) return undefined;
    if (t <= lane[0].t) return lane[0].v;
    const last = lane[lane.length - 1];
    if (t >= last.t) return last.v;
    let lo = 0, hi = lane.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lane[mid].t <= t) lo = mid; else hi = mid;
    }
    const a = lane[lo], b = lane[hi];
    const p = PARAMS[id];
    if (p.type === 'range' || p.type === 'color') return blendValue(id, a.v, b.v, (t - a.t) / (b.t - a.t));
    return a.v;
  }

  toJSON() { return { markers: this.markers, lanes: this.lanes, nextId: this.nextId }; }
  load(o) {
    this.markers = (o && o.markers) || [];
    this.lanes = (o && o.lanes) || {};
    this.nextId = (o && o.nextId) || this.markers.reduce((m, x) => Math.max(m, x.id + 1), 1);
    // drop unknown params, fill new ones
    for (const m of this.markers) for (const id in m.look) if (!isLookParam(id)) delete m.look[id];
    for (const id in this.lanes) if (!PARAMS[id]) delete this.lanes[id];
    this.sortMarkers();
  }
}
