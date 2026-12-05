// Small event bus. Handlers run in the order they were added.

export function createEvents() {
  const map = new Map();
  function on(name, fn) {
    let list = map.get(name);
    if (!list) map.set(name, (list = []));
    list.push(fn);
    return () => off(name, fn);
  }
  function off(name, fn) {
    const list = map.get(name);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }
  function once(name, fn) {
    const un = on(name, (...a) => { un(); fn(...a); });
    return un;
  }
  function emit(name, data) {
    const list = map.get(name);
    if (!list) return 0;
    const copy = list.slice(); // a handler may remove itself
    for (let i = 0; i < copy.length; i++) copy[i](data, name);
    return copy.length;
  }
  function clear(name) { if (name) map.delete(name); else map.clear(); }
  return { on, off, once, emit, clear };
}
