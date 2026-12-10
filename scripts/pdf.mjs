// Renders each book's print edition to dist/<id>/<id>-print.pdf from the built page,
// so the PDF always matches the web version. Run after build. Needs Playwright.
// Usage: node scripts/pdf.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const ids = fs.readdirSync(dist).filter(d => fs.existsSync(path.join(dist, d, 'index.html')) && fs.existsSync(path.join(dist, d, '..', 'assets')) && !['about', 'assets'].includes(d));
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
for (const id of ids) {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(dist, id, 'index.html')).href + '#print-edition');
  await page.waitForSelector('#print .sec');
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(dist, id, `${id}-print.pdf`);
  await page.pdf({ path: out, format: 'Letter', margin: { top: '0.7in', bottom: '0.7in', left: '0.75in', right: '0.75in' }, printBackground: false });
  await page.close();
  console.log(`wrote ${path.relative(path.dirname(dist), out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
}
await browser.close();
