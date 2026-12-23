/* Wing Run: saved progress, kept on this device. */
(function () {
  const WR = (window.WR = window.WR || {});
  const KEY = "wingrun.v1";
  const blankPack = () => ({
    level: 1,
    endless: { best: 0, bestRun: 0, hist: [] },
    sprint: { best: null, hist: [] },
    shoot: { best: 0, most: 0, hist: [] },
    defend: { best: 0, most: 0, hist: [] },
    pass: { best: 0, most: 0, hist: [] },
    missed: [],
  });
  let data;
  function load() {
    try { data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { data = null; }
    if (!data || data.v !== 1) data = { v: 1, name: "", mute: false, stars: 0, packs: {} };
    // the old 3 times pack becomes table 3 of Times Table Park, keeping its records
    if (data.packs.threes) { if (!data.packs.times3) data.packs.times3 = data.packs.threes; delete data.packs.threes; }
    if (!WR.YEARS[data.year]) data.year = 3; // the school year on the menu; each year has its own topics and records
    if (!(data.table >= 1 && data.table <= 12)) data.table = 3;
    for (const p of WR.ALL) {
      data.packs[p.id] = Object.assign(blankPack(), data.packs[p.id] || {});
    }
    if (!data.player) data.player = { name: data.name || "", number: 10, team: "tottenham", hair: "#5a3820", ready: false };
    if (data.player.kind !== "girl") data.player.kind = "boy"; // which footballer is drawn
    // hair now comes in black, brown or blonde: a colour picked from the old, longer list becomes the nearest one
    const old = { "#3b2416": 1, "#6b4423": 1, "#9a6b3f": 1, "#c8642a": 1, "#9c2f1c": 1, "#9a9a9a": 2 }[data.player.hair];
    if (old !== undefined && WR.HAIR) data.player.hair = WR.HAIR[old][1];
    // When a race length changes, older race times no longer compare, so they are cleared.
    for (const p of WR.ALL) {
      const sp = data.packs[p.id];
      // shots are now scored more sharply, so bests from the easier scoring are set aside and the board starts again
      if (sp.shoot.scoring !== 2) sp.shoot = { best: 0, most: 0, hist: [], scoring: 2, before: sp.shoot.hist.length ? sp.shoot : undefined };
      if (sp.raceTo === undefined && data.raceTo === 20) sp.raceTo = 20;
      if (sp.raceTo !== p.race) { sp.sprint = { best: null, hist: [] }; sp.raceTo = p.race; }
    }
    return data;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked */ }
  }
  WR.store = {
    get data() { return data || load(); },
    load, save,
    pack(id) { return this.data.packs[id]; },
    // Records a finished run and reports what the previous best was.
    record(result) {
      const p = this.pack(result.packId);
      const out = { isRecord: false, prev: null };
      const when = Date.now();
      if (WR.MODES[result.mode].record === "score") {
        const r = p[WR.MODES[result.mode].key];
        out.prev = r.best;
        if (result.score > r.best) { r.best = result.score; out.isRecord = result.score > 0; }
        if (result.mode === "endless" && result.correct > r.bestRun) r.bestRun = result.correct;
        if (result.count > r.most) r.most = result.count; // goals, or sums with no slips
        r.hist.unshift({ score: result.score, correct: result.correct, when });
        r.hist.length = Math.min(r.hist.length, 5);
      } else {
        out.prev = p.sprint.best;
        if (result.finished) {
          if (p.sprint.best === null || result.time < p.sprint.best) { p.sprint.best = result.time; out.isRecord = true; }
          p.sprint.hist.unshift({ time: result.time, wrong: result.wrong, when });
          p.sprint.hist.length = Math.min(p.sprint.hist.length, 5);
        }
      }
      p.level = Math.max(p.level || 1, result.level); // the highest level reached so far
      data.stars += result.correct;
      save();
      return out;
    },
  };
})();
