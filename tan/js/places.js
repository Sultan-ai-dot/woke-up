// Города: нужны для восхода, сумерек и звёзд. Показываем только те, где сейчас то же время, что на устройстве.
export const PLACES = [
  ['bishkek', 'Бишкек', 42.87, 74.59, 'Asia/Bishkek'],
  ['osh', 'Ош', 40.53, 72.8, 'Asia/Bishkek'],
  ['jalal-abad', 'Джалал-Абад', 40.93, 73, 'Asia/Bishkek'],
  ['karakol', 'Каракол', 42.49, 78.39, 'Asia/Bishkek'],
  ['balykchy', 'Балыкчы', 42.46, 76.19, 'Asia/Bishkek'],
  ['tokmok', 'Токмок', 42.84, 75.3, 'Asia/Bishkek'],
  ['naryn', 'Нарын', 41.43, 75.99, 'Asia/Bishkek'],
  ['talas', 'Талас', 42.52, 72.24, 'Asia/Bishkek'],
  ['batken', 'Баткен', 40.06, 70.82, 'Asia/Bishkek'],
  ['almaty', 'Алматы', 43.24, 76.89, 'Asia/Almaty'],
  ['astana', 'Астана', 51.17, 71.43, 'Asia/Almaty'],
  ['tashkent', 'Ташкент', 41.31, 69.28, 'Asia/Tashkent'],
  ['dushanbe', 'Душанбе', 38.56, 68.79, 'Asia/Dushanbe'],
  ['moscow', 'Москва', 55.75, 37.62, 'Europe/Moscow'],
  ['spb', 'Санкт-Петербург', 59.94, 30.31, 'Europe/Moscow'],
  ['kazan', 'Казань', 55.79, 49.12, 'Europe/Moscow'],
  ['yekaterinburg', 'Екатеринбург', 56.84, 60.61, 'Asia/Yekaterinburg'],
  ['omsk', 'Омск', 54.99, 73.37, 'Asia/Omsk'],
  ['novosibirsk', 'Новосибирск', 55.03, 82.92, 'Asia/Novosibirsk'],
  ['istanbul', 'Стамбул', 41.01, 28.98, 'Europe/Istanbul'],
  ['dubai', 'Дубай', 25.2, 55.27, 'Asia/Dubai'],
  ['berlin', 'Берлин', 52.52, 13.4, 'Europe/Berlin'],
  ['london', 'Лондон', 51.51, -0.13, 'Europe/London'],
  ['newyork', 'Нью-Йорк', 40.71, -74.01, 'America/New_York'],
  ['seoul', 'Сеул', 37.57, 126.98, 'Asia/Seoul'],
  ['beijing', 'Пекин', 39.9, 116.41, 'Asia/Shanghai'],
].map(([id, name, lat, lon, zone]) => ({ id, name, lat, lon, zone }));

/** Сколько минут зона zone опережает UTC в момент ms. */
export function offset(zone, ms) {
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      })
        .formatToParts(ms)
        .map(x => [x.type, +x.value]),
    );
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 6e4) * 6e4) / 6e4);
  } catch {
    return null;
  }
}
const own = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return '';
  }
};
/** Города с местным временем устройства. Если таких нет — точка на меридиане часового пояса. */
export function nearby(ms = Date.now(), zone = own(), minutes = -new Date(ms).getTimezoneOffset()) {
  const list = PLACES.filter(p => offset(p.zone, ms) === minutes).sort((a, b) => (b.zone === zone) - (a.zone === zone));
  return list.length ? list : [{ id: 'zone', name: 'Твой часовой пояс', lat: 45, lon: minutes / 4, zone }];
}
export const find = (id, ms) => {
  const list = nearby(ms);
  return list.find(p => p.id === id) || list[0];
};
