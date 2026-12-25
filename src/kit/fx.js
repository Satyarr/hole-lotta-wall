// Small building blocks for scenes: shapes merged into one coloured mesh, bits that fly about, skies, lights and printed labels.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), any = a => a[Math.random() * a.length | 0], TAU = Math.PI * 2;
// The same "random" numbers every time, for scenery
export const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const box = (w, h, d, r = 0.08, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), ball = (r = 1, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b), dome = (r = 1, a = 20, b = 10, k = 0.5) => new THREE.SphereGeometry(r, a, b, 0, TAU, 0, Math.PI * k), tube = (top, bottom, h, n = 20, open = false) => new THREE.CylinderGeometry(top, bottom, h, n, 1, open), cone = (r, h, n = 20) => new THREE.ConeGeometry(r, h, n), ring = (r, t, a = 10, b = 32, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc), pill = (r, l, a = 6, b = 14) => new THREE.CapsuleGeometry(r, l, a, b), lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), S = V(1, 1, 1), K = new THREE.Color();
// parts: [geometry, colour or (x, y, z) => colour, position, rotation, scale]. Everything becomes one mesh-ready geometry.
export function build(parts) {
  return mergeGeometries(parts.map(([g, colour, p = [0, 0, 0], r = [0, 0, 0], s = 1]) => {
    let q = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'color' && colour === null)) q.deleteAttribute(k);
    const n = q.attributes.position.count; if (colour !== null) { const c = new Float32Array(n * 3), a = q.attributes.position; for (let i = 0; i < n; i++) { if (typeof colour === 'function') K.set(colour(a.getX(i), a.getY(i), a.getZ(i))); else if (!i) K.set(colour); K.toArray(c, i * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    typeof s === 'number' ? S.setScalar(s) : S.fromArray(s); q.applyMatrix4(M.compose(P.fromArray(p), Q.setFromEuler(E.set(...r)), S)); return q;
  }));
}
export const paint = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, ...o });
export const mesh = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true; if (o.at) m.position.fromArray(o.at); if (o.turn) m.rotation.set(...o.turn); if (o.to) o.to.add(m); return m; };

// A key light with shadows, soft fill, and a light from behind for a bright edge.
export function lights(stage, { key = '#fff', power = 3, from = [-6, 12, 8], at = [0, 0, 0], sky = '#cfe6ff', ground = '#7a5a40', fill = 1.4, rim = '#fff', rimPower = 1.2, rimFrom = [5, 6, -10], span = 12, far = 50 } = {}) {
  const s = stage.scene, k = new THREE.DirectionalLight(key, power), h = new THREE.HemisphereLight(sky, ground, fill), b = new THREE.DirectionalLight(rim, rimPower); k.position.fromArray(from); k.target.position.fromArray(at); b.position.fromArray(rimFrom); b.target.position.fromArray(at); s.add(k, k.target, h, b, b.target);
  k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.5, far }); k.shadow.bias = -0.0006; k.shadow.normalBias = 0.03; k.shadow.radius = 3; const set = l => { k.castShadow = l < 3; stage.gl.shadowMap.enabled = l < 3; }; set(stage.level); const was = stage.onLevel; stage.onLevel = l => { set(l); was?.(l); }; return { key: k, hemi: h, rim: b };
}
// A sky from three colours, top to bottom, that can change as you go. set(top, middle, bottom, k)
export function sky(scene, top, mid, low, power = 1) {
  const u = { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) }, k: { value: power } }, m = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; uniform vec3 a, b, c; uniform float k; void main(){ float y = normalize(d).y; vec3 q = y > 0. ? mix(b, a, pow(smoothstep(0., .75, y), .8)) : mix(b, c, smoothstep(0., -.35, y)); gl_FragColor = vec4(q * k, 1.); }' }));
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m); return { mesh: m, u, set(t, d, l, k = 1) { u.a.value.lerp(K.set(t), k); u.b.value.lerp(K.set(d), k); u.c.value.lerp(K.set(l), k); } };
}
// Pieces that fly, spin, fall and shrink: confetti, crumbs, juice, sparks.
export class Bits {
  constructor(scene, n = 240, geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ roughness: 0.7 })) {
    this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.p = Array.from({ length: n }, () => ({ t: 0, life: 0, at: V(), v: V(), r: V(), w: V(), s: 1, flat: 1, g: 0, drag: 0 })); this.i = 0; M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, M); this.m.setColorAt(i, K.set('#fff')); } scene.add(this.m);
  }
  burst(at, { n = 14, speed = 4, up = 2, size = 0.12, life = 0.9, g = 9, colours = ['#fff'], spread = 0.1, drag = 0.6, dir = null, flat = 1, bright = 1 } = {}) {
    for (let k = 0; k < n; k++) { const i = this.i++ % this.p.length, q = this.p[i], a = rnd(TAU), z = rnd(-1, 1), r = Math.sqrt(1 - z * z), v = speed * rnd(0.35, 1); q.at.set(at.x + rnd(-spread, spread), at.y + rnd(-spread, spread), at.z + rnd(-spread, spread)); q.v.set(Math.cos(a) * r * v, z * v + up, Math.sin(a) * r * v); if (dir) q.v.addScaledVector(dir, speed); q.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); q.r.set(rnd(6), rnd(6), rnd(6)); q.s = size * rnd(0.6, 1.4); q.flat = flat; q.t = 0; q.life = life * rnd(0.7, 1.2); q.g = g; q.drag = drag; this.m.setColorAt(i, K.set(any(colours)).multiplyScalar(bright)); } this.m.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let on = false; this.p.forEach((q, i) => { if (!q.life) return; on = true; q.t += dt; const k = 1 - q.t / q.life; if (k <= 0) { q.life = 0; M.makeScale(0, 0, 0); this.m.setMatrixAt(i, M); return; } q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; q.at.addScaledVector(q.v, dt); q.r.addScaledVector(q.w, dt); const s = q.s * Math.min(1, k * 2.2); M.compose(q.at, Q.setFromEuler(E.set(q.r.x, q.r.y, q.r.z)), S.set(s, s * q.flat, s)); this.m.setMatrixAt(i, M); }); if (on || this.was) this.m.instanceMatrix.needsUpdate = true; this.was = on;
  }
}
// Something printed or drawn: draw(context, width, height) on a canvas.
export function print(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; Object.assign(t, o); t.redraw = f => { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); (f || draw)(g, w, h); t.needsUpdate = true; }; t.redraw(); const s = getComputedStyle(document.documentElement); document.fonts?.load(`${s.getPropertyValue('--dw') || 400} 40px ${s.getPropertyValue('--display')}`).then(() => t.redraw()); return t; }
// A soft round shadow for things in the air
let soft; export const blob = (r = 1, a = 0.35) => { soft ??= print(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: a, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; };
// The camera's own push and shake: kick(power), then update(dt) gives an offset
export class Shake { constructor() { this.p = 0; this.t = 0; this.o = V(); } kick(p) { this.p = Math.max(this.p, p); } update(dt) { this.t += dt * 34; this.p *= Math.exp(-6.5 * dt); return this.o.set(Math.sin(this.t * 1.1) * this.p, Math.sin(this.t * 1.7 + 1) * this.p, 0); } }
// 0..1 with a springy overshoot, for things popping into place
export const pop = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
// A little picture of a model for the menus. Returns an image address.
export function snap(stage, obj, { size = 112, r = 1, turn = [0.35, 0.5, 0] } = {}) {
  const gl = stage.gl, s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, 0.1, 50), k = new THREE.DirectionalLight('#fff', 3), g = new THREE.Group(), t = new THREE.WebGLRenderTarget(size, size, { samples: 4 }), px = new Uint8Array(size * size * 4); k.position.set(-2, 4, 5); s.add(k, new THREE.HemisphereLight('#fff', '#aa9', 1.6), g); g.add(obj); g.rotation.set(...turn); c.position.z = r * 4.3;
  const old = gl.getClearAlpha(); gl.setRenderTarget(t); gl.setClearAlpha(0); gl.clear(); gl.render(s, c); gl.readRenderTargetPixels(t, 0, 0, size, size, px); gl.setRenderTarget(null); gl.setClearAlpha(old); t.dispose(); g.remove(obj);
  const v = document.createElement('canvas'); v.width = v.height = size; const x = v.getContext('2d'), d = x.createImageData(size, size); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const a = (j * size + i) * 4, b = ((size - 1 - j) * size + i) * 4, al = px[a + 3] / 255; for (let q = 0; q < 3; q++) d.data[b + q] = al ? Math.min(255, 255 * (px[a + q] / 255 / al) ** (1 / 2.2)) : 0; d.data[b + 3] = px[a + 3]; } x.putImageData(d, 0, 0); return v.toDataURL();
}
