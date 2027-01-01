// npm run stamp — записывает в sw.js список файлов приложения и версию: отпечаток их содержимого.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url),
  SKIP = /^LICENSE|^OFL|\.svg$/;
export function stamp() {
  const files = [
    'index.html',
    'manifest.webmanifest',
    ...['css', 'data', 'fonts', 'icons', 'js'].flatMap(dir =>
      readdirSync(new URL(dir, root))
        .filter(f => !SKIP.test(f))
        .sort()
        .map(f => `${dir}/${f}`),
    ),
  ];
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
  return { version: hash.digest('hex').slice(0, 12), files: ['./', ...files] };
}
export const read = () => readFileSync(new URL('sw.js', root), 'utf8');

if (process.argv[1]?.endsWith('stamp.mjs')) {
  const { version, files } = stamp();
  const list = files.map(f => `  '${f}',`).join('\n');
  writeFileSync(
    new URL('sw.js', root),
    read()
      .replace(/const VERSION = '.*';/, `const VERSION = '${version}';`)
      .replace(/const FILES = \[[^\]]*\];/, `const FILES = [\n${list}\n];`),
  );
  console.log(`sw.js: версия ${version}, файлов ${files.length}`);
}
