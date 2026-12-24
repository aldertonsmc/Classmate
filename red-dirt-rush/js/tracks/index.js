// The 12 tracks, in three regions of rising difficulty. Par times live in pars.js (written by `node tools/core/sim-test.mjs --calibrate`).
import { PARS } from './pars.js';
export const REGIONS = [
  { id: 'red-centre', name: 'Red Centre', blurb: 'Deep red dirt, spinifex and mesas at golden hour.', palette: { ground: '#b4472a', dust: '#d98a5a', sky: '#f6b571', haze: '#e9a27a', time: 'golden' } },
  { id: 'coast', name: 'Opal Coast', blurb: 'White dunes, turquoise water and sea breeze.', palette: { ground: '#d9b77e', dust: '#ecd9ae', sky: '#8fd0ee', haze: '#cfe9f2', time: 'day' } },
  { id: 'high-country', name: 'High Country', blurb: 'Snow gums, granite and cold mountain dusk.', palette: { ground: '#7a5a3c', dust: '#b9a48a', sky: '#7f8fd6', haze: '#b9b6dc', time: 'dusk' } },
];
const F = len => ({ t: 'flat', len }), RO = (len, h) => ({ t: 'roller', len, h }), W = (n, len, h) => ({ t: 'whoops', n, len, h });
const T = (h, up, top, down) => ({ t: 'tabletop', h, up, top, down }), D = (h, up, gap, down) => ({ t: 'double', h, up, gap, down });
const K = (h, up, down) => ({ t: 'kicker', h, up, down }), SU = (h, up, len) => ({ t: 'stepup', h, up, len }), DR = (h, len) => ({ t: 'drop', h, len });
const H = (len, h) => ({ t: 'hill', len, h }), RH = (n, len, h) => ({ t: 'rhythm', n, len, h }), TR = (h, up, gap, down) => ({ t: 'triple', h, up, gap, down });
const TT = (h, up, top, gap, down) => ({ t: 'tabletable', h, up, top, gap, down }), FIN = (h, up, top, down) => ({ t: 'finish', h, up, top, down });
const SD = (h, drop, up, down) => ({ t: 'stepdown', h, drop, up, down }), DIP = (len, h) => ({ t: 'dip', len, h });

const defs = [
  // ---------- Red Centre ----------
  { id: 'dusty-creek', name: 'Dusty Creek', r: 0, laps: 2, difficulty: 1, seed: 11, features: [
    F(40), RO(14, 1.0), F(16), T(2.4, 11, 10, 13), F(22), W(4, 6, 0.45), F(18), H(30, 3), F(14), DR(3, 10), F(26),
    K(1.6, 8, 14), F(22), T(3, 12, 12, 14), F(24), RO(12, 0.9), RO(12, 0.9), F(18), FIN(3.2, 13, 13, 16), F(20)] },
  { id: 'kangaroo-hop', name: 'Kangaroo Hop', r: 0, laps: 2, difficulty: 1, seed: 23, features: [
    F(40), K(1.8, 8, 14), F(16), D(2.6, 11, 11, 13), F(20), T(3.2, 12, 12, 14), F(14), W(6, 5.5, 0.5), F(18),
    SU(3, 10, 14), F(8), DR(3, 9), F(24), RH(3, 11, 1.1), F(18), D(3, 12, 13, 14), F(18), RO(11, 1), K(2.2, 9, 16), F(22),
    FIN(3.6, 13, 14, 17), F(22)] },
  { id: 'mesa-run', name: 'Mesa Run', r: 0, laps: 2, difficulty: 2, seed: 37, features: [
    F(40), T(3, 12, 12, 14), F(16), H(44, 7), F(10), K(2, 8, 15), F(14), D(3, 12, 13, 14), F(16), DR(4, 11), F(20),
    W(7, 5.5, 0.55), F(16), SU(3.4, 11, 14), F(10), TT(3.2, 12, 8, 8, 14), F(18), H(40, -6.4), F(12), RH(4, 10, 1.1), F(16),
    D(3.4, 13, 14, 15), F(20), K(2.6, 10, 17), F(16), DR(3, 9), F(22), FIN(4.2, 14, 14, 18), F(22)] },
  { id: 'thunder-gorge', name: 'Thunder Gorge', r: 0, laps: 2, difficulty: 3, seed: 41, features: [
    F(40), D(3, 12, 13, 14), F(14), H(36, -6), F(8), DIP(18, 1.6), F(10), TR(3, 12, 9, 15), F(18), W(8, 5.2, 0.55), F(14),
    SU(3.6, 11, 12), F(8), SU(3.2, 11, 14), F(12), SD(1.6, 3.5, 8, 20), F(20), RH(5, 10, 1.2), F(16), T(4, 13, 13, 16), F(16),
    H(30, 4), F(10), DR(3.4, 10), F(18), D(3.6, 13, 15, 16), F(20), K(2.6, 10, 17), F(18), FIN(4.8, 15, 16, 20), F(22)] },
  // ---------- Opal Coast ----------
  { id: 'pelican-point', name: 'Pelican Point', r: 1, laps: 2, difficulty: 2, seed: 53, features: [
    F(40), RH(4, 11, 1.0), F(16), T(3, 12, 11, 14), F(18), DIP(20, 1.4), F(12), K(2.2, 9, 16), F(18), D(2.8, 11, 12, 14), F(20),
    H(26, 3.5), F(10), SD(1.4, 3.5, 8, 18), F(22), W(6, 5.6, 0.5), F(16), TT(3, 12, 8, 8, 14), F(22), RO(13, 1.2), F(14),
    FIN(4, 14, 14, 18), F(22)] },
  { id: 'saltbush-sprint', name: 'Saltbush Sprint', r: 1, laps: 3, difficulty: 3, seed: 59, features: [
    F(40), K(2.4, 9, 16), F(14), TR(2.8, 11, 8.5, 14), F(18), RH(5, 9.5, 1.1), F(14), SU(3.2, 10, 12), F(8), DR(3.2, 9), F(20),
    D(3.2, 12, 13, 14), F(16), W(6, 5.2, 0.55), F(16), FIN(4.2, 14, 14, 18), F(20)] },
  { id: 'shipwreck-dunes', name: 'Shipwreck Dunes', r: 1, laps: 2, difficulty: 3, seed: 61, features: [
    F(40), RO(16, 1.6), RO(16, 1.8), F(12), D(3.2, 12, 13, 15), F(16), H(34, 5), F(8), SD(1.8, 4, 8, 20), F(18), DIP(22, 2), F(10),
    TR(3.2, 12, 9.5, 15), F(18), RH(4, 11, 1.3), F(14), TT(3.6, 13, 8, 9, 15), F(18), W(8, 5.4, 0.6), F(14), K(3, 11, 18), F(18),
    SU(3.4, 11, 12), F(8), DR(4.4, 12), F(20), D(3.6, 13, 15, 16), F(18), FIN(5, 15, 16, 20), F(22)] },
  { id: 'cyclone-alley', name: 'Cyclone Alley', r: 1, laps: 2, difficulty: 4, seed: 67, features: [
    F(40), D(3.4, 12, 14, 15), F(12), D(3, 11, 12, 14), F(14), RH(6, 9.5, 1.3), F(14), TR(3.4, 12, 10, 16), F(16), H(30, 5), F(8),
    K(2.4, 9, 16), F(10), SD(2, 4.5, 8, 22), F(18), W(9, 5, 0.6), F(12), SU(3.8, 11, 12), F(6), SU(3.4, 11, 12), F(10), DR(3.6, 10), F(14),
    DR(3.4, 10), F(18), TT(4, 13, 9, 9, 16), F(16), DIP(20, 2.2), F(10), D(4, 14, 16, 17), F(20), FIN(5.4, 16, 16, 21), F(22)] },
  // ---------- High Country ----------
  { id: 'snowgum-ridge', name: 'Snowgum Ridge', r: 2, laps: 2, difficulty: 3, seed: 71, features: [
    F(40), H(40, 6), F(10), T(3.4, 12, 12, 15), F(14), H(36, 5), F(8), K(2.4, 9, 16), F(14), RH(4, 10.5, 1.2), F(14), DR(4, 11), F(16),
    D(3.2, 12, 13, 15), F(16), H(40, -7), F(10), DIP(20, 1.8), F(12), TR(3, 12, 9, 15), F(18), W(6, 5.4, 0.55), F(16),
    FIN(4.6, 15, 15, 19), F(22)] },
  { id: 'brumby-gully', name: 'Brumby Gully', r: 2, laps: 2, difficulty: 4, seed: 73, features: [
    F(40), DR(3.6, 10), F(14), DIP(24, 2.4), F(8), SU(3.6, 11, 12), F(10), D(3.6, 13, 15, 16), F(14), RH(6, 9.5, 1.3), F(12),
    H(30, -5), F(8), K(2.8, 10, 18), F(14), TR(3.6, 13, 10, 16), F(16), W(10, 5, 0.6), F(12), H(36, 6), F(8), SD(2, 5, 8, 22), F(18),
    TT(4, 13, 9, 9, 16), F(16), D(3.8, 13, 16, 17), F(18), FIN(5.4, 16, 16, 21), F(22)] },
  { id: 'lyrebird-falls', name: 'Lyrebird Falls', r: 2, laps: 2, difficulty: 4, seed: 79, features: [
    F(40), T(3.6, 13, 12, 15), F(12), SU(3.8, 11, 12), F(6), SU(3.6, 11, 12), F(6), SU(3.2, 10, 12), F(12), DR(4.6, 12), F(12),
    DR(4.2, 12), F(14), SD(2, 5, 8, 22), F(18), RH(5, 10, 1.4), F(14), TR(3.6, 13, 10, 16), F(14), D(4, 14, 16, 17), F(16),
    DIP(22, 2.4), F(10), W(8, 5.2, 0.65), F(14), TT(4.2, 14, 9, 10, 17), F(18), K(3.2, 11, 19), F(18), FIN(5.8, 17, 17, 22), F(22)] },
  { id: 'summit-showdown', name: 'Summit Showdown', r: 2, laps: 2, difficulty: 5, seed: 83, features: [
    F(40), D(4, 14, 16, 17), F(12), TR(3.8, 13, 10.5, 17), F(14), RH(7, 9.5, 1.4), F(12), H(44, 8), F(8), K(3, 10, 18), F(10),
    SD(2.4, 6, 9, 24), F(16), SU(4, 12, 12), F(6), SU(3.6, 11, 12), F(10), TT(4.4, 14, 9, 10, 17), F(14), W(10, 5, 0.65), F(12),
    DR(4.5, 12), F(12), DIP(22, 2.6), F(10), D(4.2, 14, 17, 18), F(14), H(30, -5.5), F(10), TR(4, 14, 11, 18), F(18),
    FIN(6.4, 18, 18, 24), F(24)] },
];
export const TRACK_DEFS = defs.map(d => { const R = REGIONS[d.r]; return { ...d, region: R.name, regionId: R.id, palette: R.palette, parTimeMs: PARS[d.id] || { gold: 60000, silver: 70000, bronze: 85000 } }; });
