// Phase-7 check: Pagefind (built site) finds a seed story by its headline.
import puppeteer from 'puppeteer-core';
const base = process.env.BASE ?? 'http://localhost:4173';
const headline = process.argv[2] ?? 'Northwind Credit agrees to buy Tallow Data';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(base + '/', { waitUntil: 'networkidle0' });
const input = 'header input[type=search]';
await page.click(input);
await page.type(input, headline);
await page
  .waitForFunction(() => document.querySelectorAll('.pf-results a[href^="/news/"]').length > 0, {
    timeout: 8000,
  })
  .catch(() => {});
const results = await page.$$eval('.pf-results a', (as) =>
  as.map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim().slice(0, 90) })),
);
console.log(JSON.stringify(results.slice(0, 5), null, 1));
await page
  .screenshot({ path: process.env.SHOT ?? '/dev/null', clip: { x: 600, y: 60, width: 680, height: 460 } })
  .catch(() => {});
await browser.close();
const ok = results.length > 0 && results[0].text.includes(headline.slice(0, 30));
console.log(ok ? 'search ok' : 'search FAILED');
process.exit(ok ? 0 : 1);
