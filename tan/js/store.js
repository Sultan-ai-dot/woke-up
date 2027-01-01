// Хранилище. На странице claude.ai данные лежат в личной части базы (её не видит даже владелец страницы),
// на обычном сайте — в памяти браузера. Копия в браузере есть всегда: приложение открывается сразу и без сети.
import { DEFAULTS } from './day.js';
import { cleanConfig, cleanNight, cleanNights, isDate } from './check.js';

const KEY = 'tan-v1';
const read = key => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
};
const write = (key, o) => {
  try {
    localStorage.setItem(key, JSON.stringify(o));
  } catch {
    /* приватный режим: живём без копии */
  }
};
const pause = ms => new Promise(r => setTimeout(r, ms));

export class Store {
  constructor(onchange) {
    this.onchange = onchange;
    this.col = null;
    this.synced = false;
    this.busy = new Set();
    this.tries = 0;
    this.place = 'browser'; // browser | wait | cloud | error
    this.load(read(KEY));
  }
  /** Копия из браузера. who — чья она, known — ночи, которые уже были в базе, pending — что до базы ещё не дошло. */
  load(s) {
    const config = cleanConfig(s.config),
      waiting = Object.keys(s.pending?.nights || {}).filter(isDate);
    this.who = typeof s.who === 'string' ? s.who : null;
    this.fresh = !Object.keys(config).length; // ещё ни разу ничего не меняли
    this.state = { config: { ...DEFAULTS, ...config }, nights: cleanNights(s.nights) };
    this.known = new Set(Array.isArray(s.known) ? s.known.filter(isDate) : []);
    this.pending = { config: cleanConfig(s.pending?.config), nights: Object.fromEntries(waiting.map(d => [d, 1])) };
  }
  copy() {
    return { who: this.who, ...this.state, known: [...this.known], pending: this.pending };
  }
  keep() {
    write(KEY, this.copy());
  }
  changed() {
    this.keep();
    this.tell();
    this.flush();
  }
  /** Несколько изменений подряд дают одну перерисовку. */
  tell() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.onchange?.(this);
    });
  }
  move(place) {
    if (this.place === place) return;
    this.place = place;
    this.tell();
  }

  setConfig(patch) {
    this.fresh = false;
    this.state = { ...this.state, config: { ...this.state.config, ...patch } };
    Object.assign(this.pending.config, patch);
    this.changed();
  }
  setNight(d, r) {
    this.addNights({ [d]: r }, true);
  }
  /** Добавляет ночи; имеющиеся меняет, только если replace. Возвращает, сколько записано. */
  addNights(map, replace = false) {
    const list = Object.entries(map).filter(([d]) => replace || !this.state.nights[d]);
    if (!list.length) return 0;
    this.fresh = false;
    this.state = { ...this.state, nights: { ...this.state.nights, ...Object.fromEntries(list) } };
    for (const [d] of list) this.pending.nights[d] = 1;
    this.changed();
    return list.length;
  }
  removeNight(d) {
    const nights = { ...this.state.nights };
    delete nights[d];
    this.state = { ...this.state, nights };
    this.pending.nights[d] = 1;
    this.changed();
  }
  clear() {
    this.fresh = true;
    for (const d of Object.keys(this.state.nights)) this.pending.nights[d] = 1;
    this.state = { config: { ...DEFAULTS }, nights: {} };
    this.pending.config = { ...DEFAULTS };
    this.changed();
  }

  /** Подключает базу страницы claude.ai, если она есть. */
  async connect() {
    const use = globalThis.claude?.use;
    if (!use) return;
    this.move('wait');
    try {
      const [db, user] = await Promise.all([use('db'), use('user')]),
        id = await user?.id();
      if (!db || !id) return this.move('browser');
      if (this.who && this.who !== id) {
        // в этом браузере страницу открыл другой человек: у каждого своя копия
        write(`${KEY}-${this.who}`, this.copy());
        this.load(read(`${KEY}-${id}`));
      }
      this.who = id;
      this.col = db.collection('data/users/' + id);
      const slow = setTimeout(() => this.synced || this.move('error'), 10000);
      this.col.onSnapshot(
        q => {
          if (!q.metadata.fromCache) {
            clearTimeout(slow);
            this.synced = true;
            this.place = 'cloud';
          }
          this.take(q);
        },
        e => {
          clearTimeout(slow);
          this.col = null;
          this.synced = false;
          this.move(e?.code === 'unavailable' ? 'error' : 'browser');
          if (e?.code === 'unavailable') setTimeout(() => this.connect(), 30000);
        },
      );
    } catch {
      this.move('browser');
    }
  }
  /** Снимок базы. Своё, ещё не отправленное, важнее; остальное берём из неё. */
  take(q) {
    const sure = !q.metadata.fromCache,
      nights = { ...this.state.nights },
      seen = new Set(),
      mine = d => this.pending.nights[d] || this.busy.has('n-' + d);
    let { config } = this.state;
    for (const doc of q.docs) {
      if (doc.id === 'config') config = { ...DEFAULTS, ...cleanConfig(doc.data()), ...this.pending.config };
      else if (doc.id.startsWith('n-')) {
        const d = doc.id.slice(2),
          r = isDate(d) && cleanNight(doc.data());
        seen.add(d);
        if (r && !mine(d)) nights[d] = r;
      }
    }
    if (sure) {
      const empty = !q.docs.length; // пустая база — это новая страница, а не удаление всего
      for (const d of Object.keys(nights)) {
        if (seen.has(d) || mine(d)) continue;
        if (this.known.has(d) && !empty)
          delete nights[d]; // удалено на другом устройстве
        else this.pending.nights[d] = 1; // сюда ещё не отправляли
      }
      if (!empty) this.fresh = false;
      else if (!this.fresh) this.pending.config = { ...config };
      this.known = seen;
    }
    this.state = { config, nights };
    this.keep();
    this.tell();
    if (sure) this.flush();
  }
  flush() {
    if (!this.col || !this.synced) return;
    if (Object.keys(this.pending.config).length) this.push('config');
    for (const d of Object.keys(this.pending.nights)) this.push('n-' + d);
  }
  async push(id) {
    if (this.busy.has(id) || this.busy.size > 5) return; // одна запись на документ за раз
    this.busy.add(id);
    const d = id === 'config' ? null : id.slice(2),
      sent = { ...this.pending.config };
    try {
      const body = d ? this.state.nights[d] : this.state.config,
        doc = this.col.doc(id);
      if (d) delete this.pending.nights[d];
      await (body ? doc.set(structuredClone(body)) : doc.delete());
      if (!d) {
        for (const k of Object.keys(sent))
          if (JSON.stringify(this.pending.config[k]) === JSON.stringify(sent[k])) delete this.pending.config[k];
      } else if (body) this.known.add(d);
      else this.known.delete(d);
      this.tries = 0;
      if (this.synced) this.move('cloud');
    } catch (e) {
      if (d) this.pending.nights[d] = 1;
      if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') {
        this.move('error');
        await pause(Math.min(60000, 700 * 2 ** this.tries++) * (1 + Math.random() / 2));
      } else {
        this.col = null; // писать сюда нельзя: записи остаются в браузере
        this.move('browser');
      }
    } finally {
      this.busy.delete(id);
      this.keep();
      this.flush();
    }
  }
}
