// Newsletter bar check: the bar has no dismiss button; subscribing from it shows a thank-you line,
// and on reload the bar stays hidden with no flash and no layout shift.
// The form is pointed at a local iframe first, so no request ever reaches Buttondown.
import puppeteer from 'puppeteer-core';
const base = process.env.BASE ?? 'http://localhost:4173';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
await page.goto(base + '/', { waitUntil: 'networkidle0' });
const fails = [];
if (await page.$('button[aria-label="Dismiss newsletter signup"]'))
  fails.push('dismiss button still present');
if (!(await page.$('.nlbar [role="radiogroup"]'))) fails.push('Daily/Weekly toggle missing');

await page.evaluate(() => {
  const f = document.querySelector('.nlbar form');
  const sink = document.createElement('iframe');
  sink.name = 'sink';
  sink.style.display = 'none';
  document.body.appendChild(sink);
  f.target = 'sink';
  f.action = '/__sink';
});
await page.type('#nl-email', 'test@example.com');
await page.click('.nlbar button[type="submit"]');
await page
  .waitForSelector('.nlbar [role="status"]', { timeout: 3000 })
  .catch(() => fails.push('no thank-you message'));
const stored = await page.evaluate(() => localStorage.getItem('lydite:subscribed'));
if (stored !== '1') fails.push(`localStorage flag: ${stored}`);

await page.evaluateOnNewDocument(() => {
  window.__cls = 0;
  window.__barSeen = false;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  const check = () => {
    const b = document.querySelector('.nlbar');
    if (b && getComputedStyle(b).display !== 'none') window.__barSeen = true;
  };
  new MutationObserver(check).observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', check);
});
await page.reload({ waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 500));
const r = await page.evaluate(() => ({
  cls: window.__cls,
  barSeen: window.__barSeen,
  attr: document.documentElement.dataset.nlbar,
}));
if (r.barSeen) fails.push('bar flashed after subscribing');
if (r.cls > 0.001) fails.push(`CLS ${r.cls}`);
if (r.attr !== 'hidden') fails.push('html[data-nlbar] not hidden');

// A visitor who only dismissed the bar under the old version sees it again.
const fresh = await browser.createBrowserContext();
const p2 = await fresh.newPage();
await p2.goto(base + '/', { waitUntil: 'domcontentloaded' });
await p2.evaluate(() => localStorage.setItem('lydite:nlbar', 'hidden'));
await p2.reload({ waitUntil: 'networkidle0' });
const visible = await p2.$eval('.nlbar', (b) => getComputedStyle(b).display !== 'none');
if (!visible) fails.push('old dismiss flag still hides the bar');

console.log(JSON.stringify({ ...r, fails }));
await browser.close();
process.exit(fails.length ? 1 : 0);
