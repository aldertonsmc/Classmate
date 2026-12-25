// Pin Drop: how far out a pin is, and the clue for each place.
import { kmBetween, EARTH_KM } from './globe.js';
import { AREAS } from './areas.js';

const D2R = Math.PI / 180;
// Places with no outline of their own (a reef, a strait, a river mouth) use circles: [lat, lon, km].
const EXTRA = { 'great-barrier-reef': [[-14, 144.5, 200], [-21, 151, 250]] };

// ---------- outlines ----------
const rings = {};
// Unpacks an outline once: a list of rings, each [lat, lon, lat, lon, ...].
export function outline(id) {
  if (rings[id] || !AREAS[id]) return rings[id] || null;
  const [k, , list] = AREAS[id];
  return (rings[id] = list.map((r) => { const o = []; let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o.push(y / k, x / k); } return o; }));
}
function inside(rs, lat, lon) {
  let hit = false;
  for (const r of rs) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const a = r[i], b = r[j]; if (a > lat !== b > lat && lon < ((r[j + 1] - r[i + 1]) * (lat - a)) / (b - a) + r[i + 1]) hit = !hit;
  }
  return hit;
}
const vec = (lat, lon) => { const c = Math.cos(lat * D2R); return [c * Math.cos(lon * D2R), c * Math.sin(lon * D2R), Math.sin(lat * D2R)]; };
// The nearest point on the outline, as { lat, lon, km }.
function nearest(rs, lat, lon) {
  const p = vec(lat, lon); let best = 9, at = null;
  for (const r of rs) { let a = null; for (let i = 0; i < r.length; i += 2) {
    const b = vec(r[i], r[i + 1]);
    if (a) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0;
      const q = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t], n = Math.hypot(...q), e = (q[0] / n - p[0]) ** 2 + (q[1] / n - p[1]) ** 2 + (q[2] / n - p[2]) ** 2; if (e < best) { best = e; at = q; } }
    a = b; } }
  const ll = { lat: Math.atan2(at[2], Math.hypot(at[0], at[1])) / D2R, lon: Math.atan2(at[1], at[0]) / D2R };
  return { ...ll, km: kmBetween({ lat, lon }, ll) };
}
// How wide a place is on the globe, in radians from its middle: far enough to show most of it.
const spans = {};
function span(place, rs) {
  if (spans[place.id]) return spans[place.id];
  const d = []; for (const r of rs) for (let i = 0; i < r.length; i += 2) d.push(kmBetween(place, { lat: r[i], lon: r[i + 1] }) / EARTH_KM);
  d.sort((a, b) => a - b); return (spans[place.id] = Math.min(1.1, d[Math.floor(d.length * 0.85)] * 2));
}

// ---------- scoring ----------
// { km, target: the nearest right spot, main: the middle of the place, and how to draw it }
export function scorePin(place, g) {
  if (place.line === 'lat') { const target = { lat: place.value, lon: g.lon, r: 0 }; return { km: Math.abs(g.lat - place.value) * D2R * EARTH_KM, target, main: target, line: place, fit: 1.75 }; }
  if (place.line === 'lon') { const target = nearestOnMeridian(g, place.value); return { km: kmBetween(g, target), target, main: target, line: place, fit: 1.75 }; }
  const main = { lat: place.lat, lon: place.lon, r: place.r || 0 }, rs = outline(place.id);
  if (rs) {
    const fit = span(place, rs);
    if (inside(rs, g.lat, g.lon)) return { km: 0, target: main, main, outline: rs, fit };
    const n = nearest(rs, g.lat, g.lon);
    return n.km <= AREAS[place.id][1] ? { km: 0, target: main, main, outline: rs, fit } : { km: n.km, target: n, main, outline: rs, fit };
  }
  const zones = [main, ...(EXTRA[place.id] || []).map(([lat, lon, r]) => ({ lat, lon, r }))];
  let best = Infinity, near = zones[0]; for (const z of zones) { const d = Math.max(0, kmBetween(g, z) - z.r); if (d < best) { best = d; near = z; } }
  return { km: best, target: near, main, zones, fit: /pole/.test(place.id) ? 1.15 : near.r ? (near.r / EARTH_KM) * 2.3 : 0 };
}
// The meridian runs pole to pole, so the shortest way to it is along a great circle, not along a line of latitude.
function nearestOnMeridian(g, lon) {
  const d = (g.lon - lon) * D2R, y = Math.sin(g.lat * D2R), x = Math.cos(g.lat * D2R) * Math.cos(d);
  return x <= 0 && Math.abs(d) % (2 * Math.PI) > Math.PI / 2 && Math.abs(d) % (2 * Math.PI) < 1.5 * Math.PI ? { lat: g.lat >= 0 ? 90 : -90, lon, r: 0 } : { lat: Math.atan2(y, x) / D2R, lon, r: 0 };
}

// ---------- clues ----------
// Written for the big places and the lines. Every other clue is worked out from a place nearby, so it is always true.
const CLUES = {
  england: 'It is the biggest part of Great Britain. Scotland is to the north and Wales is to the west.', scotland: 'It is the top part of Great Britain, north of England.', wales: 'It is on the west side of Great Britain, next to England.', 'northern-ireland': 'It is across the Irish Sea from England, in the north-east of the island of Ireland.',
  'lake-district': 'It is in the north-west corner of England, below Scotland and near the Irish Sea.', 'isle-of-wight': 'It is a small diamond-shaped island just off the middle of England\'s south coast.',
  'europe-continent': 'It is north of Africa, and Asia joins on to its east side.', asia: 'It is the biggest continent, to the east of Europe.', africa: 'It is south of Europe. The Equator runs through the middle.', 'north-america': 'It is across the Atlantic from Europe, in the northern half of the world.', 'south-america': 'It is south-west of Africa, across the Atlantic. It is wide at the top and pointed at the bottom.', oceania: 'It is south-east of Asia. Australia is the biggest country in it.', antarctica: 'Spin right down to the bottom of the globe.',
  'pacific-ocean': 'It is between the Americas and Asia, and covers a third of the globe.', 'atlantic-ocean': 'It is the ocean to the west of Europe and Africa.', 'indian-ocean': 'It is south of India, between Africa and Australia.', 'arctic-ocean': 'It is at the very top of the globe.', 'southern-ocean': 'It is a ring of sea around Antarctica.',
  'north-pole': 'It is the very top of the globe.', 'south-pole': 'It is the very bottom of the globe, in the middle of Antarctica.', 'north-pole-line': 'It is the very top of the globe.', 'south-pole-line': 'It is the very bottom of the globe.',
  france: 'It is just across the English Channel from England, north of Spain.', italy: 'It is a long boot shape sticking out into the Mediterranean Sea.', germany: 'It is in the middle of Europe, between France and Poland.', alps: 'They curve across the top of Italy.', 'mediterranean-sea': 'It is the sea between Europe and Africa.',
  'lake-victoria': 'It is on the Equator, on the east side of Africa.', 'lake-baikal': 'It is a long thin lake in Russia, just north of Mongolia.', canada: 'It is the huge country at the top of North America.', usa: 'It is between Canada and Mexico.', mexico: 'It is just south of the USA.', brazil: 'It takes up the wide eastern half of South America.', argentina: 'It is the long country on the south-east side of South America.',
  'amazon-rainforest': 'It is in the north of South America, on both sides of the River Amazon.', andes: 'They run all the way down the west side of South America.', 'rocky-mountains': 'They run down the west side of North America.', 'panama-canal': 'It cuts through the thinnest strip of land between North and South America.', 'great-barrier-reef': 'It is in the sea off the north-east coast of Australia.',
  'nile-mouth': 'It is where Egypt meets the Mediterranean Sea.', 'amazon-mouth': 'It is on the north-east coast of South America, right by the Equator.', 'mississippi-mouth': 'It is on the south coast of the USA, in the Gulf of Mexico.', 'thames-mouth': 'It is just east of London, on the North Sea.', 'ganges-mouth': 'It is at the top of the Bay of Bengal, east of India.', 'yangtze-mouth': 'It is halfway down the east coast of China.', 'danube-mouth': 'It is on the west side of the Black Sea.', 'rhine-mouth': 'It is on the North Sea coast, across from England.',
  erebus: 'It is on the edge of Antarctica, on the side that faces New Zealand.',
  equator: 'It goes around the middle of the globe, halfway between the poles.', 'tropic-of-cancer': 'It is north of the Equator, and crosses the Sahara and India.', 'tropic-of-capricorn': 'It is south of the Equator, and crosses the middle of Australia.', 'arctic-circle': 'It is near the top of the globe, and just touches Iceland.', 'antarctic-circle': 'It is near the bottom of the globe, around the edge of Antarctica.', 'prime-meridian': 'It runs from pole to pole, through London.',
};
const deg = (n) => `${Math.abs(n)} degree${Math.abs(n) === 1 ? '' : 's'}`;
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// Clues are measured from places a child is likely to know already.
const HUBS = [['London', 51.507, -0.128], ['Cardiff', 51.481, -3.179], ['Edinburgh', 55.953, -3.188], ['Belfast', 54.597, -5.93], ['Birmingham', 52.486, -1.89], ['Manchester', 53.481, -2.242], ['Dublin', 53.35, -6.26], ['Paris', 48.857, 2.352], ['Madrid', 40.417, -3.704], ['Rome', 41.903, 12.496], ['Berlin', 52.52, 13.405], ['Moscow', 55.756, 37.617], ['Cairo', 30.044, 31.236], ['Cape Town', -33.925, 18.424], ['Nairobi', -1.286, 36.817], ['New Delhi', 28.614, 77.209], ['Beijing', 39.904, 116.407], ['Tokyo', 35.677, 139.65], ['Singapore', 1.352, 103.82], ['Sydney', -33.869, 151.209], ['New York City', 40.713, -74.006], ['Los Angeles', 34.052, -118.244], ['Mexico City', 19.433, -99.133], ['Rio de Janeiro', -22.907, -43.173], ['Lima', -12.046, -77.043]].map(([name, lat, lon]) => ({ name, lat, lon }));
// Countries each line passes through, named on the globe once the line is drawn.
export const CROSSES = {
  equator: [['Ecuador', 0, -78], ['Brazil', 0, -62], ['Colombia', 0, -72], ['Gabon', 0, 11.5], ['Kenya', 0, 38], ['DR Congo', 0, 23], ['Indonesia', 0, 113]], 'tropic-of-cancer': [['Mexico', 23.4, -102], ['Algeria', 23.4, 4], ['Egypt', 23.4, 30], ['India', 23.4, 78], ['China', 23.4, 111]], 'tropic-of-capricorn': [['Chile', -23.4, -69.5], ['Brazil', -23.4, -51], ['Namibia', -23.4, 16.5], ['Madagascar', -23.4, 45], ['Australia', -23.4, 133], ['Botswana', -23.4, 24], ['Argentina', -23.4, -64], ['Australia', -23.4, 118], ['Australia', -23.4, 147]],
  'arctic-circle': [['Alaska', 66.6, -152], ['Canada', 66.6, -110], ['Greenland', 66.6, -42], ['Norway', 66.6, 14], ['Russia', 66.6, 95]], 'antarctic-circle': [['Antarctica', -76, 0], ['Antarctica', -76, 90], ['Antarctica', -78, 180], ['Antarctica', -78, -90]], 'prime-meridian': [['United Kingdom', 52.5, 0], ['France', 46.5, 0], ['Algeria', 28, 0], ['Ghana', 8, 0]],
  'north-pole': [['Greenland', 73, -40], ['Canada', 68, -105], ['Russia', 69, 105], ['Norway', 67, 15]], 'south-pole': [['Antarctica', -76, 90], ['Antarctica', -78, -90]],
};
CROSSES['north-pole-line'] = CROSSES['north-pole']; CROSSES['south-pole-line'] = CROSSES['south-pole'];
export function clueFor(place) {
  if (CLUES[place.id]) return CLUES[place.id];
  if (place.id.startsWith('coord-')) return `Count ${deg(place.lat)} ${place.lat >= 0 ? 'north' : 'south'} from the Equator, then ${Math.abs(place.lon) ? `${deg(place.lon)} ${place.lon >= 0 ? 'east' : 'west'} from the Prime Meridian` : 'stay on the Prime Meridian'}. The faint lines are 15 degrees apart.`;
  let near = null, km = Infinity;
  for (const x of HUBS) { if (x.name === place.name) continue; const d = kmBetween(place, x); if (d >= 40 && d < km) { km = d; near = x; } }
  const where = (place.where || '').replace(/, UK$/, '');
  const la = near.lat * D2R, lb = place.lat * D2R, dl = (place.lon - near.lon) * D2R;
  const way = WAYS[Math.round((Math.atan2(Math.sin(dl) * Math.cos(lb), Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dl)) / D2R + 360) / 45) % 8];
  const about = km < 100 ? Math.round(km / 10) * 10 : km < 1000 ? Math.round(km / 50) * 50 : Math.round(km / 100) * 100;
  return `${where ? `${where}. ` : ''}It is about ${about.toLocaleString('en-GB')} km ${way} of ${near.name}.`;
}
