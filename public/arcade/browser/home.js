// Use the same game IDs, routes, groups and featured order as the cabinet hall.
(() => {
  'use strict';
  if (!document.documentElement.hasAttribute('data-browser')) return;

  const captions = {
    gta: 'Team up with a friend for a comic book adventure in Montréal’s Parc La Fontaine.',
    'ascii-front': 'Defend your base on a battlefield built from letters and symbols.',
    'battle-tanks': 'Race across a field of glowing dots and find your way to the exit.',
    tidebreak: 'Pick one of sixteen heroes and join a team of three in a shifting arena.',
    brawl: 'Grab power-ups and try to be the last friend standing on the dock at sunset.',
    worlds: 'Fold a river, stir a storm and shape six little worlds with one thumb.',
    plungerd: 'Take the long road from Toronto to the lake and face a boss at each of six stops.',
    drain: 'The outhouse backed up, and now you’re digging through the sand under the cottage.',
    crimson: 'Follow a lone ronin into the hills of Sedona to face a man who turns into a bear.',
    wild: 'Climb the hills and glide under a beach umbrella in search of the Porcelain King.',
    fish: 'Cast a line into Loon Lake and feel the tug as you reel in your catch.',
    vr: 'Swing over the city at sunset and clear twelve rooftop clogs in VR.',
    pingpong: 'Turn your phone into a paddle and challenge the neighbour to a rally.',
    olympus: 'Gather powers from the Greek gods before the next guardian arrives.',
    moonwell: 'Flip a pearl from island to island across a sea of moonlit pinball tables.',
    primordia: 'Swim through a living petri dish, feeding on glowing cells as red hunters close in.',
    breakthrough: 'Choose which technologies to fund as you try to slow global warming by 2100.',
    'follow-suit': 'Build a chain of cards by matching the suit or rank of the last card you played.',
    'silent-depth': 'Follow a convoy across the Pacific from the quiet of a submarine.',
    rootfall: 'Lead a team of five down three forest lanes to reach the rival grove’s Heartwood.',
    'river-rush': 'Dodge, jump and duck through three wild rivers, from jungle rapids to moonlit ruins.',
    'light-years-home': 'Drift around giant galaxies in a little ship a billion light-years from home.',
    'ahead-of-the-light': 'Weave through a sky of blue stars and get home before the light catches you.',
    'first-breath': 'Grow a tiny heart, answer a familiar voice and take your first breath.',
    frostwing: 'Collect energy from meteorites and bring your squadron home from a frozen moon.',
    'ember-drift': 'Steer a fading ember from star to star, lighting each one to stay alive.',
    'ember-tide': 'Fly twelve missions over thirty islands as you work your way up to face an ace.',
    'neon-revenant': 'Find a new route through a rainy neon city and challenge the bosses who rule it.',
    hairline: 'Shrink down to explore the hidden layers inside a computer chip.',
    'lake-brawl': 'Win five showdowns to settle which world leader gets to name a frozen lake.',
    lab: 'Browse the arcade’s prototypes and try out a new way to play.',
    neon: 'Tilt your phone to take on neon rivals in a series of quick duels.',
    echo: 'Gather eight loon chicks and lead them past the hungry eel to their nest.',
    tellme: 'Read the faces around the table to guess the value of your own hidden card.',
    plunge: 'Dive into lakes to pick up speed and glide south before winter catches up.',
    creek: 'Paddle a canoe down today’s river and catch the quiet eddies behind the rocks.',
    tilt: 'Bend gravity and guide a pinball through six worlds among the stars.',
    rules: 'Design a Down the Drain level, beat it and send a friend your time to chase.',
    afterlight: 'Lead stranded survivors to the golden beacon in each of six shadowy worlds.',
    'lighthouse-keeper': 'Sweep a lighthouse beam through the fog and bring eight boats safely home.',
    'echoes-under-ice': 'Swim beneath the ice and listen for the six lost bells of the fjord.',
    'last-train-home': 'Follow the headlights to seven amber markers before the last train leaves.',
    'firefly-courier': 'Let your fireflies light the mossy paths to five lanterns in the forest.',
    'mirage-runner': 'Follow six steady lights through the mirages before the caravan disappears.',
    'orbital-gardener': 'Gather drifting seeds and plant six gardens as Earth rises over the horizon.',
    'eleven-wells': 'Try eleven twists on falling blocks, from poker hands to planting crops.',
    ledger: 'Post a task, agree on a price and check the work of the agents you hire.',
    riftwalk: 'Walk down a neon alley where each storefront opens into a different game.',
    'splat-isle': 'Sail between five tiny islands and help the locals relight their lighthouse.',
    'gloam-downs': 'Follow wisps through the dark hills and light a beacon on each summit.',
    'neon-stack': 'Slip through a rainy city block, reach the terminal and make your getaway.',
    stacko: 'Clear lines and spend your winnings on new abilities across eight rounds.',
    misdeal: 'Deal a robot the worst blocks in your deck and see how long it can keep stacking.',
    'flipside-duel':
      'Stack from the floor as your rival builds down from the ceiling, squeezing the gap.',
    'last-light': 'Keep the last sparks alive as you sail through three crossings on your way home.',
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
    curtain = 0,
    activeFrame,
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
    rail.replaceChildren(...sequence.map((g) => thumbs.get(g.id)));
  }
  function scrollToChoice(instant) {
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
  function fit() {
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
  }
  function backdrop(g) {
    const stamp = ++curtain;
    const image = new Image();
    image.className = 'frame';
    image.alt = '';
    image.style.setProperty('--portrait', (accents[g.id] ?? 52) + '%');
    image.style.setProperty('--focus', (accents[g.id] ?? 52) - 4 + '%');
    image.onload = () => {
      if (stamp !== curtain) return;
      const old = activeFrame;
      land.append(image);
      activeFrame = image;
      if (old && !still.matches) image.getBoundingClientRect();
      image.classList.add('current');
      if (old) {
        old.classList.remove('current');
        setTimeout(() => old.remove(), still.matches ? 0 : 400);
      }
    };
    image.onerror = () => {
      image.onerror = null;
      image.src = g.thumb;
    };
    image.fetchPriority = 'high';
    image.src = g.src;
  }
  function select(g, instant = false) {
    if (!g) return;
    if (!sequence.includes(g)) browsable(g.lab ? 'Lab' : '');
    const changed = g !== current;
    current = g;
    document.body.dataset.id = g.id;
    backdrop(g);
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
      if (!still.matches)
        copy.animate(
          [
            { opacity: 0.35, translate: '0 5px' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 230, easing: 'ease-out' },
        );
      try {
        history.replaceState(null, '', '#game=' + g.id);
      } catch {}
    }
  }
  function move(n) {
    const next = (sequence.indexOf(current) + sequence.length + n) % sequence.length;
    select(sequence[next]);
  }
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
    if (key === '/') {
      event.preventDefault();
      directory(true);
      return;
    }
    if (key === 'Enter' && (event.target === document.body || event.target === thumbs.get(current.id))) {
      event.preventDefault();
      link.click();
      return;
    }
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    if (key === 'Home') select(sequence[0]);
    else if (key === 'End') select(sequence.at(-1));
    else move(['ArrowDown', 'ArrowRight'].includes(key) ? 1 : -1);
    if (rail.contains(event.target)) thumbs.get(current.id).focus({ preventScroll: true });
  });
  let down,
    swiped = 0;
  link.addEventListener('click', (e) => {
    if (e.detail && performance.now() - swiped < 400 && swiped) {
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
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 36) {
      swiped = performance.now();
      move(Math.abs(dx) > Math.abs(dy) ? -Math.sign(dx) : -Math.sign(dy));
    }
  });
  let lastWheel = -500,
    lastEvent = -500,
    acc = 0;
  stage.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const now = performance.now();
      if (now - lastEvent > 170) acc = 0;
      lastEvent = now;
      if (now - lastWheel < 280) return;
      acc += e.deltaY * (e.deltaMode ? 35 : 1);
      if (Math.abs(acc) >= 32) {
        move(Math.sign(acc));
        lastWheel = now;
        acc = 0;
      }
    },
    { passive: true },
  );
  restore();
  document.fonts.ready.then(() => {
    fit();
    scrollToChoice(true);
  });
})();
