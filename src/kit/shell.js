// Everything around a game: choosing a camera, lining the player up, menus worked by hand, remote, touch or keys, pausing and results.
import qrcode from 'qrcode-generator';
import { Body, drawBody, blankHand, clamp, ease, mix } from './body.js';
import { Tracker, cameraAllowed, cameraError } from './tracker.js';
import { Host } from './link.js';
import { Stage } from './post.js';
import { snd } from './audio.js';
export const $ = id => document.getElementById(id);
const UA = navigator.userAgent, TV = /Tizen|Web0S|webOS|SMART-?TV|GoogleTV|Android TV|AFT|BRAVIA|CrKey/i.test(UA), PHONE = !TV && /Android|iPhone|iPad|Mobile/i.test(UA) || (navigator.maxTouchPoints > 1 && /Mac/.test(UA));

const MARKUP = o => `
<section class="screen" id="home"><div class="hero">${o.logo}<p class="tag">${o.tag}</p><p id="homeMsg" role="status"></p><div class="ways">
<button id="useCam"><b>Use this ${PHONE ? 'phone' : 'screen'}’s camera</b><small>${PHONE ? 'Prop it up and step back a little' : 'Laptop, or a TV with a webcam'}</small></button>
<button id="usePhone"><b>${PHONE ? 'Be the camera for a TV' : 'Use a phone as the camera'}</b><small>${PHONE ? 'Open the game on the TV first' : 'Scan a code. No app needed'}</small></button>
<button id="useHands"><b>${TV ? 'Play with the remote' : PHONE ? 'Play by touch' : 'Play with mouse or keys'}</b><small>No camera needed</small></button></div>
<p class="fine">Video never leaves the device that films it.</p></div></section>
<section class="screen veil" id="phone"><div class="sheet two"><div><h2>Turn a phone into the camera</h2><ol><li>Scan this with your phone.</li><li>Tap <b>Start camera</b> and allow it.</li><li>Prop the phone by the screen, facing you.</li></ol><p id="phoneMsg" role="status"></p><p class="alt">No scanner? Open <b id="phoneUrl"></b> and enter <b id="phoneCode" class="code"></b></p><button id="phoneBack">Back</button></div><div id="qr"></div></div></section>
<section class="screen" id="frame"><canvas id="frameCam" width="960" height="720"></canvas><div class="say"><h2 id="frameSay"></h2><p id="frameSub"></p><div class="bar"><b id="frameBar"></b></div><button id="frameBack">Back</button></div></section>
<section class="screen" id="lobby">${o.lobby}</section>
<section class="screen" id="hud">${o.hud}<button id="pauseBtn" class="quiet">Pause</button><canvas id="pip" width="240" height="180"></canvas></section>
<section class="screen veil" id="pause"><div class="sheet"><h2 id="pauseSay">Paused</h2><p id="pauseSub"></p><div class="row"><button class="main" id="resume">Resume</button><button id="again2">Start again</button><button id="quit">Leave</button></div></div></section>
<section class="screen" id="result"><div class="sheet" id="resultBody"></div><div class="row"><button class="main" id="again">Play again</button><button id="toLobby">${o.lobbyName}</button></div></section>
<div id="toast" role="status"></div><div id="count"></div>
<button id="sound" class="quiet" aria-label="Sound"></button>
<svg id="hand" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40"/><circle id="ring" cx="50" cy="50" r="40" transform="rotate(-90 50 50)"/><circle class="dot" cx="50" cy="50" r="13"/></svg>
<div id="hint">Raise both hands to start</div>`;

export class Shell {
  // o: { id, logo, tag, lobby, hud, lobbyName, mark, manual(input, shell, dt) }   game: { start, frame, lobby, pause, quit }
  constructor(o) {
    this.o = o; $('ui').innerHTML = MARKUP(o); this.stage = new Stage($('view')); this.body = new Body(); this.key = new Set(); this.points = new Map(); this.tapped = []; this.screen = ''; this.source = null;
    this.tracker = new Tracker((d, a, t) => this.body.update(d, a, t), k => { this.loading = k; }); this.tracker.calm = () => ['frame', 'lobby'].includes(this.screen);
    this.host = new Host(o.id, (d, a, t) => { this.body.update(d, a, t); if (this.screen === 'phone') { this.source = 'phone'; this.line(); } }, (s, why) => this.phoneState(s, why));
    this.input = { hands: [blankHand(-1), blankHand(1)], off: { x: 0, y: 0 }, present: true, taps: [], keys: this.key, points: this.points };
    this.save = {}; try { this.save = JSON.parse(localStorage.getItem(o.id)) || {}; } catch { /* first visit */ }
    this.wire(); if (this.save.muted) snd.mute(true); this.soundLabel();
  }
  store = () => { try { localStorage.setItem(this.o.id, JSON.stringify(this.save)); } catch { /* private window */ } };
  begin(game) { this.game = game; this.show('home'); let last = performance.now(); const loop = now => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; this.tick(dt, now); }; requestAnimationFrame(loop); }

  // ---------- Screens ----------
  show(id) {
    this.screen = id; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id || (id === 'pause' && s.id === 'hud'))); document.body.dataset.screen = id; this.hot = null; this.dwell = 0; this.both = -0.6; this.rested = false; this.fresh = 0.9; this.spot = null;
    if (id !== 'hud') { const b = [...$(id).querySelectorAll('button:not(:disabled)')].filter(x => x.offsetParent), f = b.find(x => x.classList.contains('main')) || (id === 'home' && TV ? $('usePhone') : b[0]); f?.focus({ preventScroll: true }); } else document.activeElement?.blur();
  }
  toast(html, ms = 1500, cls = '') { const t = $('toast'); t.innerHTML = html; t.className = ''; void t.offsetWidth; t.className = 'on ' + cls; clearTimeout(this.tt); this.tt = setTimeout(() => { t.className = ''; }, ms); }
  get live() { return this.screen === 'hud' && !this.counting; }

  wire() {
    const o = this.o; $('useCam').onclick = async () => {
      snd.init(); this.msg(''); if (!cameraAllowed()) return this.msg('This browser can’t use a camera here. Use a phone as the camera instead.'); this.source = 'cam'; this.line(true);
      try { await this.tracker.start(); if (this.screen === 'frame') this.step = 1; } catch (e) { this.tracker.stop(); this.source = null; this.show('home'); this.msg(cameraError(e)); }
    };
    $('usePhone').onclick = () => { snd.init(); if (PHONE) { location.href = 'cam.html'; return; } this.show('phone'); $('phoneMsg').textContent = 'Getting a code ready'; $('qr').innerHTML = ''; $('phoneCode').textContent = '';
      if (this.host.live()) { this.source = 'phone'; return this.line(); } this.host.open(); };
    $('useHands').onclick = () => { snd.init(); this.source = 'hands'; this.toLobby(); };
    $('phoneBack').onclick = () => this.show('home'); $('frameBack').onclick = () => { this.tracker.stop(); this.source = null; this.show('home'); };
    $('pauseBtn').onclick = () => this.pause(); $('resume').onclick = () => this.resume(); $('again').onclick = $('again2').onclick = () => this.play(); $('toLobby').onclick = () => this.toLobby(); $('quit').onclick = () => { this.game.quit?.(); this.toLobby(); };
    $('sound').onclick = () => { snd.init(); this.save.muted = !this.save.muted; snd.mute(this.save.muted); this.soundLabel(); this.store(); };
    document.addEventListener('click', e => { if (e.target.closest('button') && e.target.id !== 'sound') snd.pick(); }, true);
    addEventListener('keydown', e => {
      const k = e.key, code = e.keyCode, back = code === 10009 || code === 461 || k === 'Escape' || k === 'GoBack', dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      if (back || (k === 'p' || k === 'P') && this.screen === 'hud') { e.preventDefault(); if (this.screen === 'hud') this.pause(); else if (this.screen === 'pause') this.resume(); else if (this.screen === 'result') this.toLobby(); else if (this.screen !== 'home') { this.tracker.stop(); this.show('home'); } return; }
      if (this.screen === 'hud') { if (dir || k === ' ' || k === 'Enter') e.preventDefault(); if (!e.repeat) { this.key.add(k.length === 1 ? k.toLowerCase() : k); this.tapped.push(k.length === 1 ? k.toLowerCase() : k); } return; }
      if (dir) { e.preventDefault(); this.move(...dir); }
    });
    addEventListener('keyup', e => this.key.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => this.key.clear());
    const at = e => ({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2, type: e.pointerType }), v = $('view');
    v.addEventListener('pointerdown', e => { this.points.set(e.pointerId, { ...at(e), down: true, x0: at(e).x }); this.tapped.push(at(e)); }); addEventListener('pointermove', e => { const p = this.points.get(e.pointerId); if (p) Object.assign(p, at(e)); else if (e.pointerType === 'mouse') this.points.set(e.pointerId, at(e)); });
    const up = e => { if (e.pointerType === 'mouse') { const p = this.points.get(e.pointerId); if (p) p.down = false; } else this.points.delete(e.pointerId); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.screen === 'hud') this.pause(); else if (!document.hidden) this.awake(); });
  }
  msg(t) { $('homeMsg').textContent = t; }
  soundLabel() { $('sound').textContent = this.save.muted ? 'Sound off' : 'Sound on'; }
  async awake() { try { if (this.source && (!this.lock || this.lock.released)) this.lock = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } try { const s = window.webapis?.appcommon; s?.setScreenSaver(s.AppCommonScreenSaverState.SCREEN_SAVER_OFF); } catch { /* not a TV app */ } }
  // Arrow keys and TV remotes: go to the nearest button in that direction
  move(dx, dy) {
    const all = [...document.querySelectorAll('.screen.on button:not(:disabled), #sound')].filter(b => b.offsetParent), cur = document.activeElement; if (!all.includes(cur)) return all[0]?.focus();
    const mid = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = mid(cur); let best, low = 1e9;
    for (const b of all) { if (b === cur) continue; const [bx, by] = mid(b), along = (bx - x) * dx + (by - y) * dy, side = Math.abs((bx - x) * dy) + Math.abs((by - y) * dx); if (along > 4 && along + side * 2.2 < low) { low = along + side * 2.2; best = b; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); snd.hover(); }
  }

  // ---------- Phone link ----------
  phoneState(s, why) {
    if (this.screen !== 'phone') return; if (s === 'error') { $('phoneMsg').textContent = `Could not reach the link service (${why}). Check the internet connection, then go back and try again.`; return; }
    const base = location.href.replace(/[?#].*$/, '').replace(/index\.html$/, ''), url = `${base}cam.html#${this.host.code}`, q = qrcode(0, 'M'); q.addData(url); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    $('phoneUrl').textContent = `${base.replace(/^https?:\/\//, '')}cam.html`; $('phoneCode').textContent = this.host.code; $('phoneMsg').textContent = 'Waiting for your phone';
  }

  // ---------- Lining the player up ----------
  line(starting) { this.step = starting ? 0 : 1; this.held = 0; this.loading = 0; this.body.neutral = null; this.body.cal = null; this.show('frame'); this.awake(); }
  frameStep(dt, now) {
    const b = this.body, seen = this.step > 0 && b.present(now), v = b.inView(), up = seen && b.handsUp(); drawBody($('frameCam'), b, this.source === 'cam' ? this.tracker.video : null, seen, this.o.mark); let say = 'Starting the camera', sub = this.loading > 0 && this.loading < 1 ? `Loading the body tracker, ${Math.round(this.loading * 100)}%` : 'Allow the camera if your browser asks.';
    if (this.step === 1) { this.held = up ? this.held + dt : Math.max(0, this.held - dt * 2); say = !seen ? 'Step into the picture' : !v.room ? 'Step back a little' : 'Raise both hands'; sub = !seen ? 'Your head, shoulders and hands need to show.' : !v.room ? 'Your arms need space on both sides.' : 'Hold them above your head for a moment.'; if (this.held > 0.55) { this.step = 2; this.held = 0; snd.pick(); } }
    else if (this.step === 2) { say = 'Perfect. Now relax'; sub = 'Lower your arms and stand still.'; if (seen && !up) { this.held += dt; if (this.held > 0.45) { b.calibrate(0.6); this.step = 3; } } }
    else if (this.step === 3) { say = 'Hold still'; sub = ''; if (!b.cal) { snd.count(true); this.toLobby(); } }
    $('frameSay').textContent = say; $('frameSub').textContent = sub; $('frameBar').style.width = (this.step === 0 ? this.loading * 100 : this.step === 1 ? 33 + this.held * 60 : this.step === 2 ? 75 : 100) + '%';
  }

  // ---------- Playing ----------
  toLobby() { this.counting = 0; this.away = 0; this.show('lobby'); this.game.lobby(); }
  play() { this.away = 0; this.show('hud'); this.game.start(); this.countdown(this.o.count ?? 3); }
  countdown(n) { this.counting = n; this.countShown = 0; }
  pause(why) { if (this.screen !== 'hud') return; this.game.pause(true); $('pauseSay').textContent = why ? 'Where did you go?' : 'Paused'; $('pauseSub').textContent = why ? 'Step back into view and the game carries on.' : ''; this.gone = !!why; this.show('pause'); }
  resume() { this.show('hud'); this.away = 0; this.gone = false; this.countdown(this.o.resume ?? 3); }
  result(html) { $('resultBody').innerHTML = html; this.show('result'); }

  tick(dt, now) {
    const cam = this.source === 'cam' || this.source === 'phone', b = this.body, I = this.input; I.present = !cam || b.present(now); I.cam = cam;
    if (cam) for (let i = 0; i < 2; i++) { // draw a little ahead of the camera, so hands feel attached
      const h = b.hands[i], o = I.hands[i], lead = clamp((now - b.lastT) / 1000 + 0.045, 0, 0.12), k = ease(34, dt); o.seen = h.seen; const px = o.x, py = o.y; o.x = mix(o.x, h.x + clamp(h.vx * lead, -0.3, 0.3), k); o.y = mix(o.y, h.y + clamp(h.vy * lead, -0.3, 0.3), k);
      if (dt > 0) { o.vx = mix(o.vx, (o.x - px) / dt, 0.5); o.vy = mix(o.vy, (o.y - py) / dt, 0.5); } for (const d of ['u', 'f']) for (const j of [0, 1]) o[d][j] = mix(o[d][j], h[d][j], ease(22, dt)); I.off.x = mix(I.off.x, b.off.x, k); I.off.y = mix(I.off.y, b.off.y, k);
    } else { for (const h of I.hands) { h.px = h.x; h.py = h.y; } I.off.x = I.off.y = 0; if (this.screen === 'hud') this.o.manual(I, this, dt); for (const h of I.hands) { h.seen = true; h.vx = mix(h.vx, (h.x - h.px) / Math.max(dt, 0.005), 0.5); h.vy = mix(h.vy, (h.y - h.py) / Math.max(dt, 0.005), 0.5); } }
    I.taps = this.screen === 'hud' ? this.tapped : []; this.tapped = [];
    if (this.screen === 'frame') this.frameStep(dt, now);
    if (this.counting) { this.counting = Math.max(0, this.counting - dt * 1.25); const n = Math.ceil(this.counting); if (n !== this.countShown) { this.countShown = n; const c = $('count'); c.textContent = n || this.o.go || 'Go'; c.className = ''; void c.offsetWidth; c.className = 'on'; snd.count(!n); if (!n) { this.counting = 0; this.game.go?.(); this.game.pause(false); } } }
    if (cam && this.screen === 'hud') { this.away = I.present ? 0 : (this.away || 0) + dt; if (this.away > 2) this.pause(true); this.pipT = (this.pipT || 0) + dt; if (this.pipT > 0.08) { this.pipT = 0; drawBody($('pip'), b, null, I.present, this.o.mark); } }
    $('pip').style.display = cam ? '' : 'none'; if (this.screen === 'pause' && this.gone && I.present) this.resume();
    if (cam) this.point(dt, now); else { $('hand').style.opacity = 0; $('hint').className = ''; document.body.classList.remove('hands'); }
    this.game.frame(dt, now, I); this.stage.render(dt, this.sun);
  }
  // The button under the pointer, or one just beside it: hands in the air are never that steady
  near(x, y) {
    let best = null, low = innerHeight * 0.05; for (const b of [...$(this.screen).querySelectorAll('button:not(:disabled)'), $('sound')]) { if (!b.offsetParent) continue; const r = b.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) - (b === this.hot ? 12 : 0); if (d < low) { low = d; best = b; } } return best;
  }
  // Menus without touching anything: point and hold, or raise both hands for the main button
  point(dt, now) {
    const menu = !['hud', 'frame', 'phone', 'home'].includes(this.screen), c = menu && this.body.cursor(now), H = $('hand'), main = menu && $(this.screen).querySelector('button.main'), up = menu && main && this.body.present(now) && this.body.handsUp();
    if (!up) this.rested = true; this.both = up && this.rested ? this.both + dt : Math.min(this.both, 0); if (this.both < 0) this.both = Math.min(0, this.both + dt); const k = clamp(this.both / 0.8, 0, 1); $('hint').className = menu && main ? 'on' : ''; $('hint').style.setProperty('--k', k); $('hint').textContent = (this.screen === 'result' ? 'Raise both hands to play again' : this.screen === 'pause' ? 'Raise both hands to carry on' : 'Raise both hands to start') + ', or point with one hand'; document.body.classList.toggle('hands', !!(menu && main));
    if (k >= 1) { this.both = -1; snd.pick(); main.click(); return; }
    if (!c || up) { this.spot = null; H.style.opacity = 0; this.dwell = 0; this.hot?.classList.remove('hot'); this.hot = null; return; } this.cur ??= { ...c }; this.cur.x = mix(this.cur.x, c.x, ease(14, dt)); this.cur.y = mix(this.cur.y, c.y, ease(14, dt)); const x = this.cur.x * innerWidth, y = this.cur.y * innerHeight; H.style.opacity = 1; H.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    // After a press (spot), the pointer has to move away before it can press again
    const el = this.near(x, y); this.fresh = Math.max(0, (this.fresh || 0) - dt); this.hush = Math.max(0, (this.hush || 0) - dt); if (this.hush) this.spot = [x, y]; else if (this.spot && Math.hypot(x - this.spot[0], y - this.spot[1]) > innerHeight * 0.09) this.spot = null; if (el !== this.hot) { this.hot?.classList.remove('hot'); el?.classList.add('hot'); if (el) snd.hover(); this.hot = el; this.dwell = 0; } if (el && !this.fresh && !this.spot) this.dwell += dt; $('ring').style.strokeDashoffset = 252 * (1 - clamp(this.dwell / 1.05, 0, 1)); if (el && this.dwell > 1.05) { this.dwell = 0; this.spot = [x, y]; this.hush = 0.7; el.click(); }
  }
}
export { snd, clamp, mix, ease, TV, PHONE };
