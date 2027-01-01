// Экран «День»: картина, совет и распорядок.
import { Hero } from './hero.js';
import { MOODS } from './night.js';
import { build, summary } from './day.js';
import { venus, side } from './dome.js';
import { choose, figure, fullName, layout } from './figure.js';
import { HOUR, midnight, addDays, keyOf, clock, snap, span, gap, dayMonth, plural } from './time.js';

const $ = id => document.getElementById(id),
  all = s => [...document.querySelectorAll(s)];
const near5 = t => snap(t, 1 / 12),
  pct = v => `${Math.round(v)}\u00a0%`;
const range = ([a, b]) => `${clock(near5(a))}–${clock(near5(b))}`;
/** Меняет разметку, только если она правда изменилась: фокус и выделение не сбиваются. */
export function put(el, html) {
  if (el.put !== html) {
    el.put = html;
    el.innerHTML = html;
  }
}

export function initDay(ctx) {
  const { ui } = ctx,
    hero = new Hero($('hero'), onmove, dir => turn(dir > 0 ? 1 : 0));
  const entry = () => ctx.state.nights[ctx.day.today];

  function show(light = false) {
    const { day } = ctx,
      c = ctx.state.config,
      s = summary(day, ui.focus, c);
    const marks = [s.peak, s.dip, s.second].filter((m, i, list) => !i || Math.abs(m.t - list[i - 1].t) > 1.5);
    hero.show(day, ui.focus, { bed: s.bed, wake: s.wake, slept: near5(s.slept) }, marks);
    $('where').textContent = `${ctx.place.name}, ${dayMonth(keyOf(Date.now()))}`;
    for (const b of all('[data-seg]')) b.setAttribute('aria-pressed', +b.dataset.seg === ui.focus);
    const [title, text] = ui.focus ? tomorrow(s) : today(s);
    $('say').textContent = title;
    $('sub').textContent = text;
    if (light) return;
    actions(s);
    events(s, c);
    star(s, c);
    $('setup').hidden = !ctx.store.fresh;
  }

  /** Заголовок «Завтра»: когда лечь и что это даст. */
  function tomorrow(s) {
    const { tips } = ctx,
      sleep = span(near5(s.slept)),
      mean = Math.round(s.mean);
    if (tips.late)
      return ['Ложись сейчас', `Подъём в ${clock(s.wake)}, сна выйдет ${sleep}. Ясность дня ${pct(mean)}.`];
    if (tips.own && Math.abs(gap(tips.plan.b - tips.bed)) > 0.05) {
      const less = Math.round(advised()) - mean,
        points = `${less}\u00a0${plural(less, 'пункт', 'пункта', 'пунктов')}`;
      return [
        `Отбой в ${clock(s.bed)}`,
        `Сна ${sleep}. Завтра ясность ${pct(mean)}${less > 0 ? `: на ${points} ниже, чем если лечь в ${clock(tips.bed)}` : ''}.`,
      ];
    }
    if (tips.early !== null)
      return [
        `Ложись в ${clock(s.bed)}`,
        `Раньше внутренние часы не дадут уснуть. Подъём в ${clock(s.wake)}, ясность ${pct(mean)}.`,
      ];
    const extra = tips.extra >= 0.25 ? ` Тут ${span(near5(tips.extra))} сверху за недосып.` : '';
    return [
      `Ложись в ${clock(s.bed)}`,
      `Подъём в ${clock(s.wake)}, сна ${sleep}.${extra} Завтра ясность ${pct(mean)}.`,
    ];
  }
  /** Средняя ясность завтра, если лечь по совету. */
  function advised() {
    const { tips, day } = ctx,
      d = build(ctx.state, Date.now(), ctx.place, {
        cache: day,
        override: { [tips.key]: { b: tips.bed, w: tips.wake } },
      });
    return summary(d, 1, ctx.state.config).mean;
  }

  /** Заголовок «Сегодня»: что сейчас с головой и что дальше. */
  function today(s) {
    const { day } = ctx,
      t = day.now,
      sleep = span(near5(s.slept));
    if (ui.draft) return ['Как спалось?', `Сна ${sleep}, ясность дня ${pct(s.mean)}.`];
    if (!entry() && t < 20)
      return ['Как спалось?', 'Поставь луну на свой отбой, а солнце на подъём: увидишь прогноз на сегодня.'];
    if (t < s.wake) return [`Подъём в ${clock(s.wake)}`, `Ясность дня ${pct(s.mean)}.`];
    const title = `Ясность ${pct(day.clarity(t))}`;
    if (t >= s.end) return [title, 'Это сейчас. Пора спать.'];
    const next = [
      [s.peak, 'а к', 'будет'],
      [s.dip, 'к', 'спад до'],
      [s.second, 'к', 'снова'],
    ].find(([m]) => m.t > t + 0.3);
    return [
      title,
      next
        ? `Это сейчас, ${next[1]} ${clock(near5(next[0].t))} ${next[2]} ${pct(next[0].v)}.`
        : `Это сейчас. Отбой в ${clock(s.end)}.`,
    ];
  }

  function actions(s) {
    const { tips } = ctx,
      r = entry(),
      usual = ctx.goalFor(tips.key, false);
    if (ui.focus) {
      const back = tips.own && !tips.late && Math.abs(gap(tips.plan.b - tips.bed)) > 0.05,
        wake = Math.abs(tips.wake - usual) > 0.04;
      return put(
        $('act'),
        `<button type="button" class="btn main" data-do="sleep">Ложусь спать</button>${back ? `<button type="button" class="btn" data-do="advice">Вернуть ${clock(tips.bed)}</button>` : ''}${wake ? `<button type="button" class="btn" data-do="usual">Подъём как обычно, ${clock(usual)}</button>` : ''}`,
      );
    }
    if (r && !ui.draft)
      return put(
        $('act'),
        `<p class="soft">Ночь записана: сна ${span(near5(s.slept))}.</p><button type="button" class="btn" data-do="edit">Изменить</button>`,
      );
    const mood = ui.mood ?? r?.m ?? null,
      chips = MOODS.map(
        ([t, v]) => `<button type="button" class="chip" data-mood="${v}" aria-pressed="${mood === v}">${t}</button>`,
      ).join('');
    put(
      $('act'),
      `<div class="moods-row" role="group" aria-label="Самочувствие">${chips}</div><button type="button" class="btn main" data-do="save">Сохранить ночь</button>`,
    );
  }

  /** Распорядок: что и когда, по порядку. */
  function events(s, c) {
    const { day, place, tips } = ctx,
      { sun, wake: w } = s,
      list = [],
      add = (t, time, title, text) => list.push({ t, time, title, text });
    if (ui.focus) {
      add(
        s.bed - 1.5,
        clock(s.bed - 1.5),
        'Приглуши свет',
        'Выключи верхний свет, экран на минимум. Яркий вечер сдвигает внутренние часы позже.',
      );
      add(s.bed, clock(s.bed), 'Отбой', `Сна выйдет ${span(near5(s.slept))}, ещё ${span(c.latency)} на засыпание.`);
    }
    add(w, clock(w), 'Подъём', morning(sun, w, place, day.day0));
    add(
      s.peak.t,
      range(s.peak.range),
      'Самая ясная голова',
      `До ${pct(s.peak.v)}. Поставь сюда трудное: новую тему, задачи, код.`,
    );
    if (s.coffee > w + 1)
      add(
        s.coffee,
        `до ${clock(near5(s.coffee))}`,
        'Последний кофе',
        'Позже он отнимет часть ночного сна, даже если уснёшь легко.',
      );
    const nap = s.slept < c.need - 1 && s.dip.t < s.end - 8 ? ' или 20\u00a0минут сна' : '';
    add(s.dip.t, range(s.dip.range), 'Спад', `${pct(s.dip.v)}. Рутина, прогулка${nap}.`);
    if (s.second.t > s.dip.t + 1.5)
      add(s.second.t, range(s.second.range), 'Второй подъём', `${pct(s.second.v)}. Ещё одно хорошее окно для дела.`);
    if (!ui.focus) add(s.end, clock(s.end), 'Отбой', `Чтобы завтра встать в ${clock(tips.wake)}.`);
    list.sort((a, b) => a.t - b.t);
    $('listTitle').textContent = ui.focus ? 'Распорядок на завтра' : 'Распорядок на сегодня';
    put(
      $('events'),
      list
        .map(
          e =>
            `<li data-t="${e.t}"${e.t < day.now - 0.75 ? ' class="past"' : ''}><time>${e.time}</time><div><h3>${e.title}</h3><p>${e.text}</p></div></li>`,
        )
        .join(''),
    );
  }
  function morning(sun, w, place, day0) {
    const v = venus(day0 + w * HOUR, place.lat, place.lon),
      star = v ? ` Выгляни в окно: ${side(v.az)} горит Чолпон, Венера.` : '';
    if (sun.rise === null)
      return sun.maxAlt > 0 ? 'Солнце сегодня не заходит.' : 'Солнце сегодня не взойдёт: включи весь свет.';
    if (w < (sun.dawn ?? 0))
      return `Ещё темно: светать начнёт в ${clock(sun.dawn)}, солнце взойдёт в ${clock(sun.rise)}. Сразу включи весь свет.${star}`;
    if (w < sun.rise) return `Уже светает, солнце взойдёт в ${clock(sun.rise)}. Открой шторы.${star}`;
    return `Солнце встало в ${clock(sun.rise)}. Открой шторы: утренний свет держит внутренние часы на месте.`;
  }

  /** Созвездие, которое зажжёт подъём вовремя, или то, что зажглось сегодня. */
  function star(s, c) {
    const id = ui.focus ? choose(ctx.day.day0 + s.wake * HOUR, ctx.place, c.sky).id : entry()?.c,
      f = id && figure(id),
      done = !ui.focus;
    $('star').hidden = !f;
    if (!f) return;
    const stars = layout(f, 360, 230, 26),
      ys = stars.map(p => p.y),
      at = new Map(stars.map(p => [p.id, p])),
      lines = f.edges
        .map(
          ([a, b]) =>
            `M${at.get(a).x.toFixed(1)} ${at.get(a).y.toFixed(1)}L${at.get(b).x.toFixed(1)} ${at.get(b).y.toFixed(1)}`,
        )
        .join('');
    const text = done
      ? 'Подъём был вовремя, и оно останется на твоём небе.'
      : c.sky[id]
        ? 'Все созвездия над городом уже твои. Это зажглось раньше остальных.'
        : `Встань в ${clock(s.wake)}, можно на 15 минут раньше или позже, и оно останется на твоём небе.`;
    put(
      $('star'),
      `<h2>${done ? 'Сегодня зажглось' : 'Завтра зажжётся'}</h2><svg class="figure${done ? ' on' : ''}" viewBox="0 ${(Math.min(...ys) - 20).toFixed(0)} 360 ${(Math.max(...ys) - Math.min(...ys) + 40).toFixed(0)}" role="img" aria-label="${fullName(f)}"><path d="${lines}"/>${stars.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}"/>`).join('')}</svg><h3>${fullName(f)}</h3><p class="soft">${text}</p>`,
    );
  }

  /** Палец двигает луну или солнце. value — часы от полуночи «сегодня». */
  function onmove({ which, value, done }) {
    const { day, tips } = ctx,
      d = addDays(day.today, ui.focus),
      v = value - (midnight(d) - day.day0) / HOUR,
      n = day.nights.find(x => x.d === ui.focus),
      base = (midnight(d) - day.day0) / HOUR;
    let b = n.bed - base,
      w = n.wake - base;
    if (which === 'bed') b = Math.max(w - 15, Math.min(w - 1, v));
    else w = Math.max(b + 1, Math.min(b + 15, v));
    if (!ui.focus) w = Math.min(w, Math.max(b + 1, day.now));
    // Завтрашний отбой, который никто не трогал, сам подстраивается под новый подъём
    const auto = ui.focus && which === 'wake' && !(ui.draft ? ui.draft.b != null : tips.own);
    if (auto) w = Math.max(3, Math.min(15, v));
    ui.draft = { d, b: auto ? null : snap(b), w: snap(w) };
    if (done && ui.focus) {
      const tonight = ui.draft;
      ui.draft = null;
      ctx.store.setConfig({ tonight });
      return;
    }
    ctx.compute(day);
    show(!done);
  }

  function save() {
    const { day } = ctx,
      d = day.today,
      n = day.nights.find(x => x.d === 0),
      old = entry();
    const id = ctx.record(d, {
      b: snap(n.bed),
      w: snap(n.wake),
      m: ui.mood ?? old?.m ?? null,
      p: old?.p ?? ctx.goalFor(d),
      s: old?.s ?? 'hand',
    });
    ui.draft = ui.mood = null;
    hero.lift(1100);
    ctx.toast(id ? `Подъём вовремя: зажглось созвездие ${ctx.figure(id)}` : 'Ночь записана');
  }

  const DO = {
    sleep: () => ctx.startNight(),
    save,
    edit: () => ctx.openNight(ctx.day.today),
    advice: () => ctx.store.setConfig({ tonight: { d: ctx.tips.key, b: null, w: ctx.tips.wake } }),
    usual: () => ctx.store.setConfig({ tonight: null }),
  };
  $('act').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (!b.dataset.mood) return DO[b.dataset.do]?.();
    ui.mood = +b.dataset.mood;
    for (const x of all('#act [data-mood]')) x.setAttribute('aria-pressed', x === b);
  });
  function turn(focus) {
    if (ui.focus === focus) return;
    ui.focus = focus;
    ui.draft = ui.mood = null;
    ctx.compute(ctx.day);
    show();
  }
  for (const b of all('[data-seg]')) b.addEventListener('click', () => turn(+b.dataset.seg));
  $('events').addEventListener('click', e => {
    const li = e.target.closest('li');
    if (li) hero.flash(+li.dataset.t);
  });

  return { show, lift: () => hero.lift(1800), busy: () => !!hero.drag || !!ui.draft };
}
