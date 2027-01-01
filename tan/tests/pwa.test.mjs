import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { stamp, read } from '../tools/stamp.mjs';

const root = new URL('../', import.meta.url),
  { version, files } = stamp();

test('sw.js знает все файлы этой версии (иначе: npm run stamp)', () => {
  const sw = read();
  assert.ok(sw.includes(`'${version}'`), 'версия устарела');
  for (const f of files) assert.ok(sw.includes(`'${f}'`), f);
});
test('Страница и манифест ссылаются только на существующие файлы', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8'),
    links = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).filter(u => !/^https?:/.test(u));
  for (const u of [
    ...links,
    ...JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8')).icons.map(i => i.src),
  ])
    assert.ok(existsSync(new URL(u, root)), u);
});
test('Каждый id, который ищет код, есть в разметке, и id не повторяются', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8'),
    ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of readdirSync(new URL('js', root))) {
    const js = readFileSync(new URL('js/' + f, root), 'utf8');
    for (const [, id] of js.matchAll(/\$\('([A-Za-z]\w*)'\)/g))
      assert.ok(ids.includes(id) || id === 'setLatency', `${f}: ${id}`);
  }
});
test('Все модули связываются: каждое имя в import существует', async () => {
  for (const f of readdirSync(new URL('js', root))) {
    try {
      await import(new URL('js/' + f, root));
    } catch (e) {
      // Без страницы экраны запуститься не могут, это нормально. Ошибка связывания приходит раньше и другого вида.
      assert.ok(!(e instanceof SyntaxError) && e.code !== 'ERR_MODULE_NOT_FOUND', `${f}: ${e.message}`);
    }
  }
});
