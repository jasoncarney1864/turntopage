// Checks every book file for mistakes that would strand a reader.
// Usage: node scripts/check.mjs            (exits 1 if any book has an error)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GRADES = ['good', 'okay', 'bad'];

export function checkBook(b, file = '') {
  const errors = [], warnings = [];
  const err = m => errors.push(m), warn = m => warnings.push(m);
  const str = v => typeof v === 'string' && v.trim() !== '';

  for (const f of ['id', 'exam', 'vendor', 'title', 'tagline', 'blurb']) if (!str(b[f])) err(`missing "${f}"`);
  if (str(b.id) && !/^[a-z0-9][a-z0-9-]*$/.test(b.id)) err(`id "${b.id}" must be lowercase letters, digits and dashes (it becomes the web address)`);
  if (file && str(b.id) && path.basename(file, '.json') !== b.id) err(`file name must match id "${b.id}"`);
  for (const g of GRADES) if (!Number.isFinite(b.points?.[g])) err(`points.${g} must be a number`);
  if (!Array.isArray(b.stations) || !b.stations.length) err('needs at least one station');
  if (!Array.isArray(b.sections) || !b.sections.length) err('needs at least one section');
  if (!b.outcomes || typeof b.outcomes !== 'object') err('needs outcomes');
  if (errors.length) return { errors, warnings };

  const stations = new Set();
  for (const s of b.stations) {
    if (!str(s.id) || !str(s.label)) err(`station needs id and label: ${JSON.stringify(s)}`);
    if (stations.has(s.id)) err(`duplicate station "${s.id}"`);
    stations.add(s.id);
  }
  for (const [k, o] of Object.entries(b.outcomes)) {
    if (!stations.has(o.station)) err(`outcome "${k}" points at unknown station "${o.station}"`);
    if (!GRADES.includes(o.grade)) err(`outcome "${k}" has grade "${o.grade}", expected good, okay or bad`);
    if (!str(o.concept) || !str(o.why)) err(`outcome "${k}" needs concept and why`);
    if (o.points !== undefined && !Number.isFinite(o.points)) err(`outcome "${k}" points must be a number`);
  }

  const byId = new Map();
  for (const s of b.sections) {
    if (!str(s.id)) { err('section without id'); continue; }
    if (byId.has(s.id)) err(`duplicate section "${s.id}"`);
    byId.set(s.id, s);
  }
  const usedOutcomes = new Set(), usedStations = new Set();
  const finals = b.sections.filter(s => s.final), ends = b.sections.filter(s => s.ending);
  for (const s of b.sections) {
    const where = `section "${s.id}"`;
    if (!str(s.title)) err(`${where} needs a title`);
    if (!Array.isArray(s.text) || !s.text.length || !s.text.every(t => str(t) || (str(t?.code) && str(t?.say)))) err(`${where} needs text paragraphs; a code block needs both "code" and "say"`);
    const kinds = [!!s.choices, !!s.final, !!s.ending].filter(Boolean).length;
    if (kinds === 0) err(`${where} is a dead end: it has no choices and is not the final section or an ending`);
    if (kinds > 1) err(`${where} mixes choices, final and ending; pick one`);
    if (s.station !== undefined && !stations.has(s.station)) err(`${where} is on unknown station "${s.station}"`);
    if (s.choices && !s.station) err(`${where} has choices but no station, so the map cannot show where the reader is`);
    if (s.ending && !Number.isFinite(s.ending.min)) err(`${where} ending needs a numeric min score`);
    const seen = new Set();
    for (const c of s.choices || []) {
      if (!str(c.text)) err(`${where} has a choice without text`);
      if (c.code !== undefined && !str(c.code)) err(`${where} has a choice with empty code`);
      if (!byId.has(c.to)) err(`${where} has a choice leading to unknown section "${c.to}"`);
      else if (byId.get(c.to).ending) err(`${where} jumps straight to ending "${c.to}"; endings are chosen by score from the final section`);
      if (c.outcome !== undefined) {
        if (!b.outcomes[c.outcome]) err(`${where} uses unknown outcome "${c.outcome}"`);
        else usedStations.add(b.outcomes[c.outcome].station);
        if (seen.has(c.outcome)) err(`${where} uses outcome "${c.outcome}" twice, so the debrief cannot tell the choices apart`);
        seen.add(c.outcome); usedOutcomes.add(c.outcome);
      }
    }
    if (s.choices && s.choices.length > 1 && s.choices.some(c => c.outcome === undefined)) warn(`${where} offers several choices but not all are graded`);
  }
  if (finals.length !== 1) err(`expected exactly one final section, found ${finals.length}`);
  if (!ends.length) err('needs at least one ending');
  if (new Set(ends.map(e => e.ending.min)).size !== ends.length) err('two endings share the same min score');
  for (const k of Object.keys(b.outcomes)) if (!usedOutcomes.has(k)) warn(`outcome "${k}" is never used`);
  for (const s of stations) if (!usedStations.has(s)) warn(`station "${s}" has no graded choice`);
  if (errors.length) return { errors, warnings };

  // Walk the story from the first section. Every section must be reachable and
  // every route must be able to arrive at the final section. A story may loop back
  // (a wrong turn that returns the reader to the same decision), but going round a
  // loop must never gain points, or a reader could farm the score.
  const pts = k => b.outcomes[k].points ?? b.points[b.outcomes[k].grade];
  const start = b.sections[0].id, state = new Map(), memo = new Map(), back = [];
  const isBack = (from, c) => back.some(e => e.from === from && e.c === c);
  const walk = id => { // [lowest, highest] score from here to the final section, not counting laps round a loop
    if (memo.has(id)) return memo.get(id);
    state.set(id, 1);
    const s = byId.get(id);
    let r;
    if (s.final) r = [0, 0];
    else {
      let lo = Infinity, hi = -Infinity;
      for (const c of s.choices) {
        if (state.get(c.to) === 1) { back.push({ from: id, c }); continue; }
        const [a, z] = walk(c.to), p = c.outcome ? pts(c.outcome) : 0;
        lo = Math.min(lo, a + p); hi = Math.max(hi, z + p);
      }
      r = [lo, hi];
    }
    state.set(id, 2); memo.set(id, r);
    return r;
  };
  const [lo, hi] = walk(start);
  const canFinish = new Set([finals[0].id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const s of b.sections) if (!canFinish.has(s.id) && s.choices?.some(c => canFinish.has(c.to))) { canFinish.add(s.id); grew = true; }
  }
  for (const s of b.sections) {
    if (s.ending) continue;
    if (!memo.has(s.id)) err(`section "${s.id}" cannot be reached from the start`);
    else if (!canFinish.has(s.id)) err(`section "${s.id}" can never reach the final section`);
  }
  // Best score a reader can collect travelling from one section to another, loops excluded.
  const best = (from, to, seen = new Map()) => {
    if (from === to) return 0;
    if (seen.has(from)) return seen.get(from);
    let m = -Infinity;
    for (const c of byId.get(from).choices || []) {
      if (isBack(from, c)) continue;
      m = Math.max(m, best(c.to, to, seen) + (c.outcome ? pts(c.outcome) : 0));
    }
    seen.set(from, m);
    return m;
  };
  for (const e of back) {
    const gain = best(e.c.to, e.from) + (e.c.outcome ? pts(e.c.outcome) : 0);
    if (gain > 0) err(`the loop from "${e.from}" back to "${e.c.to}" can gain ${gain} points per lap, so the score has no ceiling`);
  }
  if (errors.length) return { errors, warnings };

  // Each ending needs a score that some route can actually produce.
  const sorted = ends.slice().sort((x, y) => y.ending.min - x.ending.min);
  sorted.forEach((e, i) => {
    const top = i === 0 ? Infinity : sorted[i - 1].ending.min - 1;
    const bottom = i === sorted.length - 1 ? -Infinity : e.ending.min;
    if (bottom > hi || top < lo) err(`ending "${e.id}" can never happen: scores run from ${lo} to ${hi}`);
  });
  return { errors, warnings, stats: { sections: b.sections.length, decisions: b.sections.filter(s => s.choices?.some(c => c.outcome)).length, endings: ends.length, loops: back.length, lowest: lo, highest: hi } };
}

export function loadBooks() {
  const dir = path.join(root, 'books');
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => {
    const file = path.join(dir, f);
    return { file, book: JSON.parse(fs.readFileSync(file, 'utf8')) };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = false;
  for (const { file, book } of loadBooks()) {
    const { errors, warnings, stats } = checkBook(book, file);
    const name = path.relative(root, file);
    for (const w of warnings) console.log(`warning  ${name}: ${w}`);
    for (const e of errors) console.log(`ERROR    ${name}: ${e}`);
    if (errors.length) failed = true;
    else console.log(`ok       ${name}: ${stats.sections} sections, ${stats.decisions} decisions, ${stats.endings} endings, ${stats.loops} loop-backs, scores ${stats.lowest} to ${stats.highest}`);
  }
  process.exit(failed ? 1 : 0);
}
