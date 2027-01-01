// План сдвига режима: маленькими шагами к нужному подъёму, и проверка на модели внутренних часов.
import { run, settle } from './clock.js';
import { addDays, gap, midnight, snap } from './time.js';

/** Дни плана: [отбой, подъём] в часах от полуночи дня подъёма. step — часов в день. */
export function make({ wake, target, need, latency = 0.25, step = 0.5, hold = 3 }) {
  const d = gap(target - wake),
    n = Math.ceil(Math.abs(d) / step - 1e-9),
    days = [];
  for (let i = 1; i <= n + hold; i++) {
    const w = snap(wake + Math.sign(d) * Math.min(Math.abs(d), i * step));
    days.push([snap(w - need - latency), w]);
  }
  return days;
}
/** Наименьший шаг, с которым успеваешь за days дней (не больше 2 часов в день). */
export const stepFor = (wake, target, days) =>
  Math.min(2, Math.max(1 / 12, Math.ceil((Math.abs(gap(target - wake)) / Math.max(1, days)) * 12 - 1e-9) / 12));

/**
 * Догонят ли план внутренние часы? help — по плану со светом. Если подъём раньше: яркая лампа сразу после подъёма,
 * улица после восхода, приглушённый вечер. Если позже — наоборот: мягкое утро и светлый вечер.
 * Без help — только будильник: темно утром, обычный свет вечером.
 * Возвращает по дням: на сколько часов внутренние часы сдвинулись в нужную сторону.
 */
export function follow({ bed, wake, days, rise, set, help }) {
  const at = d => (d < 0 ? [bed, wake] : days[Math.min(d, days.length - 1)]),
    DAY = 24,
    later = gap(days.at(-1)[1] - wake) > 0;
  const light = t => {
    const d = Math.floor((t + 8) / DAY),
      [b, w] = at(d),
      h = t - d * DAY,
      next = at(d + 1)[0] + DAY;
    if ((h >= b && h < w) || h >= next) return 0;
    if (h < b) return 60;
    const sunny = h > rise && h < set,
      awake = h - w,
      left = next - h;
    if (d < 0 || !help) return sunny ? 300 : h < 12 ? 50 : 150;
    if (later) return awake < 2 ? 30 : left < 4 && left > 1 ? 500 : sunny ? 500 : 150;
    if (awake < 1) return sunny ? 5000 : 500;
    return left < 2 ? 10 : sunny ? 500 : 100;
  };
  const asleep = t => light(t) === 0,
    base = settle({ light: h => light(h - 10 * DAY), asleep: h => asleep(h - 10 * DAY), days: 40 });
  const r = run({ t0: -3 * DAY, t1: (days.length + 1) * DAY, light, asleep, state: base.state });
  return days.map((_, i) => {
    const m = r.mins.reduce((b, x) => (Math.abs(x - i * DAY - 4) < Math.abs(b - i * DAY - 4) ? x : b), r.mins[0]);
    return { cbt: m - i * DAY, moved: gap(base.cbt - m) * (later ? -1 : 1) };
  });
}

/** Файл календаря: отбой и подъём на каждый день плана, время «плавающее», то есть местное. */
export function ics(plan, name = 'Таң') {
  const two = n => String(n).padStart(2, '0'),
    when = (key, h) => {
      const d = new Date(midnight(key) + Math.round(h * 60) * 6e4);
      return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
    };
  const ev = [],
    add = (id, key, h, title, note) =>
      ev.push(
        'BEGIN:VEVENT',
        `UID:tan-${plan.start}-${id}@tan.local`,
        `DTSTAMP:${when(plan.start, 0)}`,
        `DTSTART:${when(key, h)}`,
        `DTEND:${when(key, h + 0.25)}`,
        `SUMMARY:${title}`,
        `DESCRIPTION:${note}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${title}`,
        'TRIGGER:PT0S',
        'END:VALARM',
        'END:VEVENT',
      );
  plan.days.forEach(([b, w], i) => {
    const key = addDays(plan.start, i);
    add(`b${i}`, key, b, 'Отбой', 'Свет приглушить за полтора часа.');
    add(`w${i}`, key, w, 'Подъём', 'Сразу включить яркий свет.');
  });
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      `PRODID:-//${name}//RU`,
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${name}: план подъёма`,
      ...ev,
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
/** Строка календаря не длиннее 75 байт: дальше перенос с пробелом. */
function fold(s) {
  const enc = new TextEncoder();
  let out = '',
    line = 0;
  for (const ch of s) {
    const n = enc.encode(ch).length;
    if (line + n > 73) {
      out += '\r\n ';
      line = 1;
    }
    out += ch;
    line += n;
  }
  return out;
}
