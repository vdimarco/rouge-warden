// Exercise the actual immediate-mode hit boxes, text metrics and focus without a GPU.
// node qa/hollow-crown/draft-shop.test.mjs
import assert from 'node:assert/strict';
import { createUI } from '../../public/hollow-crown/engine/ui/imgui.js';
import { computeLayout } from '../../public/hollow-crown/engine/ui/layout.js';
import { screen as pick } from '../../public/hollow-crown/game/ui/screens/pick.js';
import { screen as side } from '../../public/hollow-crown/game/ui/screens/side.js';
import { drawShop } from '../../public/hollow-crown/game/ui/shop.js';
import { FIT } from '../../public/hollow-crown/game/ui/widgets.js';
import { HERO_IDS } from '../../public/hollow-crown/game/content/heroes.js';
import { ITEM_IDS } from '../../public/hollow-crown/game/content/items.js';

const overlap = (a, b) => a.x < b.x + b.w && a.y < b.y + b.h && b.x < a.x + a.w && b.y < a.y + a.h;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const views = [
  [320, 425], [425, 320], [320, 568], [568, 320], [360, 640], [640, 360],
  [320, 568, { top: 20, bottom: 20 }], [568, 320, { bottom: 20 }],
  [390, 844, { top: 47, bottom: 34 }], [844, 390, { left: 47, right: 47, bottom: 21 }],
  [768, 1024], [1024, 768], [800, 600, {}, false], [1280, 720, {}, false],
];

for (const [w, h, safe, touch = true] of views) {
  const layout = computeLayout({ w, h, touch, dpr: touch ? 2 : 1, safe });
  const ui = createUI({ begin() {}, end() {}, mask() {}, rect() {}, atlas: { add: () => [0, 0] } });
  const byId = id => ui.widgets.find(widget => widget.id === id);
  const draw = (fn, nav = []) => {
    FIT.cuts = 0;
    ui.begin({ layout, nav });
    const action = fn();
    ui.end();
    assert.equal(FIT.cuts, 0);
    const buttons = ui.widgets.filter(b => b.kind === 'button');
    const labels = ui.widgets.filter(b => b.kind === 'label');
    for (const b of buttons) {
      assert(b.tw <= b.w - 2, b.id + ' words too wide');
      assert(Math.min(b.w, b.h) >= layout.uiLen(touch ? 44 : 24), b.id + ' too small');
      for (const l of labels) if (overlap(l, b)) assert(inside(l, b), l.id + ' crosses ' + b.id);
    }
    for (const group of [buttons, labels]) group.forEach((a, i) => {
      assert(inside(a, layout.safe), a.id + ' outside safe area');
      for (const b of group.slice(i + 1)) assert(!overlap(a, b), a.id + ' overlaps ' + b.id);
    });
    return action;
  };
  draw(() => side.draw(ui, layout, {}));
  const params = { side: 'emberhold' };
  const draft = () => pick.draw(ui, layout, { params });
  for (const hero of HERO_IDS) {
    params.hero = hero;
    draw(draft);
    for (const key of 'QWER') assert(inside(byId('pick:ab:stats:' + key), byId('pick:info')));
  }
  const activate = id => { ui.setFocus(id); return draw(draft, ['confirm']); };
  activate('pick:ban');
  assert(byId('pick:ready').disabled);
  activate('pick:hero:0');
  assert.equal(params.ban, 'brannoc');
  activate('pick:size:5');
  assert.deepEqual(activate('pick:ready').start.bans, []);

  const model = { shop: { open: true, near: true }, player: { hero: 'brannoc', gold: 10950, items: [] } };
  const shop = () => drawShop(ui, layout, model);
  draw(shop);
  const tiles = ui.widgets.filter(b => b.kind === 'button' && /^shop:(item|rec):/.test(b.id)).map(b => b.id);
  assert.equal(tiles.length, ITEM_IDS.length);
  for (const id of tiles) {
    const price = byId(id + ':price');
    assert(inside(price, byId(id)), id + ' price outside the tap target');
    assert(price.h * layout.cssPerUi >= 12, id + ' price too small');
    ui.setFocus(id);
    if (touch) {
      assert.equal(draw(shop, ['confirm']), null);
      assert(!byId('shop:buy').disabled);
    } else draw(shop);
  }
  model.shop = { near: false, waystone: 'ready' };
  draw(shop);
  assert(byId('shop:waystone') && !byId('shop:buy'));
  console.log('ok  ' + w + 'x' + h + '  ' + layout.name + '  safe ' + JSON.stringify(layout.safe));
}
