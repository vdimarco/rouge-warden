// A held chain skips the whole building just left, including another tier and its antenna.
// node qa/vr/chainbid.test.mjs
import assert from "node:assert/strict";
import { generate, surfaceDist } from "../../public/vr/js/city.js";
import { SWING, WORLD } from "../../public/vr/js/config.js";
import { createPlayer, easyAnchor, teleport } from "../../public/vr/js/physics.js";

const city = generate(WORLD.seed), H = SWING.bodyH;
const P = createPlayer(city);
function supported(dx, dz, opt) {
  const a = easyAnchor(P, dx, dz, opt);
  assert.ok(a?.valid, "expected a supported cast");
  const { x, y, z } = P.pos;
  const hit = city.raycast(x, y + P.chest, z, a.x - x, a.y - y - P.chest, a.z - z, 100, {});
  assert.equal(hit?.collider.id, a.id);
  assert.equal(hit.collider.bid, a.bid);
  assert.ok(Math.hypot(hit.x - a.x, hit.y - a.y, hit.z - a.z) < 1e-5, "the line ends on the visible surface");
  return { ...a }; // easyAnchor reuses its result.
}

{
  teleport(P, -162, 5, -670);
  const near = supported(0, 1);
  const other = supported(0, 1, { avoid: near.bid });
  assert.notEqual(other.bid, near.bid);
  assert.notEqual(other.id, near.id);
  assert.equal(supported(0, 1).id, near.id, "avoidance is local to one cast");
  console.log("PASS a held chain takes the other side of the avenue");
}
{
  // At this height both tiers of the same tower are in reach.
  teleport(P, -168, 65, -647);
  const tier = supported(0, 1);
  const tiers = city.colliders.filter(c => c.bid === tier.bid && c.tag === "building" &&
    surfaceDist(c, P.pos.x, P.pos.y + 12 * H, P.pos.z + 10 * H) <= 6 * H);
  assert.ok(tiers.length >= 2);
  assert.equal(easyAnchor(P, 0, 1, { avoid: tier.bid }), null);
  assert.equal(supported(0, 1).id, tier.id);
  console.log("PASS skipping both tiers returns a miss when no other building is reachable");
}
{
  const antenna = city.colliders.find(c => c.tag === "antenna");
  teleport(P, antenna.x + 10 * H, antenna.y1 - 1 - 12 * H, antenna.z);
  const hit = supported(-1, 0);
  assert.equal(hit.tag, "antenna");
  assert.equal(hit.id, antenna.id);
  assert.equal(hit.bid, antenna.bid);
  assert.equal(easyAnchor(P, -1, 0, { avoid: antenna.bid }), null);
  console.log("PASS the antenna belongs to its tower and cannot bypass avoidance");
}
