// Ability rules per hero (research/gameplay.md 4.12 "Abilities"): each ability has a small rule for
// when and where to cast it, by what the bot is doing. Package G4.
// A rule gets the hero brain's view `v` (brain.js) and returns a cast command or null. Slots: 0 Q,
// 1 W, 2 E, 3 R. v.mode is 'fight', 'retreat', 'farm' or 'jungle'. v.t is the fight target index
// (or -1); v.dist(j) distance to unit j; v.ready(slot) the slot can be cast now; v.lead(j, speed, delay)
// an aim point; v.heroesNear(x, z, r) enemy heroes seen within r; v.creepsNear(x, z, r) enemy
// creeps or camp monsters; v.alliesNear(x, z, r) allied heroes (self included).

const hpPct = (v, j) => v.f.hp[j] / v.f.hpMax[j];

export const KITS = {
  brannoc(v) {
    const { t, mode } = v;
    // Banked Heat full: the next attack bursts, so swing at what is close
    if (mode !== 'retreat' && v.toggled('heat-ready')) {
      const j = t >= 0 && v.dist(t) <= 3 ? t : v.near >= 0 && v.dist(v.near) <= 3 ? v.near : -1;
      if (j >= 0) return v.attack(j);
    }
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 8.5 && (v.heroesNear(v.f.x[t], v.f.z[t], 3.5) >= 2 || hpPct(v, t) < 0.65 || v.allies >= 2)) { const p = v.lead(t, 0, 0.85); return v.castAt(3, p[0], p[1]); }
      if (v.ready(1) && d <= 3.6) return v.castAt(1, v.f.x[t], v.f.z[t]);
      if (v.ready(0) && d <= 7.5) { const p = v.lead(t, 0, 0.65); return v.castAt(0, p[0], p[1]); }
    }
    if (mode === 'retreat' && t >= 0 && v.ready(1) && v.dist(t) <= 3.5) return v.castAt(1, v.f.x[t], v.f.z[t]);
    if ((mode === 'farm' || mode === 'jungle') && v.manaPct > 0.65) {
      const c = v.cluster(3, 7, 2.5);
      if (c && v.ready(0)) return v.castAt(0, c[0], c[1]);
      if (v.ready(1) && v.creepsNear(v.x, v.z, 3.5) >= 3 && v.manaPct > 0.8) { const c2 = v.cluster(2, 3.5, 2); if (c2) return v.castAt(1, c2[0], c2[1]); }
    }
    return null;
  },

  sela(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 7 && v.enemyHeroClose(2.5) === 0 && (hpPct(v, t) < 0.75 || v.heroesNear(v.f.x[t], v.f.z[t], 3) >= 2)) return v.castAt(3, v.f.x[t], v.f.z[t]);
      if (v.ready(1) && d <= 11) return v.castAt(1, v.f.x[t], v.f.z[t]);
      if (v.ready(0) && d <= 9.5) { const p = v.lead(t, 18, 0.25); return v.castAt(0, p[0], p[1]); }
      if (v.ready(2) && d > v.f.range[v.i] + 1 && d < v.f.range[v.i] + 4 && hpPct(v, t) < 0.45) return v.castAt(2, v.f.x[t], v.f.z[t]);
    }
    if (mode === 'retreat' && v.ready(2) && v.enemyHeroClose(6) > 0) return v.castAt(2, v.homeX, v.homeZ);
    if (mode === 'farm' && v.harass >= 0 && v.ready(0) && v.manaPct > 0.6 && v.dist(v.harass) <= 9.5) { const p = v.lead(v.harass, 18, 0.25); return v.castAt(0, p[0], p[1]); }
    return null;
  },

  oriel(v) {
    const { t, mode } = v;
    if (mode === 'fight' || mode === 'retreat') {
      // shield the most hurt allied hero in reach who has an enemy near
      if (v.ready(1)) { const a = v.hurtAlly(7, mode === 'retreat' ? 0.9 : 0.7); if (a >= 0) return v.castOn(1, a); }
    }
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && v.alliesNear(v.x, v.z, 4) >= 2 && v.enemyHeroClose(8) > 0) return v.castAt(3, v.x, v.z);
      if (v.ready(3) && v.hp < 0.5 && v.enemyHeroClose(6) > 0) return v.castAt(3, v.x, v.z);
      if (v.ready(2) && d <= 8) { const p = v.lead(t, 16, 0.6); return v.castAt(2, p[0], p[1]); }
      if (v.ready(0) && d <= 8.5) { const p = v.lead(t, 0, 0.5); return v.castAt(0, p[0], p[1]); }
    }
    if (mode === 'farm' && v.ready(0) && v.manaPct > 0.7) {
      const a = v.hurtAlly(8, 0.6);
      if (a >= 0 && a !== v.i) return v.castAt(0, v.f.x[a], v.f.z[a]);
      if (v.harass >= 0 && v.dist(v.harass) <= 8.5) { const p = v.lead(v.harass, 0, 0.5); return v.castAt(0, p[0], p[1]); }
    }
    return null;
  },

  mirrow(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 5 && v.f.mask[t] & v.HERO && hpPct(v, t) < 0.7) return v.castOn(3, t);
      if (v.ready(2) && d > 3 && d <= v.blinkRange() && hpPct(v, t) < 0.8) return v.castAt(2, v.f.x[t], v.f.z[t]);
      if (v.ready(0) && d <= 3) return v.castNone(0);
      if (v.ready(1) && d <= 2.4) return v.castOn(1, t);
    }
    if (mode === 'retreat' && v.enemyHeroClose(6) > 0) {
      if (v.ready(2)) { const p = v.toward(v.homeX, v.homeZ, v.blinkRange()); return v.castAt(2, p[0], p[1]); }
      if (v.ready(0)) return v.castNone(0);
    }
    if (mode === 'jungle' || mode === 'farm') {
      if (v.ready(1) && v.manaPct > 0.6 && v.near >= 0 && v.dist(v.near) <= 2.4) return v.castOn(1, v.near);
    }
    return null;
  },

  gorrum(v) {
    const { t, mode } = v;
    // Overgrowth: on while hurt with mana to spare, off when healed or dry
    const on = v.toggled('gorrum.overgrowth');
    if (v.ready(2) && !on && v.hp < 0.55 && v.manaPct > 0.3) return v.castNone(2);
    if (v.ready(2) && on && (v.hp > 0.9 || v.manaPct < 0.12 || (mode === 'fight' && v.hp > 0.6))) return v.castNone(2);
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 4 && (v.hp < 0.75 || v.heroesNear(v.x, v.z, 5) >= 2 || hpPct(v, t) < 0.6)) return v.castNone(3);
      if (v.ready(0) && d <= 7.5 && d > 2 && v.f.mask[t] & v.HERO) { const p = v.lead(t, 16, 0.3); return v.castAt(0, p[0], p[1]); }
      if (v.ready(1) && d <= 2.6) return v.castNone(1);
    }
    if (mode === 'retreat' && t >= 0 && v.ready(1) && v.dist(t) <= 2.6) return v.castNone(1);
    if ((mode === 'farm' || mode === 'jungle') && v.ready(1) && v.manaPct > 0.55 && v.creepsNear(v.x, v.z, 2.6) >= 3) return v.castNone(1);
    return null;
  },

  wren(v) {
    const { t, mode } = v;
    if (v.ready(2) && v.enemyHeroClose(5) > 0 && (v.hurtRecently || mode === 'retreat')) return v.castNone(2);
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 9.5 && v.enemyHeroClose(2.5) === 0 && (v.heroesNear(v.f.x[t], v.f.z[t], 5) >= 2 || hpPct(v, t) < 0.6)) return v.castAt(3, v.f.x[t], v.f.z[t]);
      if (v.ready(1) && d <= 9 && v.marked(t, 'wren.resonating')) { const p = v.lead(t, 0, 0.85); return v.castAt(1, p[0], p[1]); }
      if (v.ready(0) && d <= 10.5) { const p = v.lead(t, 18, 0.25); return v.castAt(0, p[0], p[1]); }
      if (v.ready(1) && d <= 9) { const p = v.lead(t, 0, 0.85); return v.castAt(1, p[0], p[1]); }
    }
    if (mode === 'farm' && v.ready(0) && v.manaPct > 0.65) {
      if (v.harass >= 0 && v.dist(v.harass) <= 10.5) { const p = v.lead(v.harass, 18, 0.25); return v.castAt(0, p[0], p[1]); }
      const c = v.cluster(3, 10, 1.5);
      if (c) return v.castAt(0, c[0], c[1]);
    }
    return null;
  },

  // ----- Wave 1 (R5, P5A) -----
  // Pell: dash in with Flue Dash, hop after a runner, drop Chimney Fall on a weak or grouped target,
  // Soot Cloud up close. Out: hop and dash home.
  pell(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t), hero = v.f.mask[t] & v.HERO;
      if (v.ready(3) && hero && d <= 8.5 && (hpPct(v, t) < 0.5 || v.heroesNear(v.f.x[t], v.f.z[t], 2) >= 2)) { const p = v.lead(t, 0, 0.85); return v.castAt(3, p[0], p[1]); }
      if (v.ready(0) && d <= 5.2 && d > 1) return v.castAt(0, v.f.x[t], v.f.z[t]);
      if (v.ready(2) && hero && d > 3 && d <= 5.5 && hpPct(v, t) < 0.7) return v.castAt(2, v.f.x[t], v.f.z[t]);
      if (v.ready(1) && d <= 2.4) return v.castNone(1);
    }
    if (mode === 'retreat' && v.enemyHeroClose(6) > 0) {
      if (v.ready(2)) { const p = v.toward(v.homeX, v.homeZ, 5); return v.castAt(2, p[0], p[1]); }
      if (v.ready(0)) { const p = v.toward(v.homeX, v.homeZ, 5); return v.castAt(0, p[0], p[1]); }
    }
    if ((mode === 'farm' || mode === 'jungle') && v.ready(1) && v.manaPct > 0.6 && v.creepsNear(v.x, v.z, 2.5) >= 3) return v.castNone(1);
    return null;
  },

  // Hesper: Kiln Ring where the target will be, a pool under it, Firebreak down the line, Foundry Floor
  // on a group. Out: Firebreak on the chaser.
  hesper(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 9.5 && (v.heroesNear(v.f.x[t], v.f.z[t], 4.5) >= 2 || hpPct(v, t) < 0.55)) { const p = v.lead(t, 0, 0.6); return v.castAt(3, p[0], p[1]); }
      if (v.ready(1) && d <= 8.5) { const p = v.lead(t, 0, 1.2); return v.castAt(1, p[0], p[1]); }
      if (v.ready(2) && d <= 7.5) { const p = v.lead(t, 0, 0.5); return v.castAt(2, p[0], p[1]); }
      if (v.ready(0) && d <= 8.5) { const p = v.lead(t, 0, 0.35); return v.castAt(0, p[0], p[1]); }
    }
    if (mode === 'retreat' && t >= 0 && v.dist(t) <= 6) {
      if (v.ready(2)) return v.castAt(2, v.f.x[t], v.f.z[t]);
      if (v.ready(0)) return v.castAt(0, (v.x + v.f.x[t]) / 2, (v.z + v.f.z[t]) / 2);
    }
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.6) { const c = v.cluster(3, 8, 2); if (c) return v.castAt(0, c[0], c[1]); }
    return null;
  },

  // Fenna: Cocoon on an ally about to fall, Mending Thread on the most hurt, Snare Silk on the target,
  // Shroud Weave when the team is in a fight and hurt.
  fenna(v) {
    const { t, mode } = v;
    if (mode === 'fight' || mode === 'retreat') {
      if (v.ready(2)) { const a = v.hurtAlly(7, 0.3); if (a >= 0) return v.castOn(2, a); }
      if (v.ready(3) && v.enemyHeroClose(8) > 0 && v.alliesNear(v.x, v.z, 6) >= 2 && v.hurtAlly(6, 0.6) >= 0) return v.castNone(3);
      if (v.ready(0)) { const a = v.hurtAlly(8, mode === 'retreat' ? 0.85 : 0.7); if (a >= 0) return v.castOn(0, a); }
    }
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(1) && d <= 8.5) { const p = v.lead(t, 16, 0.35); return v.castAt(1, p[0], p[1]); }
    }
    if (mode === 'retreat' && t >= 0 && v.ready(1) && v.dist(t) <= 7) { const p = v.lead(t, 16, 0.35); return v.castAt(1, p[0], p[1]); }
    if (mode === 'farm' && v.ready(0) && v.manaPct > 0.5) { const a = v.hurtAlly(8, 0.6); if (a >= 0) return v.castOn(0, a); }
    if (mode === 'farm' && v.harass >= 0 && v.ready(1) && v.manaPct > 0.7 && v.dist(v.harass) <= 8.5) { const p = v.lead(v.harass, 16, 0.35); return v.castAt(1, p[0], p[1]); }
    return null;
  },

  // Ossery: Dig In at range, Seed Lob and Burr Field on the target, Thornfall on a group from far away.
  ossery(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 15 && (v.heroesNear(v.f.x[t], v.f.z[t], 4) >= 2 || hpPct(v, t) < 0.6)) { const p = v.lead(t, 0, 1.1); return v.castAt(3, p[0], p[1]); }
      if (v.ready(2) && d >= 4 && d <= 10 && v.enemyHeroClose(3.5) === 0) return v.castNone(2);
      if (v.ready(0) && d <= 11) { const p = v.lead(t, 0, 0.35 + d / 14); return v.castAt(0, p[0], p[1]); }
      if (v.ready(1) && d <= 9) { const p = v.lead(t, 0, 0.4); return v.castAt(1, p[0], p[1]); }
    }
    if (mode === 'retreat' && t >= 0 && v.ready(1) && v.dist(t) <= 7) return v.castAt(1, (v.x + v.f.x[t]) / 2, (v.z + v.f.z[t]) / 2);
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.55) { const c = v.cluster(3, 11, 1.8); if (c) return v.castAt(0, c[0], c[1]); }
    if (mode === 'farm' && v.harass >= 0 && v.ready(0) && v.manaPct > 0.7 && v.dist(v.harass) <= 11) { const p = v.lead(v.harass, 0, 0.9); return v.castAt(0, p[0], p[1]); }
    return null;
  },

  // ----- Wave 2 (R6, P6A) -----
  // Corran: Bell Rush in, Toll Strike the target, Great Peal on a group or a weak hero; Anvil Ward when hit.
  corran(v) {
    const { t, mode } = v;
    if (v.ready(1) && v.enemyHeroClose(4) > 0 && (v.hurtRecently || v.hp < 0.7)) return v.castNone(1);
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t), hero = v.f.mask[t] & v.HERO;
      if (v.ready(3) && d <= 3.6 && (v.heroesNear(v.x, v.z, 4) >= 2 || (hero && hpPct(v, t) < 0.55))) return v.castNone(3);
      if (v.ready(2) && hero && d > 2.5 && d <= 5.5) return v.castAt(2, v.f.x[t], v.f.z[t]);
      if (v.ready(0) && d <= 3.4) return v.castAt(0, v.f.x[t], v.f.z[t]);
    }
    if (mode === 'retreat' && v.enemyHeroClose(5) > 0 && v.ready(2)) { const p = v.toward(v.homeX, v.homeZ, 5); return v.castAt(2, p[0], p[1]); }
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.6 && v.creepsNear(v.x, v.z, 3.4) >= 3) { const c = v.cluster(2, 3.4, 2); if (c) return v.castAt(0, c[0], c[1]); }
    return null;
  },

  // Ysolde: Ember Mark the target, Cinder Script at it, Hush Seal where it will stand, Burning Page on a group.
  ysolde(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t), hero = v.f.mask[t] & v.HERO;
      if (v.ready(2) && hero && d <= 8) return v.castOn(2, t);
      if (v.ready(3) && d <= 9.5 && (v.heroesNear(v.f.x[t], v.f.z[t], 3.5) >= 2 || (hero && hpPct(v, t) < 0.55))) { const p = v.lead(t, 0, 1.2); return v.castAt(3, p[0], p[1]); }
      if (v.ready(1) && d <= 8.5) { const p = v.lead(t, 0, 0.9); return v.castAt(1, p[0], p[1]); }
      if (v.ready(0) && d <= 9.5) { const p = v.lead(t, 17, 0.33); return v.castAt(0, p[0], p[1]); }
    }
    if (mode === 'retreat' && t >= 0 && v.ready(1) && v.dist(t) <= 7) return v.castAt(1, v.f.x[t], v.f.z[t]);
    if (mode === 'farm' && v.harass >= 0 && v.ready(0) && v.manaPct > 0.65 && v.dist(v.harass) <= 9.5) { const p = v.lead(v.harass, 17, 0.33); return v.castAt(0, p[0], p[1]); }
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.75) { const c = v.cluster(3, 9, 1); if (c) return v.castAt(0, c[0], c[1]); }
    return null;
  },

  // Dace: Long Kettle from far on a slow or grouped target, Boiler Shell and Steam Vent on the target,
  // Pressure Jump away from a chaser.
  dace(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 17 && (v.heroesNear(v.f.x[t], v.f.z[t], 2.5) >= 2 || hpPct(v, t) < 0.5)) { const p = v.lead(t, 0, 1.55); return v.castAt(3, p[0], p[1]); }
      if (v.ready(2) && v.enemyHeroClose(2.5) > 0 && v.hp < 0.6) { const p = v.toward(v.homeX, v.homeZ, 5); return v.castAt(2, p[0], p[1]); }
      if (v.ready(0) && d <= 10) { const p = v.lead(t, 0, 0.35 + d / 15); return v.castAt(0, p[0], p[1]); }
      if (v.ready(1) && d <= 8) { const p = v.lead(t, 0, 0.45); return v.castAt(1, p[0], p[1]); }
    }
    if (mode === 'retreat' && v.enemyHeroClose(6) > 0) {
      if (v.ready(2)) { const p = v.toward(v.homeX, v.homeZ, 5); return v.castAt(2, p[0], p[1]); }
      if (t >= 0 && v.ready(1) && v.dist(t) <= 7) return v.castAt(1, (v.x + v.f.x[t]) / 2, (v.z + v.f.z[t]) / 2);
    }
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.55) { const c = v.cluster(3, 10, 1.8); if (c) return v.castAt(0, c[0], c[1]); }
    return null;
  },

  // Hollin: Root Line on the target, Grove Hold on a group, Shell Spin up close, Bark Skin on the most hurt ally.
  hollin(v) {
    const { t, mode } = v;
    if ((mode === 'fight' || mode === 'retreat') && v.ready(1)) { const a = v.hurtAlly(6, mode === 'retreat' ? 0.85 : 0.65); if (a >= 0) return v.castOn(1, a); }
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t), hero = v.f.mask[t] & v.HERO;
      if (v.ready(3) && d <= 7.5 && (v.heroesNear(v.f.x[t], v.f.z[t], 3.5) >= 2 || (hero && v.allies >= 2))) { const p = v.lead(t, 0, 1.1); return v.castAt(3, p[0], p[1]); }
      if (v.ready(0) && hero && d <= 7) { const p = v.lead(t, 0, 0.35); return v.castAt(0, p[0], p[1]); }
      if (v.ready(2) && d <= 2.4) return v.castNone(2);
    }
    if (mode === 'retreat' && t >= 0 && v.dist(t) <= 6.5 && v.ready(0)) return v.castAt(0, v.f.x[t], v.f.z[t]);
    if ((mode === 'farm' || mode === 'jungle') && v.ready(2) && v.manaPct > 0.6 && v.creepsNear(v.x, v.z, 2.4) >= 3) return v.castNone(2);
    return null;
  },

  // Quill: Hunter's Focus in a fight, Thorn Volley at the target, Heartwood Arrow at a weak or far hero,
  // Vault away from a melee hero.
  quill(v) {
    const { t, mode } = v;
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t), hero = v.f.mask[t] & v.HERO;
      if (v.ready(3) && hero && d <= 18 && (hpPct(v, t) < 0.5 || d > 8)) { const p = v.lead(t, 24, 0.33); return v.castAt(3, p[0], p[1]); }
      if (v.ready(2) && v.enemyHeroClose(2.2) > 0 && v.hp < 0.7) { const p = v.toward(v.homeX, v.homeZ, 4); return v.castAt(2, p[0], p[1]); }
      if (v.ready(1) && d <= v.f.range[v.i] + 0.5) return v.castNone(1);
      if (v.ready(0) && d <= 6.8) return v.castAt(0, v.f.x[t], v.f.z[t]);
    }
    if (mode === 'retreat' && v.enemyHeroClose(6) > 0 && v.ready(2)) { const p = v.toward(v.homeX, v.homeZ, 4); return v.castAt(2, p[0], p[1]); }
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.6) { const c = v.cluster(3, 6.5, 2); if (c) return v.castAt(0, c[0], c[1]); }
    return null;
  },

  // Lisle: Undertow pulls the target in, Mist Bank under it, Drowned Hollow on a group, Drift frees a held ally.
  lisle(v) {
    const { t, mode } = v;
    if ((mode === 'fight' || mode === 'retreat') && v.ready(2)) { const a = v.hurtAlly(7, 0.5); if (a >= 0) return v.castOn(2, a); }
    if (mode === 'fight' && t >= 0) {
      const d = v.dist(t);
      if (v.ready(3) && d <= 9.5 && (v.heroesNear(v.f.x[t], v.f.z[t], 4) >= 2 || hpPct(v, t) < 0.55)) { const p = v.lead(t, 0, 0.5); return v.castAt(3, p[0], p[1]); }
      if (v.ready(1) && d <= 8.5) { const p = v.lead(t, 0, 0.95); return v.castAt(1, p[0], p[1]); }
      if (v.ready(0) && d <= 8.5) { const p = v.lead(t, 0, 0.4); return v.castAt(0, p[0], p[1]); }
    }
    if (mode === 'retreat' && t >= 0 && v.ready(0) && v.dist(t) <= 7) return v.castAt(0, (v.x + v.f.x[t]) / 2, (v.z + v.f.z[t]) / 2);
    if ((mode === 'farm' || mode === 'jungle') && v.ready(0) && v.manaPct > 0.65) { const c = v.cluster(3, 8, 2.5); if (c) return v.castAt(0, c[0], c[1]); }
    return null;
  },
};
