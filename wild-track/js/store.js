// Wild Track: what is kept on this device. Scores in localStorage, photographs in IndexedDB.
const KEY = "wildtrack.v1";
const blank = () => ({ name: "", year: 0, sound: true, animals: {}, chains: {}, played: 0, known: {}, last: [] });
export let data = blank();
try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && typeof s === "object") data = Object.assign(blank(), s); } catch (e) { /* private mode: play without saving */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } }
export function reset() { data = blank(); save(); try { indexedDB.deleteDatabase("wildtrack"); } catch (e) { /* ignore */ } mem.clear(); }

export const found = (id) => !!(data.animals[id] && data.animals[id].best > 0);
export const foundCount = (list) => list.filter((a) => found(a.id)).length;
export const starsFor = (score) => (score >= 90 ? 3 : score >= 75 ? 2 : score >= 50 ? 1 : 0);
export const totalStars = () => Object.values(data.animals).reduce((n, a) => n + (a.stars || 0), 0) + Object.values(data.chains).reduce((n, c) => n + (c.stars || 0), 0);

// photographs
const mem = new Map();
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => { try { const r = indexedDB.open("wildtrack", 1); r.onupgradeneeded = () => r.result.createObjectStore("photos"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } });
  return dbp;
}
export async function putPhoto(id, url) { mem.set(id, url); const d = await db(); if (!d) return; try { d.transaction("photos", "readwrite").objectStore("photos").put(url, id); } catch (e) { /* ignore */ } }
export async function getPhoto(id) {
  if (mem.has(id)) return mem.get(id);
  const d = await db(); if (!d) return null;
  return new Promise((res) => { try { const r = d.transaction("photos").objectStore("photos").get(id); r.onsuccess = () => { if (r.result) mem.set(id, r.result); res(r.result || null); }; r.onerror = () => res(null); } catch (e) { res(null); } });
}
