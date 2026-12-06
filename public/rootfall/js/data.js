// Rootfall data: teams, heroes, abilities, items, creeps and the numbers that tune a match.
// Everything here is plain data, so the simulation runs the same in a browser and in Node.

export const TICK = 1 / 30;
export const MAP = 4000;
export const TEAMS = [
  { id: 0, key: "ember", name: "Ember Grove", color: "#e8742c", light: "#ffc27a", dark: "#8a3412" },
  { id: 1, key: "tide", name: "Tide Grove", color: "#2f9fae", light: "#9fe6ea", dark: "#18566a" },
];
export const NEUTRAL = 2;

export const XP_TABLE = [0, 240, 600, 1080, 1680, 2300, 2940, 3600, 4280, 5080, 5900, 6740, 7640, 8865, 10115];
export const MAX_LEVEL = 15;
export const R_LEVELS = [6, 10, 14];

export const RULES = {
  passiveGold: 1.5, startGold: 600, waveEvery: 30, firstWave: 15,
  respawnBase: 4, respawnPerLevel: 2,
  heroBounty: 200, heroBountyPerLevel: 8,
  heroXp: 100, heroXpPerLevel: 40, xpRadius: 1300,
  fountainRadius: 700, fountainHeal: 0.08, fountainManaHeal: 0.08,
  recallTime: 4, recallCooldown: 60,
  heroMagicResist: 0.25,
  campRespawn: 60, stagRespawn: 270, stagGold: 150, stagBuff: 120,
  vision: { hero: 1150, creep: 750, tower: 950, heart: 1100, ward: 1000, fountain: 1300 },
};

// Hero stats: hp, mana at level 1, their growth per level, base damage, attack range, attack time, armor and speed.
// Abilities: kind decides how the cast works. Arrays hold one value per rank.
export const HEROES = [
  {
    id: "bramble", name: "Bramblewarden", title: "the thorned wall", role: "Tank",
    color: "#7a9a3a", accent: "#c6d36b", melee: true,
    hp: 720, hpL: 92, mana: 260, manaL: 26, regen: 2.2, manaRegen: 0.9,
    dmg: 52, dmgL: 3.2, range: 130, atkTime: 1.7, armor: 4, armorL: 0.35, speed: 290,
    build: ["boots", "oak", "heart", "thorn", "moss", "storm"],
    skills: ["R", "Q", "W", "E"],
    abilities: [
      { key: "Q", id: "thornlash", name: "Thorn Lash", kind: "cone", range: 380, angle: 1.1, cast: 0.25, cd: [9, 8, 7, 6], mana: [90, 95, 100, 105], dmg: [80, 130, 180, 230], slow: [0.3, 0.3, 0.35, 0.4], slowT: 2, fx: "thorn", text: "A sweep of thorns in front of you. Damages and slows." },
      { key: "W", id: "barkskin", name: "Barkskin", kind: "buff", cast: 0, cd: [16, 15, 14, 13], mana: [80, 85, 90, 95], shield: [120, 200, 280, 360], armorBuff: [6, 8, 10, 12], dur: 6, fx: "bark", text: "Bark grows over you. Blocks damage and adds armor." },
      { key: "E", id: "rootsnare", name: "Root Snare", kind: "line", range: 950, width: 70, speed: 1300, cast: 0.3, cd: [14, 13, 12, 11], mana: [100, 105, 110, 115], dmg: [60, 100, 140, 180], root: [1.2, 1.5, 1.8, 2.1], fx: "root", text: "Throw a root. The first enemy hit is held in place." },
      { key: "R", id: "overgrowth", name: "Overgrowth", kind: "nova", radius: 470, cast: 0.45, cd: [90, 75, 60], mana: [150, 200, 250], dmg: [150, 250, 350], root: [1.6, 2.1, 2.6], fx: "overgrowth", text: "The ground bursts with roots. Every enemy near you is held." },
    ],
  },
  {
    id: "wren", name: "Wren", title: "the fletcher", role: "Ranged carry",
    color: "#c8a25a", accent: "#f3dfa2", melee: false, projectile: "arrow", projSpeed: 1400,
    hp: 520, hpL: 74, mana: 280, manaL: 24, regen: 1.4, manaRegen: 1.0,
    dmg: 48, dmgL: 3.6, range: 600, atkTime: 1.5, armor: 2, armorL: 0.3, speed: 300,
    build: ["boots", "feather", "knife", "storm", "axe", "heart"],
    skills: ["R", "Q", "E", "W"],
    abilities: [
      { key: "Q", id: "pinshot", name: "Pin Shot", kind: "line", range: 1150, width: 60, speed: 1800, cast: 0.25, cd: [8, 7, 6, 5], mana: [80, 85, 90, 95], dmg: [90, 150, 210, 270], slow: [0.4, 0.4, 0.45, 0.5], slowT: 1.5, fx: "arrow", text: "A heavy arrow. Damages and slows the first enemy hit." },
      { key: "W", id: "featherstep", name: "Feather Step", kind: "dash", range: 470, cast: 0, cd: [14, 12, 10, 8], mana: [60, 60, 60, 60], fx: "feather", text: "Dash a short way toward the pointer." },
      { key: "E", id: "hawkeye", name: "Hawk Eye", kind: "buff", cast: 0, cd: [18, 17, 16, 15], mana: [70, 75, 80, 85], atkSpeed: [0.4, 0.6, 0.8, 1.0], rangeBuff: 120, dur: 5, fx: "hawk", text: "Faster attacks and longer range for a short time." },
      { key: "R", id: "galevolley", name: "Gale Volley", kind: "line", range: 1900, width: 240, speed: 1500, pierce: true, cast: 0.5, cd: [80, 70, 60], mana: [150, 175, 200], dmg: [220, 340, 460], push: 260, fx: "gale", text: "A wall of arrows rides the wind. Hits every enemy and pushes them back." },
    ],
  },
  {
    id: "cinder", name: "Cinder Wick", title: "the lantern mage", role: "Mage",
    color: "#d9562b", accent: "#ffcf6a", melee: false, projectile: "ember", projSpeed: 1100,
    hp: 480, hpL: 70, mana: 400, manaL: 40, regen: 1.2, manaRegen: 1.6,
    dmg: 42, dmgL: 2.6, range: 560, atkTime: 1.7, armor: 1, armorL: 0.25, speed: 295,
    build: ["boots", "lantern", "kiln", "heart", "moss", "storm"],
    skills: ["R", "Q", "W", "E"],
    abilities: [
      { key: "Q", id: "emberbolt", name: "Ember Bolt", kind: "unit", range: 720, speed: 1300, cast: 0.25, cd: [7, 6.5, 6, 5.5], mana: [90, 100, 110, 120], dmg: [100, 165, 230, 300], fx: "ember", text: "A bolt of fire that seeks one enemy." },
      { key: "W", id: "ashfield", name: "Ash Field", kind: "field", range: 800, radius: 260, cast: 0.3, cd: [14, 13, 12, 11], mana: [100, 110, 120, 130], dps: [30, 45, 60, 75], slow: [0.2, 0.25, 0.3, 0.35], dur: 4, fx: "ash", text: "Burning ash on the ground. Enemies inside take damage and slow down." },
      { key: "E", id: "flicker", name: "Flicker", kind: "blink", range: 620, cast: 0, cd: [16, 14, 12, 10], mana: [70, 70, 70, 70], fx: "flicker", text: "Vanish and appear a short way off." },
      { key: "R", id: "wildfire", name: "Wildfire", kind: "circle", range: 1250, radius: 380, delay: 1.1, cast: 0.4, cd: [100, 85, 70], mana: [200, 275, 350], dmg: [300, 450, 600], fx: "wildfire", text: "Mark the ground. After a moment it erupts in fire." },
    ],
  },
  {
    id: "moss", name: "Mother Moss", title: "the green lantern", role: "Support",
    color: "#5e9f74", accent: "#d8f0a0", melee: false, projectile: "spore", projSpeed: 1000,
    hp: 560, hpL: 78, mana: 360, manaL: 34, regen: 1.8, manaRegen: 1.5,
    dmg: 40, dmgL: 2.4, range: 520, atkTime: 1.7, armor: 2, armorL: 0.3, speed: 285,
    build: ["boots", "lantern", "heart", "moss", "oak", "kiln"],
    skills: ["R", "Q", "W", "E"],
    abilities: [
      { key: "Q", id: "mend", name: "Mend", kind: "ally", range: 680, cast: 0.2, cd: [10, 9, 8, 7], mana: [90, 100, 110, 120], heal: [120, 190, 260, 330], fx: "mend", text: "Heal the ally nearest the pointer, or yourself." },
      { key: "W", id: "sporecloud", name: "Spore Cloud", kind: "circle", range: 850, radius: 300, delay: 0.35, cast: 0.3, cd: [13, 12, 11, 10], mana: [90, 100, 110, 120], dmg: [50, 80, 110, 140], slow: [0.3, 0.35, 0.4, 0.45], slowT: 3, fx: "spore", text: "A cloud of spores. Damages and slows." },
      { key: "E", id: "lanternwalk", name: "Lantern Walk", kind: "nova", radius: 700, ally: true, cast: 0, cd: [18, 17, 16, 15], mana: [60, 65, 70, 75], haste: [0.15, 0.2, 0.25, 0.3], dur: 3, fx: "lantern", text: "You and your allies nearby move faster." },
      { key: "R", id: "bloom", name: "Bloom", kind: "nova", radius: 950, ally: true, cast: 0.35, cd: [110, 95, 80], mana: [200, 250, 300], hot: [250, 400, 550], dur: 5, fx: "bloom", text: "Flowers open around your allies and heal them over 5 seconds." },
    ],
  },
  {
    id: "grist", name: "Grist", title: "the miller", role: "Bruiser",
    color: "#9a7f63", accent: "#e8d8b8", melee: true,
    hp: 680, hpL: 88, mana: 280, manaL: 26, regen: 2.0, manaRegen: 0.9,
    dmg: 56, dmgL: 3.6, range: 140, atkTime: 1.6, armor: 3, armorL: 0.35, speed: 300,
    build: ["boots", "knife", "oak", "axe", "thorn", "heart"],
    skills: ["R", "W", "Q", "E"],
    abilities: [
      { key: "Q", id: "millrush", name: "Millrush", kind: "dash", range: 620, cast: 0.15, cd: [12, 11, 10, 9], mana: [80, 85, 90, 95], dmg: [70, 120, 170, 220], stun: [0.6, 0.7, 0.8, 0.9], hitPath: true, fx: "rush", text: "Charge forward. Enemies in the way take damage and are stunned." },
      { key: "W", id: "grindstone", name: "Grindstone", kind: "nova", radius: 290, cast: 0.2, cd: [8, 7.5, 7, 6.5], mana: [60, 70, 80, 90], dmg: [70, 120, 170, 220], fx: "grind", text: "Spin the millstone. Damages enemies around you." },
      { key: "E", id: "chaff", name: "Chaff and Grit", kind: "buff", cast: 0, cd: [16, 15, 14, 13], mana: [50, 55, 60, 65], lifesteal: [0.2, 0.3, 0.4, 0.5], dmgBuff: [10, 20, 30, 40], dur: 6, fx: "chaff", text: "Hits heal you and deal more damage for a short time." },
      { key: "R", id: "landslide", name: "Landslide", kind: "cone", range: 560, angle: 1.6, cast: 0.5, cd: [90, 80, 70], mana: [150, 200, 250], dmg: [200, 320, 440], stun: [1.4, 1.8, 2.2], fx: "landslide", text: "Slam the ground. Stones bury every enemy in front of you." },
    ],
  },
  {
    id: "vesper", name: "Vesper", title: "the dusk moth", role: "Assassin",
    color: "#7a6aa8", accent: "#e6d6ff", melee: true,
    hp: 540, hpL: 76, mana: 300, manaL: 28, regen: 1.6, manaRegen: 1.1,
    dmg: 54, dmgL: 3.8, range: 130, atkTime: 1.4, armor: 3, armorL: 0.3, speed: 315,
    build: ["boots", "knife", "feather", "axe", "storm", "heart"],
    skills: ["R", "Q", "E", "W"],
    abilities: [
      { key: "Q", id: "mothdart", name: "Moth Dart", kind: "line", range: 900, width: 60, speed: 1700, cast: 0.2, cd: [6, 5.5, 5, 4.5], mana: [70, 80, 90, 100], dmg: [80, 140, 200, 260], fx: "dart", text: "Throw a sharpened wing. Damages the first enemy hit." },
      { key: "W", id: "duskveil", name: "Dusk Veil", kind: "buff", cast: 0, cd: [18, 17, 16, 15], mana: [80, 80, 80, 80], invis: [3, 3.5, 4, 4.5], haste: [0.15, 0.15, 0.2, 0.2], ambush: [60, 90, 120, 150], fx: "veil", text: "Fade from sight. Your next attack deals extra damage." },
      { key: "E", id: "pounce", name: "Pounce", kind: "leap", range: 520, cast: 0, cd: [14, 12, 10, 8], mana: [70, 70, 70, 70], slow: [0.5, 0.5, 0.5, 0.5], slowT: 1.2, fx: "pounce", text: "Leap behind the enemy nearest the pointer and slow them." },
      { key: "R", id: "nightmark", name: "Night Mark", kind: "mark", range: 650, cast: 0.3, delay: 1.5, cd: [80, 70, 60], mana: [120, 160, 200], dmg: [200, 300, 400], missing: 0.25, fx: "mark", text: "Mark an enemy. After a moment the mark bursts. It hurts more the weaker they are." },
    ],
  },
];
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));

// Items. Bought only at the fountain. Six slots. Selling returns half.
export const ITEMS = [
  { id: "flask", name: "Sap Flask", cost: 50, use: "flask", heal: 400, dur: 10, icon: "flask", text: "Drink to heal 400 over 10 seconds." },
  { id: "bluemoss", name: "Blue Moss", cost: 50, use: "bluemoss", mana: 160, dur: 10, icon: "bluemoss", text: "Chew to restore 160 mana over 10 seconds." },
  { id: "ward", name: "Wardseed", cost: 75, use: "ward", icon: "ward", text: "Plant a watching sprout. It shows the ground around it for 6 minutes." },
  { id: "boots", name: "Trail Boots", cost: 450, speed: 45, icon: "boots", text: "+45 move speed." },
  { id: "oak", name: "Oak Ring", cost: 500, armor: 4, hp: 150, icon: "ring", text: "+4 armor, +150 health." },
  { id: "knife", name: "Ember Knife", cost: 600, dmg: 18, icon: "knife", text: "+18 damage." },
  { id: "feather", name: "Wren Feather", cost: 650, atkSpeed: 0.25, icon: "feather", text: "+25% attack speed." },
  { id: "lantern", name: "Owl Lantern", cost: 700, mana: 200, manaRegen: 2.5, icon: "lantern", text: "+200 mana, +2.5 mana a second." },
  { id: "heart", name: "Heartstone", cost: 1100, hp: 450, regen: 4, icon: "heart", text: "+450 health, +4 health a second." },
  { id: "storm", name: "Storm Boots", cost: 1500, speed: 65, atkSpeed: 0.2, icon: "storm", text: "+65 move speed, +20% attack speed. Does not add to Trail Boots." },
  { id: "thorn", name: "Thorn Mail", cost: 1800, armor: 10, reflect: 0.2, icon: "thorn", text: "+10 armor. Returns 20% of attack damage taken." },
  { id: "kiln", name: "Kiln Staff", cost: 2200, spell: 0.25, mana: 300, icon: "kiln", text: "+25% spell damage, +300 mana." },
  { id: "axe", name: "Sunsteel Axe", cost: 2400, dmg: 55, lifesteal: 0.1, icon: "axe", text: "+55 damage, 10% lifesteal." },
  { id: "moss", name: "Mossguard", cost: 2600, hp: 700, regen: 8, mres: 0.15, icon: "mossguard", text: "+700 health, +8 health a second, +15% magic resistance." },
];
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const BOOTS = new Set(["boots", "storm"]);

export const CREEPS = {
  melee: { hp: 550, dmg: 22, range: 110, atkTime: 1.0, armor: 2, speed: 300, gold: 38, xp: 57, r: 22 },
  ranged: { hp: 320, dmg: 27, range: 500, atkTime: 1.0, armor: 0, speed: 300, gold: 46, xp: 69, r: 20, projectile: "seed", projSpeed: 900 },
};
export const NEUTRALS = {
  moth: { name: "Lantern Moth", hp: 300, dmg: 18, range: 300, atkTime: 1.0, armor: 0, speed: 330, gold: 30, xp: 40, r: 18, projectile: "spark", projSpeed: 900 },
  boar: { name: "Thornback Boar", hp: 560, dmg: 30, range: 110, atkTime: 1.1, armor: 3, speed: 310, gold: 48, xp: 70, r: 26 },
  troll: { name: "Bark Troll", hp: 950, dmg: 46, range: 130, atkTime: 1.4, armor: 5, speed: 290, gold: 80, xp: 110, r: 34 },
  stag: { name: "Old Stag", hp: 4200, dmg: 80, range: 160, atkTime: 1.3, armor: 8, speed: 300, gold: 250, xp: 400, r: 48 },
};
export const CAMP_KINDS = { small: ["moth", "moth", "moth"], medium: ["boar", "boar"], large: ["troll", "boar"], stag: ["stag"] };
export const TOWER = { hp: 1800, dmg: 110, range: 470, atkTime: 1.0, armor: 8, r: 46, gold: 180, xp: 120, projectile: "bolt", projSpeed: 1100 };
export const GUARD = { hp: 2200, dmg: 120, range: 470, atkTime: 1.0, armor: 10, r: 46, gold: 220, xp: 150, projectile: "bolt", projSpeed: 1100 };
export const HEART = { hp: 4500, armor: 12, r: 110 };
export const WARD_LIFE = 360;

export const DIFFICULTY = {
  easy: { name: "Easy", think: 0.5, lastHit: 0.45, spell: 0.35, aggro: 0.8, goldMul: 0.85 },
  normal: { name: "Normal", think: 0.3, lastHit: 0.75, spell: 0.7, aggro: 1.0, goldMul: 1.0 },
  hard: { name: "Hard", think: 0.15, lastHit: 0.95, spell: 1.0, aggro: 1.15, goldMul: 1.15 },
};

export const armorMul = (a) => 1 - (0.06 * a) / (1 + 0.06 * Math.abs(a));
export const rankVal = (arr, rank) => (Array.isArray(arr) ? arr[Math.max(0, Math.min(arr.length - 1, rank - 1))] : arr);
