// Builds the static site into dist/ from books/*.json, site.json and src/.
// No dependencies. Usage: node scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBook, loadBooks } from './check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const site = JSON.parse(fs.readFileSync(path.join(root, 'site.json'), 'utf8'));
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const write = (rel, text) => { const f = path.join(dist, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

const books = loadBooks().map(({ file, book }) => {
  const { errors, stats } = checkBook(book, file);
  if (errors.length) { console.error(`${path.relative(root, file)} has errors; run "npm run check".`); process.exit(1); }
  return { ...book, stats };
});

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'src'), path.join(dist, 'assets'), { recursive: true });
fs.copyFileSync(path.join(root, 'staticwebapp.config.json'), path.join(dist, 'staticwebapp.config.json'));

// Each book may set its own line and band colours as [light, dark] pairs.
const hex = c => /^#[0-9a-f]{3,8}$/i.test(c);
const themeCss = books.map(b => {
  const vars = Object.entries(b.theme || {}).filter(([k, v]) => ['line', 'band'].includes(k) && Array.isArray(v) && v.length === 2 && v.every(hex))
    .map(([k, v]) => `--${k}:light-dark(${v[0]},${v[1]})`).join(';');
  return vars ? `.b-${b.id}{${vars}}` : '';
}).filter(Boolean).join('\n');
write('assets/books.css', themeCss + '\n');

const head = (title, desc, up) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<link rel="preload" href="${up}assets/fonts/figtree-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}assets/style.css">
<link rel="stylesheet" href="${up}assets/books.css">
</head>`;
const foot = up => `<footer class="foot"><div>${esc(site.disclaimer)} <a href="${up}about/">About this site</a></div></footer>`;

// Shelf
write('index.html', `${head(site.name, site.tagline, '')}
<body>
<header class="band"><div class="top"><div><h1>${esc(site.name)}</h1><p>${esc(site.tagline)}</p></div></div></header>
<div class="wrap">
<p class="prose">${esc(site.intro)}</p>
<ul class="shelf">
${books.map(b => `<li><a class="book b-${b.id}" href="${b.id}/"><div class="spine"><div class="exam">${esc(b.vendor)} ${esc(b.exam)}</div><h2>${esc(b.title)}</h2></div><div class="body"><p>${esc(b.blurb)}</p><div class="facts">${b.stats.sections} sections · ${b.stats.decisions} decisions · ${b.stats.endings} endings</div></div></a></li>`).join('\n')}
</ul>
</div>
${foot('')}
</body>
</html>
`);

// About
write('about/index.html', `${head('About · ' + site.name, site.tagline, '../')}
<body>
<header class="band"><div class="top"><div><a class="home" href="../">← All books</a><h1>About</h1><p>${esc(site.tagline)}</p></div></div></header>
<div class="wrap"><div class="prose">
<p>${esc(site.intro)}</p>
<h2>How a book works</h2>
<p>Start at section 1 and pick what you would do. Some choices are good, some are okay but could be better, and some are bad. The story carries on either way, and your score picks one of several endings. The ending lists every choice you made with the concept behind it and why it was graded that way.</p>
<p>Turn on Coach mode to see the grade and the reason right after each choice. Leave it off to find out at the end.</p>
<h2>Print edition</h2>
<p>Every book has a print edition: numbered sections, “turn to” directions and a scorecard key at the back. Open it from the book, then print it or download the PDF.</p>
<h2>Your progress</h2>
<p>Your place in each book is saved in your own browser so you can come back to it. There are no accounts, no cookies and no tracking, and nothing you do here is sent anywhere.</p>
<h2>What this is not</h2>
<p>${esc(site.disclaimer)} Cloud products change often, so confirm anything critical in the vendor’s current documentation.</p>
</div></div>
${foot('../')}
</body>
</html>
`);

// One page per book, with the book data inlined for the reader engine.
for (const b of books) {
  const { stats, ...data } = b;
  data.disclaimer = site.disclaimer;
  // Narration is optional: only sections whose MP3 exists in audio/<id>/ get a Listen button.
  const audioDir = path.join(root, 'audio', b.id);
  data.audio = fs.existsSync(audioDir) ? b.sections.map(s => s.id).filter(id => fs.existsSync(path.join(audioDir, id + '.mp3'))) : [];
  for (const id of data.audio) { fs.mkdirSync(path.join(dist, b.id, 'audio'), { recursive: true }); fs.copyFileSync(path.join(audioDir, id + '.mp3'), path.join(dist, b.id, 'audio', id + '.mp3')); }
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  write(`${b.id}/index.html`, `${head(`${b.title} · ${b.exam} · ${site.name}`, b.tagline, '../').replace('<html lang="en">', `<html lang="en" class="b-${b.id}">`)}
<body>
<header class="band">
  <div class="top">
    <div>
      <a class="home" href="../">← All books</a>
      <h1>${esc(b.title)}</h1>
      <p>${esc(b.tagline)}</p>
    </div>
    <div class="ctl">
      <button class="btn" id="listenBtn" aria-pressed="false" hidden title="Have each section read aloud">Listen</button>
      <button class="btn" id="coachBtn" aria-pressed="false" title="Show the grade and reason right after each choice">Coach mode</button>
      <button class="btn" id="backBtn">Back</button>
      <button class="btn" id="restartBtn">Start over</button>
      <button class="btn" id="printBtn">Print edition</button>
    </div>
  </div>
</header>
<div class="mapwrap"><div class="fig" id="fig"><svg id="map" role="img" aria-label="${esc(b.mapLabel || 'Route map of your decisions')}"></svg></div></div>
<main id="play">
  <article class="page" id="page" aria-live="polite"></article>
  <aside class="side">
    <h3>Your trail</h3>
    <p class="hint" id="trailHint">Every choice you make is listed here. Grades stay hidden until the end unless coach mode is on.</p>
    <ol class="trail" id="trail"></ol>
  </aside>
</main>
<section id="print"></section>
${foot('../')}
<noscript><p style="padding:24px">This book needs JavaScript to turn the pages.</p></noscript>
<script type="application/json" id="book">${json}</script>
<script src="../assets/engine.js"></script>
</body>
</html>
`);
}
console.log(`built ${books.length} book(s) into dist/: ${books.map(b => b.id).join(', ')}`);
