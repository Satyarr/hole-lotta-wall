// Runs pose detection off the main thread so the game never stutters.
import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { pack } from './body.js';
let lm, files;
const make = delegate => PoseLandmarker.createFromOptions(files.set, { baseOptions: { modelAssetBuffer: new Uint8Array(files.model.slice(0)), delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try {
      const url = (b, type) => URL.createObjectURL(new Blob([b], { type }));
      files = { model: m.model, set: { wasmLoaderPath: url(m.loader, 'text/javascript'), wasmBinaryPath: url(m.wasm, 'application/wasm') } };
      lm = await make(m.delegate); postMessage({ type: 'ready' });
    } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); }
    return;
  }
  let d = null; const t0 = performance.now(), aspect = m.bitmap.width / m.bitmap.height;
  try { const r = lm.detectForVideo(m.bitmap, m.t); if (r.landmarks[0]) d = pack(r.landmarks[0]); } catch (e) { console.warn(e); }
  m.bitmap.close(); const ms = performance.now() - t0; postMessage({ type: 'pose', d, aspect, t: m.t, ms });
};
