// Главный модуль: собирает экраны, хранит общее состояние, запускает ночной режим.
import { Store } from './store.js';
import { Night } from './night.js';
import { ON_TIME } from './journal.js';
import { find } from './places.js';
import { overhead } from './heaven.js';
import { figure, fullName } from './figure.js';
import { build, bedtime, nightOf, dayKey } from './day.js';
import { HOUR, midnight, addDays, keyOf, gap, snap } from './time.js';
import { initDay } from './dayview.js';
import { initRhythm } from './rhythm.js';
import { initSky } from './skyview.js';
import { initLab } from './lab.js';
import { initForms } from './forms.js';

const $ = id => document.getElementById(id);
const TABS = ['day', 'rhythm', 'sky', 'lab'];

/** Всё, чем пользуются экраны. draft — ночь, которую сейчас примеряют: { d, b, w }. */
const ctx = {
  store: null,
  day: null,
  place: null,
  tips: null,
  ui: { tab: 'day', focus: 1, draft: null, mood: null },
  get state() {
    return this.store.state;
  },
  compute,
  show,
  toast,
  download,
  record,
  goalFor,
  startNight,
  openNight: d => pages.forms.openNight(d),
  figure: id => fullName(figure(id)),
};
const pages = {};
let night;

/** Пересчитывает вчера, сегодня и завтра. cache — прошлый результат, если записи не менялись. */
function compute(cache = null) {
  const now = Date.now(),
    saved = ctx.state,
    { draft } = ctx.ui;
  const tomorrow = addDays(dayKey(now, saved), 1);
  const s = draft?.d === tomorrow ? { ...saved, config: { ...saved.config, tonight: draft } } : saved;
  ctx.place = find(s.config.city, now);

  // Внутренние часы считаются по журналу и плану, без сегодняшних примерок: проценты не прыгают, когда отпускаешь луну
  const base = build({ ...s, config: { ...s.config, tonight: null } }, now, ctx.place, { cache }),
    tip = bedtime(s, base, 1);
  const chosen = s.config.tonight?.d === tomorrow ? s.config.tonight : null;
  const clockNow = (now - midnight(tomorrow)) / HOUR,
    want = chosen?.b ?? tip.bed;
  const late = !draft && clockNow > want + 0.04; // время отбоя уже прошло: лечь можно только сейчас
  const plan = { b: late ? Math.min(snap(clockNow + 1 / 24), tip.wake - 0.5) : want, w: tip.wake };
  const override = { [tomorrow]: plan };

  // Сегодняшний подъём ещё не записан, но позже, чем сейчас, он быть не мог
  const last = nightOf(base.today, s);
  if (!s.nights[base.today] && base.now < last.wake)
    override[base.today] = { b: Math.min(last.bed, base.now - 1), w: Math.floor(base.now * 12) / 12 };
  if (draft?.d === base.today) override[base.today] = draft;

  ctx.day = build(s, now, ctx.place, { cache: base, override });
  ctx.tips = { ...tip, own: chosen?.b != null, late, plan };
}

/** Перерисовывает открытый экран. */
function show(light = false) {
  pages[ctx.ui.tab].show(light);
}

/** Намеченный подъём дня d: с ним сравнивается настоящий. chosen = false — без разового выбора на сегодня. */
function goalFor(d, chosen = true) {
  const { config } = ctx.state;
  return nightOf(d, { config: chosen ? config : { ...config, tonight: null }, nights: {} }).wake;
}

/** Записывает ночь. Подъём вовремя зажигает созвездие; возвращает его id. */
function record(d, r, won = null) {
  const { config: c, nights } = ctx.state,
    old = nights[d];
  const onTime = r.p != null && Math.abs(gap(r.w - r.p)) <= ON_TIME;
  let id = old?.c ?? null;
  if (onTime && !id) {
    const up = overhead(midnight(d) + r.w * HOUR, ctx.place.lat, ctx.place.lon).map(x => x.figure.id);
    id = won && !c.sky[won] ? won : (up.find(x => !c.sky[x]) ?? won);
  }
  if (id && !c.sky[id]) ctx.store.setConfig({ sky: { ...c.sky, [id]: d } });
  ctx.store.setNight(d, id ? { ...r, c: id } : r);
  return onTime && id !== old?.c ? id : null;
}

/* Ночной режим */
const NIGHT = 'tan-night'; // идущая ночь: если страница перезагрузится, будильник останется заведён
let sleeping = null;
function keepNight(r) {
  sleeping = r;
  try {
    if (r) localStorage.setItem(NIGHT, JSON.stringify(r));
    else localStorage.removeItem(NIGHT);
  } catch {
    /* приватный режим */
  }
}
function keptNight() {
  try {
    return JSON.parse(localStorage.getItem(NIGHT));
  } catch {
    return null;
  }
}

function startNight(test = false) {
  const { day, state } = ctx,
    now = Date.now(),
    last = nightOf(day.today, state);
  const soon = !state.nights[day.today] && day.now < 12 && last.wake > day.now + 0.5; // под утро: подъём ещё сегодня
  const wake = soon ? last.wake : day.nights.find(n => n.d === 1).wake;
  night.start({
    wakeMs: test ? now + 13000 : day.day0 + wake * HOUR,
    place: ctx.place,
    lit0: state.config.sky,
    kind: state.config.sound,
    test,
  });
}
function endNight(r) {
  compute();
  show();
  if (!r) return;
  if (r.tested) return toast('Рассвет и звонок работают. На ночь оставь и обычный будильник.');
  if (r.up - r.from < 2 * HOUR) return toast('Меньше двух часов: в журнал не записываю');
  const d = keyOf(r.up),
    h = ms => snap((ms - midnight(d)) / HOUR),
    w = h(r.up);
  const id = record(d, { b: Math.max(h(r.from), w - 16), w, m: r.mood, p: h(r.wakeMs), s: 'night' }, r.figure);
  ctx.ui.focus = 0;
  location.hash = 'day';
  pages.day.lift();
  toast(id ? `Вовремя! Зажглось созвездие ${ctx.figure(id)}` : 'Ночь записана');
}

/** Короткое сообщение внизу экрана. */
function toast(text) {
  const el = $('toast'),
    hide = () => {
      if (!el.hidden) el.hidePopover?.();
      el.hidden = true;
      el.textContent = '';
    };
  hide();
  el.hidden = false;
  el.showPopover?.(); // popover рисуется поверх открытых окон
  requestAnimationFrame(() => {
    el.textContent = text;
  });
  clearTimeout(toast.timer);
  toast.timer = setTimeout(hide, 4500);
}

/** Сохраняет файл: на claude.ai через её разрешение, на обычном сайте — ссылкой. */
async function download(filename, text, type) {
  const data = new Blob([text], { type });
  if (globalThis.claude?.use) {
    const files = await claude.use('downloads');
    if (!files) return toast('Здесь скачивание недоступно');
    try {
      await files.save({ filename, data });
    } catch {
      /* человек передумал */
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}

/* Вкладки */
function route() {
  const hash = location.hash.slice(1),
    tab = TABS.includes(hash) ? hash : 'day';
  ctx.ui.tab = tab;
  for (const t of TABS) $(t).hidden = t !== tab;
  for (const a of document.querySelectorAll('.tabs a'))
    a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + tab);
  scrollTo(0, 0);
  show();
}

function start(saved) {
  const { ui } = ctx;
  ctx.store = new Store(() => {
    if (!night.on) {
      compute();
      show();
    }
    pages.forms.status();
  });
  compute();
  ui.focus = saved?.focus ?? (ctx.day.now < 15 ? 0 : 1);
  Object.assign(pages, {
    day: initDay(ctx),
    rhythm: initRhythm(ctx),
    sky: initSky(ctx),
    lab: initLab(ctx),
    forms: initForms(ctx),
  });
  night = new Night($('night'), { onend: endNight });
  night.onkind = id => ctx.store.setConfig({ sound: id });
  night.onsave = keepNight;

  addEventListener('hashchange', route);
  route();
  ctx.store.connect();
  const open = saved?.night ?? keptNight();
  if (open && Date.now() < open.wakeMs + 3 * HOUR)
    night.start({ ...open, place: ctx.place, lit0: ctx.state.config.sky, kind: ctx.state.config.sound });
  const fresh = () => {
    if (!document.hidden && !night.on && !pages.day.busy()) {
      compute(ctx.day);
      show();
    }
  };
  setInterval(fresh, 6e4);
  document.addEventListener('visibilitychange', fresh);

  globalThis.claude?.hot?.snapshot?.(() => ({ focus: ui.focus, night: sleeping }));
  if ('serviceWorker' in navigator && !globalThis.claude && location.protocol === 'https:')
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

const hot = globalThis.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data);
