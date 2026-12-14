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
    'light-years-home': 'You bank the little Tern around a galaxy. Home is a billion light-years away.',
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
    'lighthouse-keeper': 'Your beam sweeps through the fog. Eight boats are looking for the way home.',
    'echoes-under-ice': 'You slip under the ice. Six lost bells are ringing somewhere in the fjord.',
    'last-train-home': 'Headlights streak across the wet street. You’re racing to catch the last train.',
    'firefly-courier': 'You carry a little swarm of light through the mossy woods. Five lanterns wait.',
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
    'flipside-duel': 'Your blocks build the floor. Your rival’s build the ceiling. The gap shrinks.',
  };
  const covers = new Set(['fish', 'tidebreak', 'wild', 'vr', 'river-rush', 'plungerd', 'brawl']);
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
    button.title = g.title;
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
    badges.set(g.id, tile(g, false));
    thumbs.set(g.id, tile(g, true));
  }
  for (const group of new Set(games.map((g) => g.group))) category.add(new Option(group, group));
  function browsable(name) {
    sequence = name ? games.filter((g) => g.group === name) : main;
    if (sequence.length < 2) sequence = main;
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
  const ridge = document.createElement('div');
  ridge.className = 'ridge climbing';
  const far = ridge.cloneNode();
  far.classList.add('far');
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
    position.setAttribute('aria-label', 'Browse covers, game ' + (index + 1) + ' of ' + sequence.length);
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
      if (other !== g && other !== sequence[i + 1] && other !== sequence[i - 1]) scenes.delete(other);
    }
    if (!navigator.connection?.saveData && sequence[i + 1])
      warm = setTimeout(() => scene(sequence[i + 1]), 320);
  }

  function paint(offset) {
    // Both directions use the exact same boundary at a given scroll offset.
    const a = still.matches ? Math.round(offset) : Math.floor(offset);
    const fraction = still.matches ? 0 : offset - a;
    const b = fraction > 0 ? a + 1 : a;
    const key = sequence[a].id + '/' + sequence[b].id;
    if (pair !== key) {
      pair = key;
      const lower = scene(sequence[a]);
      lower.classList.remove('climbing');
      if (a === b) {
        land.replaceChildren(lower);
      } else {
        const upper = scene(sequence[b]);
        upper.classList.add('climbing');
        land.replaceChildren(lower, far, ridge, upper);
      }
    }
    const distance = Math.min(fraction, 1 - fraction);
    if (a !== b) {
      const edge = 116 * (1 - fraction);
      const spread = Math.min(1, distance * 9);
      land.lastChild.style.setProperty('--edge', edge + '%');
      ridge.style.setProperty('--edge', edge - spread * 0.8 + '%');
      far.style.setProperty('--edge', edge - spread * 5 + '%');
    }
    for (const panel of land.querySelectorAll('.scene')) {
      const img = panel.firstElementChild;
      img.classList.toggle('current', panel === scenes.get(current));
    }
    const alpha = Math.max(0, Math.min(1, (0.44 - distance) * 3.9));
    copy.style.opacity = alpha;
    copy.style.pointerEvents = alpha < 0.6 ? 'none' : '';
    copy.style.translate =
      still.matches || !distance ? 'none' : '0 ' + (Math.round(offset) - offset) * travel + 'px';
    $('#air').style.opacity = alpha;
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
      badges.get(id).setAttribute('aria-current', String(id === g.id));
    }
    fit();
    scrollToChoice(instant);
    if (!instant && changed) {
      try {
        history.replaceState(null, '', '#game=' + g.id);
      } catch {}
    }
  }
  function snap(g, instant = false) {
    if (!g || !sequence.includes(g)) return;
    const offset = sequence.indexOf(g);
    const top = offset * journey.clientHeight;
    journey.scrollTo({ top, behavior: instant || still.matches ? 'instant' : 'smooth' });
    if (instant || still.matches) readScroll();
  }
  function select(g, instant = false) {
    if (!g) return;
    if (!sequence.includes(g)) browsable(g.lab ? 'Lab' : '');
    strip(false);
    update(g, instant);
    snap(g, true);
  }
  function move(n) {
    strip(false);
    const i = sequence.indexOf(current),
      next = (i + sequence.length + n) % sequence.length;
    if (Math.abs(next - i) > 1) select(sequence[next]);
    else snap(sequence[next]);
  }

  function readScroll() {
    if (!journey.clientHeight) return;
    const offset = Math.min(sequence.length - 1, Math.max(0, journey.scrollTop / journey.clientHeight));
    const g = sequence[Math.round(offset)];
    if (g && g !== current) {
      strip(false);
      update(g);
    }
    paint(offset);
  }
  journey.addEventListener('scroll', readScroll, { passive: true });
  still.addEventListener('change', () => snap(current, true));
  position.onclick = () => strip(rail.hidden);
  explore.onclick = () => move(1);
  stage.addEventListener('click', (e) => {
    if (!rail.hidden && !e.target.closest('#position,.rail')) strip(false);
  });
  // A wheel notch can be much shorter than a snap interval. Give the
  // browser one smooth destination per gesture; touch remains native.
  let wheelSum = 0,
    previousWheel = -Infinity,
    direction = 0,
    advanced = false;
  stage.addEventListener(
    'wheel',
    (event) => {
      if (
        library.open ||
        event.ctrlKey ||
        !event.deltaY ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
      )
        return;
      event.preventDefault();
      const now = performance.now(),
        dir = Math.sign(event.deltaY);
      if (now - previousWheel > 180 || dir !== direction) {
        advanced = false;
        wheelSum = 0;
      }
      previousWheel = now;
      direction = dir;
      if (advanced) return;
      wheelSum += Math.abs(event.deltaY) * (event.deltaMode ? 32 : 1);
      if (wheelSum < 28) return;
      advanced = true;
      const target = Math.min(sequence.length - 1, Math.max(0, sequence.indexOf(current) + dir));
      snap(sequence[target]);
    },
    { passive: false },
  );

  // Let a short, deliberate swipe commit a chapter, even if the browser's
  // nearest snap point is still the starting chapter.
  let finger;
  stage.addEventListener(
    'touchstart',
    (e) => {
      finger = null;
      if (e.touches.length !== 1 || e.target.closest('.rail') || window.visualViewport?.scale > 1.01)
        return;
      const t = e.touches[0];
      finger = { x: t.clientX, y: t.clientY, game: current };
    },
    { passive: true },
  );
  stage.addEventListener('touchcancel', () => (finger = null), { passive: true });
  stage.addEventListener(
    'touchend',
    (e) => {
      if (!finger || e.touches.length || window.visualViewport?.scale > 1.01) return;
      const origin = finger;
      finger = null;
      const t = e.changedTouches[0],
        dy = origin.y - t.clientY,
        dx = origin.x - t.clientX;
      if (Math.abs(dy) < Math.max(36, journey.clientHeight * 0.065) || Math.abs(dy) < Math.abs(dx))
        return;
      const target = sequence[sequence.indexOf(origin.game) + Math.sign(dy)];
      if (!target || current !== origin.game || Math.abs(dy) > 0.54 * journey.clientHeight) return;
      // Native inertia handles long swipes. For a shorter one, finish the
      // gesture smoothly, or wait for inertia to stop before an instant jump.
      if (still.matches) {
        const finish = () => {
          clearTimeout(timer);
          journey.removeEventListener('scrollend', finish);
          if (current === origin.game && sequence.includes(target)) snap(target, true);
        };
        const timer = setTimeout(finish, 500);
        journey.addEventListener('scrollend', finish, { once: true });
      } else
        requestAnimationFrame(() => {
          if (current === origin.game && sequence.includes(target)) snap(target);
        });
    },
    { passive: true },
  );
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
      if (!words.length && !group && g.lab) return false;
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
    category.value = filter;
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
      titles.firstChild.click();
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
      if (key === 'PageUp' || key === 'PageDown' || key === ' ') {
        const i = Math.max(0, Math.min(sequence.length - 1, sequence.indexOf(current) + delta));
        snap(sequence[i]);
      } else move(delta);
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
    try {
      sessionStorage.setItem('arcade.last', current.id);
    } catch {}
    window.GameSwitch.record(current.id);
  });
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
      spray: 'river-rush tidebreak creek plunge splat-isle lighthouse-keeper silent-depth last-light',
      frost: 'frostwing lake-brawl echoes-under-ice',
      rain: 'neon-revenant neon neon-stack riftwalk last-train-home',
      petals: 'wild crimson rootfall',
      ember: 'drain olympus ember-drift ember-tide plungerd gloam-downs',
      stars: 'moonwell ahead-of-the-light light-years-home tilt orbital-gardener mirage-runner',
      glow: 'primordia afterlight firefly-courier hairline first-breath lab misdeal stacko flipside-duel',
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
      const clear = portrait ? fade((y - 0.42) * 16) : fade((x - 0.38) * 10) * fade((y - 0.085) * 18);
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
          const color = stars ? '#e5f6ff' : embers ? '#ffad48' : mode === 'glow' ? '#88faff' : '#ffeab1';
          const pulse = (0.5 + 0.5 * sin(phase * 1.58)) ** (stars ? 4 : 2);
          glint(x, y, mask(x, y) * pulse * (0.48 + z * 0.5), color, stars || z > 0.82);
        }
      }
    }

    function draw(now) {
      frame = requestAnimationFrame(draw);
      if (now - last < 1000 / 30 - 0.3) return;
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

  restore();
  document.fonts.ready.then(() => {
    fit();
    scrollToChoice(true);
  });
})();
