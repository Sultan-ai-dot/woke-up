// Окна и поля: привычный режим, правка любой ночи, копия данных.
import { MOODS } from './night.js';
import { cleanConfig, cleanNights } from './check.js';
import { nearby } from './places.js';
import { nightOf } from './day.js';
import { clock, parse, bedFrom, span, dayMonth, plural } from './time.js';

const $ = id => document.getElementById(id);
const WHERE = {
  browser: 'Записи хранятся только в этом браузере, на этом устройстве.',
  wait: 'Подключаю твою базу…',
  cloud: 'Записи хранятся в твоей личной части базы этой страницы. Их видишь только ты, с любого своего устройства.',
  error: 'База сейчас не отвечает. Записи лежат в этом браузере и уйдут туда, когда она вернётся.',
};
const options = (list, text) => list.map(v => `<option value="${v}">${text(v)}</option>`).join('');

export function initForms(ctx) {
  const { store } = ctx;

  /* Привычный режим: одни и те же поля в первой карточке и в настройках */
  for (const box of document.querySelectorAll('[data-fields]')) {
    const id = box.dataset.fields;
    box.innerHTML = `<label>Обычно ложусь в<input type="time" id="${id}Bed" required></label>
      <label>Обычно встаю в<input type="time" id="${id}Wake" required></label>
      <label>Сколько сна нужно<select id="${id}Need">${options(
        Array.from({ length: 19 }, (_, i) => 6 + i / 4),
        span,
      )}</select></label>
      <label>Город<select id="${id}City">${nearby()
        .map(p => `<option value="${p.id}">${p.name}</option>`)
        .join('')}</select></label>
      ${id === 'set' ? `<label>Засыпаю примерно за<select id="setLatency">${options([1 / 12, 1 / 6, 0.25, 1 / 3, 0.5, 0.75, 1], span)}</select></label>` : ''}
      <p class="hint">В 13–18 лет нужно 8–10 часов сна, взрослым не меньше 7.</p>`;
  }
  const nearest = (select, v) => {
    const list = [...select.options];
    select.value = list.reduce((a, b) => (Math.abs(b.value - v) < Math.abs(a.value - v) ? b : a)).value;
  };
  function fill(id) {
    const c = ctx.state.config;
    $(id + 'Bed').value = clock(c.bed);
    $(id + 'Wake').value = clock(c.wake);
    nearest($(id + 'Need'), c.need);
    $(id + 'City').value = ctx.place.id;
    if (id === 'set') nearest($('setLatency'), c.latency);
  }
  function take(id) {
    const b = parse($(id + 'Bed').value),
      w = parse($(id + 'Wake').value);
    if (b === null || w === null) return;
    let bed = bedFrom(b);
    if (w - bed < 2) bed -= 24;
    if (w - bed > 16) return ctx.toast('Проверь время: сна выходит больше 16 часов');
    store.setConfig({
      bed,
      wake: w,
      need: +$(id + 'Need').value,
      city: $(id + 'City').value,
      ...(id === 'set' ? { latency: +$('setLatency').value } : {}),
    });
  }
  fill('first');
  $('setup').addEventListener('submit', e => {
    e.preventDefault();
    take('first');
    scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('settings').addEventListener('change', e => {
    if (e.target.closest('[data-fields]')) take('set');
  });
  $('place').addEventListener('click', () => {
    fill('set');
    $('settings').showModal();
  });
  $('tryAlarm').addEventListener('click', () => {
    $('settings').close();
    ctx.startNight(true);
  });
  for (const d of document.querySelectorAll('dialog'))
    d.addEventListener('click', e => {
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom))
        d.close();
    });

  /* Копия данных */
  $('saveCopy').addEventListener('click', () =>
    ctx.download(
      `tan-${ctx.day.today}.json`,
      JSON.stringify({ app: 'tan', config: ctx.state.config, nights: ctx.state.nights }, null, 1),
      'application/json',
    ),
  );
  $('loadCopy').addEventListener('change', async e => {
    const [file] = e.target.files;
    if (!file) return;
    try {
      restore(JSON.parse(await file.text()));
    } catch {
      ctx.toast('Это не копия из приложения «Таң»');
    }
    e.target.value = '';
  });
  /** Добавляет из копии то, чего ещё нет. Чужому файлу не верим: он проходит ту же проверку, что и база. */
  function restore(o) {
    if (o?.app !== 'tan') throw new Error('другой файл');
    const mine = ctx.state.config,
      nights = cleanNights(o.nights),
      c = cleanConfig(o.config),
      sky = { ...c.sky, ...mine.sky };
    for (const [d, r] of Object.entries(nights)) if (r.c) sky[r.c] ??= d;
    const n = store.addNights(nights);
    store.setConfig({ ...c, sky, tonight: mine.tonight, plan: mine.plan ?? c.plan ?? null });
    fill('set');
    ctx.toast(`Добавлено ${n} ${plural(n, 'ночь', 'ночи', 'ночей')}`);
  }
  const wipe = $('wipe');
  let sure = 0;
  wipe.addEventListener('click', () => {
    clearTimeout(sure);
    if (wipe.textContent !== 'Точно стереть?') {
      wipe.textContent = 'Точно стереть?';
      sure = setTimeout(() => {
        wipe.textContent = 'Стереть всё';
      }, 5000);
      return;
    }
    store.clear();
    wipe.textContent = 'Стереть всё';
    $('settings').close();
    ctx.toast('Данные стёрты');
  });

  /* Правка любой ночи */
  let editing = null;
  const moods = () => {
    $('editMood').innerHTML = MOODS.map(
      ([t, v]) => `<button type="button" class="chip" data-mood="${v}" aria-pressed="${editing.m === v}">${t}</button>`,
    ).join('');
  };
  function openNight(d) {
    const r = ctx.state.nights[d],
      n = r ? { bed: r.b, wake: r.w } : nightOf(d, ctx.state);
    editing = { d, m: r?.m ?? null };
    $('editTitle').textContent = `Ночь на ${dayMonth(d)}`;
    $('editBed').value = clock(n.bed);
    $('editWake').value = clock(n.wake);
    $('editDel').hidden = !r;
    moods();
    $('edit').showModal();
  }
  $('editMood').addEventListener('click', e => {
    const b = e.target.closest('[data-mood]');
    if (!b) return;
    editing.m = editing.m === +b.dataset.mood ? null : +b.dataset.mood;
    moods();
  });
  $('editSave').addEventListener('click', () => {
    const b = parse($('editBed').value),
      w = parse($('editWake').value),
      old = ctx.state.nights[editing.d];
    if (b === null || w === null) return ctx.toast('Впиши оба времени');
    let bed = bedFrom(b);
    if (w - bed < 0.5) bed -= 24;
    if (w - bed > 20) return ctx.toast('Проверь время: ночь длиннее 20 часов');
    if (editing.d === ctx.day.today && w > ctx.day.now + 0.1) return ctx.toast('Этот подъём ещё не наступил');
    $('edit').close();
    ctx.ui.draft = null;
    const id = ctx.record(editing.d, {
      b: bed,
      w,
      m: editing.m,
      p: old ? (old.p ?? null) : ctx.goalFor(editing.d),
      s: old?.s ?? 'hand',
    });
    ctx.toast(id ? `Подъём вовремя: зажглось созвездие ${ctx.figure(id)}` : 'Ночь записана');
  });
  $('editDel').addEventListener('click', () => {
    const { d } = editing,
      old = ctx.state.nights[d],
      sky = { ...ctx.state.config.sky };
    if (old?.c && sky[old.c] === d) {
      delete sky[old.c];
      store.setConfig({ sky });
    }
    store.removeNight(d);
    $('edit').close();
    ctx.toast('Запись удалена');
  });

  const status = () => {
    $('dataPlace').textContent = WHERE[store.place];
  };
  status();
  return { openNight, status };
}
