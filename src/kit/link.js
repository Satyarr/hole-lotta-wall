// Joins a phone's camera to the big screen. Only joint positions cross the link, straight from phone to screen (WebRTC).
// PeerJS's public server introduces the two devices to each other.
import { Peer } from 'peerjs';
import { FRAME } from './body.js';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => [...crypto.getRandomValues(new Uint32Array(6))].map(n => ABC[n % ABC.length]).join('');
export const tidy = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
const good = m => m && num(m.a, 0.2, 5) && num(m.t, 0, 1e13) && (m.d === null || (Array.isArray(m.d) && m.d.length === FRAME && m.d.every(v => num(v, -20, 20))));

export class Host {
  constructor(id, onFrame, onState) { this.id = id; this.onFrame = onFrame; this.onState = onState; this.offset = Infinity; this.heard = -1e9; }
  open() {
    if (this.peer && !this.peer.destroyed) { if (this.peer.disconnected) this.peer.reconnect(); else if (this.code && this.peer.open) this.onState('ready'); return; }
    this.code = newCode(); const peer = this.peer = new Peer(this.id + '-' + this.code);
    peer.on('open', () => this.onState('ready')); peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2500));
    peer.on('error', e => { if (e.type === 'unavailable-id') { peer.destroy(); this.open(); } else if (['network', 'server-error', 'socket-error', 'browser-incompatible'].includes(e.type) && !this.live()) this.onState('error', e.type); });
    peer.on('connection', c => {
      if (this.live() && this.conn) { c.on('open', () => { c.send({ busy: true }); setTimeout(() => c.close(), 500); }); return; } // one phone at a time
      this.conn = c; this.offset = Infinity; c.on('open', () => c.send({ hello: true })); c.on('close', () => { if (this.conn === c) this.conn = null; });
      c.on('data', m => { if (this.conn !== c || !good(m)) return; const now = performance.now(); this.offset = Math.min(this.offset + 0.02, now - m.t); this.heard = now; this.onFrame(m.d, m.a, m.t + this.offset); });
    });
  }
  live() { return performance.now() - this.heard < 2500; }
}

export class Guest {
  constructor(id, onState) { this.id = id; this.onState = onState; }
  join(code) {
    this.code = code; this.peer?.destroy(); this.up = false; const peer = this.peer = new Peer(), again = s => { if (this.peer !== peer) return; this.up = false; this.onState(s); clearTimeout(this.timer); this.timer = setTimeout(() => this.join(this.code), 3000); };
    peer.on('open', () => { const c = this.conn = peer.connect(this.id + '-' + code, { reliable: false, serialization: 'json' }); c.on('open', () => { this.up = true; this.onState('up'); }); c.on('data', m => { if (m?.busy) { this.onState('busy'); this.up = false; } }); c.on('close', () => again('lost')); });
    peer.on('error', e => again(e.type === 'peer-unavailable' ? 'missing' : 'lost'));
  }
  send(d, a, t) { const c = this.conn; if (this.up && c?.open && (c.dataChannel?.bufferedAmount || 0) < 4000) c.send({ d, a: +a.toFixed(4), t: Math.round(t) }); }
}
