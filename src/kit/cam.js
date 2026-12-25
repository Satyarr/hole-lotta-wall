// The phone page: watches the player here and sends joint positions to the big screen.
import { Body, drawBody } from './body.js';
import { Tracker, cameraAllowed, cameraError } from './tracker.js';
import { Guest, tidy } from './link.js';
const $ = id => document.getElementById(id), body = new Body(); let facing = 'user', state = 'wait', lock, said = '';
const say = (h, p) => { if (said === h + p) return; said = h + p; $('h').textContent = h; $('p').textContent = p; };
const guest = new Guest(document.body.dataset.game, s => { state = s; if (!tracker.running) tell(false); });
const tracker = new Tracker((d, a, t) => { body.update(d, a, t); const seen = body.present(performance.now()); drawBody($('c'), body, tracker.video, seen, getComputedStyle(document.body).getPropertyValue('--mark') || '#fff'); guest.send(d, a, t); tell(seen); }, k => say('Loading the body tracker', `${Math.round(k * 100)}% of 15 MB. Only the first time.`));
function tell(seen) {
  if (state === 'missing') say('Looking for the game', 'Check the code, and keep the game open on the big screen.');
  else if (state === 'lost') say('Reconnecting', 'Keep this page open.'); else if (state === 'busy') say('Another phone is already the camera', 'Close the page on that phone first.');
  else if (state === 'up') say(seen ? 'Connected. Look at the big screen' : 'Step into view', 'Prop the phone up facing you, 1.5 to 3 metres away, with your head and both hands in the picture.'); else say('Connecting', 'Finding your big screen.');
}
const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } };
async function start() {
  const code = tidy($('code').value); if (code.length < 6) { say('Enter the six-character code', 'It is on the big screen, under “Use a phone as the camera”.'); $('code').focus(); return; }
  if (!cameraAllowed()) return say('This browser can’t use the camera', 'Open this page in Chrome or Safari.');
  $('enter').style.display = 'none'; say('Starting the camera', 'Allow the camera when your phone asks.');
  try { guest.join(code); await tracker.start(facing); $('flip').style.display = ''; awake(); } catch (e) { say('The camera did not start', cameraError(e)); $('enter').style.display = ''; }
}
$('go').onclick = start; $('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; tracker.start(facing).catch(e => say('The camera did not start', cameraError(e))); };
$('code').value = tidy(location.hash.slice(1)); if ($('code').value.length === 6) $('code').parentElement.classList.add('known');
document.addEventListener('visibilitychange', () => { if (!document.hidden && tracker.running) awake(); });
