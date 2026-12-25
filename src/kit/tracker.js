// Opens a camera and feeds its frames to the pose worker. The picture never leaves the device.
import WORKER_SRC from 'virtual:pose-worker';
export const cameraAllowed = () => !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia);
export function cameraError(e) {
  if (e?.name === 'NotAllowedError') return 'Camera access is blocked. Allow the camera for this page in your browser, then try again.';
  if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') return 'No camera was found on this device. Use a phone as the camera instead.';
  if (e?.name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.';
  return 'The camera could not start: ' + (e?.message || e);
}
async function bytes(url, size, add) {
  const r = await fetch(url); if (!r.ok) throw new Error('Could not download the body tracker'); if (!r.body?.getReader) { const b = await r.arrayBuffer(); add(size); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; add(value.length); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out.buffer;
}
const middle = a => [...a].sort((x, y) => x - y)[a.length >> 1];
export class Tracker {
  constructor(onPose, onLoad) { this.onPose = onPose; this.onLoad = onLoad || (() => {}); this.video = document.createElement('video'); this.video.playsInline = this.video.muted = true; this.video.setAttribute('playsinline', ''); }
  load() {
    return this.ready ??= (async () => {
      let got = 0; const add = n => { got += n; this.onLoad(Math.min(1, got / 15.6e6)); };
      this.files = (await Promise.all([bytes('track/loader.js', 2e5, add), bytes('track/pose.wasm', 95e5, add), bytes('track/pose.task', 58e5, add)])).map(b => new Blob([b]));
      this.use(await this.spawn('CPU'));
    })().catch(e => { this.ready = null; throw e; });
  }
  async spawn(delegate) {
    const w = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))), [loader, wasm, model] = await Promise.all(this.files.map(f => f.arrayBuffer()));
    try {
      await new Promise((ok, bad) => {
        w.onmessage = ({ data }) => data.type === 'ready' ? ok() : bad(new Error(data.message)); w.onerror = e => bad(new Error(e.message || 'The body tracker failed to start'));
        w.postMessage({ type: 'init', delegate, loader, wasm, model }, [loader, wasm, model]);
      });
    } catch (e) { w.terminate(); throw e; } return w;
  }
  use(w) {
    this.worker = w; this.busy = false; w.onerror = null;
    w.onmessage = ({ data }) => { if (data.type !== 'pose') return; this.busy = false; this.found = !!data.d; this.judge(data.ms); if (this.running) this.onPose(data.d, data.aspect, data.t); };
  }
  // Slow processor: try the graphics chip once. Its first frame can take many seconds, so it warms up beside
  // the working tracker and only takes over after proving it is quicker and sees the player just as well. calm() keeps the start of this to the first menus.
  judge(ms) {
    if (this.tried) return; const c = this.costs ??= []; c.push(ms); if (c.length > 22) c.shift(); if (c.length < 22 || this.calm?.() === false) return; this.tried = true; const slow = middle(c.slice(8)); if (slow > 45) this.tryChip(slow).catch(() => {});
  }
  async tryChip(slow) {
    const w = await this.spawn('GPU'), ms = []; let n = 0, missed = 0; const drop = () => { this.spare = null; w.terminate(); };
    w.onerror = drop; w.onmessage = ({ data }) => {
      this.spareBusy = false; if (!n++) return; ms.push(data.ms); if (this.found && !data.d) missed++; if (ms.length < 15) return;
      if (missed > 3 || middle(ms) > slow * 0.8) return drop(); const old = this.worker; this.spare = null; this.use(w); old.terminate();
    }; this.spareBusy = false; this.spare = w;
  }
  async start(facing = 'user') {
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30 } } });
    this.video.srcObject = this.stream; await this.video.play(); await this.load(); if (!this.stream) return;
    this.running = true; this.busy = false; const run = this.run = {}, v = this.video, next = f => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(f) : requestAnimationFrame(f); let last = -1;
    const tick = async () => {
      if (this.run !== run) return; next(tick); if (this.busy || v.readyState < 2 || v.currentTime === last) return; last = v.currentTime; this.busy = true;
      try { const bitmap = await createImageBitmap(v); this.worker.postMessage({ type: 'frame', bitmap, t: performance.now() }, [bitmap]); } catch { this.busy = false; }
      if (this.spare && !this.spareBusy) { this.spareBusy = true; try { const w = this.spare, bitmap = await createImageBitmap(v); w.postMessage({ type: 'frame', bitmap, t: performance.now() }, [bitmap]); } catch { this.spareBusy = false; } }
    }; next(tick);
  }
  stop() { this.run = null; this.running = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; }
}
