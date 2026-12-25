// The parts of a menu that every game here shares: goals, a purse, things to unlock and choose, and the results card.
import { $, snd, clamp } from './shell.js';
import { Goals } from './goals.js';
export const lobbyHtml = (name, icon) => `<header><h1 class="logo">${name}</h1><div id="purse">${icon}<span class="num" id="purseN"></span></div></header><aside id="left"><h3>Goals</h3><div id="goals"></div><p id="best"></p></aside><footer><div id="rack"></div><button class="main" id="go"></button><p id="how"></p></footer>`;
export class Arcade {
  // o: { shell, goals, items: { id: { name, kind, cost, css } }, icon, unit, play, how: () => text, onPick(id), best: n => text }
  constructor(o) {
    Object.assign(this, o); const s = this.save = o.shell.save, first = Object.keys(o.items)[0]; s.coins ??= 0; s.best ??= 0; s.owned ??= [first]; s.pick ??= first; if (!o.items[s.pick]) s.pick = first; this.goals = new Goals(o.goals, s, o.shell.store); $('go').textContent = o.play || 'Play'; $('go').onclick = () => o.shell.play(); this.coins(s.coins);
  }
  coins(n) { $('purseN').textContent = n.toLocaleString(); }
  draw() {
    const s = this.save; this.coins(s.coins); $('goals').innerHTML = this.goals.html(); $('best').textContent = s.best ? this.best(s.best) : ''; $('how').textContent = this.how(); if (this.more) this.more();
    $('rack').innerHTML = Object.entries(this.items).map(([id, d]) => { const own = s.owned.includes(id), can = s.coins >= d.cost; return `<button data-id="${id}" class="${id === s.pick ? 'on' : ''}${own || can ? '' : 'locked'}" style="--c:${d.css}"><i></i><b>${d.name}</b><small>${own ? d.kind : `${this.icon}${d.cost.toLocaleString()}`}</small></button>`; }).join('');
    $('rack').querySelectorAll('button').forEach(b => { b.onclick = () => this.choose(b.dataset.id); });
  }
  choose(id) {
    const s = this.save, d = this.items[id]; if (!s.owned.includes(id)) { if (s.coins < d.cost) return this.shell.toast(`Not yet<small>${(d.cost - s.coins).toLocaleString()} more ${this.unit} for ${d.name}</small>`, 2200); s.coins -= d.cost; s.owned.push(id); snd.fanfare(); this.shell.toast(`${d.name}<small>It’s yours</small>`, 1600); }
    s.pick = id; this.shell.store(); this.onPick(id); this.draw(); $('rack').querySelector('.on')?.focus({ preventScroll: true });
  }
  // End of a game. facts: [[number, words], ...]
  finish({ where, score, earned, stats, facts, praise = 'Your best yet' }) {
    const s = this.save, won = this.goals.settle(stats), pay = earned + won.reduce((a, g) => a + g.pay, 0), top = score > s.best; s.best = Math.max(s.best, score); s.coins += pay; this.shell.store();
    const next = Object.entries(this.items).find(([id]) => !s.owned.includes(id))?.[1], can = next && s.coins >= next.cost; $('toLobby').textContent = can ? `Get ${next.name}` : this.shell.o.lobbyName;
    this.shell.result(`<p class="where">${where}</p><h2 class="num big">${score.toLocaleString()}</h2><p class="${top ? 'new' : ''}">${top ? praise : `Best ${s.best.toLocaleString()}`}</p><div class="facts">${[...facts, ['+' + pay.toLocaleString(), this.unit]].map(([a, b]) => `<span><b class="num">${a}</b> ${b}</span>`).join('')}</div>${this.goals.html(won)}${next ? `<div class="save"><span>${can ? `${next.name} is ready for you` : `${(next.cost - s.coins).toLocaleString()} more ${this.unit} for ${next.name}`}</span><i><b style="width:${clamp(s.coins / next.cost, 0, 1) * 100}%"></b></i></div>` : ''}`); if (top || can) snd.fanfare();
  }
  live(stats) { for (const g of this.goals.check(stats)) { this.shell.toast(`Goal done<small>${g.text}</small>`, 1600, 'goal'); snd.fanfare(); } }
}
// Little words that float up from a spot on the screen. at: a point in the scene
export function word(text, at, cam, cls = '', box = $('words')) { const p = at.clone().project(cam), e = document.createElement('span'); e.textContent = text; e.className = cls; e.style.left = clamp(p.x * 50 + 50, 8, 92) + '%'; e.style.top = clamp(50 - p.y * 50, 12, 88) + '%'; box.append(e); setTimeout(() => e.remove(), 850); }
export const again = (el, cls = 'on') => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
