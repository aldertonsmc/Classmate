/* Wing Run: small synthesised game sounds, plus real match recordings for the crowd, the ball and the whistle. */
(function () {
  const WR = (window.WR = window.WR || {});
  let ctx = null;
  const ac = () => {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) ctx = new C();
    }
    if (ctx && ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  function tone(freq, dur, type, vol, when, slideTo) {
    if (WR.store.data.mute) return;
    const c = ac();
    if (!c) return;
    const t = c.currentTime + (when || 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  // a breath of noise through a filter that slides down: the net, a rush of air
  let noise = null;
  function hiss(vol, dur, from, to) {
    if (WR.store.data.mute) return;
    const c = ac();
    if (!c) return;
    if (!noise) { noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    src.buffer = noise; f.type = "bandpass"; f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(c.destination); src.start(t); src.stop(t + dur + 0.05);
  }
  // ----- recordings -----
  const FILES = ["bed", "cheer", "goal", "groan", "kick", "touch1", "touch2", "touch3", "whistle", "fulltime"];
  const buf = {};
  let asked = false, master = null, bed = null, bedGain = null, lastCheer = -9;
  function load() {
    const c = ac();
    if (!c || asked) return;
    asked = true;
    master = c.createDynamicsCompressor();
    master.threshold.value = -14; master.ratio.value = 5;
    master.connect(c.destination);
    FILES.forEach((n) => fetch("audio/" + n + ".mp3").then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((a) => c.decodeAudioData(a)).then((b) => { buf[n] = b; if (n === "bed") startBed(); }).catch(() => {}));
  }
  function startBed() {
    bed = ctx.createBufferSource(); bed.buffer = buf.bed; bed.loop = true;
    bedGain = ctx.createGain(); bedGain.gain.value = 0;
    bed.connect(bedGain).connect(master); bed.start();
  }
  // play a recording: volume, seconds to fade in and out, how much of it, playback speed
  function play(name, vol, opt) {
    const c = ctx, b = buf[name];
    if (!c || !b || WR.store.data.mute) return;
    const o = opt || {}, src = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (o.when || 0), rate = o.rate || 1, len = Math.min(o.len || 99, b.duration / rate);
    src.buffer = b; src.playbackRate.value = rate;
    g.gain.setValueAtTime(o.fadeIn ? 0.0001 : vol, t);
    if (o.fadeIn) g.gain.linearRampToValueAtTime(vol, t + o.fadeIn);
    if (o.fadeOut) { g.gain.setValueAtTime(vol, t + Math.max(o.fadeIn || 0, len - o.fadeOut)); g.gain.linearRampToValueAtTime(0.0001, t + len); }
    src.connect(g).connect(master); src.start(t, 0); src.stop(t + len + 0.05);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && bedGain) bedGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); });
  WR.sfx = {
    unlock() { ac(); load(); },
    // the crowd's answer to what just happened
    crowd(what) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (what === "right" && t - lastCheer > 1.6) { lastCheer = t; play("cheer", 0.34, { len: 2.6, fadeIn: 0.08, fadeOut: 1.6, rate: 0.96 + Math.random() * 0.08 }); }
      else if (what === "wrong") play("groan", 0.75, { len: 2.4, fadeOut: 0.8 });
      else if (what === "goal") play("goal", 0.95, { fadeIn: 0.05, fadeOut: 2.5 });
    },
    // called every frame: how loud the match hum should be, 0 to 1
    hum(level) {
      if (!bedGain) return;
      const want = WR.store.data.mute || document.hidden ? 0 : level;
      bedGain.gain.setTargetAtTime(want, ctx.currentTime, 0.35);
    },
    // off the woodwork
    ping(hard) { const v = 0.45 + 0.55 * (hard === undefined ? 1 : hard); [1180, 1790, 2630].forEach((f, i) => tone(f, 0.5 - i * 0.12, "sine", (0.13 - i * 0.03) * v)); play("kick", 0.4 * v, { rate: 1.9 }); },
    // the ball in the net: a soft rush, louder for a harder shot
    net(hard) { hiss(0.1 + 0.16 * hard, 0.34, 1400, 500); play("touch1", 0.2 + 0.2 * hard, { rate: 0.6 }); },
    // the ball bouncing on the grass or thumping the boards
    thud(hard) { play("kick", 0.1 + 0.32 * hard, { rate: 0.55, len: 0.22, fadeOut: 0.12 }); },
    // the keeper's gloves
    punch() { play("kick", 0.6, { rate: 0.72, len: 0.3 }); },
    kick() { play("kick", 0.9); },
    touch() { play("touch" + (1 + Math.floor(Math.random() * 3)), 0.22, { rate: 0.94 + Math.random() * 0.14 }); },
    whistle() { play("whistle", 0.3); },
    fulltime() { play("fulltime", 0.3); },
    move() { tone(420, 0.06, "triangle", 0.06); },
    dash() { tone(300, 0.18, "sawtooth", 0.05, 0, 900); },
    correct() { tone(660, 0.1, "triangle", 0.16); tone(990, 0.16, "triangle", 0.16, 0.08); },
    wrong() { tone(220, 0.25, "sawtooth", 0.12, 0, 110); },
    level() { [523, 659, 784].forEach((f, i) => tone(f, 0.1, "square", 0.07, i * 0.07)); },
    goal() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.14, "triangle", 0.15, i * 0.1)); },
    added() { [784, 1047, 1319].forEach((f, i) => tone(f, 0.16, "square", 0.05, i * 0.09)); },
    tick() { tone(500, 0.08, "square", 0.08); },
    go() { if (buf.whistle) play("whistle", 0.35); else tone(900, 0.3, "square", 0.1); },
    record() { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.2, "triangle", 0.16, i * 0.13)); },
    over() { [392, 330, 262].forEach((f, i) => tone(f, 0.25, "triangle", 0.14, i * 0.2)); },
  };
})();
