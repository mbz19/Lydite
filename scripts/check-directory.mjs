// Phase-5 check: Directory loads with no layout shift; pagination, filters, search and sort (nulls last) run client-side.
import puppeteer from 'puppeteer-core';
const base = process.env.BASE ?? 'http://localhost:4173';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.evaluateOnNewDocument(() => {
  window.__cls = 0;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
});
let requests = 0;
page.on('request', (r) => {
  if (r.resourceType() === 'document') requests++;
});
await page.goto(base + '/directory', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 800));
const fails = [];
const status = () => page.$eval('nav[aria-label="Directory pages"] p', (e) => e.textContent);
const names = () =>
  page.$$eval('tbody th[scope=row] span.min-w-0 > span:last-child', (els) =>
    els.map((e) => e.textContent.trim()),
  );
const cls = await page.evaluate(() => window.__cls);
if (cls > 0.01) fails.push(`CLS ${cls}`);
const s0 = await status();
if (!/Showing 1–50 of 468/.test(s0)) fails.push(`initial status: ${s0}`);
const first = await names();
if (first[0] !== 'Lydite') fails.push(`pinned first: ${first[0]}`);

// Pagination
await page.click('xpath/.//button[contains(., "Next")]');
const s1 = await status();
if (!/Showing 51–100 of 468/.test(s1)) fails.push(`page 2: ${s1}`);
await page.click('xpath/.//button[contains(., "Previous")]');

// Source = Banks
await page.select('select:nth-of-type(1)', 'banks');
const sb = await status();
const banks = await page.$$eval('tbody tr', (rows) => rows.length);
console.log('banks:', sb, banks);
await page.select('select:nth-of-type(1)', 'all');

// Search
await page.type('input[type=search][placeholder="Find a company"]', 'stripe');
const st = await names();
if (!st.some((n) => n.startsWith('Stripe'))) fails.push(`search stripe: ${st.join(',')}`);
await page.$eval('input[type=search][placeholder="Find a company"]', (e) => {
  e.value = '';
});
await page.click('input[type=search][placeholder="Find a company"]', { clickCount: 3 });
await page.keyboard.press('Backspace');
await page.type('input[type=search][placeholder="Find a company"]', ' ');
await page.keyboard.press('Backspace');

// Sort by funding: desc then asc; empty cells must be last both ways.
for (const dir of ['desc', 'asc']) {
  await page.click('xpath/.//th//button[contains(., "Funding / Assets")]');
  // The pinned Lydite row always stays on top, so skip it.
  const cells = (
    await page.$$eval('tbody tr td:nth-child(3)', (tds) => tds.map((t) => t.textContent.trim()))
  ).slice(1);
  // Walk all pages
  let all = [...cells];
  for (;;) {
    const next = await page.$('xpath/.//button[contains(., "Next")][not(@disabled)]');
    if (!next) break;
    await next.click();
    all = all.concat(
      await page.$$eval('tbody tr td:nth-child(3)', (tds) => tds.map((t) => t.textContent.trim())),
    );
  }
  const empty = (t) => /Not public|Not yet sourced/.test(t);
  const firstEmpty = all.findIndex(empty);
  const valueAfterEmpty = all.slice(firstEmpty).some((t) => !empty(t));
  console.log(
    `sort funding ${dir}: ${all.length} rows; first=${all[0].slice(0, 30)}; first empty at ${firstEmpty}`,
  );
  if (all.length !== 467) fails.push(`sorted row count ${all.length}`);
  if (valueAfterEmpty) fails.push(`nulls not last (${dir})`);
  await page.click('xpath/.//button[contains(., "Previous")]').catch(() => {});
  // back to page 1
  while (await page.$('xpath/.//button[contains(., "Previous")][not(@disabled)]'))
    await page.click('xpath/.//button[contains(., "Previous")]');
}
if (requests !== 1) fails.push(`full page navigations: ${requests}`);
console.log(JSON.stringify({ cls, fails }));
await browser.close();
process.exit(fails.length ? 1 : 0);
