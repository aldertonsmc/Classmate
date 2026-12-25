// The crew keep their years and sizes across reloads, and saves hit by the first release's bug are repaired.
import assert from 'node:assert';
const mem = {}; globalThis.window = { localStorage: { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } } };
let n = 0; const KEY = 'reddirtrush.v1', fresh = async () => { const m = await import('../../js/store.js?' + ++n); return m.store || m.default || m; };
const looks = s => ['c1', 'c2', 'c3', 'c4'].map(id => { const L = s.crewLook(id); return [L.year, L.scale]; });
const SHEET = [[6, 1], [3, 0.86], [3, 0.86], [2, 0.78]];
let s = await fresh(); assert.deepStrictEqual(looks(s), SHEET);
s.pickCrew('c3'); for (let i = 0; i < 4; i++) { s = await fresh(); assert.deepStrictEqual(looks(s), SHEET, 'reload ' + i); s.update(p => { p.money++; }); }
s.pickCrew('c1', { year: 5 }); s.update(p => { p.money++; }); s = await fresh(); s.update(p => { p.money++; }); s = await fresh(); assert.strictEqual(s.crewLook('c1').year, 5);
s.setCrew({ ages: [5, 8, 8, 6], years: [2, 3, 3, 2] }); s = await fresh(); s.update(p => { p.money++; }); s = await fresh(); assert.deepStrictEqual(looks(s), [[2, 0.78], [3, 0.86], [3, 0.86], [2, 0.8]], 'chosen values are kept');
// a save damaged by the first release, with one rider picked after the damage
mem[KEY] = JSON.stringify({ v: 1, current: 'x', settings: {}, crew: { names: ['', '', '', ''], years: [2, 2, 2, 2], ages: [5, 5, 5, 5] }, profiles: [{ id: 'x', crew: 'c1', name: 'Rider 1', year: 2, age: 5, money: 405, best: { 'dusty-creek': { medal: 3 } } }, { id: 'm', name: 'Own', year: 4, money: 9 }] });
s = await fresh(); assert.deepStrictEqual(looks(s), SHEET); assert.strictEqual(s.current().money, 405); assert.strictEqual(s.current().best['dusty-creek'].medal, 3); assert.strictEqual(s.profiles()[1].year, 4);
s.update(p => { p.money++; }); s = await fresh(); assert.deepStrictEqual(looks(s), SHEET);
assert.deepStrictEqual(['c1', 'c2', 'c3', 'c4'].map(id => s.crewLook(id).name), ['Jasper', 'Grayson', 'Cooper', 'Lucas']);
s.pickCrew('c2', { name: 'Ace' }); s = await fresh(); assert.strictEqual(s.crewLook('c2').name, 'Ace');
console.log('store: crew years and sizes survive reloads; damaged saves repaired');
