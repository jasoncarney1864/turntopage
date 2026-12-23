// Generates one narration MP3 per section with Azure AI Speech, into audio/<book>/.
// The files are committed and served as plain static files; readers never call Azure.
//
// Needs two environment variables (never commit them):
//   SPEECH_KEY     key of the Azure AI Speech resource
//   SPEECH_REGION  its region, e.g. westus2
//
// Usage:
//   node scripts/audio.mjs --book az-104 --voice en-US-AndrewMultilingualNeural
//   node scripts/audio.mjs --book az-104 --sample en-US-AvaMultilingualNeural,en-US-BrianMultilingualNeural
//
// A section is regenerated only when its text or the voice changed (see manifest.json),
// so re-running after an edit costs only the edited sections.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : undefined; };
const xml = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const ORD = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];

// What the narrator says for a section: title, story, then the choices if there is a real decision.
// A code block is read as its "say" line, and backticks are dropped. Code under a choice is not read:
// the choice text describes it.
export function script(s) {
  const plain = t => t.replaceAll('`', '');
  const parts = [{ text: plain(s.title), pause: 700 }, ...s.text.map(t => ({ text: plain(t.say ?? t), pause: 450 }))];
  const graded = (s.choices || []).some(c => c.outcome);
  if (graded) {
    parts.push({ text: 'Your choices.', pause: 500 });
    s.choices.forEach((c, i) => parts.push({ text: `${ORD[i] || i + 1}. ${plain(c.text)}`, pause: 600 }));
  }
  return parts;
}
export const ssml = (parts, voice) =>
  `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="${xml(voice)}">` +
  parts.map(p => `${xml(p.text)}<break time="${p.pause}ms"/>`).join('') + `</voice></speak>`;

async function speak(body, key, region) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'turntopage-audio' },
      body,
    });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if ((r.status === 429 || r.status >= 500) && attempt < 6) { await new Promise(f => setTimeout(f, 3000 * attempt)); continue; }
    throw new Error(`Speech service answered ${r.status} ${r.statusText}: ${(await r.text()).slice(0, 300)}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const key = process.env.SPEECH_KEY, region = process.env.SPEECH_REGION;
  const id = arg('book'), voice = arg('voice'), sample = arg('sample');
  if (!key || !region) { console.error('Set SPEECH_KEY and SPEECH_REGION first.'); process.exit(1); }
  if (!id || (!voice && !sample)) { console.error('Usage: node scripts/audio.mjs --book <id> --voice <name> | --sample <name,name>'); process.exit(1); }
  const book = JSON.parse(fs.readFileSync(path.join(root, 'books', id + '.json'), 'utf8'));

  if (sample) { // the first section in each voice, written to samples/ (not committed)
    const dir = path.join(root, 'samples'); fs.mkdirSync(dir, { recursive: true });
    for (const v of sample.split(',')) {
      const out = path.join(dir, `${id}-${v}.mp3`);
      fs.writeFileSync(out, await speak(ssml(script(book.sections[0]), v), key, region));
      console.log(`wrote ${path.relative(root, out)}`);
    }
    process.exit(0);
  }

  const dir = path.join(root, 'audio', id); fs.mkdirSync(dir, { recursive: true });
  const mf = path.join(dir, 'manifest.json');
  const old = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : { sections: {} };
  const next = { voice, sections: {} };
  let made = 0, chars = 0;
  for (const s of book.sections) {
    const body = ssml(script(s), voice), hash = crypto.createHash('sha256').update(body).digest('hex').slice(0, 16);
    const file = path.join(dir, s.id + '.mp3');
    if (old.voice !== voice || old.sections[s.id] !== hash || !fs.existsSync(file)) {
      fs.writeFileSync(file, await speak(body, key, region));
      made++; chars += body.length;
      console.log(`wrote ${path.relative(root, file)}`);
    }
    next.sections[s.id] = hash;
    fs.writeFileSync(mf, JSON.stringify(next, null, 1) + '\n'); // save progress as we go
  }
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.mp3') && !next.sections[f.slice(0, -4)]) fs.rmSync(path.join(dir, f)); // sections that no longer exist
  console.log(`${made} file(s) generated (${chars} characters sent), ${book.sections.length - made} unchanged.`);
}
