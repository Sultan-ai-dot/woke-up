// Сжимает каталог d3-celestial (BSD-3, Olaf Frohn) в data/stars.js.
// Запуск: node tools/make-stars.mjs <папка d3-celestial/data>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2],
  load = f => JSON.parse(readFileSync(join(dir, f)));
const all = load('stars.6.json').features.map(f => ({
  ra: (f.geometry.coordinates[0] + 360) % 360,
  dec: f.geometry.coordinates[1],
  mag: f.properties.mag,
  bv: +f.properties.bv || 0,
  id: f.id,
}));
const near = (ra, dec) => {
  let best = null,
    d = 1;
  for (const s of all) {
    const x = (((s.ra - ra + 540) % 360) - 180) * Math.cos((dec * Math.PI) / 180),
      y = s.dec - dec,
      q = x * x + y * y;
    if (q < d) {
      d = q;
      best = s;
    }
  }
  return d < 0.02 ? best : null;
};
const names = load('constellations.json').features,
  lines = load('constellations.lines.json').features;
// Фигуры, которые видны из Средней Азии и узнаются по звёздам; порядок значения не имеет
const PICK =
  'UMa UMi Cas Cep Dra Cam Per And Peg Cyg Lyr Aql Del Sge Her CrB Boo Vir Com CVn Leo LMi Cnc Gem Aur Tau Ari Tri Psc Aqr Cap Sgr Sco Lib Oph Ser Crv Crt Hya Mon CMi CMa Ori Lep Eri Cet Lyn'.split(
    ' ',
  );
const bright = all.filter(s => s.mag <= 5.0).sort((a, b) => a.mag - b.mag),
  index = new Map(bright.map((s, i) => [s.id, i]));
const keep = s => {
  if (!index.has(s.id)) {
    index.set(s.id, bright.length);
    bright.push(s);
  }
  return index.get(s.id);
};
const figs = [];
for (const id of PICK) {
  const f = lines.find(x => x.id === id),
    n = names.find(x => x.id === id);
  if (!f) {
    console.log('нет линий', id);
    continue;
  }
  const edges = [];
  for (const line of f.geometry.coordinates) {
    const v = line.map(([ra, dec]) => near((ra + 360) % 360, dec));
    if (v.some(s => !s)) console.log(id, 'вершина без звезды');
    for (let i = 1; i < v.length; i++)
      if (v[i - 1] && v[i] && v[i - 1] !== v[i]) edges.push([keep(v[i - 1]), keep(v[i])]);
  }
  figs.push({ id, ru: n.properties.ru, edges });
}
const pack = bright.map(s =>
  [Math.round(s.ra * 100), Math.round(s.dec * 100), Math.round(s.mag * 10), Math.round(s.bv * 10)].join(','),
);
writeFileSync(
  new URL('../data/stars.js', import.meta.url),
  `// Создано программой tools/make-stars.mjs из каталога d3-celestial (см. data/LICENSE-d3-celestial.txt).\n` +
    `// Звезда: прямое восхождение ×100, склонение ×100, величина ×10, цвет B−V ×10.\n` +
    `export const STARS = '${pack.join(';')}'.split(';').map(s => s.split(',').map(Number));\n` +
    `// Созвездие: рёбра между номерами звёзд.\nexport const FIGURES = [\n${figs.map(f => `  { id: '${f.id}', ru: '${f.ru}', edges: ${JSON.stringify(f.edges)} },`).join('\n')}\n];\n`,
);
console.log(
  bright.length,
  'звёзд,',
  figs.length,
  'созвездий;',
  figs.map(f => `${f.ru}:${new Set(f.edges.flat()).size}`).join(' '),
);
