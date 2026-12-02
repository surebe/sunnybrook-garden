// Sunnybrook Garden — dossier entrypoint for the make.fun game gate.
//
// Copies game/ (and screenshots/, when present) into the output
// directory and writes dossier.json there with the vendored
// buildDossier, held to this bounty's caps. On a DossierError it
// prints a refusal report to stderr — every refusal it can find by
// walking the tree itself — and exits non-zero.
//
// Run the game locally:   node serve.ts          → http://localhost:8080
// Build the dossier:      MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import {
  cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
const screenshotsDir = join(here, 'screenshots');
if (existsSync(screenshotsDir)) {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(screenshotsDir, join(out, 'screenshots'), { recursive: true });
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

function opensWith(bytes: Buffer, magic: number[]): boolean {
  return bytes.length >= magic.length && magic.every((b, i) => bytes[i] === b);
}

/** Walk the output tree the way the gate does and list every refusal. */
function refusalReport(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    problems.push('game/: missing — an entry needs a game/ directory');
    return problems;
  }
  let entries = 0;
  let bytes = 0;
  const walk = (rel: string): void => {
    for (const name of readdirSync(join(gameDir, rel))) {
      const path = rel === '' ? name : `${rel}/${name}`;
      entries += 1;
      if (Buffer.byteLength(path, 'utf8') > (caps.game_path_max_bytes ?? 1000)) {
        problems.push(`game/${path}: path over ${caps.game_path_max_bytes} bytes`);
      }
      const full = join(gameDir, path);
      const info = statSync(full);
      if (info.isDirectory()) walk(path);
      else bytes += info.size;
    }
  };
  walk('');
  if (entries > (caps.game_max_files ?? 993)) {
    problems.push(`game/: ${entries} entries, over the ${caps.game_max_files} allowed`);
  }
  if (bytes > (caps.game_max_bytes ?? 50331648)) {
    problems.push(`game/: ${bytes} bytes, over the ${caps.game_max_bytes} allowed`);
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    problems.push('game/index.html: missing');
  } else {
    const size = statSync(indexPath).size;
    if (size > 1024 * 1024) problems.push(`game/index.html: ${size} bytes, over the 1 MiB page cap`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/: missing — the dossier needs at least one image');
  } else {
    const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    if (names.length === 0) problems.push('screenshots/: holds no image');
    if (names.length > (caps.screenshots?.max ?? 4)) {
      problems.push(`screenshots/: ${names.length} images, over the ${caps.screenshots?.max} allowed`);
    }
    for (const name of names) {
      const full = join(shotsDir, name);
      const info = statSync(full);
      if (!info.isFile()) continue;
      if (info.size > (caps.screenshots?.max_bytes ?? 262144)) {
        problems.push(`screenshots/${name}: ${info.size} bytes, over the ${caps.screenshots?.max_bytes} allowed`);
      }
      const head = readFileSync(full);
      if (!opensWith(head, PNG_MAGIC) && !opensWith(head, JPEG_MAGIC)) {
        problems.push(`screenshots/${name}: neither PNG nor JPEG by its magic bytes`);
      }
    }
  }
  return problems;
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written to ${out} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    for (const problem of refusalReport(out)) console.error(`  - ${problem}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
