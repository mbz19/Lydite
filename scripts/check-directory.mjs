// Phase-5 check against the served build (`pnpm start`), for /directory and /deals:
// no layout shift on load; pagination, every filter, search and every column's sort run client-side
// (one document load per page); empty values sort last in both directions; Map shows its placeholder.
import puppeteer from 'puppeteer-core';

const base = process.env.BASE ?? 'http://localhost:4173';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const fails = [];
const fail = (m) => {
  fails.push(m);
  console.log('  FAIL', m);
};
const EMPTY = /^(Not public|Not yet sourced|—)/;

async function open(path) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  let docs = 0;
  page.on('request', (r) => {
    if (r.resourceType() === 'document') docs++;
  });
  await page.goto(base + path, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 800));
  const cls = await page.evaluate(() => window.__cls);
  console.log(`${path}: CLS ${cls}`);
  if (cls > 0.01) fail(`${path} CLS ${cls}`);
  return { page, docs: () => docs };
}

const col = (page, n) =>
  page.$$eval(`tbody tr > :nth-child(${n})`, (els) => els.map((e) => e.textContent.trim()));
const sortBtn = (label) => `xpath/.//thead//button[normalize-space(text())="${label}"]`;
const sortState = (page, label) => page.$eval(`${sortBtn(label)}/..`, (th) => th.getAttribute('aria-sort'));
const clickChip = (page, group, label) =>
  page.click(`xpath/.//div[@aria-label="${group}"]/button[normalize-space(text())="${label}"]`);
async function clearBox(page, sel) {
  const len = await page.$eval(sel, (e) => e.value.length);
  await page.focus(sel);
  for (let k = 0; k < len; k++) await page.keyboard.press('Backspace');
}
function nullsLast(cells, what) {
  const first = cells.findIndex((t) => EMPTY.test(t));
  if (first >= 0 && cells.slice(first).some((t) => !EMPTY.test(t)))
    fail(`${what}: a value sorts after an empty cell`);
  return first;
}

// ---------------- Directory ----------------
{
  const { page, docs } = await open('/directory');
  const index = await (await fetch(base + '/data/directory.json')).json();
  const status = () => page.$eval('nav[aria-label="Directory pages"] p', (e) => e.textContent);
  const total = () => status().then((s) => Number((/of (\d+)/.exec(s) ?? [0, 0])[1]));
  const names = () =>
    page.$$eval('tbody th[scope=row] span.min-w-0 > span:last-child', (els) =>
      els.map((e) => e.textContent.trim()),
    );

  const s0 = await status();
  if (!/Showing 1–50 of 468/.test(s0)) fail(`initial status: ${s0}`);
  if (index.length !== 468) fail(`index has ${index.length} rows`);
  if ((await names())[0] !== 'Lydite') fail('Lydite is not pinned first');

  // Pagination
  await page.click('xpath/.//button[contains(., "Next")]');
  if (!/Showing 51–100 of 468/.test(await status())) fail(`page 2: ${await status()}`);
  if ((await names()).length !== 50) fail('page 2 does not show 50 rows');
  await page.click('xpath/.//button[contains(., "Previous")]');

  // Filters: each count must equal the count computed from the prebuilt index.
  const sel = (label, v) => page.select(`xpath/.//label[contains(., "${label}")]/select`, v);
  const checks = [
    ['Source', 'watchlist', (r) => r.isWatchlist],
    ['Source', 'yc', (r) => r.isYc],
    ['Source', 'banks', (r) => r.isBank],
    ...['consumer', 'business', 'mixed'].map((a) => ['Audience', a, (r) => r.audience === a]),
    ...['yes', 'limited', 'no', 'unknown'].map((a) => ['Consumer-facing', a, (r) => r.consumerFacing === a]),
  ];
  for (const [label, v, pred] of checks) {
    await sel(label, v);
    const want = index.filter(pred).length;
    const got = /No companies/.test(await status()) ? 0 : await total();
    console.log(`  ${label}=${v}: ${got} (index ${want})`);
    if (got !== want) fail(`${label}=${v}: ${got}, index says ${want}`);
    await sel(label, 'all');
  }
  await page.click('xpath/.//label[contains(., "AI-native")]/input');
  {
    const want = index.filter((r) => r.aiNative).length;
    const got = await total();
    console.log(`  AI-native: ${got} (index ${want})`);
    if (got !== want) fail(`AI-native: ${got}, index says ${want}`);
  }
  await page.click('xpath/.//label[contains(., "AI-native")]/input');
  // Segment chips: the chip's count and the table's count agree.
  const chips = await page.$$eval('div[aria-label="Filter by segment"] button', (bs) =>
    bs.map((b) => [b.childNodes[0].textContent.trim(), Number(b.querySelector('.count')?.textContent)]),
  );
  for (const [label, count] of chips.slice(1)) {
    await clickChip(page, 'Filter by segment', label);
    const got = /No companies/.test(await status()) ? 0 : await total();
    if (got !== count) fail(`segment ${label}: table ${got}, chip ${count}`);
  }
  console.log(`  ${chips.length - 1} segment chips match their counts`);
  await clickChip(page, 'Filter by segment', 'All');

  // Search
  const box = 'input[type=search][placeholder="Find a company"]';
  await page.type(box, 'stripe');
  if (!(await names()).some((n) => n.startsWith('Stripe'))) fail('search "stripe" misses Stripe');
  await clearBox(page, box);
  if ((await total()) !== 468) fail('clearing search does not restore 468');

  // Sort every column both ways, across every page; empty cells last; row count intact.
  const cols = [
    'Company',
    'Segment',
    'Funding / Assets',
    'Last round',
    'Named partners/customers',
    'HQ',
    'Founded',
  ];
  for (const [i, label] of cols.entries()) {
    for (const dir of ['descending', 'ascending']) {
      while ((await sortState(page, label)) !== dir) await page.click(sortBtn(label));
      let cells = [];
      for (;;) {
        cells = cells.concat(await col(page, i + 1));
        const next = await page.$('xpath/.//button[contains(., "Next")][not(@disabled)]');
        if (!next) break;
        await next.click();
      }
      if (cells.length !== 468) fail(`${label} ${dir}: ${cells.length} rows`);
      if (!cells[0].includes('Lydite') && i === 0) fail(`${label} ${dir}: Lydite not pinned`);
      const rest = cells.slice(1);
      const firstEmpty = nullsLast(rest, `Directory ${label} ${dir}`);
      if (label === 'Founded') {
        const yrs = rest.filter((t) => /^\d{4}$/.test(t)).map(Number);
        const ok = yrs.every((y, k) => !k || (dir === 'ascending' ? yrs[k - 1] <= y : yrs[k - 1] >= y));
        if (!ok) fail(`Founded ${dir} out of order`);
      }
      console.log(
        `  sort ${label} ${dir}: first empty at ${firstEmpty < 0 ? 'none' : `${firstEmpty + 1}/467`}`,
      );
      while (await page.$('xpath/.//button[contains(., "Previous")][not(@disabled)]'))
        await page.click('xpath/.//button[contains(., "Previous")]');
    }
  }

  // Map toggle
  await page.click('xpath/.//div[@aria-label="View"]/button[.="Map"]');
  if (!(await page.$('xpath/.//p[.="US map coming with the pipeline"]')))
    fail('Directory map placeholder missing');
  await page.click('xpath/.//div[@aria-label="View"]/button[.="Table"]');

  if (docs() !== 1) fail(`Directory: ${docs()} document loads (expected 1)`);
  await page.close();
}

// ---------------- Deals ----------------
{
  const { page, docs } = await open('/deals');
  const rowCount = () => page.$$eval('tbody tr', (r) => r.length);
  const n = await rowCount();
  console.log(`  ${n} deals`);
  const cols = ['Date', 'Company', 'Segment', 'Type', 'Round / Detail', 'Amount', 'Valuation', 'Investors'];
  for (const [i, label] of cols.entries()) {
    for (const dir of ['descending', 'ascending']) {
      while ((await sortState(page, label)) !== dir) await page.click(sortBtn(label));
      const cells = await col(page, i + 1);
      if (cells.length !== n) fail(`Deals ${label} ${dir}: ${cells.length} rows`);
      const firstEmpty = nullsLast(cells, `Deals ${label} ${dir}`);
      console.log(
        `  sort ${label} ${dir}: first empty at ${firstEmpty < 0 ? 'none' : `${firstEmpty + 1}/${n}`}`,
      );
    }
  }
  for (const group of ['Filter by segment', 'Filter by deal type']) {
    const chips = await page.$$eval(`div[aria-label="${group}"] button`, (bs) =>
      bs.map((b) => [
        b.childNodes[0].textContent.trim(),
        Number(b.querySelector('.count')?.textContent ?? -1),
      ]),
    );
    for (const [label, count] of chips.slice(1)) {
      await clickChip(page, group, label);
      const got = await rowCount();
      if (got !== count) fail(`Deals ${group} ${label}: ${got} rows, chip says ${count}`);
    }
    await clickChip(page, group, 'All');
    console.log(`  ${group}: ${chips.length - 1} chips match their counts`);
  }
  const box = 'input[type=search][placeholder="Find a company"]';
  await page.type(box, 'halcyon');
  const hits = await col(page, 2);
  if (!hits.length || !hits.every((t) => t.includes('Halcyon')))
    fail(`Deals search "halcyon": ${hits.join(', ')}`);
  await clearBox(page, box);
  if ((await rowCount()) !== n) fail('Deals: clearing search does not restore every row');
  await page.click('xpath/.//div[@aria-label="View"]/button[.="Map"]');
  if (!(await page.$('xpath/.//p[.="US map coming with the pipeline"]')))
    fail('Deals map placeholder missing');
  await page.click('xpath/.//div[@aria-label="View"]/button[.="Table"]');
  if (docs() !== 1) fail(`Deals: ${docs()} document loads (expected 1)`);
  await page.close();
}

console.log(JSON.stringify({ fails }));
await browser.close();
process.exit(fails.length ? 1 : 0);
