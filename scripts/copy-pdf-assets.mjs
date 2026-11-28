import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const src = path.join(root, 'node_modules', 'pdfjs-dist');
const dest = path.join(root, 'public', 'pdfjs');

for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  const from = path.join(src, folder);
  const to = path.join(dest, folder);
  if (!fs.existsSync(from)) continue;
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
}

console.log(`[pdfjs] copied CMaps / standard fonts to ${path.relative(root, dest)}`);
