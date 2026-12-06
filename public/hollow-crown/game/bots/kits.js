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
};
