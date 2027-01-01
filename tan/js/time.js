// Время и даты. Внутри приложения время — часы от местной полуночи дня подъёма: −1,5 значит 22:30 накануне.
const two = n => String(n).padStart(2, '0');
export const HOUR = 36e5;
/** Местная полночь даты 'ГГГГ-ММ-ДД' (или даты со сдвигом на n дней), мс. */
export function midnight(key, n = 0) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d + n).getTime();
}
export const keyOf = ms => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
export const addDays = (key, n) => keyOf(midnight(key, n));
export const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / (24 * HOUR));
export const wrap24 = h => ((h % 24) + 24) % 24;
/** Ближайшая к нулю разница времён суток, −12…12 часов. */
export const gap = h => wrap24(h + 12) - 12;
export const snap = (h, step = 1 / 12) => Math.round(h / step) * step;
/** 7.25 → '07:15' */
export function clock(h) {
  const m = Math.round(wrap24(h) * 60) % 1440;
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
}
/** '07:15' → 7.25; пустая или неверная строка → null */
export function parse(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s || '');
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] + m[2] / 60 : null;
}
/** Отбой 'HH:MM' относительно полуночи дня подъёма: 22:30 → −1,5; 00:40 → 0,67. Граница — 14:00. */
export const bedFrom = h => (h >= 14 ? h - 24 : h);
/** 7.5 → '7 ч 30 мин', пробелы неразрывные: число не отрывается от единицы */
export function span(h) {
  const m = Math.round(Math.abs(h) * 60),
    a = Math.floor(m / 60),
    b = m % 60;
  return [a && `${a}\u00a0ч`, (b || !a) && `${b}\u00a0мин`].filter(Boolean).join('\u00a0');
}
export const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
export const DAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
export const dayMonth = key => {
  const d = new Date(midnight(key));
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const weekday = key => DAYS[new Date(midnight(key)).getDay()];
/** Склонение: plural(3, 'ночь', 'ночи', 'ночей') → 'ночи' */
export const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100,
    b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
};
