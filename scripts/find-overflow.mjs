// Debug helper: lists elements that reach past the viewport, with their nearest clipping ancestor.
// Usage: node scripts/find-overflow.mjs <path> [width]
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: Number(process.argv[3] ?? 375), height: 800 });
await page.goto('http://localhost:4173' + (process.argv[2] ?? '/'), { waitUntil: 'networkidle0' });
const r = await page.evaluate(() => {
  const W = document.documentElement.clientWidth;
  const out = [`scrollWidth=${document.documentElement.scrollWidth} clientWidth=${W}`];
  const name = (e) => `${e.tagName}.${String(e.className?.baseVal ?? e.className).slice(0, 60)}`;
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.right <= W + 1) continue;
    let p = el.parentElement,
      clip = null;
    while (p && p !== document.body) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflow !== 'visible') {
        clip = p;
        break;
      }
      p = p.parentElement;
    }
    const key = clip ? name(clip) : 'NONE';
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(`${name(el)} right=${Math.round(b.right)} clip=${key} pos=${getComputedStyle(el).position}`);
  }
  return out;
});
console.log(r.join('\n'));
await browser.close();
