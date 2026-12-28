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
<link rel="icon" href="${up}assets/favicon.svg" type="image/svg+xml">
<link rel="icon" href="${up}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${up}assets/apple-touch-icon.png">
<link rel="preload" href="${up}assets/fonts/figtree-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}assets/style.css">
<link rel="stylesheet" href="${up}assets/books.css">
</head>`;
// The mark: a page with a turned corner and a path that forks.
const mark = fs.readFileSync(path.join(root, 'src', 'logo.svg'), 'utf8').replace('<svg ', '<svg class="mark" ').replace(' role="img" aria-label="Turn to Page"', ' aria-hidden="true"').replace('<rect width="64" height="64" rx="14" fill="#0b5c73"/>', '<rect width="64" height="64" rx="14" fill="rgb(255 255 255 / .14)"/>').replaceAll('#0b5c73', 'var(--band)').trim();
// Shelf header art: one line of stations with a fork, echoing the route map inside each book.
const hero = `<svg class="hero" viewBox="0 0 360 96" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 62h112c26 0 30-36 56-36h164" opacity=".9"/><path d="M126 62h88c22 0 26 20 48 20h84" opacity=".45"/></g><g fill="var(--band)" stroke="#fff" stroke-width="4"><circle cx="14" cy="62" r="7"/><circle cx="70" cy="62" r="7"/><circle cx="238" cy="26" r="7"/><circle cx="294" cy="26" r="7"/><circle cx="346" cy="26" r="7"/></g><g fill="var(--band)" stroke="#fff" stroke-width="4" opacity=".55"><circle cx="262" cy="82" r="6"/><circle cx="346" cy="82" r="6"/></g><circle cx="126" cy="62" r="13" fill="none" stroke="#ff5a3c" stroke-width="4"/><circle cx="126" cy="62" r="8" fill="#ff5a3c"/></svg>`;
// Shelf icons a book can name with "icon". Unknown or missing names fall back to "book".
const ICONS = {
  key: '<circle cx="8" cy="8" r="4.5"/><path d="M11.2 11.2L20 20M16.5 16.5l2.5-2.5M13.800 13.800l2-2"/>',
  book: '<path d="M4 6.500c3-1.5 6-1.5 8 0v12c-2-1.5-5-1.5-8 0zM20 6.500c-3-1.5-6-1.5-8 0v12c2-1.5 5-1.5 8 0z"/>',
  vending: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8 6.5h5M8 10h5M8 13.5h5M8 17.5h5M16 6.5v3"/><circle cx="16" cy="13" r=".8" fill="currentColor"/>',
  landing: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6.500v8M8.5 11.500l3.5 3.5 3.5-3.500M8 18h8"/>',
  pipeline: '<path d="M12 12c-1.8-2.7-3.3-4-5.2-4a4 4 0 1 0 0 8c1.9 0 3.4-1.3 5.2-4zm0 0c1.8 2.7 3.3 4 5.2 4a4 4 0 1 0 0-8c-1.9 0-3.4 1.3-5.2 4z"/>',
  network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M12 7.500V12M12 12l-5.5 4M12 12l5.5 4"/>',
  shield: '<path d="M12 3.500l7 2.500v5.500c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2.2 2.200L15 10.5"/>',
  blueprint: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 11h9M13 4v9M13 16v4M16 11h4"/>',
  pulse: '<path d="M3 12.500h4l2.200-5.500 4 11 2.300-5.500H21"/>',
  radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5" opacity=".6"/><path d="M12 12l6-6"/><circle cx="15.5" cy="15" r="1.2" fill="currentColor"/>',
  pause: '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M10 8v5M14 8v5"/>',
  umbrella: '<path d="M3 12.500a9 9 0 0 1 18 0z"/><path d="M12 3.500V2M12 12.500V19a2 2 0 0 0 4 0"/>',
  cluster: '<path d="M12 3l7.8 4.500v9L12 21l-7.8-4.500v-9z"/><path d="M12 3v18M4.2 7.500l15.6 9M19.8 7.500l-15.6 9" opacity=".6"/>',
};
const icon = name => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(ICONS[name] || ICONS.book).replace(/(\d)00\b/g, '$1').replace(/\.(\d)0\b/g, '.$1')}</svg>`;
const foot = up => `<footer class="foot"><div>${esc(site.disclaimer)} <a href="${up}about/">About this site</a></div></footer>`;

// Shelf
write('index.html', `${head(site.name, site.tagline, '')}
<body>
<header class="band"><div class="top"><div class="brand">${mark}<div><h1>${esc(site.name)}</h1><p>${esc(site.tagline)}</p></div></div>${hero}</div></header>
<div class="wrap">
<p class="prose">${esc(site.intro)}</p>
<ul class="shelf">
${books.map(b => `<li><a class="book b-${b.id}" href="${b.id}/"><div class="spine"><div><div class="exam">${esc(b.vendor)} ${esc(b.exam)}</div><h2>${esc(b.title)}</h2></div>${icon(b.icon)}</div><div class="body"><p>${esc(b.blurb)}</p><div class="facts">${b.stats.sections} sections · ${b.stats.decisions} decisions · ${b.stats.endings} endings</div></div></a></li>`).join('\n')}
</ul>
</div>
${foot('')}
</body>
</html>
`);

// About
write('about/index.html', `${head('About · ' + site.name, site.tagline, '../')}
<body>
<header class="band"><div class="top"><div><a class="home" href="../">${mark}All books</a><h1>About</h1><p>${esc(site.tagline)}</p></div></div></header>
<div class="wrap"><div class="prose">
<p>${esc(site.intro)}</p>
<h2>How a book works</h2>
<p>Start at section 1 and pick what you would do. Some choices are good, some are okay but could be better, and some are bad. The story carries on either way, and your score picks one of several endings. The ending lists every choice you made with the concept behind it and why it was graded that way.</p>
<p>Turn on Coach mode to see the grade and the reason right after each choice. Leave it off to find out at the end.</p>
<p>Turn on Expert mode to hide the choices until you ask for them. Answer out loud first, then see whether your answer is there. It stays on for every book until you turn it off. Narration recorded for a decision still reads the choices aloud, so stop listening on those pages if you want to answer unaided.</p>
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
      <a class="home" href="../">${mark}All books</a>
      <h1>${esc(b.title)}</h1>
      <p>${esc(b.tagline)}</p>
    </div>
    <div class="ctl">
      <button class="btn" id="listenBtn" aria-pressed="false" hidden title="Have each section read aloud">Listen</button>
      <button class="btn" id="coachBtn" aria-pressed="false" title="Show the grade and reason right after each choice">Coach mode</button>
      <button class="btn" id="expertBtn" aria-pressed="false" title="Hide the choices until you have come up with your own answer">Expert mode</button>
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
