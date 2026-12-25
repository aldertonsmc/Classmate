/* Added Time: stars, the league, the Times Table Cup, the player card, and going up a school year.
   Everything that may need tuning after some play is in the tables at the top; nothing else has to change with it. */
(function () {
  const WR = window.WR;

  // What earns 1, 2 and 3 stars in each exercise. Two stars is the target. Races are in seconds, so lower is better.
  // These are estimates: test-tools/sim.js plays each exercise as three made-up children (finds it hard; steady, about
  // 9 in 10 right; quick and nearly always right) and the numbers follow their usual best of five goes.
  const STARS = {
    "subtract": { defend: [3500, 6000, 7500] },
    "y3-pass": { pass: [3500, 5500, 7000] },
    "round": { shoot: [2500, 4500, 6500], endless: [200, 1000, 5000], sprint: [180, 90, 60] },
    "bonds": { shoot: [2500, 5000, 7000], endless: [150, 500, 2500], sprint: [165, 100, 50] },
    "y3-frac": { shoot: [2500, 4500, 6500], endless: [200, 900, 4500], sprint: [130, 70, 48] },
    "y3-tables": { shoot: [2500, 5000, 7000], endless: [150, 600, 2500], sprint: [95, 52, 30] },

    "y4-subtract": { defend: [3000, 4800, 6000] },
    "y4-pass": { pass: [3500, 5500, 7000] },
    "y4-round": { shoot: [2500, 4500, 6500], endless: [200, 1000, 5000], sprint: [195, 100, 64] },
    "y4-bonds": { shoot: [2500, 4500, 6500], endless: [200, 800, 4000], sprint: [200, 105, 65] },
    "y4-frac": { shoot: [2500, 4500, 6500], endless: [200, 900, 4500], sprint: [135, 75, 48] },
    "y4-place": { shoot: [2500, 4500, 6500], endless: [200, 900, 4500], sprint: [130, 68, 45] },
    "y4-tables": { shoot: [2500, 5000, 7000], endless: [150, 700, 2800], sprint: [85, 44, 27] },

    "y5-subtract": { defend: [2300, 3600, 4500] },
    "y5-pass": { pass: [3500, 5500, 7000] },
    "y5-round": { shoot: [2500, 4500, 6500], endless: [200, 900, 4500], sprint: [210, 110, 70] },
    "y5-bonds": { shoot: [2500, 4500, 6500], endless: [200, 800, 4500], sprint: [205, 118, 72] },
    "y5-frac": { shoot: [2500, 4500, 6500], endless: [150, 550, 4000], sprint: [160, 85, 54] },
    "y5-prime": { shoot: [2500, 4500, 6500], endless: [200, 800, 4500], sprint: [135, 70, 46] },
    "y5-tables": { shoot: [2500, 5000, 7000], endless: [150, 700, 3000], sprint: [100, 54, 32] },

    "y6-subtract": { defend: [3000, 4800, 6000] },
    "y6-pass": { pass: [3500, 5500, 7000] },
    "y6-round": { shoot: [2500, 4500, 6500], endless: [200, 800, 4000], sprint: [225, 120, 74] },
    "y6-frac": { shoot: [2500, 4500, 6500], endless: [100, 350, 3000], sprint: [175, 110, 62] },
    "y6-percent": { shoot: [2500, 4500, 6500], endless: [100, 450, 3800], sprint: [165, 105, 60] },
    "y6-rules": { shoot: [2500, 4500, 6500], endless: [150, 600, 4000], sprint: [160, 85, 54] },
    "y6-tables": { shoot: [2500, 5000, 7000], endless: [150, 600, 3000], sprint: [108, 60, 37] },
  };
  // How a score turns into a mark out of 1,000, which feeds the ratings on the player card. 1, 2 and 3 stars are worth
  // these; scores in between earn marks in between.
  const POINTS = [400, 700, 1000];
  // The league. Each star is a league point. The seven rivals never move, so they are what he is measured against.
  // Year 3 has 11 fixtures (33 points at most); the older years have 14 (42 points), so their rivals have more.
  const CLUBS = ["Real Numbers", "Inter Digit", "Dynamo Decimal", "Sporting Fractions", "Remainder Rovers", "Athletic Angles", "Total Wanderers"];
  const RIVALS = { 3: [28, 24, 20, 16, 12, 8, 4], 4: [36, 31, 25, 20, 15, 10, 5], 5: [36, 31, 25, 20, 15, 10, 5], 6: [36, 31, 25, 20, 15, 10, 5] };
  const GO_UP = 3; // finishing here or better opens the next year
  const CUP_STARS = 2; // wins a Times Table Cup tie, in whichever way he plays it best
  // The card. Ratings run from 40 to 99, and 80 is on target (two stars).
  const TIERS = [["gold", 80], ["silver", 65], ["bronze", 0]];
  const SKILLS = [
    { name: "Pace", topics: /times/, maths: "Times tables" },
    { name: "Vision", topics: /frac|percent/, maths: "Fractions", 6: "Fractions and percentages" },
    { name: "Engine", topics: /bonds|place|prime|rules/, maths: "Number bonds", 4: "Bonds and place value", 5: "Bonds and primes", 6: "Order and algebra" },
    { name: "Tackling", topics: /subtract/, maths: "Column subtraction" },
    { name: "Finishing", topics: /round/, maths: "Rounding" },
    { name: "Passing", topics: /pass/, maths: "Number lines" },
  ];

  const years = Object.keys(WR.YEARS).map(Number);
  const saved = (id) => WR.store.pack(id);
  const timed = (mode) => WR.MODES[mode].record === "time";
  const goals = (pack, mode) => STARS[pack.table ? `y${pack.year}-tables` : pack.id][mode];
  const ways = (pack) => pack.modes || ["shoot", "endless", "sprint"];

  // his best so far, or null if he has not finished a go
  function best(pack, mode) {
    const r = saved(pack.id)[WR.MODES[mode].key];
    return timed(mode) ? r.best : r.hist.length || r.best ? r.best : null;
  }

  function starsFor(pack, mode, value) {
    if (value === null) return 0;
    return goals(pack, mode).filter((g) => (timed(mode) ? value <= g : value >= g)).length;
  }

  function pointsFor(pack, mode, value) {
    if (value === null) return 0;
    const g = goals(pack, mode), n = starsFor(pack, mode, value);
    if (n === 3) return POINTS[2];
    if (n === 0) return Math.round(POINTS[0] * (timed(mode) ? g[0] / value : value / g[0]));
    return Math.round(POINTS[n - 1] + ((POINTS[n] - POINTS[n - 1]) * (value - g[n - 1])) / (g[n] - g[n - 1]));
  }

  const goes = (x) => saved(x.pack.id)[WR.MODES[x.mode].key].hist.length;
  function exercise(pack, mode) {
    const b = best(pack, mode);
    return { pack, mode, title: pack.name, best: b, played: b !== null, points: pointsFor(pack, mode, b), stars: starsFor(pack, mode, b),
      name: mode === "sprint" ? "Race to " + pack.race : mode === "defend" ? pack.sums + " sums" : mode === "pass" ? "Number line" : WR.MODES[mode].name };
  }

  // ----- the league: every exercise except the times tables -----
  // Topics with three ways to play come first, then Beat the Defender and Through Ball.
  const topics = (year) => { const all = WR.YEARS[year].packs; return all.filter((p) => !p.modes).concat(all.filter((p) => p.modes)); };
  const fixtures = (year) => topics(year).flatMap((p) => ways(p).map((m) => exercise(p, m)));
  const placeFor = (year, points) => 1 + RIVALS[year].filter((n) => n > points).length;
  function league(year) {
    const list = fixtures(year), points = list.reduce((n, x) => n + x.stars, 0), rivals = RIVALS[year], place = placeFor(year, points);
    const rows = rivals.map((n, i) => ({ club: CLUBS[i], played: list.length, points: n }));
    const played = list.filter((x) => x.played).length;
    rows.splice(place - 1, 0, { me: true, played, points });
    rows.forEach((x, i) => { x.place = i + 1; });
    return { year, list, rows, points, played, place, most: list.length * 3, up: place <= GO_UP, toGo: Math.max(0, rivals[GO_UP - 1] - points), above: rows[place - 2] || null };
  }
  // What to play next: something new, starting with one of each topic; then whatever has the most stars left to win.
  function nextFixture(year) {
    const list = fixtures(year), fresh = list.filter((x) => !x.played), turn = (x) => ways(x.pack).indexOf(x.mode);
    if (fresh.length) return fresh.sort((a, b) => turn(a) - turn(b))[0];
    return list.sort((a, b) => a.stars - b.stars || a.points - b.points)[0];
  }

  // ----- the Times Table Cup: twelve ties, one for each table -----
  function tie(pack) {
    const list = ways(pack).map((m) => exercise(pack, m)), top = list.reduce((a, x) => (x.points > a.points ? x : a));
    return { pack, table: pack.table, list, stars: Math.max(...list.map((x) => x.stars)), points: top.points, played: list.some((x) => x.played), won: list.some((x) => x.stars >= CUP_STARS) };
  }
  function cup(year) {
    const ties = WR.YEARS[year].tables.map(tie);
    return { ties, won: ties.filter((t) => t.won).length };
  }

  // ----- the player card -----
  const rating = (points) => Math.floor(points <= POINTS[1] ? 40 + (40 * points) / POINTS[1] : 80 + (19 * (points - POINTS[1])) / (POINTS[2] - POINTS[1]));
  const UNPLAYED = 40;
  const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  function card(year) {
    const all = fixtures(year).concat(cup(year).ties);
    const skills = SKILLS.map((s) => {
      const mine = all.filter((x) => s.topics.test(x.pack.id)), done = mine.filter((x) => x.played);
      return { name: s.name, maths: s[year] || s.maths, list: mine, value: done.length ? Math.min(rating(mean(done.map((x) => x.points))), Math.round(84 + 15 * (mine.length > 1 ? done.length / mine.length : Math.min(1, goes(done[0]) / 3)))) : null }; // 99 needs every way of playing it, or three goes where there is only one way
    });
    const known = skills.filter((s) => s.value !== null);
    // a skill not played yet counts as the lowest mark, so the card climbs as more of them are played
    const overall = known.length ? Math.floor(mean(skills.map((s) => (s.value === null ? UNPLAYED : s.value)))) : null;
    const at = TIERS.findIndex(([, from]) => (overall || 0) >= from), better = TIERS[at - 1];
    const low = known.filter((s) => s.value < 80).sort((a, b) => a.value - b.value)[0] || null;
    return { year, skills, overall, tier: TIERS[at][0], next: better && overall !== null ? { tier: better[0], more: better[1] - overall } : null, low };
  }

  // Stars won in every year put together.
  const allStars = () => years.reduce((n, y) => n + league(y).points + cup(y).ties.reduce((m, t) => m + t.stars, 0), 0);

  // ----- opening the years -----
  const touched = (year) => WR.YEARS[year].packs.concat(WR.YEARS[year].tables).some((p) => ways(p).some((m) => saved(p.id)[WR.MODES[m].key].hist.length));
  // The player's own school year, from the Classmate home screen or from setup here: every year up to it is open from the
  // start, so nobody has to play younger children's maths first. Going up beyond it is still the league's reward.
  function ownYear() {
    const mine = WR.store.data.player.year;
    let home = 0;
    try { home = JSON.parse(localStorage.getItem("classmate.v1")).player.year; } catch (e) {}
    return years.includes(home) ? home : years.includes(mine) ? mine : 0;
  }
  function openOwn() {
    const d = WR.store.data, own = ownYear();
    d.open = d.open || {};
    if (!own || d.own === own) return;
    years.forEach((y) => { if (y <= own && !isOpen(y)) d.open[y] = Date.now(); });
    // start there, unless he is already part of the way through a season
    if (own > d.year ? !touched(d.year) : !d.own && !years.some(touched)) d.year = own;
    d.own = own; WR.store.save();
  }
  const isOpen = (year) => year === years[0] || !!(WR.store.data.open && WR.store.data.open[year]);
  const newest = () => years.filter(isOpen).pop();
  // Opens any year he has earned, and any he had already played before years were locked. Once open, a year stays open,
  // even if the numbers above change. Returns the years that have just opened.
  function settle() {
    const d = WR.store.data, just = [];
    openOwn();
    for (const y of years) if (!isOpen(y) && ((isOpen(y - 1) && league(y - 1).up) || touched(y))) { d.open[y] = Date.now(); just.push(y); }
    if (!isOpen(d.year)) d.year = newest();
    if (just.length) WR.store.save();
    return just;
  }

  WR.Goals = { years, goals, timed, starsFor, exercise, ways, fixtures, league, placeFor, nextFixture, cup, tie, card, allStars, isOpen, newest, ownYear, settle, STARS, TARGET: 80 };
})();
