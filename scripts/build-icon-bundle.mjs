// Generates a small offline Lucide icon collection containing only the icons we
// use (ours + Nuxt UI's internal defaults). Bundling these avoids any runtime
// fetch to the Iconify API — required for an extension (CSP/offline).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'node_modules/@iconify-json/lucide/icons.json');
const out = resolve(root, 'assets/lucide-bundle.json');

// Icons used directly by our UI.
const OURS = [
  'bot', 'radar', 'settings', 'database', 'list', 'rotate-cw', 'info', 'plus',
  'refresh-cw', 'trash-2', 'triangle-alert', 'download',
];

// Icons Nuxt UI references internally (chevrons, check, x, loaders, …).
const NUXT_UI = [
  'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up', 'arrow-up-right', 'check',
  'chevron-down', 'chevron-left', 'chevron-right', 'chevron-up', 'chevrons-left',
  'chevrons-right', 'circle-alert', 'circle-check', 'circle-x', 'copy', 'copy-check',
  'ellipsis', 'eye', 'eye-off', 'file', 'folder', 'folder-open', 'grip-vertical',
  'hash', 'info', 'lightbulb', 'loader-circle', 'menu', 'minus', 'monitor', 'moon',
  'panel-left-close', 'panel-left-open', 'plus', 'rotate-ccw', 'search', 'square',
  'sun', 'terminal', 'triangle-alert', 'upload', 'x',
];

const names = [...new Set([...OURS, ...NUXT_UI])].sort();

const full = JSON.parse(readFileSync(src, 'utf8'));
const icons = {};
const missing = [];
for (const name of names) {
  if (full.icons[name]) icons[name] = full.icons[name];
  else missing.push(name);
}

const bundle = {
  prefix: full.prefix,
  icons,
  width: full.width ?? 24,
  height: full.height ?? 24,
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(bundle));
console.log(`wrote ${Object.keys(icons).length} icons to assets/lucide-bundle.json`);
if (missing.length) console.warn('missing from collection:', missing.join(', '));
