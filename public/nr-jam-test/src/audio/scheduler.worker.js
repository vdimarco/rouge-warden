// audio/scheduler.worker.js: the music scheduler's timer. Lane N.
// A classic worker with no imports. Timers in a worker are not throttled the way page timers are
// in a background tab, so the lookahead scheduler in music.js is not starved (SYNTHESIS risk 18).
// Messages in:  { cmd: 'start', ms } | { cmd: 'stop' }.   Message out: 'tick'.
let timer = 0;
self.onmessage = (e) => {
  const m = e.data || {};
  if (m.cmd === 'start') {
    if (timer) clearInterval(timer);
    timer = setInterval(() => self.postMessage('tick'), m.ms > 0 ? m.ms : 25);
  } else if (m.cmd === 'stop') {
    if (timer) clearInterval(timer);
    timer = 0;
  }
};
