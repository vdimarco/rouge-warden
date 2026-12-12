// Tagged logs with levels. Every entry also goes into a shared ring (last 300) for the debug overlay.
const LEVELS = { debug: 0, info: 1, warn: 2, error: 3, off: 4 };
const RING = 300;
const ring = [];
let defaultLevel = 'info';

function consoleSink(level, msg) {
  const f = level === 'error' ? console.error : level === 'warn' ? console.warn : level === 'debug' ? console.debug : console.log;
  f(msg);
}

export function createLog(tag, opts = {}) {
  let level = LEVELS[opts.level || defaultLevel];
  const sink = opts.sink || consoleSink;
  const write = (lvl) => (...args) => {
    if (LEVELS[lvl] < level) return;
    const msg = args.map((a) => (typeof a === 'string' ? a : typeof a === 'object' && a !== null ? JSON.stringify(a) : String(a))).join(' ');
    ring.push({ t: Date.now(), level: lvl, tag, msg });
    if (ring.length > RING) ring.shift();
    sink(lvl, `[${tag}] ${msg}`);
  };
  return {
    debug: write('debug'), info: write('info'), warn: write('warn'), error: write('error'),
    setLevel(name) { level = LEVELS[name]; },
    history: () => ring.slice(),
  };
}
createLog.history = () => ring.slice();
createLog.setDefaultLevel = (name) => { defaultLevel = name; };
