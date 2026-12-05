// Plain closed rooms for tests, the bot and the boss fight. Format: hairline.room/1.

// view: 'side' (16 px tiles, a floor and walls) or 'plan' (8 px tiles, a wall all round).
// The default is one screen: 480 x 272 px.
export function makeArena(view = 'side', w = view === 'plan' ? 60 : 30, h = view === 'plan' ? 34 : 17) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return {
    schema: 'hairline.room/1', id: 'arena_' + view, view, biome: view === 'plan' ? 'B2' : 'B1',
    size: [w, h], tileSize: view === 'plan' ? 8 : 16, tiles: rows,
    legend: { '.': 'empty', '#': 'solid' },
    entities: [], lights: [], doors: [], variants: [], graph: { enter: [], exit: [], links: [] },
  };
}
