// Responsive check on the served build: page-level horizontal overflow, elements that run off-screen or clip text,
// and layout shift during load (e.g. a font swap rewrapping text). Exits 1 on any finding.
// Usage: node scripts/check-responsive.mjs <path>...   (W=375,768,1280 by default; BASE=http://localhost:4173)
import puppeteer from 'puppeteer-core';
const base = process.env.BASE ?? 'http://localhost:4173';
const widths = (process.env.W ?? '375,768,1280').split(',').map(Number);
const paths = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => {
  window.__cls = 0;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
});
let failed = 0;
for (const w of widths) {
  await page.setViewport({ width: w, height: 900 });
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: 'networkidle0' });
    const r = await page.evaluate(() => {
      const vw = window.innerWidth;
      const doc = document.documentElement.scrollWidth - vw;
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        // inside an intentional horizontal scroller?
        let sc = el.parentElement,
          inScroller = false;
        while (sc) {
          const o = getComputedStyle(sc).overflowX;
          if (o === 'auto' || o === 'scroll') {
            inScroller = true;
            break;
          }
          sc = sc.parentElement;
        }
        if (!inScroller && rect.right > vw + 1 && cs.position !== 'fixed')
          bad.push(
            `offscreen ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(rect.right)}`,
          );
        // clipped text (hidden overflow with content wider than box, not ellipsis by design)
        if (
          (cs.overflowX === 'hidden' || cs.overflow === 'hidden') &&
          el.scrollWidth > el.clientWidth + 1 &&
          el.children.length === 0 &&
          cs.textOverflow !== 'ellipsis' &&
          !el.classList.contains('sr-only')
        )
          bad.push(`clipped ${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 40)}"`);
      }
      return { doc, cls: window.__cls, bad: [...new Set(bad)].slice(0, 6) };
    });
    const issues = [r.doc > 0 && `OVERFLOW ${r.doc}px`, r.cls > 0 && `CLS ${r.cls.toFixed(4)}`].filter(
      Boolean,
    );
    if (issues.length || r.bad.length) failed++;
    console.log(
      `${String(w).padEnd(5)} ${p.padEnd(60)} ${issues.join(' ') || 'ok'}${r.bad.length ? '\n      ' + r.bad.join('\n      ') : ''}`,
    );
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
