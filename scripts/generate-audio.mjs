/**
 * Records missing LexPix voices with Google Text-to-Speech and uploads them.
 *
 *   node scripts/generate-audio.mjs           show what is missing, record nothing
 *   node scripts/generate-audio.mjs --go      record words that have no voice in any language
 *
 * Options:
 *   --lang pt,fr      only these languages
 *   --all             also fill the gaps in languages that are only partly recorded
 *   --limit 20        stop after this many recordings (good for a first test)
 *   --max-chars N     refuse to run if more characters than this are needed (default 200000)
 *
 * Existing recordings are never replaced. It is safe to stop and run it again.
 * A copy of each new recording is kept in .audio-cache/.
 *
 * Needs GCS_KEY_FILE in .env: the path to the Google service account file.
 * GOOGLE_TTS_API_KEY is optional; without it the same service account makes the voices.
 */

import fs from 'fs';
import path from 'path';
import { createSign } from 'crypto';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUCKET = 'vv-audio';
const CACHE_DIR = path.join(ROOT, '.audio-cache');
const STORAGE = process.env.GCS_URL ?? 'https://storage.googleapis.com';
const TTS = process.env.TTS_URL ?? 'https://texttospeech.googleapis.com';
const CONCURRENCY = 5;

// ─── Options ─────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
function valueOf(flag) {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) stop(`${flag} needs a value.`);
  return v;
}
function numberOf(flag, fallback) {
  const v = valueOf(flag);
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) stop(`${flag} needs a whole number.`);
  return n;
}
function stop(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

const KNOWN = new Set(['--go', '--all', '--lang', '--limit', '--max-chars']);
for (const a of args) if (a.startsWith('--') && !KNOWN.has(a)) stop(`Unknown option ${a}.`);

function readEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs.readFileSync(file, 'utf8').split('\n')
      .filter(l => l.includes('=') && !l.trim().startsWith('#'))
      .map(l => {
        const i = l.indexOf('=');
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, '$2')];
      }),
  );
}
const env = { ...readEnv(), ...process.env };

// ─── Voices ──────────────────────────────────────────────────────────────────

const VOICES = {
  // Neural2 — highest quality (upgraded from WaveNet)
  en:      { languageCode: 'en-US',  name: 'en-US-Neural2-F'   },
  es:      { languageCode: 'es-ES',  name: 'es-ES-Neural2-A'   },
  'pt-br': { languageCode: 'pt-BR',  name: 'pt-BR-Neural2-A'   },
  fr:      { languageCode: 'fr-FR',  name: 'fr-FR-Neural2-F'   },
  de:      { languageCode: 'de-DE',  name: 'de-DE-Neural2-G'   },
  it:      { languageCode: 'it-IT',  name: 'it-IT-Neural2-A'   },
  hi:      { languageCode: 'hi-IN',  name: 'hi-IN-Neural2-A'   },
  ja:      { languageCode: 'ja-JP',  name: 'ja-JP-Neural2-B'   },
  ko:      { languageCode: 'ko-KR',  name: 'ko-KR-Neural2-A'   },
  vi:      { languageCode: 'vi-VN',  name: 'vi-VN-Neural2-A'   },
  th:      { languageCode: 'th-TH',  name: 'th-TH-Neural2-C'   },
  // WaveNet — no Neural2 available for these
  pt:      { languageCode: 'pt-PT',  name: 'pt-PT-Wavenet-A'   },
  ru:      { languageCode: 'ru-RU',  name: 'ru-RU-Wavenet-A'   },
  tr:      { languageCode: 'tr-TR',  name: 'tr-TR-Wavenet-A'   },
  zh:      { languageCode: 'cmn-CN', name: 'cmn-CN-Wavenet-A'  },
  ar:      { languageCode: 'ar-XA',  name: 'ar-XA-Wavenet-A'   },
  pl:      { languageCode: 'pl-PL',  name: 'pl-PL-Wavenet-A'   },
  cs:      { languageCode: 'cs-CZ',  name: 'cs-CZ-Wavenet-A'   },
  ro:      { languageCode: 'ro-RO',  name: 'ro-RO-Wavenet-A'   },
  nl:      { languageCode: 'nl-NL',  name: 'nl-NL-Wavenet-A'   },
  sv:      { languageCode: 'sv-SE',  name: 'sv-SE-Wavenet-A'   },
  el:      { languageCode: 'el-GR',  name: 'el-GR-Wavenet-A'   },
  id:      { languageCode: 'id-ID',  name: 'id-ID-Wavenet-A'   },
  // High priority additions
  nb:      { languageCode: 'nb-NO',  name: 'nb-NO-Wavenet-F'        },
  da:      { languageCode: 'da-DK',  name: 'da-DK-Neural2-F'        },
  fi:      { languageCode: 'fi-FI',  name: 'fi-FI-Wavenet-B'        },
  fil:     { languageCode: 'fil-PH', name: 'fil-ph-Neural2-A'       },
  uk:      { languageCode: 'uk-UA',  name: 'uk-UA-Wavenet-B'        },
  he:      { languageCode: 'he-IL',  name: 'he-IL-Wavenet-A'        },
  ms:      { languageCode: 'ms-MY',  name: 'ms-MY-Wavenet-A'        },
  bn:      { languageCode: 'bn-IN',  name: 'bn-IN-Wavenet-A'        },
  ta:      { languageCode: 'ta-IN',  name: 'ta-IN-Wavenet-A'        },
  // Worth adding
  hu:      { languageCode: 'hu-HU',  name: 'hu-HU-Wavenet-B'        },
  sk:      { languageCode: 'sk-SK',  name: 'sk-SK-Wavenet-B'        },
  bg:      { languageCode: 'bg-BG',  name: 'bg-BG-Chirp3-HD-Achernar' },
  hr:      { languageCode: 'hr-HR',  name: 'hr-HR-Chirp3-HD-Achernar' },
  sr:      { languageCode: 'sr-RS',  name: 'sr-RS-Chirp3-HD-Achernar' },
  lt:      { languageCode: 'lt-LT',  name: 'lt-LT-Chirp3-HD-Achernar' },
  lv:      { languageCode: 'lv-LV',  name: 'lv-LV-Chirp3-HD-Achernar' },
  ur:      { languageCode: 'ur-IN',  name: 'ur-IN-Wavenet-A'        },
  sw:      { languageCode: 'sw-KE',  name: 'sw-KE-Chirp3-HD-Achernar' },
};

// ─── What is needed, and what already exists ─────────────────────────────────

/** Loads the same words and translations the app shows, so the two cannot drift apart. */
async function loadWords() {
  const vite = await createServer({
    root: ROOT, configFile: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true },
  });
  try {
    const { ALL_WORDS } = await vite.ssrLoadModule('/src/data/words.ts');
    const extra = {};
    for (const file of fs.readdirSync(path.join(ROOT, 'src/data/extra'))) {
      if (!file.endsWith('.ts')) continue;
      const mod = await vite.ssrLoadModule(`/src/data/extra/${file}`);
      extra[file.slice(0, -3)] = Object.values(mod)[0];
    }
    const seen = new Set();
    for (const w of ALL_WORDS) {
      if (seen.has(w.id)) stop(`Two words share the id "${w.id}", so one would play the other's voice. Give "${w.word}" its own id.`);
      seen.add(w.id);
    }
    return ALL_WORDS.map(w => ({
      id: w.id,
      text(lang) {
        const t = lang === 'en' ? w.word : extra[lang]?.[w.category]?.[w.word] || w.translations[lang];
        return t?.replace(/\s*\([^)]*\)/g, '').trim(); // notes in brackets are not spoken
      },
    }));
  } finally {
    await vite.close();
  }
}

async function listRecordings() {
  const names = new Set();
  let marker = '';
  for (;;) {
    const res = await fetch(`${STORAGE}/${BUCKET}?max-keys=1000&marker=${encodeURIComponent(marker)}`);
    if (!res.ok) stop(`Could not read the list of voices (${res.status}). Check that Google Cloud billing is active.\n${(await res.text()).slice(0, 300)}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Key>(.*?)<\/Key>/g)) names.add(m[1]);
    const next = xml.match(/<NextMarker>(.*?)<\/NextMarker>/);
    if (!next) return names;
    marker = next[1];
  }
}

// ─── Google ──────────────────────────────────────────────────────────────────

class FatalError extends Error {}
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Retries busy or dropped connections. Refusals (bad key, no permission) stop the run. */
async function request(what, url, options, okStatuses = []) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      if (attempt === 5) throw new Error(`${what}: ${err.message}`);
      await wait(attempt * 2000);
      continue;
    }
    if (res.ok || okStatuses.includes(res.status)) return res;
    const body = (await res.text()).slice(0, 400);
    if ((res.status === 429 || res.status >= 500) && attempt < 5) { await wait(attempt * 5000); continue; }
    const Kind = res.status === 401 || res.status === 403 ? FatalError : Error;
    const err = new Kind(`${what} (${res.status}): ${body}`);
    err.permanent = res.status === 400 || res.status === 404; // trying again will not help
    throw err;
  }
}

async function synthesize(text, voice, apiKey, account) {
  const auth = apiKey ? { 'X-Goog-Api-Key': apiKey } : { Authorization: `Bearer ${await accessToken(account)}` };
  const res = await request('Google refused to make the voice', `${TTS}/v1/text:synthesize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth },
    body: JSON.stringify({ input: { text }, voice, audioConfig: { audioEncoding: 'MP3', speakingRate: 0.9 } }),
  });
  const { audioContent } = await res.json();
  if (!audioContent) throw new Error('Google sent back no sound');
  return Buffer.from(audioContent, 'base64');
}

let token = null;
/** The promise is shared, so several recordings starting together ask for one token. */
function accessToken(account) {
  if (!token || Date.now() > token.expires) {
    token = { expires: Date.now() + 50 * 60_000, value: requestToken(account) };
  }
  return token.value;
}
async function requestToken(account) {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const aud = account.token_uri ?? 'https://oauth2.googleapis.com/token';
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: account.client_email, aud, iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
  const res = await request('Google did not accept the service account file', aud, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}`,
    }),
  });
  return (await res.json()).access_token;
}

async function upload(audio, name, account) {
  // ifGenerationMatch=0: only create, never replace (412 means it is already there).
  await request('Could not save the voice',
    `${STORAGE}/upload/storage/v1/b/${BUCKET}/o?uploadType=media&ifGenerationMatch=0&name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken(account)}`, 'Content-Type': 'audio/mpeg' },
      body: audio,
    }, [412]);
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const langs = valueOf('--lang')?.toLowerCase().split(',').map(l => l.trim()) ?? Object.keys(VOICES);
  for (const l of langs) if (!VOICES[l]) stop(`No voice is set up for "${l}". Choose from: ${Object.keys(VOICES).join(', ')}`);
  if (langs.includes('en') && valueOf('--lang') && !has('--all')) {
    stop('Leave en out of --lang: English is recorded last, to mark a word as finished. Run without --lang to include it.');
  }
  const limit = numberOf('--limit', Infinity);
  const maxChars = numberOf('--max-chars', 200_000);

  console.log('Checking which voices are missing…');
  const [words, recorded] = await Promise.all([loadWords(), listRecordings()]);

  let tasks = [];
  const newWords = new Set();
  let partial = 0;
  for (const word of words) {
    // English is recorded for every word that has been done, so it marks a brand new one.
    const isNew = !recorded.has(`en/${word.id}.mp3`);
    // With --all or a half-finished run, words with some recordings are picked up too.
    for (const lang of langs) {
      const text = word.text(lang);
      const name = `${lang}/${word.id}.mp3`;
      if (!text || recorded.has(name)) continue;
      if (!isNew && !has('--all')) { partial++; continue; }
      if (isNew) newWords.add(word.id);
      tasks.push({ lang, name, text });
    }
  }
  // English goes last, so a word still counts as new until its other languages are done.
  tasks.sort((a, b) => (a.lang === 'en') - (b.lang === 'en'));
  tasks = tasks.slice(0, limit);

  const chars = tasks.reduce((n, t) => n + t.text.length, 0);
  console.log(`\n${words.length} words in the app, ${recorded.size} voices already recorded.`);
  console.log(`To record now: ${tasks.length} voices (${newWords.size} words with no voice yet), ${chars} characters.`);
  if (partial) console.log(`Not included: ${partial} gaps in partly recorded languages (add --all for those).`);

  if (!tasks.length) { console.log('\n✅ Nothing to do.'); return; }
  if (!has('--go')) {
    console.log('\nNothing has been recorded. To start, run it again with --go');
    return;
  }
  if (chars > maxChars) stop(`That is over the safety limit of ${maxChars} characters. Use --lang or --limit, or raise --max-chars.`);

  const apiKey = env.GOOGLE_TTS_API_KEY;
  const keyFile = env.GCS_KEY_FILE && path.resolve(ROOT, env.GCS_KEY_FILE);
  if (!keyFile || !fs.existsSync(keyFile)) stop('GCS_KEY_FILE in the .env file is missing or points to a file that is not there.');
  const account = JSON.parse(fs.readFileSync(keyFile, 'utf8'));

  let done = 0;
  let fatal = null;
  const failed = [];
  const incomplete = new Set(); // words to find again on the next run
  async function worker(queue) {
    while (queue.length && !fatal) {
      const task = queue.shift();
      try {
        const audio = await synthesize(task.text, VOICES[task.lang], apiKey, account);
        await upload(audio, task.name, account);
        const copy = path.join(CACHE_DIR, task.name);
        fs.mkdirSync(path.dirname(copy), { recursive: true });
        fs.writeFileSync(copy, audio);
        if (++done % 50 === 0) console.log(`  ${done} of ${tasks.length}`);
      } catch (err) {
        if (err instanceof FatalError) { fatal ??= err; return; }
        failed.push(task.name);
        if (!err.permanent) incomplete.add(task.name.split('/')[1]);
        console.error(`  ✗ ${task.name}: ${err.message}`);
      }
    }
  }
  const run = list => { const queue = [...list]; return Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue))); };

  console.log('');
  await run(tasks.filter(t => t.lang !== 'en'));
  // A word with a failed language keeps no English voice yet, so the next run finds it again.
  if (!fatal) await run(tasks.filter(t => t.lang === 'en' && !incomplete.has(t.name.split('/')[1])));

  if (fatal) stop(`Stopped after ${done} voices. ${fatal.message}`);
  console.log(`\n✅ ${done} new voices recorded.`);
  if (failed.length) {
    console.log(`${failed.length} did not work. Run the same command again: temporary problems will clear, and any listed as (400) need looking at.`);
    process.exitCode = 1;
  }
}

main().catch(err => stop(err.message));
