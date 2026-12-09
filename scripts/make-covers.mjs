// Generates on-brand placeholder post covers: white field, an ink grid of small squares, one gold streak.
// Usage: node scripts/make-covers.mjs <slug> [<slug>...]   → public/posts/<slug>.svg
import { writeFileSync, mkdirSync } from 'node:fs';

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () =>
    ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

function cover(slug) {
  const W = 1200,
    H = 750,
    cell = 30,
    size = 18;
  const r = rng(slug);
  const cols = W / cell,
    rows = H / cell;
  const ox = (cell - size) / 2;
  let squares = '';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      // Density rises toward the lower right, like a chart rising out of the stone.
      const p = 0.08 + 0.55 * ((x / cols) * 0.6 + (y / rows) * 0.4) ** 2;
      if (r() < p) {
        const o = r() < 0.25 ? 0.35 : 1;
        squares += `<rect x="${x * cell + ox}" y="${y * cell + ox}" width="${size}" height="${size}" rx="2" fill="#14120E" fill-opacity="${o}"/>`;
      }
    }
  }
  const x1 = 120 + r() * 200,
    y1 = H - 120 - r() * 80,
    x2 = W - 180 - r() * 200,
    y2 = 120 + r() * 120;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Lydite cover">` +
    `<rect width="${W}" height="${H}" fill="#FFFFFF"/>${squares}` +
    `<line x1="${x1.toFixed(0)}" y1="${y1.toFixed(0)}" x2="${x2.toFixed(0)}" y2="${y2.toFixed(0)}" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round"/>` +
    `<line x1="${x1.toFixed(0)}" y1="${y1.toFixed(0)}" x2="${x2.toFixed(0)}" y2="${y2.toFixed(0)}" stroke="#E3B21B" stroke-width="18" stroke-linecap="round"/></svg>\n`
  );
}

mkdirSync('public/posts', { recursive: true });
for (const slug of process.argv.slice(2)) {
  writeFileSync(`public/posts/${slug}.svg`, cover(slug));
  console.log(`public/posts/${slug}.svg`);
}
