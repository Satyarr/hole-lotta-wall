// Camera finish: soft bloom, sun shafts, film-like tone, vignette and a touch of grain.
import * as THREE from 'three';
const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const V = 'varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false }), t = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
export class Post {
  constructor(gl) {
    this.gl = gl; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.mesh = new THREE.Mesh(quad); this.mesh.frustumCulled = false; this.levels = 5;
    this.look = { cut: 1, bloom: 0.6, rays: 0, sat: 1.05, con: 1.04, expo: 1, blur: 0, vig: 0.55 };
    this.down = mat({ t: t(), px: px(), cut: { value: 0 } }, 'varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float cut; vec3 g(vec2 o){ vec3 c = min(texture2D(t, v + o * px).rgb, vec3(24.)); if (cut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= max(0., l - cut) / max(l, .001) / (1. + .12 * l); } return c; } void main(){ vec3 c = g(vec2(0.)) * 4. + g(vec2(-1.)) + g(vec2(1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.)); gl_FragColor = vec4(c / 8., 1.); }');
    this.up = mat({ t: t(), px: px(), k: { value: 1 } }, 'varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = texture2D(t, v + vec2(-2., 0.) * px).rgb + texture2D(t, v + vec2(2., 0.) * px).rgb + texture2D(t, v + vec2(0., 2.) * px).rgb + texture2D(t, v + vec2(0., -2.) * px).rgb + 2. * (texture2D(t, v + px).rgb + texture2D(t, v - px).rgb + texture2D(t, v + vec2(px.x, -px.y)).rgb + texture2D(t, v + vec2(-px.x, px.y)).rgb); gl_FragColor = vec4(c / 12. * k, 1.); }');
    Object.assign(this.up, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.rays = mat({ t: t(), sun: px() }, 'varying vec2 v; uniform sampler2D t; uniform vec2 sun; void main(){ vec2 s = (sun - v) * .82 / 20.; float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5); vec2 p = v + s * j; vec3 c = vec3(0.); float w = 1.; for (int i = 0; i < 20; i++) { c += min(texture2D(t, p).rgb, vec3(4.)) * w; w *= .94; p += s; } gl_FragColor = vec4(c / 20., 1.); }');
    this.end = mat({ t: t(), bloom: t(), shaft: t(), kb: { value: 0 }, kr: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, expo: { value: 1 }, blur: { value: 0 }, vig: { value: 0.5 }, flash: { value: new THREE.Color(0, 0, 0) } }, `varying vec2 v; uniform sampler2D t, bloom, shaft; uniform float kb, kr, sat, con, expo, blur, vig; uniform vec3 flash;
vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p; float g = 1. - 1. / (.15 * (p - n) + 1.); return mix(c, vec3(n), g); }
void main(){ vec2 q = v - .5; vec3 c = texture2D(t, v).rgb; if (blur > .002) { vec2 s = q * blur * dot(q, q) * 2.; for (int i = 1; i < 6; i++) c += texture2D(t, v - s * float(i)).rgb; c /= 6.; }
c += texture2D(bloom, v).rgb * kb + texture2D(shaft, v).rgb * kr + flash; c *= expo; c *= 1. - dot(q, q) * vig; c = clamp(neutral(c), 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat); c = mix(vec3(.46), c, con); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5) / 200.; gl_FragColor = vec4(c, 1.); }`);
    this.at = new THREE.Vector3();
  }
  resize(w, h, samples) {
    [this.main, this.shaft, ...(this.mips || [])].forEach(m => m?.dispose()); const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples }); this.mips = []; for (let i = 1; i <= this.levels; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), o)); this.shaft = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), o);
  }
  pass(m, to) { this.mesh.material = m; this.gl.setRenderTarget(to); this.gl.render(this.mesh, this.cam); }
  render(scene, cam, sun) {
    const g = this.gl, M = this.mips, L = this.look, e = this.end.uniforms, d = this.down.uniforms, u = this.up.uniforms; g.setRenderTarget(this.main); g.clear(); g.render(scene, cam); let src = this.main, kr = 0; const auto = g.autoClear; g.autoClear = false;
    M.forEach((m, i) => { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.cut.value = i ? 0 : L.cut; this.pass(this.down, m); src = m; });
    if (sun && L.rays && sun.dot(cam.getWorldDirection(this.at)) > 0.15) { this.at.copy(sun).multiplyScalar(500).add(cam.position).project(cam); const far = Math.max(Math.abs(this.at.x), Math.abs(this.at.y)); kr = L.rays * Math.max(0, 1 - Math.max(0, far - 1) / 0.9); if (kr > 0.01) { this.rays.uniforms.t.value = M[1].texture; this.rays.uniforms.sun.value.set(this.at.x * 0.5 + 0.5, this.at.y * 0.5 + 0.5); this.pass(this.rays, this.shaft); } }
    for (let i = M.length - 1; i > 0; i--) { u.t.value = M[i].texture; u.px.value.set(1 / M[i].width, 1 / M[i].height); u.k.value = 0.86; this.pass(this.up, M[i - 1]); }
    e.t.value = this.main.texture; e.bloom.value = M[0].texture; e.shaft.value = this.shaft.texture; e.kb.value = L.bloom; e.kr.value = kr; for (const k of ['sat', 'con', 'expo', 'blur', 'vig']) e[k].value = L[k]; if (L.flash) e.flash.value.copy(L.flash);
    this.pass(this.end, null); g.autoClear = auto;
  }
}

// Owns the canvas: sizes it, and trades sharpness for speed when a device can't keep up.
export class Stage {
  constructor(canvas) {
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.toneMapping = THREE.NoToneMapping; gl.shadowMap.type = THREE.PCFShadowMap;
    this.post = new Post(gl); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
    const ua = navigator.userAgent, tv = /Tizen|Web0S|webOS|SMART-?TV|GoogleTV|Android TV|AFT|BRAVIA/i.test(ua); this.level = +(new URLSearchParams(location.search).get('q') ?? (tv ? 2 : /Android|iPhone|iPad/i.test(ua) ? 1 : 0)); this.fixed = new URLSearchParams(location.search).has('q'); this.n = 0; this.sum = 0; this.good = 0;
    addEventListener('resize', () => { this.dirty = true; }); this.size();
  }
  size() {
    this.dirty = false; const w = innerWidth, h = innerHeight, cap = [2600000, 1700000, 1050000, 620000, 380000][this.level], r = Math.min(devicePixelRatio || 1, 2, Math.sqrt(cap / (w * h))); this.gl.setPixelRatio(r); this.gl.setSize(w, h, false);
    this.post.resize(Math.round(w * r), Math.round(h * r), this.level < 2 ? 4 : this.level < 3 ? 2 : 0); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.portrait = h > w; this.onSize?.(w, h);
  }
  render(dt, sun) {
    if (this.dirty) this.size(); this.post.render(this.scene, this.cam, sun); if (this.fixed || document.hidden) return;
    if (dt < 0.2) { this.sum += dt; this.n++; } if (this.n < 75) return; const ms = this.sum / this.n * 1000; this.n = this.sum = 0; if (this.skip-- > 0) return; if (ms > 23 && this.level < 4) { this.level++; this.skip = 1; this.size(); this.onLevel?.(this.level); }
  }
}
