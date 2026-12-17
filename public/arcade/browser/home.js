import { drawCharms, handoff } from './charms.js';
import { itinerary } from './routes.js';
// Use the same game IDs, routes, groups and featured order as the cabinet hall.
(() => {
  'use strict';
  if (!document.documentElement.hasAttribute('data-browser')) return;

  const captions = {
    fish: 'Loon Lake goes quiet. Your bobber slips under the water. Then the reel starts to sing.',
    tidebreak: 'Two heroes stand beside you, three across the water. The shore begins to shift.',
    wild: 'The wind catches your beach umbrella. Suddenly you’re flying over the lake.',
    vr: 'You swing between rooftops at sunset. Your rope has a plunger on the end.',
    crimson: 'You face a mountain man in the red hills of Sedona. He turns into a grizzly.',
    'river-rush': 'You crest a wave in the rapids. Moonlit ruins rise around the bend.',
    plungerd: 'You’re off to the cottage. Six bosses stand between Toronto and the lake.',
    drain: 'The outhouse backed up. Now you’re digging under the cottage with a plunger.',
    brawl: 'The sun’s setting on the dock. Your friends are trying to knock you off it.',
    pingpong: 'Your neighbour serves across the table. Your phone is the paddle.',
    'lake-brawl': 'You’re on thin ice with the world’s leaders. The winner gets to name the lake.',
    olympus: 'You borrow a little power from the gods. The next guardian is already on its way.',
    moonwell: 'Your pinball is a pearl. Each moonlit island is another table.',
    primordia: 'You’re a speck in a petri dish. The cells glow and the red ones hunt.',
    'ahead-of-the-light': 'The stars bunch up and turn blue. You’re racing the light itself home.',
    'light-years-home':
      'You bank the little Tern around a galaxy. Home is a billion light-years away.',
    'first-breath': 'Your tiny heart begins to beat. Somewhere outside, you hear a familiar voice.',
    frostwing: 'You skim a frozen moon, gathering energy from meteorites for your squadron.',
    'ember-drift': 'You’re the last glow of an ember. Each star you light keeps you burning.',
    'ember-tide': 'Thirty islands pass beneath your wings. Somewhere up here is the ace.',
    'neon-revenant': 'You’re back in the neon rain. The route to the next boss has changed.',
    hairline: 'You shrink until the inside of a computer chip is a world you can explore.',
    'ascii-front': 'Your base is under siege. Even the battlefield is made of letters and symbols.',
    'battle-tanks': 'A field of glowing dots stretches out in front of you. Somewhere is the exit.',
    breakthrough: 'The planet is warming. Which clean technology gets your funding this year?',
    'follow-suit': 'You play a heart. Now every card in your chain has to follow suit or rank.',
    'silent-depth': 'You’re deep in the Pacific. A convoy passes over your submarine.',
    'hollow-crown': 'Draft a hero, fight across the river and break the enemy Crownstone.',
    'greenlight-fm': 'Four lights, a waterfront rush hour and a live radio show. Each tap adds a beat.',
    rootfall: 'Your team of five enters the woods. Three paths lead to the rival Heartwood.',
    gta: 'Parc La Fontaine is in trouble. You and a friend race across Montréal.',
    lab: 'You’ve found the workshop. Even the half-finished games are yours to try.',
    worlds: 'You fold a river with one thumb. With the same thumb, you stir up a storm.',
    neon: 'Your rival glows against the dark. A tilt of your phone begins the duel.',
    echo: 'Eight loon chicks paddle in a line behind you. The eel is hungry.',
    tellme: 'Everyone at the table can see your card except you. What gave it away?',
    plunge: 'You tuck your wings and dive into a lake. Winter is right behind you.',
    creek: 'You dip your paddle into an eddy. For a moment, the river runs your way.',
    tilt: 'Your pinball leaves orbit. Out here, you get to bend gravity.',
    rules: 'You build a level under the cottage. Can a friend beat you at your own game?',
    afterlight: 'Strangers fall in behind you. A golden beacon glows across the dark.',
    'last-light': 'You set sail for home with a few sparks to keep alive across three crossings.',
    'lighthouse-keeper':
      'Your beam sweeps through the fog. Eight boats are looking for the way home.',
    'echoes-under-ice':
      'You slip under the ice. Six lost bells are ringing somewhere in the fjord.',
    'last-train-home':
      'Headlights streak across the wet street. You’re racing to catch the last train.',
    'firefly-courier':
      'You carry a little swarm of light through the mossy woods. Five lanterns wait.',
    'mirage-runner': 'You sail the dunes under the stars. Only six lights are real.',
    'orbital-gardener': 'Earth rises over your garden. The seeds drift by, just out of reach.',
    'eleven-wells': 'You drop a block. In one well it’s a poker hand, in another it’s a crop.',
    ledger: 'You post a job in the ledger. A bidding agent has a price in mind.',
    riftwalk: 'You turn into a neon alley. Every shop door opens onto a different game.',
    'splat-isle': 'Five tiny islands surround you. Their lighthouse has gone dark.',
    'gloam-downs': 'Wisps drift up the dark hillside. You follow them to an unlit beacon.',
    'neon-stack': 'Rain falls on the city block. You need to reach the terminal and slip away.',
    stacko: 'Your stack shrinks as the rows clear. The winnings buy you new abilities.',
    misdeal: 'A robot’s stacking blocks. You’re the crooked dealer picking its next piece.',
    'flipside-duel':
      'Your blocks build the floor. Your rival’s build the ceiling. The gap shrinks.',
  };
  const covers = new Set(['fish', 'tidebreak', 'wild', 'vr', 'river-rush', 'plungerd', 'brawl', 'greenlight-fm', 'hollow-crown']);
  const order = GROUPS.flatMap((g) => g.games);
  const ordered = window.GameSwitch.GAMES.slice().sort(
    (a, b) =>
      (order.indexOf(a.id) === -1 ? Infinity : order.indexOf(a.id)) -
      (order.indexOf(b.id) === -1 ? Infinity : order.indexOf(b.id)),
  );
  const games = window.GameSwitch.rankGames(ordered, null, 'featured').map((g) => {
    const group = GROUPS.find((c) => c.games.includes(g.id));
    return {
      id: g.id,
      title: g.name,
      sub: g.sub,
      group: group?.label || 'More',
      lab: !!g.labOnly,
      url: g.url,
      caption: captions[g.id] || g.sub,
      thumb: captions[g.id] ? '/arcade/browser/thumbs/' + g.id + '.webp' : g.art,
      src: covers.has(g.id) ? '/arcade/browser/covers/' + g.id + '.webp' : g.art,
    };
  });
  const $ = (s) => document.querySelector(s);
  const land = $('#land'),
    stage = $('#stage'),
    copy = $('#copy'),
    head = $('#copy h1'),
    link = $('#read');
  const rail = $('.rail'),
    library = $('#library'),
    titles = $('#titles'),
    search = $('#search'),
    category = $('#category');
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const find = (id) => games.find((g) => g.id === id);
  const main = games.filter((g) => !g.lab);
  const accents = {
    fish: 72,
    tidebreak: 63,
    wild: 68,
    vr: 55,
    crimson: 58,
    'river-rush': 52,
    plungerd: 52,
    drain: 59,
    brawl: 50,
    pingpong: 48,
    'lake-brawl': 54,
    olympus: 49,
    moonwell: 48,
    primordia: 55,
    'ahead-of-the-light': 50,
    'light-years-home': 51,
    'first-breath': 49,
    frostwing: 62,
    'ember-drift': 60,
    'ember-tide': 63,
    'neon-revenant': 55,
    hairline: 58,
    lab: 55,
    misdeal: 63,
    breakthrough: 55,
    'follow-suit': 55,
    stacko: 55,
    'last-light': 58,
  };
  const breaks = {
    fish: ['Reel', 'It In'],
    tidebreak: ['Shore of the', 'Ancients'],
    wild: ['Breath of', 'the Lake'],
    vr: ['In Full', 'Swing'],
    crimson: ['Crimson', 'Rogue'],
    'river-rush': ['River', 'Rush'],
    drain: ['Down the', 'Drain'],
    'light-years-home': ['Light Years', 'Home'],
    'ahead-of-the-light': ['Ahead of', 'the Light'],
    'first-breath': ['First', 'Breath'],
    'neon-revenant': ['NEON', 'REVENANT'],
    'last-train-home': ['Last Train', 'Home'],
    'echoes-under-ice': ['Echoes', 'Under Ice'],
    'orbital-gardener': ['Orbital', 'Gardener'],
    plunge: ['Take the', 'Plunge'],
    creek: ['Up the', 'Creek'],
    ledger: ["Warden's", 'Ledger'],
  };
  let current = games[0],
    sequence = main,
    filter = '';
  const badges = new Map(),
    thumbs = new Map();
  function tile(g, small) {
    const button = document.createElement('button'),
      img = new Image(),
      caption = document.createElement('span');
    button.type = 'button';
    button.dataset.id = g.id;
    if (small) button.title = g.title;
    button.setAttribute('aria-label', g.title);
    img.alt = '';
    img.decoding = 'async';
    img.width = 350;
    img.height = 206;
    img.draggable = false;
    img.loading = 'lazy';
    img.src = g.thumb;
    caption.textContent = g.title;
    button.append(img, caption);
    if (small) button.onclick = () => select(g);
    else
      button.onclick = () => {
        filter = category.value;
        library.close();
        browsable(filter || (g.lab ? 'Lab' : ''));
        select(g);
        if (document.activeElement?.matches(':focus-visible')) link.focus({ preventScroll: true });
      };
    return button;
  }
  for (const g of games) {
    const card = document.createElement('div');
    const preview = tile(g, false);
    const description = document.createElement('p');
    description.id = 'about-' + g.id;
    description.textContent = g.caption;
    preview.setAttribute('aria-describedby', description.id);
    const play = document.createElement('a');
    play.href = g.url;
    play.textContent = '▶ Play';
    play.setAttribute('aria-label', 'Play ' + g.title);
    play.addEventListener('click', () => recordLaunch(g.id));
    card.append(preview, description, play);
    badges.set(g.id, card);
    thumbs.set(g.id, tile(g, true));
  }
  for (const group of new Set(games.map((g) => g.group))) category.add(new Option(group, group));
  const visit = crypto.getRandomValues(new Uint32Array(1))[0];
  const trips = new Map();
  let routes;
  function browsable(name) {
    sequence = name ? games.filter((g) => g.group === name) : main;
    if (sequence.length < 2) sequence = main;
    const key = sequence === main ? '' : name;
    if (!trips.has(key))
      trips.set(
        key,
        itinerary(
          sequence.map((g) => g.id),
          visit,
        ),
      );
    routes = trips.get(key);
    $('#stops').replaceChildren(...sequence.slice(1).map(() => document.createElement('div')));
    rail.replaceChildren(...sequence.map((g) => thumbs.get(g.id)));
  }
  function scrollToChoice(instant) {
    if (rail.hidden) return;
    const tile = thumbs.get(current.id);
    if (!rail.contains(tile)) return;
    const r = rail.getBoundingClientRect(),
      t = tile.getBoundingClientRect();
    if (t.left < r.left + 3 || t.right > r.right - 3)
      rail.scrollBy({
        left: t.left - r.left - (r.width - t.width) / 2,
        behavior: instant || still.matches ? 'instant' : 'smooth',
      });
  }
  let travel = 0;
  function fit() {
    copy.style.translate = 'none';
    const portrait = innerWidth <= innerHeight;
    head.style.removeProperty('--fitted');
    copy.style.top = copy.style.fontSize = '';
    const allowed = copy.clientWidth - 4,
      cap = parseFloat(getComputedStyle(head).fontSize);
    const widest = Math.max(...Array.from(head.children, (n) => n.getBoundingClientRect().width));
    let px = cap * Math.min(1, (allowed * 0.955) / widest);
    head.style.setProperty('--fitted', px + 'px');
    const top = $('header').getBoundingClientRect().bottom + 7;
    if (copy.getBoundingClientRect().top < top) copy.style.top = top + 'px';
    const railTop = $('.selector').getBoundingClientRect().top;
    const softLimit = portrait ? Math.min(railTop - 12, innerHeight * 0.515) : railTop - 16;
    const excess = copy.getBoundingClientRect().bottom - softLimit;
    if (excess > 0) {
      const y = copy.getBoundingClientRect().top;
      const adjustment = Math.min(excess, Math.max(0, y - top - 6));
      copy.style.top = y - adjustment + 'px';
      px *= Math.max(0.73, 1 - (excess - adjustment) / head.offsetHeight);
      head.style.setProperty('--fitted', px + 'px');
    }
    for (let i = 0; i < 4 && copy.getBoundingClientRect().bottom > railTop - 7; i++) {
      copy.style.fontSize = Math.max(12, parseFloat(getComputedStyle(copy).fontSize) * 0.92) + 'px';
      head.style.setProperty('--fitted', (px *= 0.9) + 'px');
    }
    // A portrait title has less room to move. Keep both ends of the
    // transition clear of the fixed header and chapter controls.
    const titleTop = head.getBoundingClientRect().top;
    const playBottom = link.getBoundingClientRect().bottom;
    travel = Math.max(
      0,
      Math.min(innerHeight * 0.2, (titleTop - top) * 1.6, (railTop - playBottom - 8) * 1.6),
    );
  }
  const journey = $('#journey');
  const position = $('#position');
  const explore = $('#explore');
  const forward = $('#forward');
  const weather = createAmbience($('#air'));
  const pad = (n) => String(n).padStart(2, '0');
  const scenes = new Map();
  const touch = matchMedia('(pointer:coarse)');

  function strip(show) {
    rail.hidden = !show;
    position.setAttribute('aria-expanded', String(show));
    if (show) scrollToChoice(true);
  }

  function labelStop(g) {
    const index = sequence.indexOf(g);
    const last = index === sequence.length - 1;
    const next = sequence[last ? 0 : index + 1];
    position.querySelector('b').textContent = pad(index + 1);
    position.querySelector('span span').textContent = pad(sequence.length);
    position.setAttribute(
      'aria-label',
      'Browse covers, game ' + (index + 1) + ' of ' + sequence.length,
    );
    explore.classList.toggle('restart', last);
    explore.querySelector('span').textContent = last
      ? 'Start over'
      : touch.matches
        ? 'Swipe up'
        : index
          ? 'Scroll onward'
          : 'Scroll to explore';
    explore.setAttribute('aria-label', last ? 'Return to first game' : 'Continue to ' + next.title);
    forward.querySelector('small').textContent = last ? 'Back to' : 'Up next';
    forward.querySelector('strong').textContent = next.title;
    forward.querySelector('img').src = next.thumb;
    forward.title = next.title;
    weather(g.id);
  }

  // Retain the current scene and at most its two neighbors. Thumbnails fill
  // the stage immediately on slower connections while the large art decodes.
  function scene(g) {
    if (!scenes.has(g)) {
      const panel = document.createElement('div');
      panel.className = g.id === 'fish' ? 'scene lake' : 'scene';
      const image = new Image();
      image.alt = '';
      image.className = 'frame';
      image.style.setProperty('--portrait', (accents[g.id] ?? 52) + '%');
      image.style.setProperty('--focus', (accents[g.id] ?? 52) - 4 + '%');
      image.style.backgroundImage = 'url("' + g.thumb + '")';
      image.onload = () => image.style.removeProperty('background-image');
      image.onerror = () => {
        image.onerror = null;
        image.src = g.thumb;
      };
      image.fetchPriority = g === current ? 'high' : 'low';
      image.src = g.src;
      const shade = document.createElement('div');
      shade.className = 'shade';
      panel.append(image, shade);
      scenes.set(g, panel);
    }
    return scenes.get(g);
  }

  let pair = '',
    warm;
  function prepare(g) {
    clearTimeout(warm);
    const i = sequence.indexOf(g);
    for (const other of scenes.keys()) {
      if (other !== g && other !== sequence[i + 1] && other !== sequence[i - 1])
        scenes.delete(other);
    }
    if (!navigator.connection?.saveData && sequence[i + 1])
      warm = setTimeout(() => scene(sequence[i + 1]), 320);
  }

  const flight = $('#flight'),
    routeLabel = $('#destination'),
    selector = $('.selector');
  const fallbackCanvas = document.createElement('canvas'),
    postcard = makePostcard(fallbackCanvas);
  let draw = postcard,
    graphic = 'fallback',
    loading = false,
    activeDraw;
  function preloadFlight() {
    if (loading || still.matches || navigator.connection?.saveData) return;
    loading = true;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    if (!gl) return;
    const fallback = () => {
      draw = postcard;
      graphic = 'fallback';
      flight.dataset.ready = graphic;
      activeDraw = postcard;
      flight.replaceChildren(fallbackCanvas);
      flight.dataset.mode = graphic;
    };
    canvas.addEventListener('webglcontextlost', fallback, { once: true });
    import('./flight.js')
      .then(({ createFlight }) => {
        if (gl.isContextLost()) return;
        const drawScene = createFlight(canvas, gl);
        // Compile once before the first gesture without blocking the opening cover.
        drawScene(
          routes.plans[Math.min(sequence.indexOf(current), routes.plans.length - 1)],
          0.18,
          journey.clientWidth,
          journey.clientHeight,
        );
        draw = drawScene;
        graphic = '3d';
        draw.canvas = canvas;
        flight.dataset.ready = graphic;
      })
      .catch(fallback);
  }
  function fly(plan, t) {
    if (t <= 0.025 || t >= 0.875 || still.matches) {
      if (!flight.hidden) flight.hidden = true;
      activeDraw = null;
      return;
    }
    if (!activeDraw || flight.dataset.seed !== String(plan.seed)) {
      activeDraw = draw;
      flight.dataset.route = [
        plan.theme + '>' + plan.destination,
        plan.vehicle + '>' + plan.arrive,
        plan.move,
        plan.gate,
        plan.enter,
      ].join('/');
      flight.dataset.seed = plan.seed;
      flight.dataset.mode = graphic;
      flight.replaceChildren(draw.canvas || fallbackCanvas);
    }
    flight.hidden = false;
    const visible = clamp((t - 0.025) / 0.15);
    flight.style.opacity = ease(0.025, 0.115, t) * (1 - ease(0.785, 0.875, t));
    flight.style.maskImage = entrance(plan, visible);
    activeDraw(plan, t, journey.clientWidth, journey.clientHeight);
  }
  function entrance(plan, u) {
    if (u === 1) return 'none';
    const edge = u * 126;
    const ramp = 'black ' + (edge - 26) + '%,transparent ' + edge + '%';
    switch (plan.enter) {
      case 'sunrise':
        return 'radial-gradient(ellipse farthest-corner at 50% 105%,' + ramp + ')';
      case 'sweep':
        return 'linear-gradient(' + plan.sign * 64 + 'deg,' + ramp + ')';
      case 'split':
        return (
          'linear-gradient(90deg,black ' +
          (edge - 26) / 2 +
          '%, transparent ' +
          edge / 2 +
          '% ' +
          (100 - edge / 2) +
          '%,black ' +
          (113 - edge / 2) +
          '%)'
        );
      case 'shutter':
        return (
          'repeating-linear-gradient(155deg,#000 0%,#000 ' +
          Math.max(0, u * 11 - 1) +
          '%,transparent ' +
          Math.min(10, u * 11) +
          '%,transparent 10%)'
        );
      case 'bloom':
        return (
          'radial-gradient(ellipse closest-side at 50% 50%,black ' +
          (edge * 1.7 - 35) +
          '%,transparent ' +
          edge * 1.7 +
          '%)'
        );
      default:
        return 'radial-gradient(circle farthest-corner at 50% 60%,' + ramp + ')';
    }
  }
  function clamp(value) {
    return Math.min(1, Math.max(0, value));
  }
  function ease(a, b, t) {
    const u = clamp((t - a) / (b - a));
    return u * u * (3 - 2 * u);
  }
  function paint(offset) {
    const a = still.matches ? Math.round(offset) : Math.floor(offset);
    const t = still.matches ? 0 : offset - a;
    const b = t > 0 ? a + 1 : a;
    const key = sequence[a].id + '/' + sequence[b].id;
    if (pair !== key) {
      pair = key;
      const lower = scene(sequence[a]);
      lower.style.opacity = '1';
      if (a === b) land.replaceChildren(lower);
      else {
        const upper = scene(sequence[b]);
        land.replaceChildren(lower, upper);
      }
    }
    if (a !== b) land.lastChild.style.opacity = clamp((t - 0.23) / 0.055);
    for (const panel of land.children)
      panel.firstElementChild.classList.toggle('current', panel === scenes.get(current));
    fly(routes.travel(still.matches ? a : offset), t);
    const alpha = t < 0.5 ? 1 - ease(0, 0.145, t) : ease(0.815, 0.985, t);
    const transit = clamp(Math.min((t - 0.13) / 0.105, (0.82 - t) / 0.11));
    copy.style.opacity = alpha;
    const hidePlay = alpha < 0.6,
      hideControls = transit > 0.35;
    copy.style.pointerEvents = hidePlay ? 'none' : '';
    if (copy.inert !== hidePlay) copy.inert = hidePlay;
    if (selector.inert !== hideControls) selector.inert = hideControls;
    copy.style.translate =
      alpha === 1 ? 'none' : '0 ' + (t < 0.5 ? -1 : 1) * (1 - alpha) * travel * 0.48 + 'px';
    $('#air').style.opacity = alpha;
    stage.style.setProperty('--travel', transit);
    if (transit) {
      const dest = sequence[heading < 0 ? a : b].title;
      if (routeLabel.textContent !== dest) routeLabel.textContent = dest;
    }
  }
  function update(g, instant = false) {
    const changed = g !== current;
    current = g;
    document.body.dataset.id = g.id;
    labelStop(g);
    prepare(g);
    head.setAttribute('aria-label', g.title);
    head.replaceChildren();
    const lines =
      breaks[g.id] ||
      (g.title.length >= 10 && g.title.includes(' ')
        ? [g.title.slice(0, g.title.lastIndexOf(' ')), g.title.slice(g.title.lastIndexOf(' ') + 1)]
        : [g.title]);
    for (const text of lines) {
      const span = document.createElement('span');
      span.textContent = text;
      span.dataset.label = text;
      span.setAttribute('aria-hidden', 'true');
      if (/[gjpqy]/.test(text)) span.className = 'hanging';
      head.append(span);
    }
    head.lastChild.append($('#stars').content.cloneNode(true));
    copy.querySelector('p').textContent = g.caption;
    link.href = g.url;
    link.querySelector('span').textContent = g.id === 'lab' ? 'Open the Lab' : 'Play game';
    link.setAttribute('aria-label', g.id === 'lab' ? 'Open the Lab' : 'Play ' + g.title);
    for (const [id, b] of thumbs) {
      b.setAttribute('aria-pressed', String(id === g.id));
      b.tabIndex = id === g.id ? 0 : -1;
      badges.get(id).firstElementChild.setAttribute('aria-current', String(id === g.id));
    }
    fit();
    scrollToChoice(instant);
    if (!instant && changed) {
      try {
        history.replaceState(null, '', '#game=' + g.id);
      } catch {}
    }
  }
  let motion = 0,
    destination = null,
    heading = 1,
    drawn = -1,
    finger = null;
  const positionNow = () => journey.scrollTop / (journey.clientHeight || 1);
  function halt() {
    cancelAnimationFrame(motion);
    motion = 0;
    destination = null;
  }
  function readScroll() {
    if (!journey.clientHeight) return;
    const offset = Math.min(sequence.length - 1, Math.max(0, positionNow()));
    if (
      offset === drawn &&
      sequence[Math.round(offset)] === current &&
      pair.startsWith(sequence[Math.floor(offset)].id + '/')
    )
      return;
    drawn = offset;
    const g = sequence[Math.round(offset)];
    if (g !== current) {
      strip(false);
      update(g);
    }
    paint(offset);
  }
  function place(offset) {
    journey.scrollTop = offset * journey.clientHeight;
    readScroll();
  }
  // Integrate a smoothstep speed ramp at each end. Between the ramps,
  // cruise at a steady speed so the scenery has time to change.
  function rideProgress(x) {
    const ramp = 0.16;
    const edge = Math.min(x, 1 - x);
    if (edge >= ramp) return (x - ramp / 2) / (1 - ramp);
    const u = edge / ramp;
    const distance = (ramp * u ** 3 * (1 - u / 2)) / (1 - ramp);
    return x < 0.5 ? distance : 1 - distance;
  }
  function snap(g, instant = false) {
    const target = sequence.indexOf(g);
    if (target < 0) return;
    finger = null;
    halt();
    const start = positionNow(),
      span = target - start;
    if (still.matches || instant || Math.abs(span) < 0.003) {
      journey.classList.remove('moving');
      drawn = -1;
      place(target);
      return;
    }
    destination = target;
    heading = Math.sign(span);
    journey.classList.add('moving');
    const duration = Math.max(290, Math.abs(span) * 2500);
    let firstFrame;
    function step(now) {
      firstFrame ??= now;
      const x = clamp((now - firstFrame) / duration);
      const next = start + span * rideProgress(x);
      // scrollTop can round to a whole cover a frame early. Retire the
      // destination then too, so a new gesture can immediately head back.
      if (x >= 1 || Math.abs(next - target) < 0.003) {
        snap(g, true);
        return;
      }
      place(next);
      motion = requestAnimationFrame(step);
    }
    motion = requestAnimationFrame(step);
  }
  function select(g, instant = false) {
    if (!g) return;
    halt();
    if (!sequence.includes(g)) browsable(g.lab ? 'Lab' : '');
    strip(false);
    update(g, instant);
    snap(g, true);
  }
  // A reversal returns to the nearest cover in that direction, even
  // during the first half of a flight. Ignore subpixel scroll rounding.
  function neighbor(offset, n) {
    const i = Math.round(offset);
    if (Math.abs(i - offset) < 0.003) return i + n;
    return n > 0 ? Math.ceil(offset) : Math.floor(offset);
  }
  function move(n, wrap = true) {
    strip(false);
    const i = sequence.indexOf(current);
    if (destination !== null && heading !== n) {
      const target = n > 0 ? Math.ceil(positionNow()) : Math.floor(positionNow());
      snap(sequence[target] || current);
      return;
    }
    if (destination !== null && destination !== i) return;
    const next = i + n;
    if (next < 0 || next >= sequence.length) {
      if (wrap) select(sequence[(next + sequence.length) % sequence.length]);
      return;
    }
    snap(sequence[next]);
  }
  journey.addEventListener('scroll', readScroll, { passive: true });
  still.addEventListener('change', () => {
    snap(current, true);
    preloadFlight();
  });
  position.onclick = () => {
    snap(current, true);
    strip(rail.hidden);
  };
  explore.onclick = () => move(1);
  stage.addEventListener('click', (e) => {
    if (!rail.hidden && !e.target.closest('#position,.rail')) strip(false);
  });
  let wheelSum = 0,
    previousWheel = -Infinity,
    direction = 0,
    advanced = false;
  stage.addEventListener(
    'wheel',
    (e) => {
      if (library.open || e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now(),
        dir = Math.sign(e.deltaY);
      if (now - previousWheel > 180 || dir !== direction) {
        advanced = false;
        wheelSum = 0;
      }
      previousWheel = now;
      direction = dir;
      if (advanced) return;
      wheelSum += Math.abs(e.deltaY) * (e.deltaMode ? 32 : 1);
      if (wheelSum < 28) return;
      advanced = true;
      move(dir, false);
    },
    { passive: false },
  );

  // Keep a vertical drag reversible. A short swipe can commit a full flight,
  // while holding a finger still pauses over an island. Leave zoom, the
  // native cover strip and the search dialog to the browser.

  const zoomed = () => window.visualViewport?.scale > 1.01;
  stage.addEventListener(
    'touchstart',
    (e) => {
      if (finger?.moving) snap(current, true);
      finger = null;
      if (e.touches.length !== 1 || e.target.closest('.rail') || zoomed()) return;
      const t = e.touches[0];
      finger = { x: t.clientX, y: t.clientY, moving: false };
    },
    { passive: true },
  );
  stage.addEventListener(
    'touchmove',
    (e) => {
      if (!finger) return;
      if (e.touches.length !== 1 || zoomed()) {
        if (finger.moving) snap(current, true);
        finger = null;
        return;
      }
      const t = e.touches[0],
        dy = finger.y - t.clientY,
        dx = finger.x - t.clientX;
      if (!finger.moving && (Math.abs(dy) < 5 || Math.abs(dy) < Math.abs(dx))) return;
      if (!e.cancelable) return;
      e.preventDefault();
      if (!finger.moving) {
        finger.moving = true;
        finger.start = positionNow();
        halt();
        down = null;
        journey.classList.add('moving');
      }
      if (still.matches) return;
      const offset = finger.start + dy / journey.clientHeight;
      heading = offset >= positionNow() ? 1 : -1;
      const low = Math.max(0, neighbor(finger.start, -1));
      const high = Math.min(sequence.length - 1, neighbor(finger.start, 1));
      place(Math.min(high, Math.max(low, offset)));
    },
    { passive: false },
  );
  function release(e) {
    const gesture = finger;
    finger = null;
    if (!gesture?.moving) return;
    swiped = performance.now();
    const dy = gesture.y - e.changedTouches[0].clientY;
    const step =
      e.type === 'touchcancel' || Math.abs(dy) < Math.max(30, journey.clientHeight * 0.058)
        ? 0
        : Math.sign(dy);
    const target = step ? neighbor(gesture.start, step) : Math.round(gesture.start);
    snap(sequence[Math.min(sequence.length - 1, Math.max(0, target))]);
  }
  stage.addEventListener('touchcancel', release, { passive: true });
  stage.addEventListener('touchend', release, { passive: true });
  function restore() {
    if (location.hash && !location.hash.startsWith('#game=')) {
      location.reload();
      return;
    }
    const g = find(location.hash.slice(6)) || main[0];
    filter = g.lab ? 'Lab' : '';
    browsable(filter);
    select(g, true);
  }
  function clean(value) {
    return value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }
  function results() {
    const words = clean(search.value).split(' ').filter(Boolean),
      group = category.value;
    const matches = games.filter((g) => {
      if (group && g.group !== group) return false;
      const terms = clean(
        [g.title, g.sub, g.caption, g.group, g.id, g.id === 'fish' ? 'fishing' : ''].join(' '),
      );
      return words.every((w) => terms.includes(w));
    });
    titles.replaceChildren(...matches.map((g) => badges.get(g.id)));
    $('#matches').textContent = matches.length + ' ' + (matches.length === 1 ? 'entry' : 'entries');
    $('#none').hidden = !!matches.length;
    library.scrollTop = 0;
  }
  function directory(focus = false) {
    strip(false);
    snap(current, true);
    category.value = '';
    search.value = '';
    results();
    library.showModal();
    library.scrollTop = 0;
    if (focus || matchMedia('(pointer:fine)').matches) {
      search.focus({ preventScroll: true });
      search.select();
    }
  }
  $('#home').onclick = () => {
    filter = '';
    browsable('');
    select(main[0]);
    rail.scrollLeft = 0;
  };
  $('#index').onclick = () => directory();
  $('#close').onclick = () => library.close();
  $('#reset').onclick = () => {
    category.value = search.value = '';
    results();
    search.focus();
  };
  search.oninput = category.onchange = results;
  search.onkeydown = (e) => {
    if (e.key === 'Enter' && titles.firstChild) {
      e.preventDefault();
      titles.firstChild.querySelector('button').click();
    }
  };
  $('#prev').onclick = () => move(-1);
  $('#forward').onclick = () => move(1);
  $('#shuffle').onclick = () => {
    if (sequence.length < 2) {
      filter = '';
      browsable('');
    }
    const choices = sequence.filter((g) => g !== current);
    select(choices[Math.floor(Math.random() * choices.length)]);
  };
  addEventListener('hashchange', restore);
  addEventListener('resize', () => {
    snap(current, true);
    fit();
    scrollToChoice(true);
  });
  addEventListener('keydown', (event) => {
    if (library.open && event.key === 'Escape') {
      event.preventDefault();
      library.close();
      return;
    }
    if (library.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'Escape' && !rail.hidden) {
      strip(false);
      position.focus({ preventScroll: true });
      return;
    }
    if (key === ' ' && event.target.closest('button,a')) return;
    if (key === '/') {
      event.preventDefault();
      directory(true);
      return;
    }
    if (key === 'Enter' && (event.target === document.body || event.target === journey)) {
      event.preventDefault();
      link.click();
      return;
    }
    if (
      ![
        'ArrowRight',
        'ArrowDown',
        'ArrowLeft',
        'ArrowUp',
        'Home',
        'End',
        'PageDown',
        'PageUp',
        ' ',
      ].includes(key)
    )
      return;
    event.preventDefault();
    if (key === 'Home') select(sequence[0]);
    else if (key === 'End') select(sequence.at(-1));
    else {
      const delta = ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(key) ? 1 : -1;
      move(delta, !['PageUp', 'PageDown', ' '].includes(key));
    }
    if (rail.contains(event.target)) position.focus({ preventScroll: true });
  });
  let down,
    swiped = 0;
  link.addEventListener('click', (e) => {
    if (
      copy.style.pointerEvents === 'none' ||
      (e.detail && performance.now() - swiped < 400 && swiped)
    ) {
      e.preventDefault();
      return;
    }
    recordLaunch(current.id);
  });
  function recordLaunch(id) {
    try {
      sessionStorage.setItem('arcade.last', id);
    } catch {}
    window.GameSwitch.record(id);
  }
  stage.addEventListener('pointerdown', (e) => {
    swiped = 0;
    down =
      e.isPrimary && e.button === 0 && !e.target.closest('button,.selector')
        ? { x: e.clientX, y: e.clientY, id: e.pointerId }
        : null;
  });
  stage.addEventListener('pointercancel', () => (down = null));
  stage.addEventListener('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) return;
    const dx = e.clientX - down.x,
      dy = e.clientY - down.y;
    down = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > 1.25 * Math.abs(dy)) {
      swiped = performance.now();
      move(-Math.sign(dx));
    }
  });
  // Scenic layer for the browser only. Sprite positions are seeded once so each
  // scene can return to the same pattern without storing any particle history.
  function createAmbience(canvas) {
    const ctx = canvas?.getContext('2d');
    if (!ctx) return () => {};
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const dialog = document.getElementById('library');
    const { sin, cos, round, PI } = Math;
    const wrap = (v) => v - Math.floor(v);
    const fade = (v) => Math.max(0, Math.min(1, v));
    let seed = 3287;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dots = Array.from({ length: 84 }, () => ({
      x: roll(),
      y: roll(),
      depth: roll(),
      phase: roll() * PI * 2,
      speed: 0.7 + roll() * 0.6,
    }));
    const kinds = {
      lake: 'fish',
      spray:
        'river-rush tidebreak creek plunge splat-isle lighthouse-keeper silent-depth last-light',
      frost: 'frostwing lake-brawl echoes-under-ice',
      rain: 'neon-revenant neon neon-stack riftwalk last-train-home',
      petals: 'wild crimson rootfall hollow-crown',
      ember: 'drain olympus ember-drift ember-tide plungerd gloam-downs',
      stars: 'moonwell ahead-of-the-light light-years-home tilt orbital-gardener mirage-runner',
      glow: 'greenlight-fm primordia afterlight firefly-courier hairline first-breath lab misdeal stacko flipside-duel',
    };
    const effects = new Map();
    for (const [kind, ids] of Object.entries(kinds))
      for (const id of ids.split(' ')) effects.set(id, kind);
    let mode,
      w,
      h,
      portrait,
      frame,
      last = 0,
      t = 0;

    // Exclude the header, copy, and the row of covers with a soft falloff.
    function mask(x, y) {
      if (x < 0 || x > 1) return 0;
      const clear = portrait
        ? fade((y - 0.42) * 16)
        : fade((x - 0.38) * 10) * fade((y - 0.085) * 18);
      return clear * fade((0.845 - y) * 15);
    }

    function glint(x, y, alpha, color, rays) {
      if (alpha < 0.045) return;
      const a = round(x * w),
        b = round(y * h);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.19 * alpha;
      ctx.fillRect(a - 1, b - 1, 3, 3);
      if (rays && alpha > 0.45) {
        ctx.globalAlpha = (alpha - 0.45) * 1.25;
        ctx.fillRect(a - 2, b, 5, 1);
        ctx.fillRect(a, b - 2, 1, 5);
      }
      ctx.globalAlpha = alpha;
      ctx.fillRect(a, b, 1, 1);
    }

    function lake() {
      // Project the 1672 × 941 plate exactly as CSS object-fit: cover does.
      const boxH = portrait ? 0.73 * h : h;
      const k = Math.max(w / 1672, boxH / 941);
      const ox = (w - 1672 * k) * (portrait ? 0.72 : 0.68);
      const oy = (portrait ? 0.18 * h : 0) + (boxH - 941 * k) / 2;
      const X = (x) => (ox + x * k) / w,
        Y = (y) => (oy + y * k) / h;
      // Sparkles concentrate along the sun path. Keep them off the dock,
      // the angler, and the bobber. Near ripples are longer and farther apart.
      for (let i = 0; i < dots.length; i++) {
        const p = dots[i],
          phase = t * p.speed * 2.15 + p.phase;
        const px = i % 6 === 0 ? 1230 + p.x * 303 : i % 3 === 0 ? 878 + p.x * 101 : 410 + p.x * 565;
        const py = 480 + p.y ** 1.45 * (px > 1200 ? 26 : 238);
        if (py > 640 && px < 707) continue;
        const x = X(px + 6 * sin(phase)),
          y = Y(py + 2 * cos(phase));
        const power = mask(x, y) * (0.5 + 0.5 * cos(phase)) ** 6;
        if (power < 0.04) continue;
        const span = round(1 + k * (5 + p.y * 14) * power);
        ctx.fillStyle = '#fff9cd';
        ctx.globalAlpha = 0.59 * power;
        ctx.fillRect(round(x * w - span / 2), round(y * h), span, 1);
        glint(x, y, power, '#ffffff', i % 4 === 0);
      }
      // Two broken ellipses spread out from the float.
      for (const offset of [0, 0.5]) {
        const u = wrap(t * 0.32 + offset);
        ctx.globalAlpha = 0.48 * sin(PI * u) * fade((0.83 - Y(695)) * 12);
        ctx.strokeStyle = '#ddffff';
        ctx.lineWidth = 1;
        for (const a of [0.12, 3.36]) {
          ctx.beginPath();
          ctx.ellipse(X(604) * w, Y(695) * h, k * (28 + 114 * u), k * (5 + 22 * u), 0, a, a + 2.52);
          ctx.stroke();
        }
      }
      // A staggered flight of three distant birds, gliding between wing beats.
      const u = wrap(t / 24 + 0.22);
      for (let j = 0; j < 3; j++) {
        const x = X(648 + 659 * u - j * 38);
        const y = Y((portrait ? 327 : 173) + 11 * sin(5 * u + j * 0.2) + [0, -18, 15][j]);
        const light = mask(x, y) * fade(12 * Math.min(u, 1 - u));
        if (light < 0.02) continue;
        const wing = 0.31 + 0.45 * sin(t * 8.6 + j * 2) * fade(2 * cos(t * 1.3 + j));
        const r = Math.max(2.7, k * (13 - j * 1.6));
        const a = x * w,
          b = y * h;
        ctx.fillStyle = '#142352';
        ctx.globalAlpha = light * 0.8;
        ctx.beginPath();
        ctx.moveTo(a - r, b - r * wing);
        ctx.lineTo(a - r * 0.4, b - r * 0.31);
        ctx.lineTo(a, b);
        ctx.lineTo(a + r * 0.4, b - r * 0.31);
        ctx.lineTo(a + r, b - r * wing);
        ctx.lineTo(a, b + 1.3);
        ctx.fill();
      }
    }

    function scenery() {
      const count = mode === 'rain' ? 84 : mode === 'petals' ? 27 : mode === 'dust' ? 32 : 58;
      for (let i = 0; i < count; i++) {
        const p = dots[i],
          z = p.depth,
          v = p.speed * t,
          phase = v + p.phase;
        let x = wrap(p.x + 0.018 * sin(phase)),
          y = wrap(p.y - v * 0.019);
        if (mode === 'rain') {
          y = wrap(p.y + v * (0.42 + z * 0.52));
          x = wrap(p.x - (y * 0.18 * h) / w);
          ctx.fillStyle = '#b7deff';
          ctx.globalAlpha = mask(x, y) * (0.09 + z * 0.2);
          ctx.fillRect(round(x * w), round(y * h), 1, 2 + round(z * 3));
          ctx.fillRect(round(x * w) + 1, round(y * h) - 3, 1, 3);
        } else if (mode === 'frost' || mode === 'petals') {
          x = wrap(x - v * 0.036);
          y = wrap(p.y + v * (0.026 + z * 0.058) + 0.01 * sin(phase * 2));
          const a = mask(x, y) * (0.27 + 0.53 * z);
          if (mode === 'frost') glint(x, y, a, '#eefbff', false);
          else {
            ctx.fillStyle = sin(phase * 3) > 0 ? '#ffb1a3' : '#ffe4b9';
            ctx.globalAlpha = a;
            ctx.fillRect(round(x * w), round(y * h), 1 + round(2 * Math.abs(cos(phase * 3))), 1);
            ctx.fillRect(round(x * w) + 1, round(y * h) - 1, 1, 1);
          }
        } else if (mode === 'spray') {
          const u = wrap(p.phase + v * 0.47);
          x = wrap(p.x - u * 0.058);
          y = 0.58 + 0.25 * p.y - 0.085 * z * sin(PI * u);
          glint(x, y, mask(x, y) * sin(PI * u) * 0.75, '#d7faff', false);
        } else {
          const stars = mode === 'stars',
            embers = mode === 'ember';
          if (stars) {
            x = p.x;
            y = p.y * 0.79;
          }
          if (embers) y = wrap(y - v * 0.041);
          const color = stars
            ? '#e5f6ff'
            : embers
              ? '#ffad48'
              : mode === 'glow'
                ? '#88faff'
                : '#ffeab1';
          const pulse = (0.5 + 0.5 * sin(phase * 1.58)) ** (stars ? 4 : 2);
          glint(x, y, mask(x, y) * pulse * (0.48 + z * 0.5), color, stars || z > 0.82);
        }
      }
    }

    function draw(now) {
      frame = requestAnimationFrame(draw);
      if (canvas.style.opacity === '0' || now - last < 1000 / 30 - 0.3) return;
      t += Math.min(0.07, (now - last) * 0.001);
      last = now;
      ctx.clearRect(0, 0, w, h);
      if (mode === 'lake') lake();
      else scenery();
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (!mode || motion.matches || document.hidden || dialog?.open) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const width = canvas.clientWidth || innerWidth,
        height = canvas.clientHeight || innerHeight;
      portrait = width <= height;
      const scale = Math.min(1, 768 / Math.max(width, height));
      w = canvas.width = round(width * scale);
      h = canvas.height = round(height * scale);
      last = performance.now() - 34;
      draw(performance.now());
    }
    if (dialog)
      new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('resize', sync);
    return function setGame(id) {
      mode = effects.get(id) || 'dust';
      sync();
    };
  }

  // Canvas flight for browsers without WebGL. Every point follows scroll time.
  function makePostcard(canvas) {
    const c = canvas.getContext('2d');
    if (!c) return () => {};
    const { PI, sin, cos, min, max } = Math;
    const wrap = (x) => x - Math.floor(x),
      noise = (i) => wrap(sin(i * 7.43 + 3) * 43921);
    function poly(fill, ...xy) {
      c.beginPath();
      c.moveTo(xy[0], xy[1]);
      for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    function disc(color, x, y, r) {
      c.beginPath();
      c.arc(x, y, r, 0, PI * 2);
      c.fillStyle = color;
      c.fill();
    }
    function star(x, y, r) {
      const p = [];
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5,
          k = i % 2 ? r * 0.5 : r;
        p.push(x + sin(a) * k, y - cos(a) * k);
      }
      poly('#fff6a9', ...p);
      for (let i = 0; i < 20; i += 4) poly('#ffb807', x, y, ...p.slice(i, i + 4));
    }
    function plane() {
      const cream = '#fff3d0',
        red = '#fa3221',
        shade = '#ac1726',
        navy = '#152140';
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        // White wake, blue-steel struts and floats.
        poly('#fffce3c0', 47, 54, 58, 54, 186, 199, 145, 170);
        poly('#93ecff90', 75, 70, 172, 165, 98, 103);
        poly(navy, 19, 9, 25, 7, 57, 43, 52, 48);
        poly('#8fa6c4', 29, 2, 33, 1, 51, 42, 48, 42);
        poly(navy, 42, 24, 61, 24, 69, 49, 62, 58, 45, 58, 37, 46);
        poly('#bfd4dd', 42, 22, 61, 22, 68, 44, 39, 44);
        poly('#fffbee', 44, 23, 52, 23, 54, 44, 39, 44);
        poly(red, 38, 43, 68, 43, 63, 53, 45, 53);
        poly(shade, 45, 53, 63, 53, 59, 57, 47, 57);
        poly(navy, 17, 22, 118, -13, 126, -13, 24, 28);
        // Wing chord, tapered tip and inset bands.
        poly(shade, 9, 9, 11, -21, 183, -25, 200, -19, 196, -4, 188, 1);
        poly(red, 9, 4, 11, -23, 177, -29, 197, -25, 200, -15, 190, -5);
        poly('#ff7140', 12, -23, 177, -29, 197, -25, 179, -24, 10, -19);
        poly(cream, 137, -27, 146, -28, 151, -3, 141, -3);
        poly(cream, 155, -28, 173, -29, 181, -5, 163, -4);
        poly('#961129', 33, 1, 136, -4, 134, -2, 29, 3);
        c.save();
        c.translate(108, -14);
        c.scale(1, 0.55);
        disc('#ffc02a', 0, 0, 16);
        disc(navy, 0, 0, 14);
        star(0, 0, 12);
        c.restore();
        disc(side < 0 ? '#ffb1a0' : '#62ffd0', side < 0 ? 197 : 198, -14, 2.5);
        c.restore();
      }
      poly(shade, -31, -18, 31, -18, 27, 12, 7, 39, -7, 39, -27, 12);
      poly('#ff542b', -31, -20, 24, -18, 21, 8, 0, 35, -25, 4);
      poly(cream, -29, -15, -21, -56, 20, -56, 31, -16);
      poly(navy, -24, -18, -18, -49, 17, -49, 25, -18);
      poly('#327ab3', -22, -21, -17, -48, 13, -48, -5, -21);
      poly('#96ebff', -18, -45, 0, -45, -15, -38);
      poly(cream, -2, -49, 2, -49, 2, -17, -2, -17);
      poly(red, -22, -54, -14, -62, 16, -62, 22, -54);
      poly(cream, -5, -62, 4, -62, 5, -54, -5, -54);
      poly(shade, -74, 24, -64, 16, 0, 9, 65, 16, 74, 24, 69, 33, -69, 33);
      poly(red, -74, 24, -64, 15, 0, 8, 65, 15, 74, 24, 68, 29, -68, 29);
      for (const s of [-1, 1]) poly(cream, 47 * s, 13, 57 * s, 14, 62 * s, 29, 51 * s, 29);
      poly(shade, -15, 18, -6, -31, 5, -35, 10, 26, 4, 37, -6, 37);
      poly(red, -15, 18, -6, -31, 3, -34, -2, 20, -7, 32);
      poly(cream, -9, -18, 6, -20, 7, -13, -10, -11);
      disc('#fff485', 0, -33, 3.2);
    }
    const ink = '#172345',
      milk = '#fff6d6',
      gold = '#ffb91c',
      red = '#fa4140';
    function box(color, x, y, w, h) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function oval(color, x, y, rx, ry) {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
      c.fillStyle = color;
      c.fill();
    }
    function gradient(top, bottom, ...colors) {
      const g = c.createLinearGradient(0, top, 0, bottom);
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }
    function passenger(kind, accent, t) {
      const beat = sin(t * 48);
      if (kind === 'plane') return plane();
      if (kind === 'boat' || kind === 'car') {
        oval('#0c274d66', 0, 54, 108, 18);
        for (const s of [-1, 1]) {
          poly(
            kind === 'boat' ? '#fffde4ae' : accent + '99',
            65 * s,
            40,
            40 * s,
            46,
            78 * s,
            188,
            85 * s,
            104,
            155 * s,
            191,
          );
        }
      }
      if (kind === 'boat') {
        box(ink, -6, -125, 10, 147);
        poly(red, 3, -124, 49, -117 + beat * 6, 3, -102);
        poly(milk, -10, -113, -10, 5, -91, 5);
        poly('#ffc73c', -10, -85, -10, -60, -56, -46, -38, -72);
        poly(accent, 9, -88, 78, -8, 8, 8);
        poly(ink, -89, 8, 89, 8, 52, 55, -52, 55);
        poly(red, -78, 23, 78, 23, 54, 48, -54, 48);
        poly(milk, -92, 5, 92, 5, 84, 16, -84, 16);
        disc(ink, 0, 30, 18);
        star(0, 30, 15);
      } else if (kind === 'sub') {
        for (let i = 0; i < 13; i++) {
          const d = wrap(t * 2.2 + i / 13);
          disc('#defaff93', 40 * sin(i * 82 + d * 5), 17 + d * 150, 3 + noise(i) * 11);
        }
        box(ink, -9, -76, 17, 51);
        box(red, -9, -76, 30, 13);
        box(milk, 19, -80, 8, 21);
        poly('#eb5726', -124, -12, 0, 5, 124, -12, 116, 26, -116, 26);
        oval('#b34e21', 0, 0, 81, 64);
        oval(gold, 0, -9, 80, 52);
        oval('#ffe788', -14, -34, 53, 17);
        disc(ink, 0, 7, 48);
        disc('#819fb0', 0, 7, 41);
        c.save();
        c.translate(0, 7);
        c.rotate(t * 30);
        for (let j = 0; j < 3; j++) {
          c.rotate((2 * PI) / 3);
          oval(ink, 0, -21, 10, 17);
        }
        c.restore();
        disc(red, 0, 7, 12);
      } else if (kind === 'balloon') {
        for (const s of [-1, 1]) poly(ink, s * 46, 14, s * 20, 77, s * 16, 77, s * 39, 14);
        for (const [r, color] of [
          [84, red],
          [58, milk],
          [31, accent],
        ]) {
          poly(color, -r, -28, r, -28, r * 0.38, 46, -r * 0.38, 46);
          oval(color, 0, -42, r, 79);
        }
        star(0, -39, 23);
        disc('#fff3a3', 0, 59, 9 + beat * 3);
        box('#904326', -22, 68, 44, 28);
        box(gold, -26, 65, 52, 9);
        box('#d77a32', -20, 76, 23, 17);
      } else if (kind === 'car') {
        for (const s of [-1, 1]) box(ink, s * 78 - 18, 10, 36, 49);
        poly(red, -101, 35, -96, -15, -56, -58, 56, -58, 96, -15, 101, 35, 75, 42, -75, 42);
        poly(ink, -78, -16, -53, -50, 53, -50, 78, -16);
        poly('#60b3de', -71, -21, -51, -46, 35, -46, 5, -21);
        box('#ac1831', -93, 6, 186, 26);
        box(ink, -90, 10, 180, 16);
        box(milk, -21, 13, 42, 12);
        for (const s of [-1, 1]) {
          box(ink, s * 61 - 5, -30, 10, 34);
          for (const x of [53, 75]) disc('#ff6442', x * s, 18, 8);
        }
        box(accent, -106, -30, 212, 9);
        box(milk, -104, -30, 208, 3);
      } else if (kind === 'rocket') {
        poly('#fff5bd', -23, 47, 0, 152 + beat * 16, 23, 47);
        poly(gold, -14, 52, 0, 116 + beat * 10, 14, 52);
        poly(red, -77, 74, -64, 9, 0, -39, 64, 9, 77, 74, 0, 32);
        poly(milk, -26, 49, -41, -16, -31, -68, 0, -118, 31, -68, 41, -16, 26, 49);
        poly('#d0d3ea', 7, 49, 16, -31, 0, -118, 31, -68, 41, -16, 26, 49);
        poly(red, -31, -68, 0, -118, 31, -68);
        box(ink, -25, 42, 50, 14);
        disc(ink, 0, -24, 26);
        disc('#409de5', 0, -24, 20);
        disc(milk, -7, -31, 7);
      } else if (kind === 'kite') {
        for (let i = 15; i >= 0; i--) {
          const x = sin(i * 0.57 - t * 23) * i * 2.8,
            y = 50 + i * 9;
          disc(milk, x, y, 4);
          if (i % 3 === 0)
            poly(
              i % 2 ? red : gold,
              x - 16,
              y - 10,
              x - 16,
              y + 10,
              x + 16,
              y - 10,
              x + 16,
              y + 10,
            );
        }
        poly(ink, 0, -108, 92, -36, 0, 84, -92, -36);
        poly(accent, 0, -101, 86, -36, 0, 77, -86, -36);
        poly(gold, 0, -101, 86, -36, 0, -36);
        poly(red, -86, -36, 0, -36, 0, 77);
        star(0, -32, 23);
      } else if (kind === 'butterfly') {
        for (const s of [-1, 1]) {
          c.save();
          c.scale(s * (0.78 + 0.22 * beat), 1);
          poly(ink, 0, 23, 12, -37, 86, -91, 149, -96, 139, -36, 96, 3, 106, 42, 70, 76, 29, 66);
          poly(accent, 10, 2, 25, -33, 89, -81, 135, -84, 105, -30);
          poly('#ff7e30', 14, 14, 77, 4, 87, 41, 63, 64, 31, 51);
          poly(gold, 19, -7, 68, -53, 94, -36);
          disc(ink, 58, 32, 18);
          disc('#8cf5ea', 58, 32, 10);
          for (let j = 0; j < 4; j++) disc(milk, 122 - j * 11, -33 + j * 10, 4);
          poly(ink, 0, -13, 28, -58, 27, -48);
          disc(gold, 28, -58, 5);
          c.restore();
        }
        oval(ink, 0, 2, 11, 54);
      } else {
        for (let i = 0; i < 15; i++) {
          const u = wrap(t * 2 + i / 15);
          disc(accent + 'aa', sin(i * 12 - u * 9) * 36, 160 * u, 10 - 9 * u);
        }
        disc(accent + '40', 0, 0, 93 + 5 * beat);
        disc(milk, 0, 0, 68);
        disc(accent, 0, 0, 63);
        disc(ink, 0, 0, 49);
        c.rotate(t * 6);
        star(0, 0, 40);
      }
    }

    // Stop positions run from high sky to horizon, then from far to near ground.
    const charms = drawCharms();
    const worlds = {
      cells: ['#041b39', '#092A55', '#083967', '#061937'],
      warp: ['#06072a', '#151552', '#0e1b36'],
      board: ['#080f38', '#045e78', '#63fdd8', '#0a6256', '#081236', '#17778a', '#172b4b'],
      blocks: ['#140642', '#501869', '#f88d76', '#4e348d', '#131136', '#9156cf', '#482184'],
      table: ['#3f0426', '#803434', '#ffb560', '#196744', '#0b3729', '#ab6c39', '#782235'],
      lake: ['#0566bf', '#72ceff', '#fff3c1', '#69ede8', '#0067ab', '#337596', '#1a505e'],
      reef: ['#83ffe9', '#027db4', '#063168', '#0e7491', '#071a47', '#154878', '#0e2858'],
      clouds: ['#584bcf', '#ffa5a3', '#fff395', '#fff6df', '#81b4ff', '#ffeccd', '#f699bd'],
      city: ['#2c165c', '#c73990', '#ff963e', '#773275', '#171345', '#512461', '#251448'],
      canyon: ['#644bbe', '#fc8a6b', '#fff49b', '#ffca68', '#cc5037', '#e7693e', '#912b45'],
      forest: ['#067e89', '#8cdbaf', '#fff594', '#afd155', '#175240', '#408d69', '#104c45'],
      ice: ['#2d3891', '#91faff', '#fcfbff', '#f1ffff', '#5fa6e8', '#699edd', '#3e6dba'],
      orbit: ['#090d34', '#452375', '#bc5aca', '#3e1b70', '#100f34', '#af68a6', '#502560'],
      tunnel: ['#070c29', '#0a446c', '#16caaa', '#094c70', '#110e38', '#038faf', '#071c4e'],
      ruins: ['#03769d', '#95d6d3', '#fff0b4', '#efc787', '#af6943', '#a58a5e', '#765046'],
      night: ['#091543', '#3a3786', '#fe92ba', '#6864a6', '#11163f', '#40336e', '#1f204b'],
    };
    function polygon(n, r, toothed = false) {
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n,
          d = toothed && i % 2 ? r * 0.69 : r;
        c.lineTo(d * sin(a), -d * cos(a));
      }
      c.closePath();
    }
    function portal(shape, t, half, accent) {
      const radius =
        ease(0.54, 0.682, t) *
        (58 + 115 * ease(0.23, 0.68, t) + Math.hypot(half, 350) * 1.8 * ease(0.57, 0.855, t) ** 2);
      if (radius < 1) return;
      c.save();
      for (const [scale, color] of [
        [1.105, milk],
        [1.08, '#ac5523'],
        [1.05, gold],
        [0.993, accent],
        [0.97, milk],
        [0.946, '#000'],
      ]) {
        const r = radius * scale;
        if (color === '#000') c.globalCompositeOperation = 'destination-out';
        c.beginPath();
        if (shape === 'arch') {
          c.arc(0, -r * 0.12, r * 0.85, PI, 2 * PI);
          c.lineTo(r * 0.85, r * 0.87);
          c.lineTo(-r * 0.85, r * 0.87);
          c.closePath();
        } else if (shape === 'square') c.rect(-r * 0.84, -r * 0.84, r * 1.68, r * 1.68);
        else if (shape === 'ring') c.arc(0, 0, r, 0, 2 * PI);
        else polygon(shape === 'diamond' ? 4 : shape === 'hex' ? 6 : 10, r, shape === 'star');
        c.fillStyle = color;
        c.fill();
      }
      c.restore();
      const n = shape === 'star' ? 5 : shape === 'hex' ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n + (shape === 'ring' ? t : 0);
        const r = radius * (shape === 'square' ? 0.86 : shape === 'arch' ? 0.9 : 1.026);
        star(sin(a) * r, -cos(a) * r, radius * 0.129);
      }
    }
    function landmark(theme, lit, shade, accent, rand) {
      if (theme === 'board') {
        box('#142342', -48, -76, 96, 76);
        box('#334868', -48, -76, 73, 16);
        for (let k = 0; k < 4; k++) {
          box('#eead40', -42 + k * 23, -26, 9, 38);
          box('#ffdf83', -42 + k * 23, -26, 4, 37);
        }
        box('#f84351', -10, -130, 20, 54);
        disc('#ff7d58', 0, -130, 10);
        disc(milk, -3, -133, 4);
      } else if (theme === 'blocks') {
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < Math.floor(rand * 3) + 2 + (i % 2); j++) {
            const x = i * 33 - 49,
              y = -33 - 33 * j;
            box('#291553', x, y, 33, 33);
            box([accent, '#7983f9', '#fa456d', '#28d7bc'][(j + i) % 4], x + 1, y + 1, 30, 30);
            box('#fffdff85', x + 1, y + 1, 29, 5);
            box('#3614547e', x + 1, y + 26, 29, 5);
          }
      } else if (theme === 'table') {
        c.save();
        c.rotate((rand - 0.5) * 0.7);
        box('#edb44d', -56, -163, 112, 166);
        box(milk, -52, -159, 104, 158);
        const red = rand < 0.5 ? '#e51f4d' : ink;
        poly(red, -31, -90, 0, -129, 31, -90, 0, -49);
        disc(red, -7, -101, 15);
        disc(red, 7, -101, 15);
        c.restore();
        for (let j = 0; j < 4; j++) {
          oval('#d34d25', -26, 5 - j * 9, 41, 11);
          oval(gold, -26, -j * 9, 41, 11);
        }
      } else if (theme === 'city') {
        box(shade, -31, -150, 62, 153);
        box(lit, -31, -150, 14, 151);
        box(accent, -32, -151, 64, 3);
        for (let i = 0; i < 9; i++)
          if (noise(rand + i) > 0.28) box(i % 3 ? gold : accent, -12, -140 + i * 14, 32, 4);
      } else if (theme === 'canyon') {
        poly(shade, -65, 0, -40, -38, -26, -146, 44, -146, 53, -60, 83, 0);
        poly(lit, -65, 0, -40, -38, -26, -146, 13, -146, -11, -28, 17, 0);
        poly('#ffb355', -29, -146, 43, -146, 46, -137, -32, -131);
        poly('#79334570', -34, -87, 50, -77, 50, -65, -36, -72);
      } else if (theme === 'reef') {
        oval(shade, 0, 0, 54, 25);
        for (let j = 0; j < 5; j++) {
          c.save();
          c.rotate((j - 2) * 0.38);
          const y = -48 - rand * 24 - 19 * sin(j);
          poly(j % 2 ? '#fc6682' : '#ffb845', -6, 0, -9, y, 0, y - 7, 6, y, 8, 0);
          disc('#ffe594', 0, y, 7);
          c.restore();
        }
      } else if (theme === 'ruins') {
        box(shade, -27, -153, 54, 153);
        box('#ffdd96', -27, -153, 28, 153);
        box(lit, -19, -150, 6, 150);
        box(lit, -39, -161, 78, 18);
        box('#fff4ba', -42, -170, 84, 10);
        box(shade, -39, -16, 78, 16);
        poly('#408448', -42, -171, 21, -171, 5, -145, -7, -153, -29, -115);
      } else if (theme === 'ice') {
        poly('#dcffff', -52, 0, -45, -90, 4, -148, 43, -96, 51, 0);
        poly('#7ae1ff', -52, 0, -45, -90, -4, -64, 13, 0);
        poly(lit, -4, -64, 43, -96, 51, 0, 13, 0);
      } else if (theme === 'clouds') {
        for (let i = -2; i <= 2; i++) disc(i % 2 ? '#fff9ec' : '#ffedce', i * 39, i * i * 12, 51);
      } else {
        oval(shade, 0, 0, 64, 10);
        for (let i = 0; i < 3; i++) {
          const a = 53 - 9 * i,
            b = -35 * i;
          poly(shade, -a, b, 0, b - 85, a, b);
          poly(theme === 'night' ? lit : '#70b64a', -a, b, 0, b - 85, -6, b - 14);
        }
      }
    }
    return function draw(plan, t, w, h) {
      const { seed, move, sign, gate } = plan;
      const state = handoff(plan, t);
      const { vehicle } = state;
      const accent = '#' + plan.accent.toString(16).padStart(6, '0');
      const res = min(window.devicePixelRatio || 1, 1.6, 1536 / max(w, h));
      const W = max(1, Math.round(w * res)),
        H = max(1, Math.round(h * res));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      const half = (350 * W) / H,
        edge = Math.hypot(half, 350) + 5,
        unit = H / 700;
      const rand = (i) => noise(i + (seed % 65537));
      const travel = (t * 2 + t * t) * (move === 'chase' ? 1.48 : move === 'coast' ? 0.69 : 1);
      const turn = sign * sin(t * (move === 'slalom' ? 18 : move === 'coast' ? 5 : 9));
      const swing =
        move === 'slalom' ? 0.95 : move === 'swoop' ? 0.82 : move === 'coast' ? 0.18 : 0.47;
      const lift =
        move === 'dive'
          ? -78 * sin(PI * t)
          : move === 'climb'
            ? 82 * sin(PI * t)
            : move === 'swoop'
              ? 46 * sin(t * 10)
              : 9 * sin(t * 11);
      const bank = turn * swing * 0.19;
      c.setTransform(unit, 0, 0, unit, W / 2, H / 2);
      function landscape(theme, accent) {
        const [top, mid, horizon, far, near, lit, shade] = worlds[theme];
        c.save();
        c.rotate(bank);
        c.translate(0, lift);
        box(gradient(-350, 30, top, mid, horizon), -edge, -edge - 90, edge * 2, edge * 2 + 180);
        if (theme === 'cells') {
          for (let i = 0; i < 58; i++) {
            const s = wrap(rand(i) + travel * 0.34);
            const a = rand(i + 63) * 2 * PI;
            const r = 6 + s * s * rand(i + 128) * 53;
            const x = edge * cos(a) * s,
              y = 520 * sin(a) * s;
            const color = i % 3 ? accent : '#ff617e';
            disc(color, x, y, r);
            disc(far, x, y, r * 0.88);
            disc(color, x, y, r * 0.41);
            disc(milk, x - r * 0.22, y - r * 0.23, r * 0.1);
          }
        } else if (theme === 'tunnel') {
          for (let i = 0; i < 16; i++) {
            const z = wrap(i / 16 + travel * 0.25);
            polygon(6, edge * 1.39 * z * z);
            c.lineWidth = 1 + z * 10;
            c.strokeStyle = i % 4 ? accent : '#fcf8dd';
            c.stroke();
          }
        } else if (theme === 'reef') {
          for (let i = 0; i < 9; i++) {
            const x = (rand(i) - 0.5) * edge * 2;
            poly('#c4ffec22', x, -500, x + 90, -500, x + 330, 96, x + 120, 96);
          }
          for (let i = 0; i < 19; i++) {
            const x = (wrap(rand(i) + travel * 0.25) * 2 - 1) * edge,
              y = -rand(i + 30) * 285;
            poly(
              i % 2 ? gold : '#ff6886',
              x,
              y,
              x - 29,
              y - 10,
              x - 50,
              y + 11,
              x - 50,
              y - 10,
              x - 29,
              y + 10,
            );
            disc(ink, x - 9, y, 2);
          }
        } else if (theme !== 'warp') {
          const x = sign * min(half * 0.5, 290),
            y = -188 + 21 * t;
          const space = theme === 'orbit',
            dark = space || ['night', 'city', 'blocks', 'table', 'board'].includes(theme);
          if (dark)
            for (let i = 0; i < 120; i++)
              disc(milk, (rand(i) * 2 - 1) * edge, -rand(i + 120) * 414, rand(i + 63) * 1.9);
          if (space) {
            c.save();
            c.translate(x, y);
            c.rotate(-0.37);
            oval('#f4a163', 0, 0, 132, 27);
            disc(gradient(-72, 72, '#ffc062', '#e45787', '#662b8b'), 0, 0, 72);
            poly('#ffd68b', -127, 7, 0, 18, 127, 7, 89, 20, 0, 27, -89, 20);
            c.restore();
          } else {
            disc('#fdfade36', x, y, 62);
            disc(theme === 'night' ? milk : '#fff394', x, y, 43);
            if (!dark)
              for (let i = 0; i < 12; i++) {
                const a = (rand(i) * 2 - 1) * edge * (0.8 + 0.36 * t),
                  b = -rand(i + 23) * 275 - 66;
                poly(
                  '#fff8e4c4',
                  a - 88,
                  b,
                  a - 37,
                  b - 16,
                  a - 15,
                  b - 39,
                  a + 18,
                  b - 41,
                  a + 54,
                  b - 10,
                  a + 89,
                  b,
                  a,
                  b + 5,
                );
              }
          }
        }
        if (theme === 'orbit' || theme === 'tunnel' || theme === 'warp') {
          for (let i = 0; i < 108; i++) {
            const a = rand(i) * PI * 2,
              d = wrap(rand(i + 201) + travel * 0.42);
            const x = cos(a) * edge * d * d,
              y = sin(a) * edge * d * d;
            poly(i % 2 ? milk : accent, x, y, x + 3 * d, y + 3 * d, x * 0.84, y * 0.84);
          }
        } else if (theme !== 'cells') {
          if (theme !== 'clouds')
            for (let i = -12; i <= 12; i++) {
              const a = (i + 0.4) * edge * 0.11 * (1 + 0.19 * t),
                b = -21 - rand(i) * 108,
                r = edge * 0.14;
              if (theme === 'city' || theme === 'ruins') box(lit, a, b, r, 36 - b);
              else {
                poly(lit, a - r, 35, a, b, a + r, 35);
                poly(shade, a, 35, a, b, a + r, 35);
                if (theme === 'ice' || theme === 'lake')
                  poly(
                    milk,
                    a - r * 0.25,
                    b + (35 - b) * 0.25,
                    a,
                    b,
                    a + r * 0.25,
                    b + (35 - b) * 0.25,
                    a,
                    b + 12,
                  );
              }
            }
          box(gradient(15, 365, far, near), -edge, 15, edge * 2, edge + 90);
          const road = theme === 'city' || theme === 'board';
          if (road) {
            poly('#212846', -32, 15, 32, 15, 840, 610, -840, 610);
            for (const s of [-1, 1])
              poly(accent, 32 * s, 15, 35 * s, 15, 866 * s, 610, 840 * s, 610);
          }
          for (let i = 0; i < 90; i++) {
            const d = wrap(rand(i) + travel * 0.39) ** 3,
              x = (rand(i + 90) * 2 - 1) * edge * (0.4 + d),
              y = 17 + 470 * d,
              r = 3 + d * 55;
            if (road && Math.abs(x) < y * 1.39 + 15) continue;
            poly(
              i % 3 ? '#fffde735' : '#16173126',
              x - r,
              y,
              x,
              y - r * 0.14,
              x + r,
              y,
              x,
              y + r * 0.14,
            );
          }
          // Fixed depth slots keep the landmarks in paint order as they pass.
          for (let i = 0; i < 19; i++) {
            const z = ((i + wrap(travel * 4)) / 19) ** 2;
            if (road) box(milk, -8 * z, 18 + 470 * z, 16 * z, 56 * z);
            for (const s of [-1, 1]) {
              const n = rand(i - Math.floor(travel * 4) + 37 * s);
              const x = 37 + (min(half, 600) * (1.1 + n) + 140) * z;
              const scale = (0.09 + z * 2.7) * (0.62 + n);
              c.save();
              c.translate(s * x, 17 + z * 262);
              c.scale(scale, scale);
              landmark(theme, lit, shade, accent, n);
              c.restore();
            }
          }
          if (theme === 'night' || theme === 'reef' || theme === 'forest') {
            for (let i = 0; i < 55; i++) {
              const x = (rand(i) * 2 - 1) * edge,
                y = 700 * (wrap(rand(i + 96) - t * 0.65) - 0.5),
                r = rand(i + 88) * 6 + 1;
              disc(theme === 'reef' ? '#b8faff72' : '#fff891a1', x, y, r);
              disc(milk, x - r * 0.33, y - r * 0.33, r * 0.3);
            }
          }
        }
        c.restore();
      }
      const before = '#' + plan.departureAccent.toString(16).padStart(6, '0');
      const { ripple } = state;
      if (ripple < 1) landscape(plan.theme, before);
      if (ripple > 0) {
        c.save();
        if (ripple < 1) {
          // Build the same outward wave with one clip path on Canvas.
          const radius = ripple * 0.86,
            cut = seed % 3;
          const widthAt = (y) =>
            cut === 0
              ? Math.sqrt(max(0, radius * radius - y * y))
              : cut === 1
                ? max(0, radius / 0.76 - y)
                : y < radius / 1.25
                  ? radius / 1.25
                  : 0;
          c.beginPath();
          for (let row = -45; row <= 45; row++) {
            const x = widthAt(Math.abs(row / 80 - 0.06)) * half * 2;
            if (x > 0) c.rect(-x, row * 8.75, 2 * x, 8.78);
          }
          c.clip();
        }
        landscape(plan.destination, accent);
        c.restore();
      }
      portal(gate, t, half, accent);
      const fly = 1 - ease(0.5, 0.78, t),
        scale = min(1.14, half / (vehicle === 'plane' ? 245 : 183)) * fly * state.change;
      if (scale > 0) {
        c.save();
        c.translate(
          turn * min(half * 0.21, 82) * swing * fly,
          (119 + lift * 0.36 + 7 * sin(16 * t)) * fly,
        );
        c.rotate(-bank * (vehicle === 'car' ? 1 : 2.2));
        c.scale(scale, scale);
        passenger(vehicle, state.first ? before : accent, t);
        c.restore();
      }
      charms(c, state, half, accent);
    };
  }

  restore();
  requestAnimationFrame(preloadFlight);
  document.fonts.ready.then(() => {
    fit();
    scrollToChoice(true);
  });
})();
