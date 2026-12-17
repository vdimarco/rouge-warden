// Map props (package G1): one recipe per file in this folder (ARCHITECTURE 4.1). Pure data, runs in node.
// IDS: every prop recipe id. RECIPES[id] = the recipe. The level (content/map/ardenmere.json) places
// them by id; content/map/scene.js builds and instances them. GI draws a stand-in for any missing id.
import ashTree from './ash-tree.js';
import bannerPole from './banner-pole.js';
import bentTree from './bent-tree.js';
import boulder from './boulder.js';
import brazier from './brazier.js';
import bush from './bush.js';
import charcoalPit from './charcoal-pit.js';
import chimney from './chimney.js';
import crownRing from './crown-ring.js';
import crystalSky from './crystal-sky.js';
import crystalTeal from './crystal-teal.js';
import crystalViolet from './crystal-violet.js';
import deadTree from './dead-tree.js';
import fern from './fern.js';
import glassRock from './glass-rock.js';
import glowCrack from './glow-crack.js';
import ivyWall from './ivy-wall.js';
import lampPost from './lamp-post.js';
import milestone from './milestone.js';
import mossyRocks from './mossy-rocks.js';
import mushroomTree from './mushroom-tree.js';
import mushrooms from './mushrooms.js';
import pine, { pineVariant, PINE_SEEDS } from './pine.js';
import plankBridge from './plank-bridge.js';
import plankRoad from './plank-road.js';
import podLantern from './pod-lantern.js';
import reeds from './reeds.js';
import rootBridge from './root-bridge.js';
import rootTrunk from './root-trunk.js';
import ruinArch from './ruin-arch.js';
import ruinKiln from './ruin-kiln.js';
import stoneBridge from './stone-bridge.js';
import torch from './torch.js';
import veilTree from './veil-tree.js';
import wellHouse from './well-house.js';

export const RECIPES = {
  'ash-tree': ashTree,
  'banner-pole': bannerPole,
  'bent-tree': bentTree,
  'boulder': boulder,
  'brazier': brazier,
  'bush': bush,
  'charcoal-pit': charcoalPit,
  'chimney': chimney,
  'crown-ring': crownRing,
  'crystal-sky': crystalSky,
  'crystal-teal': crystalTeal,
  'crystal-violet': crystalViolet,
  'dead-tree': deadTree,
  'fern': fern,
  'glass-rock': glassRock,
  'glow-crack': glowCrack,
  'ivy-wall': ivyWall,
  'lamp-post': lampPost,
  'milestone': milestone,
  'mossy-rocks': mossyRocks,
  'mushroom-tree': mushroomTree,
  'mushrooms': mushrooms,
  'pine': pine,
  // R4 P4F (M-TREES): four more pines grown from seeds (pine.js pineVariant).
  ...Object.fromEntries(Object.entries(PINE_SEEDS).map(([id, seed]) => [id, pineVariant(seed, id)])),
  'plank-bridge': plankBridge,
  'plank-road': plankRoad,
  'pod-lantern': podLantern,
  'reeds': reeds,
  'root-bridge': rootBridge,
  'root-trunk': rootTrunk,
  'ruin-arch': ruinArch,
  'ruin-kiln': ruinKiln,
  'stone-bridge': stoneBridge,
  'torch': torch,
  'veil-tree': veilTree,
  'well-house': wellHouse,
};
export const IDS = Object.freeze(Object.keys(RECIPES));
