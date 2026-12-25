/* Wing Run: the questions, kept apart from the game modes.
   A mode only ever asks a Quiz for the next question and tells it how the answer went, so any topic
   (from any school year, see js/years.js) works in every mode without changing the modes. */
(function () {
  const WR = (window.WR = window.WR || {});

  // The ways to play. record: "score" is high-score, "time" is fastest time. key: where the record is kept for each topic.
  WR.MODES = {
    endless: { name: "Endless run", key: "endless", record: "score" },
    sprint: { name: "Race", key: "sprint", record: "time" },
    shoot: { name: "Shooting", key: "shoot", record: "score" },
    defend: { name: "Beat the Defender", key: "defend", record: "score" },
    pass: { name: "Through Ball", key: "pass", record: "score" },
  };

  class Quiz {
    // span: how many right answers take the questions from the easiest step to the hardest
    constructor(pack, span) {
      this.pack = pack;
      this.span = span;
      this.level = 1;
      this.ease = 0; // after a wrong answer the next question is a notch easier
      this.sinceRetry = 0;
      this.lastText = "";
      this.missedRun = [];
    }
    get saved() { return WR.store.pack(this.pack.id); }

    // Each question is around the current level, sometimes a notch easier or harder, so it is not a straight line.
    askLevel() {
      const wobble = [-1, 0, 0, 0, 1][Math.floor(Math.random() * 5)];
      return Math.max(1, Math.min(10, this.level + wobble - this.ease));
    }

    // The next question. Every few goes it brings back one he got wrong before.
    next() {
      const missed = this.saved.missed;
      let q = null;
      this.sinceRetry++;
      if (missed.length && this.sinceRetry >= 3 && Math.random() < 0.4) {
        const m = missed[Math.floor(Math.random() * missed.length)];
        if (m.text !== this.lastText) {
          q = Object.assign({}, m, { options: WR.shuffle(m.options.slice()) });
          this.sinceRetry = 0;
        }
      }
      for (let i = 0; !q && i < 8; i++) {
        const c = this.pack.gen(this.askLevel());
        if (c.text !== this.lastText || i === 7) q = c;
      }
      this.lastText = q.text;
      return q;
    }

    // Right answer. done: how many he has now got right. Returns true when that moves him up a level.
    right(q, done) {
      const saved = this.saved, was = this.level;
      saved.missed = saved.missed.filter((m) => m.text !== q.text);
      this.ease = 0;
      this.level = Math.max(1, Math.min(10, 1 + Math.floor((done * 9) / this.span + 0.001)));
      return this.level > was;
    }

    // Wrong answer: remember it, so it comes back later and shows on the results page.
    wrong(q) {
      const saved = this.saved;
      const entry = Object.assign({}, q, { options: q.options.slice() });
      this.ease = 1;
      if (!saved.missed.some((m) => m.text === q.text)) {
        saved.missed.push(entry);
        if (saved.missed.length > 12) saved.missed.shift();
      }
      if (!this.missedRun.some((m) => m.text === q.text)) this.missedRun.push(entry);
    }

    // How quick was that? 1 is instant, falling to 0. Topics that take longer to read allow more time.
    // drop: 1 falls evenly; 2 falls away fast at first, so only the very quickest answers stay near the top.
    quickness(seconds, drop = 1) {
      const [instant, slow] = this.pack.think;
      return Math.pow(Math.max(0, Math.min(1, 1 - (seconds - instant) / (slow - instant))), drop);
    }
  }
  WR.Quiz = Quiz;

  /* How to work it out: one short line shown under the answer after a miss, or "" when the explanation already says how.
     It is read from the question itself, so a question saved from an earlier day gets one too. */
  const val = (s) => Number(String(s).replace(/,/g, "").replace("−", "-"));
  const big = (n) => (n >= 1000 ? n.toLocaleString("en-GB") : String(Number(n.toFixed(3))));
  const PLACES = { "10": ["ones", 1], "100": ["tens", 10], "1,000": ["hundreds", 100], "10,000": ["thousands", 1000], "100,000": ["ten thousands", 10000], "1,000,000": ["hundred thousands", 100000],
    "whole number": ["tenths", 0.1], "1 decimal place": ["hundredths", 0.01], "2 decimal places": ["thousandths", 0.001] };
  const WORTH = { 1: "ones", 10: "tens", 100: "hundreds", 1000: "thousands", 10000: "ten thousands" };
  // the jumps up from a to a round total: 3,690 goes 10, 300, 6,000 to reach 10,000
  function jumps(a, total) {
    const k = 1000; let n = Math.round(a * k); const end = Math.round(total * k), out = [];
    for (let p = 1; n < end && p <= end; p *= 10) { const to = Math.min(end, Math.ceil(n / (p * 10)) * p * 10); if (to > n) { out.push((to - n) / k); n = to; } }
    return out;
  }
  function times(t, n) {
    const p = t * n;
    if (n === 1) return `One ${t} is ${t}`;
    if (n === 2) return `Double ${t} is ${p}`;
    if (n === 3) return `Double ${t} is ${2 * t}, and one more ${t} is ${p}`;
    if (n === 4) return `Double ${t} is ${2 * t}, and double again is ${p}`;
    if (n === 5) return `10 × ${t} = ${10 * t}, and half of that is ${p}`;
    if (n === 6) return `5 × ${t} = ${5 * t}, and one more ${t} is ${p}`;
    if (n === 7) return `5 × ${t} = ${5 * t} and 2 × ${t} = ${2 * t}. Add them`;
    if (n === 8) return `4 × ${t} = ${4 * t}, and double that is ${p}`;
    if (n === 9) return `10 × ${t} = ${10 * t}, take away one ${t}`;
    if (n === 10) return `${t} tens are ${p}`;
    return `10 × ${t} = ${10 * t} and ${n - 10} × ${t} = ${(n - 10) * t}. Add them`;
  }
  WR.method = function (q) {
    if (q.how) return q.how; // number lines carry their own
    const t = q.text || ""; let m;
    if ((m = /^Round ([\d.,]+) to (?:the nearest )?(.+)$/.exec(t)) && PLACES[m[2]]) {
      const [name, unit] = PLACES[m[2]], n = val(m[1]), d = Math.floor(Math.round((n / unit) * 1000) / 1000) % 10;
      return `Look at the ${name}: ${d} ${d === 5 ? "rounds up" : d > 5 ? "is 5 or more, so round up" : "is under 5, so round down"}`;
    }
    if ((m = /^Which number rounds to ([\d,]+)\? \(nearest ([\d,]+)\)$/.exec(t))) { const n = val(m[1]), u = val(m[2]); return `${big(n - u / 2)} up to ${big(n + u / 2 - 1)} all round to ${m[1]}`; }
    if ((m = /^([\d.,]+) \+ \? = ([\d.,]+)$/.exec(t)) || (m = /^([\d.,]+) − ([\d.,]+) = \?$/.exec(t))) {
      const plus = t.includes("+"), a = val(plus ? m[1] : m[2]), total = val(plus ? m[2] : m[1]);
      if (!(total > a) || !/^10*$/.test(String(total)) && total !== 20) return "";
      const j = jumps(a, total);
      return j.length > 1 ? `Count up from ${big(a)}: add ${j.map(big).join(", then ")}` : `${big(a)} needs ${big(total - a)} more to make ${big(total)}`;
    }
    if (!t.includes("%") && (m = /^(\d+) × (\d+) = (\d+)$/.exec(q.explain || "")) && +m[1] <= 12 && +m[2] <= 12) return /×.*= \?$/.test(t) ? times(+m[1], +m[2]) : `Count in ${m[1]}s until you reach ${m[3]}`;
    if ((m = /^(\d+) ÷ (\d+) = (\d+)$/.exec(q.explain || "")) && +m[2] <= 12) return /^\?/.test(t) ? `Turn it round: ${m[2]} × ${m[3]} = ${m[1]}` : / of /.test(t) ? `Share ${m[1]} into ${m[2]} equal parts` : `How many ${m[2]}s make ${m[1]}? ${m[2]} × ${m[3]} = ${m[1]}`;
    if ((m = /^([\d,.]+) ([×÷]) (10+) = \?$/.exec(t)) && !String(q.answer).includes("/")) { const z = m[3].length - 1; return `Every digit moves ${z} ${z === 1 ? "place" : "places"} to the ${m[2] === "×" ? "left" : "right"}`; }
    if ((m = /^([\d,]+) (more|less) than ([\d,]+)$/.exec(t)) && WORTH[val(m[1])]) return `${m[2] === "more" ? "Add 1 to" : "Take 1 from"} the ${WORTH[val(m[1])]}`;
    if ((m = /^What is the (\d) worth in/.exec(t))) { const w = val(q.answer) / +m[1]; return WORTH[w] ? `The ${m[1]} is in the ${WORTH[w]} place` : ""; }
    if ((m = /^([IVXLC]+) = \? \(Roman/.exec(t))) {
      const one = { I: 1, V: 5, X: 10, L: 50, C: 100 }, parts = m[1].match(/IV|IX|XL|XC|X+|I+|V|L|C+/g), worth = (p) => (p.length === 2 && one[p[0]] < one[p[1]] ? one[p[1]] - one[p[0]] : p.length * one[p[0]]);
      return parts.length > 1 ? parts.map((p) => `${p} is ${worth(p)}`).join(", ") : "";
    }
    return "";
  };
})();
