// Event queue: emit() stores, flush() delivers. Call flush once per sim tick.
// Events emitted while flushing wait for the next flush. Listener '*' gets every event as (data, type).
// The queue is two parallel arrays reused every tick, so steady use does not allocate.
export function createEvents() {
  let types = [], datas = [], n = 0;
  let backT = [], backD = [];
  const listeners = new Map();
  const all = [];
  return {
    emit(type, data) { types[n] = type; datas[n] = data; n++; },
    on(type, fn) {
      const list = type === '*' ? all : (listeners.get(type) || (listeners.set(type, []), listeners.get(type)));
      list.push(fn);
      return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
    },
    flush() {
      const count = n;
      // Swap buffers so new emits during delivery go to the next flush.
      const t = types, d = datas;
      types = backT; datas = backD; backT = t; backD = d; n = 0;
      for (let i = 0; i < count; i++) {
        const type = t[i], data = d[i];
        const list = listeners.get(type);
        if (list) for (let j = 0; j < list.length; j++) list[j](data, type);
        for (let j = 0; j < all.length; j++) all[j](data, type);
        d[i] = null;
      }
    },
    clear() { for (let i = 0; i < n; i++) datas[i] = null; n = 0; },
    get pending() { return n; },
  };
}
