// Turns pose landmarks into two hands, two arms and a body position that every game can use.
// Hands are measured against how far this player can reach inside this camera's view, so -1..1 is
// comfortable whether they stand three metres from a TV or sit in front of a phone.

// Landmarks kept out of MediaPipe's 33: nose, shoulders, elbows, wrists, hips.
export const KEEP = [0, 11, 12, 13, 14, 15, 16, 23, 24];
export const FRAME = KEEP.length * 3;
const NOSE = 0, LS = 1, RS = 2, LE = 3, RE = 4, LW = 5, RW = 6, LH = 7, RH = 8;
export const BONES = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6], [1, 7], [2, 8], [7, 8]];

export const pack = lm => KEEP.flatMap(i => [+lm[i].x.toFixed(4), +lm[i].y.toFixed(4), +(lm[i].visibility ?? 1).toFixed(2)]);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// One Euro filter: steady when still, quick when moving.
class Euro {
  constructor(min = 1.8, beta = 7) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; }
  step(v, dt) {
    if (this.x === null) return this.x = v;
    const a = c => { const r = 2 * Math.PI * c * dt; return r / (r + 1); };
    this.dx = mix(this.dx, (v - this.x) / dt, a(1.4));
    return this.x = mix(this.x, v, a(this.min + this.beta * Math.abs(this.dx)));
  }
}
const filters = () => KEEP.map(() => [new Euro(), new Euro()]);
export const blankHand = side => ({ side, x: side * 0.55, y: -0.5, vx: 0, vy: 0, seen: false, u: [side * 0.6, -0.8], f: [side * 0.5, -0.86] });

export class Body {
  constructor() {
    this.f = filters(); this.pts = KEEP.map(() => ({ x: 0, y: 0, v: 0 }));
    this.neutral = null; this.reach = { x: 2, up: 1.8, down: 1.7 }; this.cal = null;
    this.lastT = 0; this.lastSeen = -1e9; this.aspect = 16 / 9; this.hz = 0;
    this.hands = [blankHand(-1), blankHand(1)]; this.off = { x: 0, y: 0 };
  }
  get w() { return this.neutral?.w || this.width || 0.15; }
  calibrate(need = 0.6) { this.cal = { need, acc: [], t0: null }; }

  // d is a packed frame, or null when nobody was found. t is in milliseconds.
  update(d, aspect, t) {
    const dt = clamp((t - this.lastT) / 1000, 0.008, 0.2); if (this.lastT) this.hz = mix(this.hz, 1 / dt, 0.05);
    this.lastT = t; this.aspect = aspect;
    if (!d || d[LS * 3 + 2] < 0.45 || d[RS * 3 + 2] < 0.45) return;
    if (t - this.lastSeen > 500) this.f = filters();
    this.lastSeen = t; const p = this.pts;
    for (let i = 0; i < KEEP.length; i++) { // mirrored, in image heights
      p[i].x = this.f[i][0].step((1 - d[i * 3]) * aspect, dt); p[i].y = this.f[i][1].step(d[i * 3 + 1], dt); p[i].v = d[i * 3 + 2];
    }
    const S = this.S = { x: (p[LS].x + p[RS].x) / 2, y: (p[LS].y + p[RS].y) / 2 };
    this.width = Math.max(0.03, Math.hypot(p[LS].x - p[RS].x, p[LS].y - p[RS].y));
    if (this.cal) this.settle(t);
    const n = this.neutral, w = this.w, R = this.reach;
    if (n) { // follow slow shuffling about while the player is near the middle
      const k = ease(1 / 7, dt); if (Math.abs(S.x - n.x) < w * 0.6) n.x = mix(n.x, S.x, k); if (Math.abs(S.y - n.y) < w * 0.3) n.y = mix(n.y, S.y, k);
      if (Math.abs(this.width / n.w - 1) < 0.35) n.w = mix(n.w, this.width, k * 0.6);
      this.off.x = (S.x - n.x) / w; this.off.y = (n.y - S.y) / w;
    }
    [[LS, LE, LW], [RS, RE, RW]].forEach(([s, e, h], i) => {
      const H = this.hands[i], a = p[s], b = p[e], c = p[h]; H.seen = c.v > 0.35;
      const dir = (o, m, q) => { const x = q.x - m.x, y = m.y - q.y, l = Math.hypot(x, y) || 1; o[0] = x / l; o[1] = y / l; };
      if (b.v > 0.3) dir(H.u, a, b); if (H.seen && b.v > 0.3) dir(H.f, b, c); else { H.f[0] = H.u[0]; H.f[1] = H.u[1]; }
      if (!H.seen) { H.vx = H.vy = 0; if (b.v > 0.3 && b.y > a.y) H.y = mix(H.y, -0.9, ease(5, dt)); return; } // hand below the picture
      const tx = c.x + (c.x - b.x) * 0.28, ty = c.y + (c.y - b.y) * 0.28, up = (S.y - ty) / w; // the palm is a little past the wrist
      const x = clamp((tx - S.x) / w / R.x, -1.35, 1.35), y = clamp(up / (up > 0 ? R.up : R.down), -1.3, 1.3);
      H.vx = mix(H.vx, (x - H.x) / dt, 0.6); H.vy = mix(H.vy, (y - H.y) / dt, 0.6); H.x = x; H.y = y;
    });
  }
  // Learn the relaxed position once the player is still, and how much room the camera leaves around them.
  settle(t) {
    const c = this.cal, w = this.width; c.t0 ??= t; c.acc.push([t, this.S.x, this.S.y, w]); while (t - c.acc[0][0] > c.need * 1000) { c.acc.shift(); c.full = true; }
    const col = k => c.acc.map(a => a[k]).sort((a, b) => a - b), wide = k => { const v = col(k); return v[v.length - 1] - v[0]; };
    if (!c.full || (wide(1) + wide(2) > w * 0.4 && t - c.t0 < 2500)) return;
    const mid = k => col(k)[c.acc.length >> 1], n = this.neutral = { x: mid(1), y: mid(2), w: mid(3) }; this.cal = null;
    this.reach = { x: clamp(Math.min(n.x, this.aspect - n.x) / n.w * 0.95, 1, 2.05), up: clamp(n.y / n.w * 0.95, 0.85, 1.85), down: clamp((1 - n.y) / n.w * 0.92, 0.6, 1.75) };
  }
  present(now) { return now - this.lastSeen < 700; }
  handsUp() { const p = this.pts; return p[LW].v > 0.4 && p[RW].v > 0.4 && p[LW].y < p[NOSE].y && p[RW].y < p[NOSE].y; }
  inView() { const p = this.pts; return { head: p[NOSE].v > 0.5 && p[LS].v > 0.5, room: this.width / this.aspect < 0.42 }; }
  // Menu pointer from whichever hand is raised higher, or null.
  cursor(now) {
    if (now - this.lastSeen > 900) { this.aim = false; return null; } const [a, b] = this.hands, h = !b.seen || (a.seen && a.y > b.y) ? a : b;
    // A hand held at hip height points at the bottom of the screen; one hanging by the player's side doesn't point at all.
    this.aim = h.seen && h.y > (this.aim ? -0.76 : -0.62); return this.aim ? { x: clamp(0.5 + h.x * 0.6, 0, 1), y: clamp(0.5 - h.y * 0.84, 0.03, 0.97) } : null;
  }
}

// Draws the camera picture and the player's lines, mirrored.
export function drawBody(cv, body, video, seen, colour) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, A = video?.videoWidth ? video.videoWidth / video.videoHeight : body.aspect, k = Math.min(W / A, H), ox = (W - k * A) / 2, oy = (H - k) / 2;
  g.clearRect(0, 0, W, H);
  if (video?.videoWidth) { g.save(); g.translate(ox + k * A, oy); g.scale(-1, 1); g.drawImage(video, 0, 0, k * A, k); g.restore(); }
  if (!seen) return; const at = p => [ox + p.x * k, oy + p.y * k]; g.lineCap = 'round'; g.strokeStyle = colour; g.lineWidth = Math.max(5, k * 0.022);
  for (const [a, b] of BONES) { const p = body.pts[a], q = body.pts[b]; if (p.v < 0.4 || q.v < 0.4) continue; g.beginPath(); g.moveTo(...at(p)); g.lineTo(...at(q)); g.stroke(); }
  g.fillStyle = '#fff'; for (const i of [LW, RW]) if (body.pts[i].v > 0.4) { g.beginPath(); g.arc(...at(body.pts[i]), k * 0.032, 0, 7); g.fill(); }
}
