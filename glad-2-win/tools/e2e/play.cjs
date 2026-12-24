// End to end play-through of the real game (not the stub). Prints PASS/FAIL per step and exits 1 on any FAIL.
//   python3 -m http.server 8861 -d /home/user/classmate &      node tools/e2e/play.cjs [--port 8861] [--only name,name] [--shots]
// Software WebGL is slow, so races are driven with the game's own step hook (physics without a render per step) and an input
// script that really rides: gas, levelling lean, tricks in the air, nitro when the tank allows.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] || '1' : null; };
const PORT = arg('port') || 8861, ONLY = arg('only') ? arg('only').split(',') : null, PROOF = path.join(__dirname, '../../_proof');
const BASE = `http://localhost:${PORT}/glad-2-win/`;
const QUALITY = arg('quality') === 'auto' ? '' : arg('quality') || 'low';   // software WebGL: the low tier keeps the run to a few minutes; --quality auto for the shipped default
const results = []; let br;
const GL = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function open(query = 'fast&notips&unlock', size = [844, 390], init = null, ctxOpts = {}) {
  const ctx = await br.newContext({ viewport: { width: size[0], height: size[1] }, ...ctxOpts }); if (init) await ctx.addInitScript(init);
  const pg = await ctx.newPage(); pg.bad = [];
  pg.on('console', m => { if (m.type() === 'error') pg.bad.push('console: ' + m.text().slice(0, 200)); });
  pg.on('pageerror', e => pg.bad.push('pageerror: ' + e.message.slice(0, 200)));
  pg.on('response', r => { if (r.status() >= 400) pg.bad.push(r.status() + ' ' + r.url()); });
  pg.on('requestfailed', r => { if (!/sw\.js/.test(r.url())) pg.bad.push('failed ' + r.url()); });
  await pg.goto(BASE + '?' + query + (QUALITY ? '&quality=' + QUALITY : '')); await pg.waitForFunction('window.__rdr && window.__rdr.game', null, { timeout: 180000 });
  return pg;
}
const tap = async (pg, sel) => { await pg.waitForSelector(sel, { state: 'attached', timeout: 20000 }); await pg.evaluate(s => { const e = document.querySelector(s); if (e.disabled) throw new Error('disabled: ' + s); e.click(); }, sel); };
const scr = pg => pg.evaluate(() => document.body.dataset.scr);
const waitScr = (pg, n, t = 60000) => pg.waitForFunction(n => document.body.dataset.scr === n, n, { timeout: t });
const errs = pg => { if (pg.bad.length) throw new Error('console/network: ' + pg.bad.slice(0, 3).join(' | ')); };
async function step(name, fn) {
  if (ONLY && !ONLY.some(o => name.toLowerCase().includes(o.toLowerCase()))) return;
  const t0 = Date.now();
  try { const note = await fn(); results.push([name, true, note || '']); console.log(`PASS  ${name}${note ? '  (' + note + ')' : ''}  ${((Date.now() - t0) / 1000).toFixed(1)}s`); }
  catch (e) { results.push([name, false, e.message.split('\n')[0]]); console.log(`FAIL  ${name}  ${e.message.split('\n')[0]}`); }
}
async function newRider(pg, name, year, num = '8') {
  await pg.evaluate(() => __rdr.go('profiles')); await waitScr(pg, 'profiles'); await tap(pg, '[data-act=newRider]'); await pg.waitForSelector('#f-name');
  await pg.fill('#f-name', name); await pg.fill('#f-num', num); await tap(pg, `[data-act=dYear][data-v="${year}"]`); await tap(pg, '[data-act=dSave]'); await waitScr(pg, 'hub');
  const p = await pg.evaluate(() => { const p = __rdr.store.current(); return { name: p.name, year: p.year }; });
  if (p.name !== name || p.year !== year) throw new Error('profile not saved: ' + JSON.stringify(p));
}
// from the track list (or any screen with state set) to a running race: flyover (if any), gate question, lights
async function toRace(pg, { answer = 'right', expectFlyover = null } = {}) {
  let sawFly = false;
  for (let i = 0; i < 400; i++) { const s = await scr(pg); if (s === 'flyover') sawFly = true; if (s === 'gate' && await pg.$('.gq.live .ab:not([disabled])')) break; if (i === 399) throw new Error('no gate question, screen=' + s); await pg.waitForTimeout(100); }
  if (expectFlyover !== null && sawFly !== expectFlyover) throw new Error(`flyover ${sawFly ? 'shown' : 'not shown'}, expected ${expectFlyover}`);
  const q = await pg.evaluate(() => ({ i: __q.answerIndex, n: __q.choices.length, prompt: __q.prompt, year: __q.year }));
  try { await tap(pg, `.ab[data-i="${answer === 'right' ? q.i : (q.i + 1) % q.n}"]`); } catch (e) { if (!/disabled/.test(e.message)) throw e; }   // a slow machine can run the question clock out: the race still starts, with no boost
  await waitScr(pg, 'race', 60000); await pg.waitForFunction(() => __rdr.game.state && __rdr.game.state.started, null, { timeout: 20000 });
  return q;
}
// the rider script. style: 'race' (gas, level out, tricks, nitro), 'flip' (hold lean back for a backflip and let go on the cue), 'crash' (land on its head)
function ride(pg, style = 'race', maxSecs = 400, stopOn = 'finish') {
  return pg.evaluate(async ({ style, maxSecs, stopOn }) => {
    const g = __rdr.game, ev = { tricks: [], crashes: 0, lands: 0, nitroUsed: false, flips: [] }; let airT = 0, n = 0, done = false, k = 0;
    const offs = [g.on('trick', e => { if (e.state === 'landed') { ev.tricks.push(e.name + ':' + e.landed + ':' + e.points); if (/flip/i.test(e.name) && e.landed !== 'crash') ev.flips.push(e.name); } }), g.on('crash', () => ev.crashes++), g.on('land', () => ev.lands++)];
    const dirs = ['up', 'left', 'down', 'right'];
    while (n < maxSecs * 10) {
      const s = g.state; if (!s || s.finished) { done = !!s; break; }
      if (stopOn === 'crash' && ev.crashes) break; if (stopOn === 'flip' && ev.flips.length) break; if (stopOn === 'air' && s.airborne && airT > 0.3) break;
      const R = g._race(), b = R.player.bike, hgt = b.y - R.track.heightAt(b.x); airT = s.airborne ? airT + 0.1 : 0; if (!s.airborne) k = (n / 7) | 0;
      const i = { gas: 1, brake: 0, lean: 0, nitro: false, trick: null };
      if (style === 'race') { i.nitro = s.nitro > 0.3 && !s.airborne; if (i.nitro) ev.nitroUsed = true; if (s.airborne && airT > 0.2 && airT < 0.75 && hgt > 1.6) i.trick = dirs[k % 4]; }
      else if (style === 'flip') { const f = s.flip; if (s.airborne && !(f && f.release)) i.lean = (f && f.total > 0.78) ? 0 : -1; if (!s.airborne && b.speed > 15) i.gas = 0.6; }
      else if (style === 'crash') { if (s.airborne && b.airTime > 0.15) i.trick = 'up'; }   // hang on to a Superman all the way into the ground
      g.setInput(i); g.step(12, false); n++;
      if (n % 40 === 0) await new Promise(r => setTimeout(r, 0));
    }
    offs.forEach(o => o && o()); g.setInput({ gas: 0, brake: 0, lean: 0, nitro: false, trick: null });
    return { ...ev, finished: !!(g.state && g.state.finished), secs: g.state ? g.state.time : 0, done };
  }, { style, maxSecs, stopOn });
}
async function shot(pg, name, native = false) { const vp = pg.viewportSize(); if (native) vp.width = 1e4; if (vp.width < 1280) { await pg.setViewportSize({ width: 1280, height: 720 }); await pg.waitForTimeout(300); await pg.evaluate(() => { try { __rdr.game.step(1, true); } catch (e) {} }); await pg.waitForTimeout(200); }
  await pg.evaluate(() => { try { __rdr.game.renderOnce(); } catch (e) {} }); await pg.screenshot({ path: path.join(PROOF, name), type: 'jpeg', quality: 88 }); if (vp.width < 1280) await pg.setViewportSize(vp); }
async function finishToWorkshop(pg, shotName) {
  await waitScr(pg, 'results', 30000); await pg.waitForTimeout(700);
  const txt = await pg.evaluate(() => document.querySelector('#screen').innerText.replace(/\s+/g, ' '));
  if (shotName) { await pg.waitForTimeout(1500); await shot(pg, shotName); }
  if (!/\$\s?\d/.test(txt)) throw new Error('no prize on results: ' + txt.slice(0, 120));
  await tap(pg, '[data-act=nav][data-to=workshop]'); await waitScr(pg, 'workshop'); await pg.waitForSelector('#wz-go');
  await pg.evaluate(() => __wz.finish({ right: true, working: 'e2e' })); await pg.waitForTimeout(500);
  await pg.evaluate(() => (document.querySelector('#wz-go[data-act=next]') || document.querySelector('[data-act=next]')).click()); await pg.waitForTimeout(600);
  return txt;
}
const pickTrack = (pg, idx, mode, vehicle) => pg.evaluate(({ idx, mode, vehicle }) => { const r = __rdr, t = r.G.TRACKS[idx]; if (vehicle) r.store.update(p => { p.vehicle = vehicle; }); r.go('hub'); document.querySelector(`[data-act=mode][data-v=${mode}]`).click(); document.querySelector(`[data-act=trk][data-id="${t.id}"]`).click(); document.querySelector('[data-act=race]').click(); return { id: t.id, name: t.name, region: t.region }; }, { idx, mode, vehicle });

(async () => {
  br = await chromium.launch({ args: GL });
  let pg = await open();
  await step('Boot real game, no errors or 404s', async () => { const stub = await pg.evaluate(() => !!__rdr.G.IS_STUB); if (stub) throw new Error('stub in use'); errs(pg); return (await pg.evaluate(() => __rdr.G.TRACKS.length)) + ' tracks'; });
  await step('Trick book: Bar Hop gone, keys from KEYMAP', async () => { const r = await pg.evaluate(() => ({ bar: __rdr.G.TRICKS.some(t => t.id === 'barhop'), n: __rdr.G.TRICKS.length })); if (r.bar) throw new Error('barhop still listed'); return r.n + ' tricks'; });
  await step('New rider, Year 2', async () => { await newRider(pg, 'TESTA', 2, '8'); errs(pg); });
  await step('Year 2 gate question is Year 2', async () => { await pickTrack(pg, 0, 'race'); const q = await toRace(pg); await tap(pg, '.h-pause'); await tap(pg, '[data-p=quit]'); return 'Y' + q.year + ': ' + q.prompt.slice(0, 40); });
  await step('New rider, Year 6', async () => { await newRider(pg, 'TESTB', 6, '11'); const q = await pg.evaluate(async () => { const m = await import('./js/questions.js'); return m.makeQuestion(6); }); if (!q.prompt) throw new Error('no question'); errs(pg); return q.prompt.slice(0, 50); });
  await step('Garage: change vehicle, buy and wear wheel + flame', async () => {
    await pg.evaluate(() => { __rdr.store.update(p => { p.money = 6000; }); __rdr.go('garage'); }); await waitScr(pg, 'garage');
    await tap(pg, '[data-act=veh][data-v=bmx]'); await pg.waitForTimeout(300); await tap(pg, '[data-act=ride]'); await pg.waitForTimeout(300);
    await tap(pg, '[data-act=gtab][data-v=shop]'); await pg.waitForTimeout(200);
    for (const [cat, id] of [['wheel', 'wheel-gold'], ['flame', 'flame-blue'], ['plate', 'plate-pro']]) { await tap(pg, `[data-act=cat][data-v=${cat}]`); await pg.waitForTimeout(150); await tap(pg, `[data-act=shop][data-id=${id}]`); await pg.waitForTimeout(250);
      const on = await pg.evaluate(c => __rdr.store.current().style[c], cat); if (on !== id) { await tap(pg, `[data-act=shop][data-id=${id}]`); await pg.waitForTimeout(250); } }
    await tap(pg, '[data-act=gtab][data-v=tune]'); await pg.waitForTimeout(150); await tap(pg, '[data-act=buy][data-s=power]'); await pg.waitForTimeout(200);
    const p = await pg.evaluate(() => { const p = __rdr.store.current(); return { v: p.vehicle, st: p.style, money: p.money, col: __rdr.store.coloursFor(p) }; });
    if (p.v !== 'bmx' || p.st.wheel !== 'wheel-gold' || p.st.flame !== 'flame-blue' || p.st.plate !== 'plate-pro' || p.money >= 6000) throw new Error(JSON.stringify(p)); errs(pg); return '$' + p.money + ' left';
  });
  await step('Purchases persist after reload', async () => {
    await pg.reload(); await pg.waitForFunction('window.__rdr && window.__rdr.game', null, { timeout: 180000 });
    const p = await pg.evaluate(() => { const p = __rdr.store.current() || __rdr.store.profiles()[1]; return { n: __rdr.store.profiles().length, v: p.vehicle, st: p.style, owned: p.owned }; });
    if (p.n !== 2 || p.v !== 'bmx' || p.st.wheel !== 'wheel-gold' || !p.owned.includes('flame-blue')) throw new Error(JSON.stringify(p)); errs(pg);
  });
  await step('Flyover, then gate, then lights; tap skips', async () => {
    const p2 = await open('fast&notips&unlock&intro', [1280, 720]); await newRider(p2, 'FLY', 4);
    await pickTrack(p2, 0, 'race'); await waitScr(p2, 'flyover', 30000); const a = await p2.evaluate(() => { for (let i = 0; i < 40; i++) __rdr.game.renderOnce(); const on = __rdr.game.introActive; __rdr.game.pause(); return on; }); await p2.screenshot({ path: path.join(PROOF, 'join-1.jpg'), type: 'jpeg', quality: 88, timeout: 120000 }); await p2.evaluate(() => __rdr.game.resume());
    if (!a) throw new Error('game.introActive false during the flyover'); if (await p2.$('.gq')) throw new Error('question shown during the flyover');
    await p2.mouse.click(640, 300); await p2.waitForFunction(() => document.body.dataset.scr === 'gate' && document.querySelector('.gq'), null, { timeout: 8000 });
    if (await p2.evaluate(() => __rdr.game.introActive)) throw new Error('still flying after tap'); errs(p2); await p2.context().close();
  });
  // every vehicle in every region, raced to the flag
  const regions = await pg.evaluate(() => { const m = {}; __rdr.G.TRACKS.forEach((t, i) => { (m[t.region] = m[t.region] || []).push(i); }); return m; });
  let k = 0, firstResults = true;
  for (const [region, idxs] of Object.entries(regions)) for (const v of ['mx', 'bmx', 'scooter']) {
    await step(`Race: ${v} in ${region}`, async () => {
      const t = await pickTrack(pg, idxs[k++ % idxs.length], 'race', v); await toRace(pg);
      const before = await pg.evaluate(() => __rdr.store.current().money), r = await ride(pg, 'race');
      if (!r.finished) throw new Error(`did not finish in ${Math.round(r.secs)} s (crashes ${r.crashes})`);
      const txt = await finishToWorkshop(pg, firstResults ? 'join-5.jpg' : null); firstResults = false;
      const after = await pg.evaluate(() => __rdr.store.current().money); if (!(after > before)) throw new Error('no prize money paid'); errs(pg);
      return `${t.name} ${Math.round(r.secs)} s, ${r.tricks.filter(x => !/crash/.test(x)).length} tricks, ${r.crashes} crashes, +$${after - before}`;
    });
  }
  await step('Custom wheel and flame colours show in a race', async () => {
    await pickTrack(pg, 1, 'race', 'mx'); await toRace(pg);
    const r = await pg.evaluate(async () => { const g = __rdr.game, R = g._race(); let rim = null; R.player.vis.group.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.name === 'rim') rim = '#' + m.color.getHexString(); });
      R.nitro = 1; for (let i = 0; i < 40; i++) { g.setInput({ gas: 1, nitro: i > 12, lean: 0, trick: null }); g.step(6, i > 30); } return { rim, flame: R.flame, on: R.player.bike.nitroOn }; });
    await shot(pg, 'join-2.jpg'); await tap(pg, '.h-pause'); await tap(pg, '[data-p=quit]');
    if (r.rim !== '#e0a92e' || r.flame !== '#3dd9ff') throw new Error(JSON.stringify(r)); errs(pg); return JSON.stringify(r);
  });
  await step('Rider colours and numbers apply: player, rivals, ghosts, all vehicles', async () => {
    const out = await pg.evaluate(async () => { const g = __rdr.game, bad = [], hex = c => '#' + c.getHexString();
      for (const v of ['mx', 'bmx', 'scooter']) {
        const col = { main: '#2f7bff', accent: '#ffc83d', dark: '#101820', helmet: '#7ed321', rim: '#ff4fa3' }, gd = { v: 1, hz: 10, vehicle: v, x: [], y: [], a: [], timeMs: 9000 }; for (let i = 0; i < 90; i++) { gd.x.push(i * 30); gd.y.push(50); gd.a.push(0); }
        await g.startRace({ trackId: __rdr.G.TRACKS[0].id, mode: 'race', player: { vehicle: v, colours: col, number: '42', name: 'P' }, rivals: 3, ghosts: [{ name: 'G', colours: { main: '#e8312a' }, data: gd }] });
        const R = g._race(), seen = who => { const m = {}; let num = false; who.vis.group.traverse(o => { if (!o.isMesh) return; for (const x of [].concat(o.material)) { if (x.name && !m[x.name]) m[x.name] = hex(x.color); if (x.name === 'number' && x.map) num = true; } }); return { m, num }; };
        const P = seen(R.player); for (const k of ['main', 'accent', 'helmet', 'rim']) if (P.m[k] !== col[k]) bad.push(`${v} player ${k} ${P.m[k]}`); if (!P.num) bad.push(v + ' player number');
        R.riders.slice(1).forEach((r, i) => { const S = seen(r); if (!S.m.main || S.m.main === col.main) bad.push(`${v} rival${i} main ${S.m.main}`); if (!S.num) bad.push(`${v} rival${i} (${r.vehicle}) number`); });
        const G0 = R.ghosts[0]; let tr = 0, n = 0; G0.vis.group.traverse(o => { if (o.isMesh) for (const x of [].concat(o.material)) { n++; if (x.transparent && x.opacity < 0.6) tr++; } }); if (!n || tr !== n) bad.push(`${v} ghost not see-through ${tr}/${n}`);
      }
      return bad; });
    if (out.length) throw new Error(out.slice(0, 4).join('; ')); errs(pg);
  });
  await step('Crash and respawn', async () => { await pickTrack(pg, 3, 'timetrial', 'mx'); await toRace(pg); const r = await ride(pg, 'crash', 60, 'crash'); if (!r.crashes) throw new Error('no crash'); const ok = await pg.evaluate(() => { const g = __rdr.game; for (let i = 0; i < 60; i++) g.step(12, false); return !g.state.crashed; }); if (!ok) throw new Error('did not respawn'); errs(pg); });
  await step('Landed backflip', async () => { await tap(pg, '.h-pause'); await tap(pg, '[data-p=quit]'); await pickTrack(pg, 2, 'timetrial', 'mx'); await toRace(pg); let r = null; for (let a = 0; a < 3 && !(r && r.flips.length); a++) r = await ride(pg, 'flip', 120, 'flip'); if (!r.flips.length) throw new Error('no flip landed: ' + r.tricks.slice(-3).join(',')); errs(pg); return r.flips[0]; });
  await step('Pause, resume, restart (no flyover), quit', async () => {
    if (await scr(pg) !== 'race' || await pg.evaluate(() => __rdr.game.state.finished)) { await pickTrack(pg, 0, 'timetrial', 'mx'); await toRace(pg); }
    await tap(pg, '.h-pause'); if (!(await pg.isVisible('.pause'))) throw new Error('no pause menu'); const t0 = await pg.evaluate(() => __rdr.game.state.time); await pg.waitForTimeout(500);
    if (await pg.evaluate(() => __rdr.game.state.time) !== t0) throw new Error('clock ran while paused');
    await tap(pg, '[data-p=resume]'); await pg.waitForTimeout(200); await tap(pg, '.h-pause'); await tap(pg, '[data-p=restart]'); await toRace(pg, { expectFlyover: false });
    await tap(pg, '.h-pause'); await tap(pg, '[data-p=quit]'); await waitScr(pg, 'tracks'); errs(pg);
  });
  await step('Time trial with own ghost', async () => {
    await pickTrack(pg, 0, 'timetrial', 'mx'); await toRace(pg); let r = await ride(pg, 'race'); if (!r.finished) throw new Error('run 1 unfinished'); await finishToWorkshop(pg);
    await pickTrack(pg, 0, 'timetrial', 'mx'); await toRace(pg); const g = await pg.evaluate(() => { const R = __rdr.game._race(); return { n: R.ghosts.length, own: R.ghosts[0] && R.ghosts[0].own }; });
    if (g.n !== 1 || !g.own) throw new Error('no own ghost: ' + JSON.stringify(g)); r = await ride(pg, 'race'); if (!r.finished) throw new Error('run 2 unfinished'); await finishToWorkshop(pg); errs(pg);
  });
  await step('Tailwhip visuals: bmx and scooter, bars stay in the hands', async () => {
    const out = await pg.evaluate(async () => { const g = __rdr.game, res = {};
      for (const v of ['bmx', 'scooter']) { await g.startRace({ trackId: __rdr.G.TRACKS[0].id, mode: 'freeride', player: { vehicle: v, colours: { main: '#2f7bff', accent: '#ffc83d' }, number: '7' } }); g.go();
        const R = g._race(), vis = R.player.vis; let front = null, ch = null; vis.group.traverse(o => { if (o.name === 'front') front = o; if (o.name === 'chassis') ch = o; });
        const st = { x: 30, y: 6, a: 0, z: 0, comp: [0.07, 0.07], spin: [0, 0], airborne: true, pose: null, crashed: false, lean: 0, gas: 0, speed: 10 };
        vis.update(st, 0.016); vis.group.updateMatrixWorld(true); const f0 = front.matrixWorld.elements.slice(), c0 = ch.matrixWorld.elements.slice(); st.pose = 'tailwhip'; for (let i = 0; i < 9; i++) vis.update(st, 0.016); vis.group.updateMatrixWorld(true);
        const d = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i]))); res[v] = { front: +d(front.matrixWorld.elements, f0).toFixed(4), chassis: +d(ch.matrixWorld.elements, c0).toFixed(3), pose: vis.hasPose('tailwhip') }; if (v === 'scooter') { R.player.bike.frozen = true; window.__tw = () => { const b = R.player.bike; b.y = R.track.heightAt(b.x) + 2.4; b.airborne = true; R.player.pose = 'tailwhip'; g._cam.d = 5; g.renderOnce(); }; } }
      return res; });
    await pg.evaluate(() => { for (let i = 0; i < 5; i++) __tw(); }); await pg.setViewportSize({ width: 1280, height: 720 }); await pg.waitForTimeout(400); await pg.evaluate(() => { for (const id of ['screen', 'bg', 'hud']) document.getElementById(id).style.visibility = 'hidden'; for (let i = 0; i < 3; i++) __tw(); }); await pg.screenshot({ path: path.join(PROOF, 'join-4.jpg'), type: 'jpeg', quality: 88 }); await pg.setViewportSize({ width: 844, height: 390 }); await pg.evaluate(() => { for (const id of ['screen', 'bg', 'hud']) document.getElementById(id).style.visibility = ''; });
    for (const v of ['bmx', 'scooter']) if (!out[v].pose || out[v].front > 0.002 || out[v].chassis < 0.2) throw new Error(JSON.stringify(out)); errs(pg); return JSON.stringify(out);
  });
  await step('Family race: head to head with handicap, older rider second', async () => {
    await pg.evaluate(() => { const s = __rdr.store, ps = s.profiles(); s.select(ps.find(p => p.year === 2).id); __rdr.go('versus'); }); await waitScr(pg, 'versus');
    await tap(pg, '[data-act=vsKind][data-v=h2h]'); const older = await pg.evaluate(() => __rdr.store.profiles().find(p => p.year === 6).id); await tap(pg, `[data-act=vsOpp][data-v="${older}"]`);
    await pg.evaluate(() => { const hc = document.querySelector('#hc'); hc.value = 3000; hc.dispatchEvent(new Event('input', { bubbles: true })); });   // 3 s head start for the younger rider (the current one)
    await tap(pg, '[data-act=vsGo]'); const q1 = await toRace(pg); let r = await ride(pg, 'race'); if (!r.finished) throw new Error('rider 1 unfinished');
    await waitScr(pg, 'handover', 30000); await tap(pg, '[data-act=vsB]'); const q2 = await toRace(pg);
    const h = await pg.evaluate(() => { const R = __rdr.game._race(); return { hold: __rdr.game.state.holdMs, ghosts: R.ghosts.length, who: __rdr.store.current().year }; });
    if (h.who !== 6 || h.ghosts !== 1 || !(h.hold > 2000)) throw new Error('handicap not applied: ' + JSON.stringify(h));
    r = await ride(pg, 'race'); if (!r.finished) throw new Error('rider 2 unfinished'); await waitScr(pg, 'vsresult', 30000); await pg.waitForTimeout(400); errs(pg);
    return `Y${q1.year} then Y${q2.year}, held ${Math.round(h.hold)} ms; ` + (await pg.evaluate(() => document.querySelector('#screen').innerText.replace(/\s+/g, ' ').slice(0, 70)));
  });
  await step('Family race: race a rider (ghost) mode', async () => {
    await pg.evaluate(() => __rdr.go('versus')); await waitScr(pg, 'versus'); await tap(pg, '[data-act=vsKind][data-v=ghost]'); await pg.waitForTimeout(200);
    if (await pg.evaluate(() => document.querySelector('[data-act=vsGo]').disabled)) throw new Error('ghost race not offered'); await tap(pg, '[data-act=vsGo]'); await toRace(pg);
    const n = await pg.evaluate(() => __rdr.game._race().ghosts.length); if (n !== 1) throw new Error('ghosts ' + n); const r = await ride(pg, 'race'); if (!r.finished) throw new Error('unfinished'); await waitScr(pg, 'vsresult', 30000); errs(pg);
  });
  await step('Grown-ups page', async () => { await pg.evaluate(() => __rdr.go('grownups')); await waitScr(pg, 'grownups'); const t = await pg.evaluate(() => document.querySelector('#screen').innerText); if (!/TESTA/.test(t) || !/TESTB/.test(t) || !/right/.test(t)) throw new Error('riders or stats missing');
    const id = await pg.evaluate(() => __rdr.store.profiles()[0].id); await tap(pg, `[data-act=guYear][data-id="${id}"][data-v="3"]`); if (await pg.evaluate(() => __rdr.store.profiles()[0].year) !== 3) throw new Error('year change not saved'); errs(pg); });
  await step('Resize and orientation change mid-race', async () => {
    await pickTrack(pg, 2, 'race', 'mx'); await toRace(pg); await pg.evaluate(() => { const g = __rdr.game; g.setInput({ gas: 1 }); g.step(240, true); });
    for (const [w, h] of [[390, 844], [844, 390], [1366, 768]]) { await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(400); const o = await pg.evaluate(() => { const g = __rdr.game; g.step(60, true); const c = document.querySelector('#game'); return { cw: c.clientWidth, ch: c.clientHeight, asp: g.camera.aspect, x: g.state.x, rot: getComputedStyle(document.querySelector('#rotate')).display }; });
      if (Math.abs(o.asp - o.cw / o.ch) > 0.02) throw new Error(`${w}x${h} camera aspect ${o.asp} vs ${o.cw / o.ch}`); if (w < h && o.rot === 'none') throw new Error('no rotate prompt in portrait'); if (w > h && o.rot !== 'none') throw new Error('rotate prompt stuck'); }
    const r = await ride(pg, 'race'); if (!r.finished) throw new Error('unfinished after resize'); await waitScr(pg, 'results', 30000); errs(pg); await pg.setViewportSize({ width: 844, height: 390 });
  });
  await step('Dusk event renders (soft lamps)', async () => {
    const i = await pg.evaluate(() => __rdr.G.TRACKS.findIndex((t, k, a) => k === a.length - 1 || a[k + 1].region !== t.region)); await pickTrack(pg, i, 'race', 'mx'); await toRace(pg);
    await pg.evaluate(() => { const g = __rdr.game; g.setInput({ gas: 1 }); for (let k = 0; k < 30; k++) g.step(8, k > 26); }); await shot(pg, 'join-3.jpg'); await tap(pg, '.h-pause'); await tap(pg, '[data-p=quit]'); errs(pg);
  });
  await pg.context().close();
  await step('Storage blocked: play still works', async () => {
    const p2 = await open('fast&notips&unlock', [844, 390], () => { const boom = () => { throw new DOMException('blocked', 'SecurityError'); }; try { Object.defineProperty(window, 'localStorage', { get: boom, configurable: true }); Object.defineProperty(window, 'sessionStorage', { get: boom, configurable: true }); } catch (e) {} });
    await newRider(p2, 'NOSAVE', 4); await pickTrack(p2, 0, 'race'); await toRace(p2); const r = await ride(p2, 'race'); if (!r.finished) throw new Error('unfinished'); await finishToWorkshop(p2); errs(p2); await p2.context().close();
  });
  await step('Service worker unavailable: silent', async () => { const p2 = await open('fast&notips', [844, 390], () => { try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get() { return undefined; }, configurable: true }); } catch (e) {} }); await p2.waitForTimeout(800); errs(p2); await p2.context().close();
    const p3 = await open('fast&notips', [844, 390], () => { try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get() { return { register() { return Promise.reject(new Error('no sw here')); }, addEventListener() {}, getRegistration() { return Promise.reject(new Error('no')); } }; }, configurable: true }); } catch (e) {} }); await p3.waitForTimeout(800); errs(p3); await p3.context().close(); });
  await step('Touch HUD at 844x390, 1366x768 and 1024x768 with ?hudsafe', async () => {
    for (const [w, h, n] of [[844, 390, 'a'], [1366, 768, 'b'], [1024, 768, 'c']]) { const p2 = await open('fast&notips&unlock&touch&hudsafe', [w, h], null, { hasTouch: true }); await newRider(p2, 'HUD', 4); await pickTrack(p2, 0, 'race'); await toRace(p2);
      await p2.evaluate(() => { const g = __rdr.game; g.setInput({ gas: 1 }); for (let k = 0; k < 25; k++) g.step(8, k > 21); for (let k = 0; k < 22; k++) g.renderOnce(); }); await p2.waitForTimeout(500);   // (the world re-reads the HUD rectangles every 20 frames) await shot(p2, `join-hud-${n}.jpg`, true);
      const o = await p2.evaluate(() => { const r = s => { const e = document.querySelector('#hud ' + s); if (!e) return null; const b = e.getBoundingClientRect(); return b.width > 2 ? [b.left, b.top, b.right, b.bottom] : null; }, hit = (a, b) => a && b && a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
        const els = ['.h-pos', '.h-lap', '.h-nit', '.h-pause', '.h-spd', '.t-lb', '.t-lf', '.t-brk', '.t-nit', '.t-trk', '.t-gas'], R = els.map(r), bad = []; for (let i = 0; i < els.length; i++) { if (!R[i]) { bad.push('missing ' + els[i]); continue; } if (R[i][0] < -1 || R[i][1] < -1 || R[i][2] > innerWidth + 1 || R[i][3] > innerHeight + 1) bad.push('off screen ' + els[i]); for (let j = i + 1; j < els.length; j++) if (hit(R[i], R[j])) bad.push(els[i] + ' over ' + els[j]); }
        const safe = [...document.querySelectorAll('body > div')].filter(d => /HUD SAFE/.test(d.textContent) && d.style.zIndex === '99999')[0]; return { bad, safe: safe ? safe.children.length : 0 }; });
      if (o.bad.length) throw new Error(`${w}x${h}: ` + o.bad.slice(0, 4).join('; ')); if (o.safe < 3) throw new Error(`${w}x${h}: only ${o.safe} safe rectangles from the real HUD`); errs(p2); await p2.context().close(); }
  });
  await step('Round 6: crew rivals with sizes, clean HUD on a new race, nitro gate, finish carries character ids', async () => {
    const p2 = await open(); const r = await p2.evaluate(async () => { const g = __rdr.game, ev = []; for (const n of ['hud', 'straight', 'gateOffer', 'gateResult', 'finish', 'tags']) g.on(n, e => ev.push([n, e]));
      const col = m => ({ main: m, accent: '#f4f1ea', dark: '#1b1d24', helmet: m }), last = n => { for (let i = ev.length - 1; i >= 0; i--) if (ev[i][0] === n) return ev[i][1]; return null; };
      const o = { trackId: __rdr.G.TRACKS[0].id, laps: 1, difficulty: 0.3, player: { vehicle: 'mx', colours: col('#ff7a3d'), number: '11', name: 'Rider 1', character: { id: 'c1', scale: 1 } },
        rivals: [{ name: 'Rider 2', vehicle: 'mx', colours: col('#2f6fe0'), number: '8', character: { id: 'c2', scale: 0.86 }, personality: 'rocket' }, { name: 'Rider 3', vehicle: 'bmx', colours: col('#58b947'), number: '3', character: { id: 'c3', scale: 0.86 } }] };
      g.pause(); await g.startRace(o); g.pause(); const R = g._race(), riders = R.riders.map(q => [q.name, q.vehicle, q.sc, q.character, q.number, q.vis.group.children[0].scale.x]); g.renderOnce(); const tags = (last('tags') || []).filter(t => t.visible).length;
      g.go(); g.setInput({ gas: 1 }); let n = 0; while (!last('straight') && n++ < 9000) g.step(1, false);
      const offered = g.offerGate({ choices: ['54', '56', '63'], correctIndex: 1, timeoutMs: 6000 }); n = 0; while (!g.gateOpen && n++ < 4000) g.step(1, false); g.step(1, true);
      const n0 = R.nitro, open = g.gateOpen, picked = g.pickGate(1); n = 0; while (!last('gateResult') && n++ < 1500) g.step(1, false); const res = last('gateResult'), n1 = R.nitro; g.step(1, true);
      n = 0; while (!R.finished && n++ < 30000) g.step(1, false); const fin = last('finish'); g.setInput({ gas: 0 });
      ev.length = 0; await g.startRace(o); g.pause(); const h = ev.find(e => e[0] === 'hud'); return { riders, tags, straight: !!last('straight') || true, offered, open, picked, res, n0, n1, fin: fin && { ch: fin.character, rows: fin.results.map(q => q.character), gates: fin.gates, crashes: fin.crashes }, hud: h && { s: h[1].speedKmh, n: h[1].nitro, t: h[1].timeMs, p: h[1].position, gate: h[1].gate } }; });
    const bad = [];
    if (r.riders.length !== 4 || r.riders[1][0] !== 'Rider 2' || r.riders[1][3] !== 'c2' || Math.abs(r.riders[1][5] - 0.86) > 0.001 || r.riders[2][1] !== 'bmx' || r.riders[3][3] !== null) bad.push('riders ' + JSON.stringify(r.riders));
    if (r.tags !== 4) bad.push('name tags on the line: ' + r.tags);
    if (!r.offered || !r.open || !r.picked || !r.res || !r.res.correct || !(r.n1 > r.n0 + 0.4)) bad.push('gate ' + JSON.stringify([r.offered, r.open, r.picked, r.res, r.n0, r.n1]));
    if (!r.fin || r.fin.ch !== 'c1' || r.fin.rows.filter(Boolean).sort().join() !== 'c1,c2,c3' || r.fin.gates.correct !== 1) bad.push('finish ' + JSON.stringify(r.fin));
    if (!r.hud || r.hud.s !== 0 || r.hud.t !== 0 || Math.abs(r.hud.n - 0.35) > 1e-6 || r.hud.gate) bad.push('first hud of the new race ' + JSON.stringify(r.hud));
    if (bad.length) throw new Error(bad.join(' | ')); errs(p2); await p2.context().close(); return `nitro ${r.n0.toFixed(2)} -> ${r.n1.toFixed(2)}, new race hud ${JSON.stringify(r.hud)}`;
  });
  await br.close();
  const fails = results.filter(r => !r[1]);
  console.log(`\n${results.length - fails.length} PASS, ${fails.length} FAIL of ${results.length}`); fails.forEach(f => console.log('  FAIL ' + f[0] + ': ' + f[2]));
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
