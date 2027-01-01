// Экран «Опыты»: сначала догадка, потом ответ той же модели, что рисует горы.
import { simulate, steady } from './mind.js';
import { run, settle } from './clock.js';
import { follow } from './plan.js';
import { sunAltitude } from './astro.js';
import { HOUR, clock, gap, midnight, plural } from './time.js';

const dayWord = n => plural(n, 'день', 'дня', 'дней'),
  mornings = n => plural(n, 'утро', 'утра', 'утр');
/** Столбики: [подпись, значение, выделить]. low — с какого значения растут. */
function bars(list, unit, low = 0) {
  const top = Math.max(...list.map(x => x[1]));
  return `<div class="cols">${list.map(([n, v, hot]) => `<div><b>${Math.round(v)}${unit}</b><i${hot ? ' class="hot"' : ''} style="height:${Math.max(3, ((v - low) / (top - low)) * 96).toFixed(0)}px"></i><span>${n}</span></div>`).join('')}</div>`;
}
const MONTH = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/** Пять дней с подъёмом в 7:00 и сном по h часов у человека с нормой need. */
const week = (h, need) =>
  simulate({
    t0: -17,
    t1: 120,
    sleeps: [0, 1, 2, 3, 4].map(d => [d * 24 + 7 - h, d * 24 + 7]),
    need,
    level: steady({ bed: 7 - need, wake: 7, need }),
  });

const TASKS = [
  {
    id: 'debt',
    q: 'Пять ночей подряд по 5 часов. Какой будет ясность в пятницу в 15:00?',
    min: 50,
    max: 100,
    start: 90,
    unit: '\u00a0%',
    hint: ({ c }) => {
      const n = Math.round(week(c.need, c.need).at(15) - week(5, c.need).at(15));
      return `После первой такой ночи было бы на ${n}\u00a0${plural(n, 'пункт', 'пункта', 'пунктов')} меньше обычного. Подумай, складываются ли ночи.`;
    },
    solve: ({ c }) => {
      const m = week(5, c.need),
        ok = week(c.need, c.need),
        days = ['пн', 'вт', 'ср', 'чт', 'пт'].map((n, d) => [n, m.at(d * 24 + 15), d === 4]),
        v = days[4][1];
      return {
        v,
        text: `Обычно в это время ${Math.round(ok.at(15))}\u00a0%, после одной короткой ночи ${Math.round(days[0][1])}\u00a0%, к пятнице ${Math.round(v)}\u00a0%. Недосып копится, а ощущение усталости к нему привыкает: кажется, что уже нормально.`,
        art: bars(days, '\u00a0%', 60),
      };
    },
  },
  {
    id: 'dark',
    q: 'Сколько утр в году ты встаёшь раньше солнца при своём подъёме?',
    min: 0,
    max: 365,
    start: 90,
    unit: '',
    hint: 'Самый поздний восход бывает не 21 декабря, а в начале января. Вспомни, в каком месяце на твоём подъёме впервые темно.',
    solve: ({ c, place, today }) => {
      const y = +today.slice(0, 4),
        M = Array(12).fill(0);
      let n = 0;
      for (let d = 0; d < 365; d++) {
        const ms = midnight(`${y}-01-01`, d);
        if (sunAltitude(ms + c.wake * HOUR, place.lat, place.lon) < -0.833) {
          n++;
          M[new Date(ms).getMonth()]++;
        }
      }
      return {
        v: n,
        text: `${place.name}, подъём в ${clock(c.wake)}: ${n} ${mornings(n)} до восхода. В эти месяцы утренний сигнал внутренним часам даёт только лампа, поэтому вставать тяжелее.`,
        art: bars(
          M.map((v, i) => [MONTH[i], v, v > 14]),
          '',
        ),
      };
    },
  },
  {
    id: 'lamp',
    q: 'Неделю подряд три часа перед сном горит яркий верхний свет. На сколько минут позже уйдут внутренние часы?',
    min: 0,
    max: 180,
    start: 15,
    unit: ' мин',
    hint: 'Глаз утром и вечером одинаковый, а часы отвечают по-разному: вечерний свет для них значит «день ещё идёт».',
    solve: () => {
      const L = lx => h => (h < 7 || h >= 23 ? 0 : h >= 20 ? lx : h > 8.5 && h < 17.6 ? 400 : 70),
        a = h => h < 7 || h >= 23,
        base = settle({ light: L(30), asleep: a, days: 40 }),
        r = run({ t0: 0, t1: 192, light: t => L(300)(t % 24), asleep: t => a(t % 24), state: base.state }),
        days = r.mins.slice(1, 8).map((m, i) => [`${i + 1}-й`, gap(m - base.cbt) * 60, i === 6]),
        v = days.at(-1)[1];
      return {
        v,
        text: `Около ${Math.round(v)} минут за неделю, если сравнить 300 люкс с приглушёнными 30. Потом рано лечь уже не выходит: телу кажется, что ещё не время. В опыте с чтением на ярком планшете часы ушли больше чем на час за пять вечеров.`,
        art: bars(days, ''),
      };
    },
  },
  {
    id: 'jump',
    q: 'Завтра будильник резко звонит на 2 часа раньше, и так каждый день. Через сколько дней внутренние часы его догонят?',
    min: 1,
    max: 21,
    start: 2,
    unit: ' дн.',
    hint: 'Без помощи света часы подвигаются всё медленнее. Сравни с тем, как тяжело идёт перелёт на восток.',
    solve: ({ c, sun }) => {
      const days = Array.from({ length: 30 }, () => [c.bed - 2, c.wake - 2]),
        base = { bed: c.bed, wake: c.wake, days, rise: sun.rise ?? 25, set: sun.set ?? 24 },
        when = help => {
          const i = follow({ ...base, help }).findIndex(x => x.moved >= 1.75);
          return i < 0 ? 30 : i + 1;
        },
        v = when(false),
        h = when(true);
      return {
        v,
        text: `Одному будильнику нужно ${v >= 30 ? 'больше месяца' : `${v} ${dayWord(v)}`}. С яркой лампой утром и приглушённым вечером хватает ${h} ${plural(h, 'дня', 'дней', 'дней')}. Поэтому план на экране «Режим» двигает не только время, но и свет.`,
        art: bars(
          [
            ['только будильник', v, true],
            ['будильник и свет', h],
          ],
          '',
        ),
      };
    },
  },
];

export function initLab(ctx) {
  const box = document.getElementById('tries');
  let key = '';
  function show() {
    const c = ctx.state.config,
      k = [c.need, c.wake, c.bed, ctx.place.id].join();
    if (k === key) return;
    key = k;
    box.innerHTML = TASKS.map(
      t =>
        `<section class="try" id="try-${t.id}"><h2>${t.q}</h2><output for="g-${t.id}">${t.start}${t.unit}</output><input type="range" id="g-${t.id}" min="${t.min}" max="${t.max}" value="${t.start}" aria-label="Твоя догадка"><div class="ends"><span>${t.min}${t.unit}</span><span>${t.max}${t.unit}</span></div><div class="row"><button type="button" class="btn main" data-go="${t.id}">Проверить</button><button type="button" class="btn" data-hint="${t.id}">Подсказка</button></div><p class="soft" data-h hidden style="margin-top:14px">${typeof t.hint === 'function' ? t.hint({ c }) : t.hint}</p><div class="answer" hidden aria-live="polite"></div></section>`,
    ).join('');
  }
  box.addEventListener('input', e => {
    const t = TASKS.find(x => 'g-' + x.id === e.target.id);
    if (t) e.target.closest('.try').querySelector('output').textContent = e.target.value + t.unit;
  });
  box.addEventListener('click', e => {
    const s = e.target.closest('.try'),
      b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.hint) {
      s.querySelector('[data-h]').hidden = false;
      return;
    }
    const t = TASKS.find(x => x.id === b.dataset.go),
      g = s.querySelector('input'),
      r = t.solve({ c: ctx.state.config, place: ctx.place, today: ctx.day.today, sun: ctx.day.suns[1] }),
      off = Math.abs(g.value - r.v),
      share = off / (t.max - t.min),
      a = s.querySelector('.answer');
    a.innerHTML = `<p><b class="big">${Math.round(r.v)}${t.unit}</b><br>${share < 0.04 ? 'Точно в цель.' : share < 0.12 ? 'Совсем рядом.' : g.value > r.v ? 'Твоя догадка была выше.' : 'Твоя догадка была ниже.'}</p>${r.art}<p class="soft">${r.text}</p>`;
    a.hidden = false;
    g.disabled = b.disabled = true;
    s.querySelector('[data-hint]').hidden = true;
  });
  return { show };
}
