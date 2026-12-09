// Screenshot one element (e.g. a home section) of the served build.
// Usage: node scripts/shot-section.mjs <out.png> <path> <selector> [width]
import puppeteer from 'puppeteer-core';
const [out, path, selector, width = '1280'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: Number(width), height: 900 });
await page.goto('http://localhost:4173' + path, { waitUntil: 'networkidle0' });
const el = await page.$(selector);
await el.screenshot({ path: out });
await browser.close();
