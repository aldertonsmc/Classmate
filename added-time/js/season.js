/* Added Time: the menus. Front screen, home, fixtures, table, player card, celebrations, the sheet before a match,
   full time and promotion. What the numbers mean is all in js/goals.js; this file only draws them. */
(function () {
  const WR = window.WR, G = WR.Goals, store = WR.store;
  const $ = (id) => document.getElementById(id);
  const show = (e, on) => e.classList.toggle("hidden", !on);

  // ----- small helpers, shared with js/app.js -----
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k !== undefined && k !== null)); return e; };
  const btn = (cls, act, ...kids) => { const b = el("button", cls, ...kids); b.type = "button"; b.addEventListener("click", () => { WR.sfx.unlock(); WR.sfx.move(); act(); }); return b; };
  const fmtNum = (n) => n.toLocaleString("en-GB");
  const fmtTime = (t) => {
    if (t === null || t === undefined) return "–";
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  };
  const fmt = (mode, v) => (v === null ? "–" : G.timed(mode) ? fmtTime(v) : fmtNum(v));
  const nth = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
  const plural = (n, one) => n + " " + one + (n === 1 ? "" : "s");
  function stars(n, cls) {
    const e = el("span", "stars3" + (cls ? " " + cls : ""));
    e.setAttribute("role", "img"); e.setAttribute("aria-label", n + " of 3 stars");
    for (let i = 0; i < 3; i++) e.append(el("i", i < n ? "on" : "", "★"));
    return e;
  }
  const logo = () => el("div", "logo", el("span", "ring", el("b", "", "90+")), el("span", "w", el("span", "", "Added"), el("span", "", "Time")));

  // ----- the four ways to play -----
  const MODES = [
    { id: "run", name: "Wing Run", art: "touch", plays: ["endless", "sprint"], how: "Run the wing and steer through the right gate." },
    { id: "shoot", name: "Shooting", art: "save", plays: ["shoot"], how: "Ten kicks. The quicker the answer, the better the shot." },
    { id: "defend", name: "Beat the Defender", art: "low", plays: ["defend"], how: "Column subtraction, one defender at a time." },
    { id: "pass", name: "Through Ball", art: "above", plays: ["pass"], how: "Find the number and play the pass." },
  ];
  const modeOf = (play) => MODES.find((m) => m.plays.includes(play));
  const ART = { touch: "wing_touch", save: "shoot_save", low: "defend_low", above: "pass_above" }; // each mode's picture, by file
  const HOW = {
    endless: "Steer through the gate with the right answer. Tap the answer to sprint straight to it. Three wrong and the whistle goes.",
    sprint: "Get them all right as fast as you can. A wrong gate adds three seconds.",
    shoot: "Tap the right answer. The quicker you are, the harder the shot and the more it scores. A green dot is a top corner finish.",
    defend: "Work the sum one column at a time. Every right step beats a defender, then you shoot.",
    pass: "Pull back anywhere and let go to pass to the number on the line. There is no clock, so take your time.",
  };
  const wayName = (pack, mode) => (mode === "sprint" ? "Race to " + pack.race : mode === "defend" ? pack.sums + " sums" : mode === "pass" ? "Number line" : WR.MODES[mode].name);
  const club = () => (store.data.player.name || "Your team").trim() + " FC";

  let api = null, tab = "home", modeId = "run", warned = "";
  const year = () => store.data.year;

  // ----- pieces used on several screens -----
  const screenArt = (name) => { $("menuBg").className = "bg a-" + name; };
  function fixture(x, next) {
    const isNext = next && next.pack === x.pack && next.mode === x.mode;
    const b = btn("fx" + (!x.played ? " new" : x.stars < 2 ? " low" : "") + (isNext ? " next" : ""), () => sheet(x.pack, x.mode),
      el("i"), el("span", "t", x.pack.name, x.mode === "shoot" ? null : el("small", "", wayName(x.pack, x.mode))), stars(x.stars), el("span", "p", "Play"));
    b.style.setProperty("--c", x.pack.colour);
    b.setAttribute("aria-label", `${x.pack.name}, ${wayName(x.pack, x.mode)}, ${x.played ? x.stars + " of 3 stars" : "not played"}`);
    return b;
  }
  function cupRow(cup, big) {
    const box = el("div", "cup" + (big ? " big" : ""), el("div", "k", el("span", "", cup.won === 12 ? "Cup winners!" : "Tables won"), el("span", "", cup.won + " of 12")));
    const row = el("div", "ties"), learn = WR.year().learn;
    for (const t of cup.ties) {
      const b = btn((t.won ? "won" : t.played ? "half" : "") + (learn.includes(t.table) ? " learn" : ""), () => sheet(t.pack), String(t.table));
      if (big) b.append(stars(t.stars));
      b.setAttribute("aria-label", `${t.table} times table, ${t.won ? "won" : t.stars + " of 3 stars"}`);
      row.append(b);
    }
    box.append(row);
    if (big) box.append(el("p", "note", WR.year().tableNote));
    return box;
  }
  function yearsRow() {
    const row = el("div", "years"); row.setAttribute("role", "group"); row.setAttribute("aria-label", "School year");
    for (const y of G.years) {
      const open = G.isOpen(y), b = btn((y === year() ? "on" : "") + (open ? "" : " locked"), () => {
        if (!open) { warned = `Finish in the top three of the Year ${y - 1} league to open Year ${y}`; render(true); return; }
        warned = ""; store.data.year = y; store.save(); render();
      }, "Year " + y);
      b.setAttribute("aria-pressed", String(y === year()));
      if (!open) { b.setAttribute("aria-label", `Year ${y}, locked`); b.append(el("span", "lock")); }
      row.append(b);
    }
    const box = el("div", "", row);
    if (warned) box.append(el("p", "note warn", warned));
    return box;
  }
  const heading = (a, b, left, right) => [el("h2", "h", a ? el("small", "", a) : "", b), el("div", "sub", el("span", "", left), el("span", "", right || ""))];
  const cta = (text, act, cls) => btn("cta" + (cls ? " " + cls : ""), act, text);

  // ----- the screens behind the four tabs -----
  const SCREENS = {
    home() {
      screenArt("wide");
      const L = G.league(year()), x = G.nextFixture(year()), m = modeOf(x.mode);
      const line = btn("where", () => go("table"), el("span", "", `Year ${year()} league`), el("b", "", L.played ? nth(L.place) + " place" : "New season"));
      const hero = btn("hero a-" + (m.id === "run" ? "side" : m.id === "shoot" ? "behind" : m.art), () => sheet(x.pack, x.mode),
        el("span", "k", x.played ? "Win more stars" : "Next match"), el("span", "t", x.pack.name), x.pack.name === m.name ? null : el("span", "d", m.name), el("span", "play", "Play"));
      const tiles = el("div", "modes");
      // a game with only one exercise this year goes straight to its match sheet
      for (const k of MODES) tiles.append(btn("mode a-" + k.art, () => { const only = G.fixtures(year()).filter((f) => k.plays.includes(f.mode)); only.length === 1 ? sheet(only[0].pack, only[0].mode) : go("mode", k.id); }, el("span", "t", k.name)));
      tiles.append(btn("mode a-cup", () => go("cup"), el("span", "t", "Times Table Cup")));
      return [[logo(), line, hero], [tiles]];
    },
    // one game, and every exercise you can play in it
    mode() {
      const m = MODES.find((k) => k.id === modeId), next = G.nextFixture(year());
      screenArt(m.art);
      const list = G.fixtures(year()).filter((f) => m.plays.includes(f.mode)), box = el("div", "fxs");
      list.forEach((x) => box.append(fixture(x, next)));
      return [[btn("back", () => go("home"), "Home"), el("h2", "h tall", m.name), el("p", "lede", m.how)], [box]];
    },
    // the twelve times tables live here and nowhere else
    cup() {
      screenArt("cup");
      const cup = G.cup(year());
      return [[btn("back", () => go("home"), "Home"), el("h2", "h tall", "Times Table Cup"), el("p", "lede", cup.won === 12 ? "You have won the cup. Play any table again to beat your best." : "Pick a times table. Two stars wins it, and all twelve win the cup.")], [cupRow(cup, true)]];
    },
    table() {
      screenArt("empty");
      const L = G.league(year()), t = el("div", "table"), up = year() < G.years[G.years.length - 1];
      L.rows.forEach((r, i) => {
        if (i === 3) t.append(el("div", "cut", up ? `Top 3 go up to Year ${year() + 1}` : "Top 3 win a medal"));
        t.append(el("div", "row" + (r.me ? " me" : i < 3 ? " up" : ""), el("i", "", String(r.place)), el("span", "", r.me ? club() : r.club), el("span", "p", String(r.played)), el("span", "pts", String(r.points))));
      });
      const need = L.above ? L.above.points - L.points : 0;
      const chase = L.above ? el("div", "chase", el("span", "", (need ? "Catch " : "Go past ") + L.above.club), el("b", "", plural(Math.max(need, 1), "point"))) : el("div", "chase", el("span", "", "Top of the league"), el("b", "", "Champions"));
      return [[...heading("Year " + year(), "League", "Club", "Played · Points"), t], [chase, cta("Play next match", () => { const x = G.nextFixture(year()); sheet(x.pack, x.mode); }), yearsRow()]];
    },
    player() {
      screenArt("behind");
      const c = G.card(year()), list = el("div", "skills");
      for (const s of c.skills) {
        const low = c.low === s, b = btn("skill" + (s.value === null ? " none" : low ? " low" : ""), () => {
          const x = s.list.filter((f) => !f.table).sort((a, b2) => a.stars - b2.stars)[0]; // the topic's weakest game
          if (x) sheet(x.pack, x.mode); else sheet([...s.list].sort((a, b2) => a.points - b2.points)[0].pack);
        }, el("span", "v", s.value === null ? "–" : String(s.value)), el("span", "l", el("span", "", s.name + (low ? " · train this" : "")), el("em", "", s.maths + (s.value === null ? " · not played" : ""))),
          el("span", "b", el("s"), el("u")));
        b.querySelector("s").style.width = (s.value === null ? 0 : s.value) + "%"; b.querySelector("u").style.left = "80%";
        list.append(b);
      }
      return [[playerCard(c), el("div", "duo", btn("cta ghost", api.setup, "Change player"), btn("cta ghost", () => go("moves"), "Celebrations")), btn("cta ghost share wide", () => WR.Share.season(), "Share my season")], [list, el("div", "key", el("u"), `Year ${year()} target`), trophies()]];
    },
    moves() {
      screenArt("win");
      const have = G.allStars(), pick = store.data.party || "auto", box = el("div", "parties");
      const tile = (p, open) => {
        const b = btn("party" + (pick === p.id ? " on" : "") + (open ? "" : " locked"), () => { if (open) { store.data.party = p.id; store.save(); render(true); if (p.id !== "auto") WR.stage(p.id, true); } },
          el("span", "t", p.name), el("span", "d", open ? (pick === p.id ? "Your pick" : p.id === "auto" ? "A different one each time" : "Tap to watch") : `★ ${p.stars} to unlock`));
        b.disabled = !open; return b;
      };
      box.append(tile({ id: "auto", name: "Mix it up" }, true));
      WR.PARTIES.forEach((p) => box.append(tile(p, have >= p.stars)));
      const next = WR.PARTIES.find((p) => p.stars > have);
      return [[btn("back", () => go("player"), "Player"), el("h2", "h tall", "Celebrations"), el("p", "lede", next ? `${plural(next.stars - have, "more star")} to unlock the ${next.name}.` : "You have unlocked every one."), el("div", "window")], [box]];
    },
  };

  function trophies() {
    const won = store.data.trophies || {}, row = el("div", "cabinet"), list = Object.keys(won).sort();
    if (!list.length) return el("p", "note", "Win the league or the Times Table Cup and the trophy goes here.");
    list.forEach((k) => { const [what, y] = k.split("-"); row.append(el("div", "trophy " + what, el("i"), el("b", "", what === "league" ? "League" : what === "cup" ? "Cup" : "Promoted"), el("span", "", "Year " + y))); });
    return row;
  }

  function playerCard(c) {
    const p = store.data.player, tier = c.tier, img = el("img", "ph"), st = el("div", "st");
    img.src = WR.Art.url("card_" + tier); img.alt = ""; img.addEventListener("error", () => img.remove());
    for (const s of c.skills) st.append(el("div", "", el("b", "", s.value === null ? "–" : String(s.value)), s.name));
    return el("div", "pc " + tier, el("div", "sh edge"), el("div", "sh face"), el("div", "sh line"), el("div", "sh line2"),
      el("div", "in", el("div", "topr", el("div", "rt", el("span", "ovr", c.overall === null ? "–" : String(c.overall)), el("span", "yr", "Year " + c.year), el("hr"), el("span", "no", String(p.number))), img),
        el("div", "nm", p.name || "Player"), el("div", "rule"), st, el("div", "tr", c.next ? `${tier} · ${c.next.more} to ${c.next.tier}` : c.overall === null ? "Play to earn a rating" : tier)));
  }

  // A note for the Classmate home screen: the star total as shown on this menu. A separate key; the save is untouched.
  function note() { try { localStorage.setItem("classmate.note.added-time", JSON.stringify({ stars: G.allStars(), max: 303, at: Date.now() })); } catch (e) {} }

  function render(keep) {
    const d = store.data, was = $("menuBody").scrollTop;
    G.settle();
    const no = $("btnName"); no.textContent = "";
    no.append(el("span", "n", String(d.player.number)), el("span", "", d.player.name || "Set up player"));
    $("stars").textContent = "★ " + G.allStars(); $("stars").setAttribute("aria-label", G.allStars() + " stars in all");
    note();
    $("btnMute").classList.toggle("off", !!d.mute); $("btnMute").setAttribute("aria-label", d.mute ? "Turn sound on" : "Turn sound off");
    const body = $("menuBody"); body.textContent = ""; body.className = "body t-" + tab;
    const cols = SCREENS[tab]().map((list) => el("div", "col", ...list));
    body.append(el("div", "cols", ...cols));
    body.scrollTop = keep ? was : 0;
    const on = tab === "mode" || tab === "cup" ? "home" : tab === "moves" ? "player" : tab;
    document.querySelectorAll("#nav button").forEach((b) => { b.classList.toggle("on", b.dataset.tab === on); b.setAttribute("aria-current", b.dataset.tab === on ? "page" : "false"); });
  }
  const FRONT = ["title", "home", "sheet", "result", "promo"];
  function only(id) {
    FRONT.forEach((k) => show($(k), k === id));
    if (WR.stage && !document.querySelector(".scr.staged:not(.hidden)")) WR.stage(null); // he goes back to the match
  }
  function go(name, mode) {
    if (mode) modeId = mode;
    warned = ""; tab = name;
    $("home").classList.toggle("staged", name === "moves");
    only("home"); render();
    if (name === "moves") WR.stage(store.data.party && store.data.party !== "auto" ? store.data.party : "win", true);
  }

  // ----- the front screen -----
  function title() {
    G.settle();
    const p = store.data.player, L = G.league(year());
    const w = $("titleWho"); w.textContent = "";
    if (p.ready) w.append(el("span", "", `${p.name} · Year ${year()}`), el("small", "", L.played ? nth(L.place) + " in the league" : "New season"));
    only("title");
  }

  // ----- the sheet before a match -----
  let picked = null;
  function sheet(pack, mode) {
    const isTable = !!pack.table, ways = G.ways(pack);
    mode = mode || (picked && picked.table && isTable && picked.mode) || (isTable ? "endless" : ways[0]);
    if (isTable) store.data.table = pack.table;
    picked = { table: isTable, mode };
    const x = G.exercise(pack, mode), goals = G.goals(pack, mode), m = modeOf(mode);
    const s = $("sheet"); s.textContent = "";
    const targets = el("div", "targets");
    goals.forEach((g, i) => targets.append(el("div", x.stars > i ? "got" : "", stars(i + 1), el("b", "", fmt(mode, g)))));
    const box = el("div", "card");
    const pic = el("div", "pic a-" + (m.id === "run" && mode === "sprint" ? "side" : m.art), btn("x", () => { only("home"); render(true); }, "×"), el("span", "k", `Year ${pack.year} ${isTable ? "Times Table Cup" : "league"}`), el("h2", "", pack.name), el("span", "d", pack.topic === pack.name ? wayName(pack, mode) : wayName(pack, mode) + " · " + pack.topic));
    pic.querySelector(".x").setAttribute("aria-label", "Close");
    box.append(pic);
    const main = el("div", "in");
    if (isTable && ways.length > 1) {
      const seg = el("div", "seg");
      ways.forEach((w) => { const b = btn(w === mode ? "sel" : "", () => sheet(pack, w), wayName(pack, w), stars(G.exercise(pack, w).stars)); b.setAttribute("aria-pressed", String(w === mode)); seg.append(b); });
      main.append(seg);
    }
    main.append(el("p", "howto", HOW[mode]), el("div", "k2", el("span", "", G.timed(mode) ? "Finish in" : "Score"), el("span", "", x.played ? "Your best " + fmt(mode, x.best) : "Not played yet")), targets,
      cta("Kick off", () => { store.save(); WR.play(pack.id, mode); }));
    box.append(main); s.append(box);
    show(s, true);
  }

  // ----- full time -----
  // Everything the run might change, noted before it is saved.
  function before(pack, mode) {
    const c = G.card(pack.year), skill = c.skills.findIndex((s) => s.list.some((f) => f.pack === pack)), L = G.league(pack.year);
    return { place: L.place, points: L.points, stars: G.exercise(pack, mode).stars, skill, value: c.skills[skill].value, tie: pack.table ? G.tie(pack).won : false, cup: G.cup(pack.year).won, all: G.allStars() };
  }
  function trophy(what, y) { const t = (store.data.trophies = store.data.trophies || {}), k = what + "-" + y; if (t[k]) return false; t[k] = Date.now(); store.save(); return true; }

  function result(r, rec, was, opened) {
    const pack = WR.packById(r.packId), mode = r.mode, timed = G.timed(mode), value = timed ? (r.finished ? r.time : null) : r.score;
    const got = G.starsFor(pack, mode, value), goals = G.goals(pack, mode), L = G.league(pack.year), c = G.card(pack.year), skill = c.skills[was.skill];
    $("resTitle").textContent = pack.name;
    $("resSub").textContent = wayName(pack, mode);
    show($("resRecord"), rec.isRecord);
    const row = $("resStars"); row.textContent = ""; row.append(stars(got, "big"));
    $("resMain").textContent = timed ? fmtTime(r.time) : fmtNum(r.score);
    $("resNext").textContent = got === 3 ? "All three stars" : `${plural(got + 1, "star")}: ${fmt(mode, goals[got])}${timed ? " or faster" : ""}`;
    const gain = $("resGain"); gain.textContent = "";
    const line = (name, val, plain) => gain.append(el("div", "g" + (plain ? " plain" : ""), el("span", "", name), el("b", "", val)));
    const arrow = (a, b) => el("span", "", a, el("i", "to"), b);
    if (pack.table) {
      const t = G.tie(pack), cup = G.cup(pack.year);
      line("Times Table Cup", t.won && !was.tie ? "Tie won" : t.won ? "Already won" : "2 stars wins", !(t.won && !was.tie));
      if (cup.won !== was.cup) line("Ties won", arrow(String(was.cup), String(cup.won)));
    } else {
      line("League points", L.points > was.points ? "+" + (L.points - was.points) : String(L.points), L.points === was.points);
      line("League place", L.place !== was.place ? arrow(nth(was.place), nth(L.place)) : nth(L.place), L.place === was.place);
    }
    if (skill.value !== null) line(skill.name, was.value !== null && was.value !== skill.value ? arrow(String(was.value), String(skill.value)) : String(skill.value), was.value === skill.value);
    note();
    const party = WR.PARTIES.filter((p) => p.stars > was.all && p.stars <= G.allStars());
    if (party.length) line("New celebration", party[party.length - 1].name);
    const stats = $("resStats"); stats.textContent = "";
    const stat = (v, label) => stats.append(el("div", "", el("b", "", String(v)), el("small", "", label)));
    if (r.first) stat(r.first[0], r.first[1]); else stat(r.correct, "correct");
    stat(r.accuracy + "%", "accuracy"); stat(r.bestStreak, "best streak"); stat(rec.prev === null || rec.prev === 0 ? "–" : timed ? fmtTime(rec.prev) : fmtNum(rec.prev), rec.isRecord ? "old best" : "your best");
    // the picture he can send to a friend
    const shown = [[r.accuracy + "%", "accuracy"], r.first ? r.first : [r.bestStreak, "best streak"]];
    const mn = modeOf(mode).name, wn = wayName(pack, mode), way = mn === pack.name ? wn : mn.toLowerCase() === wn.toLowerCase() ? mn : mn + " · " + wn;
    $("btnShare").onclick = () => { WR.sfx.unlock(); WR.sfx.move(); WR.Share.match({ title: pack.name, sub: way, year: pack.year, art: ART[modeOf(mode).art], stars: got, score: $("resMain").textContent, record: rec.isRecord, stats: shown }); };
    show($("btnShare"), timed ? r.finished : r.score > 0);
    const missed = $("resMissed"); missed.textContent = ""; show(missed, r.missed.length > 0);
    if (r.missed.length) {
      const ul = el("ul"); r.missed.slice(0, 6).forEach((m) => { const li = el("li"); WR.rich(li, m.explain); const how = WR.method(m); if (how) li.append(el("small", "", how)); ul.append(li); });
      missed.append(el("b", "", "Ones to practise"), ul);
    }
    // what comes next: a big moment if there is one, otherwise the table
    const moments = [];
    if (opened.length) { trophy("up", pack.year); moments.push({ kind: "up", year: pack.year, L, opens: opened[opened.length - 1] }); }
    if (!pack.table && L.place === 1 && trophy("league", pack.year)) moments.push({ kind: "league", year: pack.year, L });
    if (pack.table && G.cup(pack.year).won === 12 && trophy("cup", pack.year)) moments.push({ kind: "cup", year: pack.year, L });
    const main = $("btnNext"), next = () => { const k = moments.shift(); if (k) promo(k, next); else go(pack.table ? "cup" : "table"); };
    main.textContent = moments.length ? (moments[0].kind === "up" ? "You are going up!" : "Collect your trophy") : pack.table ? "See the cup" : "See the table";
    main.classList.toggle("pulse", moments.length > 0);
    main.onclick = () => { WR.sfx.unlock(); next(); };
    only("result"); $("result").scrollTop = 0;
    return got;
  }

  // ----- promotion, and the two trophies -----
  function promo(k, next) {
    const T = { up: [club() + " are", "Promoted", `Year ${k.opens} unlocked`, k.L.place === 1 ? `Top of the Year ${k.year} league with ${k.L.points} points.` : `${nth(k.L.place)} in the Year ${k.year} league with ${k.L.points} points. ${k.L.rows[0].club} are ${plural(k.L.rows[0].points - k.L.points, "point")} ahead if you want the title.`],
      league: [club() + " are", "Champions", `Year ${k.year} league winners`, `Top of the table with ${k.L.points} points. The trophy is in your cabinet.`],
      cup: [club() + " win the", "Cup final", `Year ${k.year} Times Table Cup`, "All twelve ties won. The cup is in your cabinet."] }[k.kind];
    const s = $("promo"); s.textContent = "";
    const box = el("div", "in", el("div", "k", T[0]), el("div", "t", T[1]), el("div", "u", T[2]), el("p", "", T[3]));
    if (k.kind === "up") box.append(cta("Start Year " + k.opens, () => { store.data.year = k.opens; store.save(); go("home"); }), cta(`Finish the Year ${k.year} season`, next, "ghost"));
    else box.append(cta("Carry on", next));
    s.classList.add("staged");
    s.append(el("div", "bg"), el("div", "window"), box, el("div", "confetti"));
    only("promo"); WR.sfx.record();
    WR.stage(WR.partyFor(3, true), true);
  }

  function init(a) {
    api = a;
    document.querySelectorAll("#nav button").forEach((b) => b.addEventListener("click", () => { WR.sfx.unlock(); WR.sfx.move(); go(b.dataset.tab); }));
    $("btnName").addEventListener("click", () => { if (store.data.player.ready) go("player"); else api.setup(); });
    $("btnMute").addEventListener("click", () => { store.data.mute = !store.data.mute; store.save(); render(true); });
    $("btnKick").addEventListener("click", () => { WR.sfx.unlock(); WR.sfx.go(); if (store.data.player.ready) go("home"); else api.setup(); });
    $("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) { only("home"); render(true); } });
    document.querySelectorAll(".logohere").forEach((e) => e.append(logo()));
    WR.Share.init();
  }

  WR.Season = { init, title, go, sheet, before, result, only, render, menuUp: () => FRONT.some((k) => !$(k).classList.contains("hidden")), el, stars, fmt, fmtNum, fmtTime };
})();
