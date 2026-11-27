// Turkey Run — make.fun turkey-run-game-01 entry program (Node 22, standard library only).
//
// The game itself is game/ (plain static files a desktop browser loads offline:
// game/index.html and its ES modules under game/src/, no library, no network request).
// This program is the entry's gatekeeper, not a dumb copier: before it hands anything
// in, it validates the whole entry against the rules the scorer enforces, so a broken
// entry fails loudly here instead of being refused by the server after submission.
// Only after every check passes does it copy game/ and screenshots/ to /output and
// write /output/dossier.json with the vendored make.fun library.
//
// Checks performed, in order:
//   1. Game tree: game/index.html exists; every <script src>, <link href> and <img src>
//      it names is a relative reference that resolves to a real file under game/.
//   2. No network: no http://, https:// or protocol-relative (//) reference anywhere in
//      index.html or any .js/.css under game/ — the game must run fully offline.
//   3. Module graph: every static import/export-from specifier in every .js under game/
//      resolves to an existing file (relative specifiers), so no module 404s at load.
//   4. Game content: the entry point src/main.js exists and the tuning module src/config.js
//      declares WIN_DISTANCE (the win condition the game promises) and FIELD (the playfield).
//   5. Screenshots: 3 or 4 files in screenshots/, each a real JPEG (FF D8 FF) or PNG
//      (89 50 4E 47) by magic bytes, each at most 256 KiB, first by name is the cover.
//   6. Manifest: a sha256 of every game file, printed so a run can be compared by eye.
//   7. Smoke test: the game tree is small enough for the scorer's caps (at most 993 files
//      in game/, at most 48 MiB of game files, no path under game/ longer than 1000 bytes).
//
// The dossier itself is built by the vendored library with the scorer's own caps, so the
// bytes this program writes are exactly what the scorer recomputes from the same files.
// Nothing this program validates or prints changes the dossier: validation is read-only
// with respect to the entry's bytes.
//
// Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes;
// the others refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a path
// under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message) {
  throw new Error(`turkey-run entry check failed: ${message}`);
}

/** Every file under a directory, as paths relative to it, in sorted order. */
function listFiles(dir) {
  const found = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else found.push(relative(dir, p));
    }
  };
  walk(dir);
  return found;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** True when a reference is a network reference the offline game must not have. */
function isNetworkRef(ref) {
  return /^(https?:)?\/\//i.test(ref) || /^[a-z][a-z0-9+.-]*:/i.test(ref);
}

/** Resolve a relative reference from a file under game/ to a path under game/. */
function resolveGameRef(fromRel, ref) {
  const fromDir = fromRel.split(sep).slice(0, -1).join(sep);
  const target = resolve(gameDir, fromDir, ref);
  const rel = relative(gameDir, target);
  if (rel.startsWith('..' + sep) || rel === '..') return null;
  return rel;
}

// --- 1. Game tree: index.html exists and every asset it names is present. --------
const indexRel = 'index.html';
if (!existsSync(join(gameDir, indexRel))) fail('game/index.html is missing');
const indexHtml = readFileSync(join(gameDir, indexRel), 'utf8');
const assetRefs = [
  ...indexHtml.matchAll(/<(?:script|link|img|source|video|audio|iframe)[^>]*?(?:src|href)=["']([^"']+)["']/gi),
].map((m) => m[1]);
if (assetRefs.length === 0) fail('game/index.html names no script, stylesheet or image');
for (const ref of assetRefs) {
  if (isNetworkRef(ref)) fail(`game/index.html references the network: ${ref}`);
  const target = resolveGameRef(indexRel, ref);
  if (target === null) fail(`game/index.html reference escapes game/: ${ref}`);
  if (!existsSync(join(gameDir, target))) fail(`game/index.html references missing file: ${ref}`);
}

// --- 2. No network anywhere in the game's own files. -----------------------------
const gameFiles = listFiles(gameDir);
for (const rel of gameFiles) {
  if (!/\.(html|js|css)$/.test(rel)) continue;
  const text = readFileSync(join(gameDir, rel), 'utf8');
  for (const m of text.matchAll(/["'`](https?:\/\/[^"'`\s]+|\/\/[^"'`\s]+)["'`]/g)) {
    fail(`${rel} contains a network reference: ${m[1]}`);
  }
}

// --- 3. Module graph: every static import resolves inside game/. -------------------
const jsFiles = gameFiles.filter((rel) => rel.endsWith('.js'));
for (const rel of jsFiles) {
  const text = readFileSync(join(gameDir, rel), 'utf8');
  for (const m of text.matchAll(/^\s*import\s[^'"]*?from\s+["']([^"']+)["']/gm)) {
    const spec = m[1];
    if (isNetworkRef(spec)) fail(`${rel} imports from the network: ${spec}`);
    if (!spec.startsWith('./') && !spec.startsWith('../')) continue; // bare specifier: none used
    const target = resolveGameRef(rel, spec);
    if (target === null) fail(`${rel} imports outside game/: ${spec}`);
    if (!existsSync(join(gameDir, target))) fail(`${rel} imports missing module: ${spec}`);
  }
  for (const m of text.matchAll(/^\s*export\s[^'"]*?from\s+["']([^"']+)["']/gm)) {
    const spec = m[1];
    if (!spec.startsWith('./') && !spec.startsWith('../')) continue;
    const target = resolveGameRef(rel, spec);
    if (target === null || !existsSync(join(gameDir, target))) {
      fail(`${rel} re-exports missing module: ${spec}`);
    }
  }
}

// --- 4. Game content: entry point and the tuning module it promises. --------------
if (!existsSync(join(gameDir, 'src', 'main.js'))) fail('game/src/main.js is missing');
const configPath = join(gameDir, 'src', 'config.js');
if (!existsSync(configPath)) fail('game/src/config.js is missing');
const configText = readFileSync(configPath, 'utf8');
for (const name of ['WIN_DISTANCE', 'FIELD', 'PLAYER']) {
  if (!new RegExp(`\\b${name}\\b`).test(configText)) {
    fail(`game/src/config.js does not declare ${name}`);
  }
}

// --- 5. Screenshots: 3 or 4 real JPEG/PNG files, each within the size cap. --------
if (!existsSync(shotsDir)) fail('screenshots/ is missing');
const shotNames = readdirSync(shotsDir).sort();
if (shotNames.length < 3 || shotNames.length > 4) {
  fail(`screenshots/ must hold 3 or 4 files, found ${shotNames.length}`);
}
const shotMagic = { jpeg: Buffer.from([0xff, 0xd8, 0xff]), png: Buffer.from([0x89, 0x50, 0x4e, 0x47]) };
for (const name of shotNames) {
  const p = join(shotsDir, name);
  if (!/\.(jpe?g|png)$/i.test(name)) fail(`screenshot ${name} is not a JPEG or PNG`);
  const bytes = statSync(p).size;
  if (bytes > DOSSIER_CAPS.screenshots.max_bytes) {
    fail(`screenshot ${name} is ${bytes} bytes, over the 256 KiB cap`);
  }
  const head = readFileSync(p).subarray(0, 4);
  const isJpeg = head.subarray(0, 3).equals(shotMagic.jpeg);
  const isPng = head.equals(shotMagic.png);
  if (!isJpeg && !isPng) fail(`screenshot ${name} is not a real JPEG or PNG (bad magic bytes)`);
}

// --- 5b. Shot list: shots.json, when present, names exactly the screenshots. -------
const shotsJsonPath = join(here, 'shots.json');
if (existsSync(shotsJsonPath)) {
  let shotList;
  try {
    shotList = JSON.parse(readFileSync(shotsJsonPath, 'utf8'));
  } catch {
    fail('shots.json is not valid JSON');
  }
  if (!Array.isArray(shotList)) fail('shots.json must hold a JSON array');
  const listed = shotList.map((s) => s.name).sort();
  const onDisk = [...shotNames].sort();
  if (listed.length !== onDisk.length || listed.some((n, i) => n !== onDisk[i])) {
    fail(`shots.json names [${listed.join(', ')}] but screenshots/ holds [${onDisk.join(', ')}]`);
  }
  for (const s of shotList) {
    if (typeof s.query !== 'string' || !s.query.startsWith('?shot=')) {
      fail(`shots.json entry ${s.name} has no ?shot= query`);
    }
  }
}

// --- 6. Manifest: one sha256 over every game file, for eyeballing runs. -----------
const manifest = createHash('sha256');
for (const rel of gameFiles) manifest.update(rel + '\n' + sha256File(join(gameDir, rel)) + '\n');
const manifestHash = manifest.digest('hex');

// --- 7. Smoke test: the tree fits the scorer's caps. --------------------------------
let gameBytes = 0;
for (const rel of gameFiles) {
  gameBytes += statSync(join(gameDir, rel)).size;
  if (Buffer.byteLength(rel, 'utf8') > DOSSIER_CAPS.game_path_max_bytes) {
    fail(`game path over the 1000-byte cap: ${rel}`);
  }
}
if (gameFiles.length > DOSSIER_CAPS.game_max_files) {
  fail(`game/ holds ${gameFiles.length} files, over the 993-file cap`);
}
if (gameBytes > DOSSIER_CAPS.game_max_bytes) {
  fail(`game/ is ${gameBytes} bytes, over the 48 MiB cap`);
}

// --- Hand in: copy the validated entry and write the dossier. ----------------------
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

writeFileSync(join(out, 'dossier.json'), buildDossier(out, DOSSIER_CAPS));

console.log(
  `turkey-run entry OK: ${gameFiles.length} game files (${gameBytes} bytes), ` +
    `${shotNames.length} screenshots (cover ${shotNames[0]}), manifest ${manifestHash.slice(0, 12)}`,
);
