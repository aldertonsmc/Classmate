// Recolour helper for the vehicle `graphic` material (ASSETS). The GLB ships a default-coloured texture; to restyle a bike,
// load art/<kind>_graphic_mask.png (R = main, G = accent, B = plate white, black = dark) and build a new canvas texture:
//   const canvas = makeGraphicCanvas(maskImage, { main:'#e02020', accent:'#ffd21e', dark:'#16181b' }, '27', manifest.vehicles.mx.graphic.numbers);
//   const tex = new THREE.CanvasTexture(canvas); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; material.map = tex;
// Also set materials main/accent/rim (and main_metal/accent_metal) .color to match. No three.js import needed here.
const rgb = h => { const n = parseInt(h.replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export function makeGraphicCanvas(mask, colours, number = '', numbers = [], scale = 1) {
  const w = Math.round(mask.width * scale), h = Math.round(mask.height * scale), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(mask, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h), d = id.data, M = rgb(colours.main), A = rgb(colours.accent), D = rgb(colours.dark || '#16181b'), W = rgb(colours.plate || '#eceae4');
  for (let i = 0; i < d.length; i += 4) {
    const b = Math.min(1, d[i + 2] / 230), m = Math.max(0, d[i] / 255 - b), a = Math.max(0, d[i + 1] / 255 - b), k = Math.max(0, 1 - b - m - a);
    d[i] = W[0] * b + M[0] * m + A[0] * a + D[0] * k; d[i + 1] = W[1] * b + M[1] * m + A[1] * a + D[1] * k; d[i + 2] = W[2] * b + M[2] * m + A[2] * a + D[2] * k; d[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  const n = String(number || ''); if (!n) return c;
  g.fillStyle = colours.numFill || colours.dark || '#16181b'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (const r of numbers) {   // r: { x, y (centre, mask pixels), h: [digit height for 1, 2, 3 digits] }
    const dh = r.h[Math.min(n.length, 3) - 1] * scale, px = dh / 0.7;
    g.font = `italic 800 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(n, r.x * scale, r.y * scale + dh / 2);
  }
  return c;
}
