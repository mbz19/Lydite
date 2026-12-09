// Screenshot an element's area after focusing it (checks keyboard-visible tooltips).
import puppeteer from 'puppeteer-core';
const [out, path, selector] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto('http://localhost:4173' + path, { waitUntil: 'networkidle0' });
await page.focus(selector);
const el = await page.$(selector);
const b = await el.boundingBox();
await page.screenshot({
  path: out,
  clip: { x: Math.max(0, b.x - 20), y: Math.max(0, b.y - 20), width: 420, height: 240 },
});
await browser.close();
