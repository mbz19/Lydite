// Debug helper: for unclipped elements past the viewport, print their ancestor chain.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: Number(process.argv[3] ?? 375), height: 800 });
await page.goto('http://localhost:4173' + (process.argv[2] ?? '/'), { waitUntil: 'networkidle0' });
console.log(
  await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.right <= W + 1) continue;
      let p = el.parentElement,
        clipped = false;
      while (p && p !== document.body) {
        if (getComputedStyle(p).overflowX !== 'visible') {
          clipped = true;
          break;
        }
        p = p.parentElement;
      }
      if (clipped) continue;
      const chain = [];
      for (let e = el; e && e !== document.body; e = e.parentElement)
        chain.push(
          `${e.tagName}.${String(e.className).slice(0, 50)} [${Math.round(e.getBoundingClientRect().right)}]`,
        );
      return chain.slice(0, 8).join('\n  < ') + '\n text: ' + el.closest('li,div')?.textContent.slice(0, 80);
    }
  }),
);
await browser.close();
