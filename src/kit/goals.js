// Three small goals are always waiting. Finish one and a new one takes its place.
// A goal is { id, text, stat, need, sum }: `sum` ones add up over many games, the others must happen in one.
export class Goals {
  constructor(list, save, store) { this.list = list; this.save = save; this.store = store; save.goals ??= { on: [], had: {}, next: 0, done: 0 }; this.fill(); this.fresh = []; }
  fill() { const g = this.save.goals; g.on = g.on.filter(i => this.list[i % this.list.length]); while (g.on.length < 3) g.on.push(g.next++); }
  at(i) { const L = this.list, d = L[i % L.length], lap = Math.floor(i / L.length), need = d.max ? Math.min(d.max, d.need + lap * (d.more || 1)) : Math.round(d.need * (1 + lap * 0.6)); return { ...d, i, need, had: this.save.goals.had[i] || 0, text: d.text.replace('#', need), pay: d.pay * (1 + lap) }; }
  get now() { return this.save.goals.on.map(i => this.at(i)); }
  // Call when a game ends (or as it goes, with done = false, to announce finished goals live).
  check(stats, end) {
    const g = this.save.goals, out = [];
    for (const d of this.now) { const v = (d.sum ? d.had : 0) + (stats[d.stat] || 0); if (v >= d.need) { if (!this.fresh.includes(d.i)) { this.fresh.push(d.i); out.push(d); } } else if (end && d.sum) g.had[d.i] = v; }
    return out;
  }
  // Swap finished goals for new ones. Returns the finished ones.
  settle(stats) { this.check(stats, true); const g = this.save.goals, won = this.fresh.map(i => this.at(i)); g.on = g.on.filter(i => !this.fresh.includes(i)); g.done += won.length; this.fresh.forEach(i => delete g.had[i]); this.fresh = []; this.fill(); this.store(); return won; }
  html(won = []) { const row = (d, ok) => `<li class="${ok ? 'ok' : ''}"><i></i><span>${d.text}</span><b>${ok ? 'Done' : d.sum && d.had ? `${d.had} of ${d.need}` : ''}</b></li>`; return `<ul class="goals">${won.map(d => row(d, true)).join('')}${this.now.slice(0, Math.max(1, 3 - won.length)).map(d => row(d)).join('')}</ul>`; }
}
