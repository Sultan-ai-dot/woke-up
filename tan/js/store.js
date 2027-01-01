// Хранилище. На странице claude.ai данные лежат в личной части базы (её не видит даже владелец страницы),
// на обычном сайте — в памяти браузера. Копия в браузере есть всегда: приложение открывается сразу и без сети.
import { DEFAULTS } from './day.js';
import { cleanConfig, cleanNight, cleanNights, isDate } from './check.js';

const KEY = 'tan-v1';
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};

export class Store {
  constructor(onchange) {
    const s = read(),
      config = cleanConfig(s.config);
    this.fresh = !Object.keys(config).length; // ещё ни разу ничего не меняли
    this.state = { config: { ...DEFAULTS, ...config }, nights: cleanNights(s.nights) };
    const waiting = Object.keys(s.pending?.nights || {}).filter(isDate);
    this.pending = { config: cleanConfig(s.pending?.config), nights: Object.fromEntries(waiting.map(d => [d, 1])) }; // что ещё не дошло до базы
    this.onchange = onchange;
    this.col = null;
    this.synced = false;
    this.busy = new Set();
    this.place = 'browser'; // browser | wait | cloud | error
  }
  keep() {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ config: this.state.config, nights: this.state.nights, pending: this.pending }),
      );
    } catch {
      /* приватный режим: живём без копии */
    }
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

  setConfig(patch) {
    this.fresh = false;
    Object.assign(this.state.config, patch);
    this.state = { ...this.state };
    Object.assign(this.pending.config, patch);
    this.changed();
  }
  setNight(d, r) {
    this.fresh = false;
    this.state = { ...this.state, nights: { ...this.state.nights, [d]: r } };
    this.pending.nights[d] = 1;
    this.changed();
  }
  removeNight(d) {
    const nights = { ...this.state.nights };
    delete nights[d];
    this.state = { ...this.state, nights };
    this.pending.nights[d] = 1;
    this.changed();
  }
  addNights(map) {
    const nights = { ...this.state.nights };
    let n = 0;
    for (const [d, r] of Object.entries(map))
      if (!nights[d]) {
        nights[d] = r;
        this.pending.nights[d] = 1;
        n++;
      }
    this.state = { ...this.state, nights };
    if (n) this.changed();
    return n;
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
    this.place = 'wait';
    this.tell();
    try {
      const [db, user] = await Promise.all([use('db'), use('user')]),
        id = await user?.id();
      if (!db || !id) {
        this.place = 'browser';
        this.tell();
        return;
      }
      this.col = db.collection('data/users/' + id);
      const slow = setTimeout(() => {
        if (!this.synced) {
          this.place = 'error';
          this.tell();
        }
      }, 10000);
      this.col.limit(1000).onSnapshot(
        q => {
          if (!q.metadata.fromCache) {
            clearTimeout(slow);
            this.synced = true;
            this.place = 'cloud';
          }
          this.take(q);
        },
        () => {
          clearTimeout(slow);
          this.place = 'error';
          this.col = null;
          this.tell();
        },
      );
    } catch {
      this.place = 'error';
      this.tell();
    }
  }
  take(q) {
    const sure = !q.metadata.fromCache,
      nights = { ...this.state.nights },
      seen = new Set();
    let config = this.state.config;
    for (const doc of q.docs) {
      if (doc.id === 'config') config = { ...DEFAULTS, ...cleanConfig(doc.data()), ...this.pending.config };
      else if (doc.id.startsWith('n-')) {
        const d = doc.id.slice(2),
          r = isDate(d) && cleanNight(doc.data());
        seen.add(d);
        if (r && !this.pending.nights[d]) nights[d] = r;
      }
    }
    if (sure)
      for (const d of Object.keys(nights))
        if (!seen.has(d) && !this.pending.nights[d]) {
          if (this.known?.has(d)) delete nights[d];
          else this.pending.nights[d] = 1;
        } // удалено на другом устройстве или ещё не отправлено
    if (sure) this.known = seen;
    if (sure && q.docs.length) this.fresh = false;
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
    // одна запись на документ за раз
    if (this.busy.has(id) || this.busy.size > 5) return;
    this.busy.add(id);
    const d = id.startsWith('n-') ? id.slice(2) : null,
      sent = d ? null : { ...this.pending.config };
    try {
      const body = d ? this.state.nights[d] : this.state.config;
      if (d) delete this.pending.nights[d];
      await (body ? this.col.doc(id).set(structuredClone(body)) : this.col.doc(id).delete());
      if (sent)
        for (const k of Object.keys(sent))
          if (JSON.stringify(this.pending.config[k]) === JSON.stringify(sent[k])) delete this.pending.config[k];
      this.tries = 0;
      if (this.place !== 'cloud') {
        this.place = 'cloud';
        this.tell();
      }
    } catch (e) {
      if (d) this.pending.nights[d] = 1;
      this.tries = (this.tries || 0) + 1;
      this.place = 'error';
      this.tell();
      if (e?.code === 'unavailable' && this.tries < 4)
        await new Promise(r => setTimeout(r, 900 * this.tries + Math.random() * 600));
      else {
        this.col = null;
      }
    } finally {
      this.busy.delete(id);
      this.keep();
      this.flush();
    }
  }
}
