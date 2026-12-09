// Viewport-accurate screenshots of the built site with the locally installed Chrome.
// Usage: node scripts/shots.mjs <outdir> <width> <path> [<path>...]   (FULL=1 for full page)
import puppeteer from 'puppeteer-core';
const [outdir, width, ...paths] = process.argv.slice(2);
const base = process.env.BASE ?? 'http://localhost:4173';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: Number(width), height: Number(process.env.H ?? 900), deviceScaleFactor: 1 });
for (const p of paths) {
  await page.goto(base + p, { waitUntil: 'networkidle0' });
  if (process.env.CLICK) {
    await page.click(process.env.CLICK);
    await new Promise((r) => setTimeout(r, 300));
  }
  const name = `${outdir}/${width}${p.replace(/\//g, '_') || '_home'}.png`;
  await page.screenshot({ path: name, fullPage: process.env.FULL === '1' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(name, overflow > 0 ? `HORIZONTAL OVERFLOW ${overflow}px` : 'ok');
}
await browser.close();
