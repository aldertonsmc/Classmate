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
})();
