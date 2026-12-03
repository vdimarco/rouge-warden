// ui/icons.js: HUD icons, painted by code into the font atlas. Lane O.
//
// Nothing here is a stored file: icons and the portrait are character maps in this file, the
// saber is drawn by arithmetic. paintIcons() fills the icon part of the atlas once and
// returns the rectangle table: 4 numbers per icon id (x, y, w, h in atlas texels).

export const ICON = Object.freeze({
  PORTRAIT0: 0, PORTRAIT1: 1, PORTRAIT2: 2, PORTRAIT3: 3,
  MEDKIT: 4, GRENADE: 5, CANISTER: 6, BOLT: 7, GEAR: 8, BIT: 9, SWAP: 10, SABER: 11, BLASTER: 12, SKULL: 13,
  // Lane LOOT: weapons and skills (12 x 12), the ultimate, then the augments (9 x 9).
  CLEAVER: 14, KATANA: 15, BATON: 16, SCATTER: 17, RAIL: 18,
  EMP: 19, DRONE: 20, BLINK: 21, MINE: 22, WAVE: 23, ULT: 24,
  A_JUMP: 25, A_DASH: 26, A_LEECH: 27, A_CRIT: 28, A_CHAIN: 29, A_BOOM: 30, A_THORNS: 31, A_MAGNET: 32,
  A_ENERGY: 33, A_SPEED: 34, A_SECOND: 35, A_SHIELD: 36, A_COOL: 37, A_BERSERK: 38, A_EXEC: 39, A_HASTE: 40, A_CHARGE: 41,
  // Lane UIBEAUTY: touch-button glyphs, the HUD heart, compare-card stat marks, a check.
  JUMP: 42, ROLL: 43, PARRY: 44, USE: 45, MAP: 46, PAUSE: 47, HEART: 48, I_DMG: 49, I_SPD: 50, I_RNG: 51, I_CD: 52, CHECK: 53,
  // Lane ARSENAL: seven ranged weapons and three skills (12 x 12).
  BOW: 54, FROSTBOW: 55, DISC: 56, XBOW: 57, HOSE: 58, LAUNCHER: 59, LASH: 60, TURRET: 61, AEGIS: 62, FAN: 63,
  // Lane STORY: speaker glyphs (9 x 9, painted grey-white so the speaker's colour tints them), the codex book.
  KETTLE: 64, COIN: 65, HEXDOT: 66, EMBER: 67, HOURGLASS: 68, EMBER_HOLLOW: 69, RING: 70, CHALK: 71, CODEX: 72,
});
export const ICON_COUNT = 73;
export const PORTRAIT_SIZE = 26;
export const PORTRAIT_FRAMES = 4;

/** Colours of the character maps. The reference key palette (docs/REFERENCE_ANALYSIS.md). */
const C = {
  k: 0x10151f, K: 0x05070d, s: 0x8a97a8, S: 0xcfd8e3, w: 0xcfd8e3, W: 0xf4f7fa,
  r: 0xff3340, R: 0x9a1c2a, o: 0xff7a1a, O: 0xb8480c, y: 0xffd75a, Y: 0xfff3d0,
  g: 0x2e7d4f, G: 0x3dff8a, c: 0x1f8fa0, C: 0x35d6e8, m: 0xff3fd0, p: 0x7a3cff, b: 0x2a8cff,
  B: 0x9fd0ff, P: 0xc890ff,
};

const MAPS = {
  [ICON.MEDKIT]: [
    '............',
    '....ssss....',
    '...s....s...',
    '.kkkkkkkkkk.',
    '.kWWWrrWWWk.',
    '.kWWWrrWWWk.',
    '.kWrrrrrrWk.',
    '.kWrrrrrrWk.',
    '.kwwwrrwwwk.',
    '.kwwwrrwwwk.',
    '.kkkkkkkkkk.',
    '............'],
  [ICON.GRENADE]: [
    '............',
    '.....SS.sss.',
    '....kSSk..s.',
    '....kkkk..s.',
    '...kkkkkk.s.',
    '..kgGGgggk..',
    '..kgGgggGk..',
    '..kkkkkkkk..',
    '..kgGgggGk..',
    '..kgggggGk..',
    '...kkkkkk...',
    '............'],
  [ICON.CANISTER]: [
    '............',
    '....SSSS....',
    '....kssk....',
    '...kkkkkk...',
    '...kCCcck...',
    '...kCcccK...',
    '...kooooK...',
    '...kyyooK...',
    '...kCcccK...',
    '...kccccK...',
    '...kkkkkK...',
    '............'],
  [ICON.BOLT]: [
    '....yy.',
    '...yy..',
    '..yy...',
    '.yyyyy.',
    '...yy..',
    '..yy...',
    '.yy....',
    '.y.....',
    '.......'],
  [ICON.GEAR]: [
    '....C....',
    '.C.CCC.C.',
    '..CCCCC..',
    '.CC...CC.',
    'CCC...CCC',
    '.CC...CC.',
    '..CCCCC..',
    '.C.CCC.C.',
    '....C....'],
  [ICON.BIT]: [
    '.ooooo.',
    'oyyyyyo',
    'oyYooyo',
    'oyoyoyo',
    'oyooyyo',
    'oyyyyyo',
    '.ooooo.'],
  [ICON.SWAP]: [
    '..S....',
    '.SSSSSS',
    '..S....',
    '....S..',
    'SSSSSS.',
    '....S..',
    '.......'],
  [ICON.BLASTER]: [
    '................',
    '................',
    '................',
    '..........k...r.',
    '.kkkkkkkkkkkkkk.',
    '.ksSSSSSSSSsCsk.',
    '.kssssssssssssk.',
    '.kkksskkkkkkkkk.',
    '..kssk.kck......',
    '..kssk.kk.......',
    '.kssk...........',
    '.kssk...........',
    '.kssk...........',
    '.kkkk...........',
    '................',
    '................'],
  [ICON.SKULL]: [
    '..kkkkkkk..',
    '.kWWWWWWwk.',
    'kWWWWWWWwwk',
    'kWWWWWWWwwk',
    'kWkkWWkkwwk',
    'kWkkWWkkwwk',
    'kWWWWkWwwwk',
    '.kWWkWkwwk.',
    '..kWWWwwk..',
    '..kWkWkwk..',
    '..kkkkkkk..'],

  // ---- lane LOOT: melee
  [ICON.CLEAVER]: [
    '............',
    '..kkkkkkk...',
    '.kSSSSSSSk..',
    '.kSWWWWWSOk.',
    '.kSSSSSSSOk.',
    '..kkkkkkOOk.',
    '......kOOk..',
    '......ksk...',
    '.....ksk....',
    '....ksk.....',
    '...kok......',
    '...kk.......'],
  [ICON.KATANA]: [
    '...........W',
    '..........WC',
    '.........WC.',
    '........WC..',
    '.......WC...',
    '......WC....',
    '.....WC.....',
    '....WC......',
    '..ySC.......',
    '..yyy.......',
    '.ss.y.......',
    'ss..........'],
  [ICON.BATON]: [
    '.....G......',
    '..G.kGk..G..',
    '...kGWGk.G..',
    '....kGk.....',
    '....kSk.....',
    '....kSk..G..',
    '.G..kSk.....',
    '....ksk.....',
    '....ksk.....',
    '...kkkkk....',
    '....kok.....',
    '....kkk.....'],
  // ---- ranged
  [ICON.SCATTER]: [
    '.........m..',
    '..........m.',
    'kkkkkkkk.m..',
    'ksSSSSSkk..m',
    'kssssssskm..',
    'kkksskkk..m.',
    '..kssk......',
    '.kssk.......',
    '.kssk.......',
    '.kkkk.......',
    '............',
    '............'],
  [ICON.RAIL]: [
    '............',
    '............',
    '.kkkkkkkkkkk',
    '.ksbBbBbSSSW',
    '.kssssssssk.',
    '.kkksskkkk..',
    '..kssk......',
    '.kssk.......',
    '.kssk.......',
    '.kkkk.......',
    '............',
    '............'],
  // ---- skills
  [ICON.EMP]: [
    '....bbbb....',
    '..bb....bb..',
    '.b....yy..b.',
    '.b...yy...b.',
    'b...yy.....b',
    'b..yyyyy...b',
    'b....yy....b',
    'b...yy.....b',
    '.b..y.....b.',
    '.b........b.',
    '..bb....bb..',
    '....bbbb....'],
  [ICON.DRONE]: [
    '............',
    '.ss......ss.',
    '..s......s..',
    '..sskkkkss..',
    '...kSSSSk...',
    '..kSSSSSSk..',
    '..kSkGGkSk..',
    '..kSkGGkSk..',
    '...kSSSSk...',
    '....kkkk....',
    '.....GG.....',
    '......G.....'],
  [ICON.BLINK]: [
    '............',
    '.p......mm..',
    '.p.....mWWm.',
    '.p..p..mWWm.',
    '.p..p...mm..',
    '.p..p.mmmmm.',
    '.p..p..mmm.m',
    '.p..p..mmm..',
    '.p..p.mm.mm.',
    '.p..pmm...mm',
    '.p..p.m....m',
    '............'],
  [ICON.MINE]: [
    '............',
    '............',
    '.....CC.....',
    '....CWWC....',
    '.....CC.....',
    '...kkkkkk...',
    '..kssssssk..',
    '.kSSSSSSSSk.',
    '.kssssssssk.',
    '..kkkkkkkk..',
    '............',
    '............'],
  [ICON.WAVE]: [
    '..o.....o...',
    '..oo...oo...',
    '.oyo..oyo.o.',
    '.oyoo.oyoooo',
    'oyYyo.oyYyo.',
    'oyYyoooyYyo.',
    'oyYYyoyYYyo.',
    'oyYYyyyYYyoo',
    'ooyYYYYYyyo.',
    'Ooooooooooo.',
    'OOOOOOOOOOO.',
    '............'],
  [ICON.ULT]: [
    '.....mm.....',
    '....mWWm....',
    '...mWppWm...',
    '..mWpyypWm..',
    '.mWpyyyypWm.',
    'mWpyyWWyypWm',
    'mWpyyWWyypWm',
    '.mWpyyyypWm.',
    '..mWpyypWm..',
    '...mWppWm...',
    '....mWWm....',
    '.....mm.....'],
  // ---- augments, 9 x 9
  [ICON.A_JUMP]: [
    '....C....',
    '...CWC...',
    '..CC.CC..',
    '.CC...CC.',
    '....C....',
    '...CWC...',
    '..CC.CC..',
    '.CC...CC.',
    '.........'],
  [ICON.A_DASH]: [
    '.........',
    '.....C...',
    'CC...CC..',
    '...CCCCC.',
    'CCCCCCCWC',
    '...CCCCC.',
    'CC...CC..',
    '.....C...',
    '.........'],
  [ICON.A_LEECH]: [
    '....r....',
    '....r....',
    '...rrr...',
    '..rrrrr..',
    '.rrWrrrr.',
    '.rWrrrrr.',
    '.rrrrrrR.',
    '..rrrRR..',
    '...RRR...'],
  [ICON.A_CRIT]: [
    '....y....',
    '..yyyyy..',
    '.y..y..y.',
    '.y..y..y.',
    'yyyyWyyyy',
    '.y..y..y.',
    '.y..y..y.',
    '..yyyyy..',
    '....y....'],
  [ICON.A_CHAIN]: [
    '...CCC...',
    '..CC.....',
    '.CC......',
    'CCCCCC...',
    '....CC...',
    '...CC.C..',
    '..CC...C.',
    '.CC.....C',
    'CC.......'],
  [ICON.A_BOOM]: [
    '....o....',
    '.o..o..o.',
    '..oyyyo..',
    '..yYYYy..',
    'oyYYWYYyo',
    '..yYYYy..',
    '..oyyyo..',
    '.o..o..o.',
    '....o....'],
  [ICON.A_THORNS]: [
    's...s...s',
    '.s.sss.s.',
    '..sSSSs..',
    '.sSrrrSs.',
    'ssSrRrSss',
    '.sSrrrSs.',
    '..sSSSs..',
    '.s.sss.s.',
    's...s...s'],
  [ICON.A_MAGNET]: [
    '.SS...SS.',
    '.rr...rr.',
    '.rr...rr.',
    '.rr...rr.',
    '.rr...rr.',
    '.rrr.rrr.',
    '..rrrrr..',
    '...rrr...',
    '.........'],
  [ICON.A_ENERGY]: [
    '.....GG..',
    '....GG...',
    '...GG....',
    '..GGGGG..',
    '....GG...',
    '...GG....',
    '..GG.....',
    '.GG......',
    '.G.......'],
  [ICON.A_SPEED]: [
    '.........',
    'o...o....',
    '.o...o...',
    '..o...o..',
    '...o...o.',
    '..o...o..',
    '.o...o...',
    'o...o....',
    '.........'],
  [ICON.A_SECOND]: [
    '.........',
    '.rr...rr.',
    'rrrr.rrrr',
    'rrrrWrrrr',
    'rrrWWWrrr',
    '.rrrWrrr.',
    '..rrrrr..',
    '...rrr...',
    '....r....'],
  [ICON.A_SHIELD]: [
    'bbbbbbbbb',
    'bBBBBBBBb',
    'bBbbbbbBb',
    'bBbbbbbBb',
    '.bBbbbBb.',
    '.bBbbbBb.',
    '..bBbBb..',
    '...bBb...',
    '....b....'],
  [ICON.A_COOL]: [
    '....C....',
    '.C..C..C.',
    '..C.C.C..',
    '...CCC...',
    'CCCCWCCCC',
    '...CCC...',
    '..C.C.C..',
    '.C..C..C.',
    '....C....'],
  [ICON.A_BERSERK]: [
    '.rrrrrrr.',
    'rrrrrrrrr',
    'rWWrrrWWr',
    'rrWWrWWrr',
    'rrrrrrrrr',
    'rrRrRrRrr',
    '.rRrRrRr.',
    '..rrrrr..',
    '.........'],
  [ICON.A_EXEC]: [
    '..WWWWW..',
    '.WWWWWWW.',
    '.WkkWkkW.',
    '.WkkWkkW.',
    '.WWWkWWW.',
    '..WkWkW..',
    '..WWWWW..',
    '.r.....r.',
    '..r...r..'],
  [ICON.A_HASTE]: [
    '.yyyyyyy.',
    '.y.....y.',
    '..yYYYy..',
    '...yYy...',
    '....y....',
    '...y.y...',
    '..y.Y.y..',
    '.yYYYYYy.',
    '.yyyyyyy.'],
  [ICON.A_CHARGE]: [
    '...mmm...',
    '.mmmmmmm.',
    '.m.....m.',
    '.m..y..m.',
    '.m.yy..m.',
    '.mpyyyym.',
    '.mppyypm.',
    '.mppypPm.',
    '.mmmmmmm.'],
  // ---- lane UIBEAUTY: touch-button glyphs (12 x 12 and 10 x 10) and small HUD marks (7 wide)
  [ICON.JUMP]: [
    '............',
    '.....WW.....',
    '....WWWW....',
    '...WW..WW...',
    '..WW....WW..',
    '.WW......WW.',
    '.....CC.....',
    '....CCCC....',
    '...CC..CC...',
    '..CC....CC..',
    '.CC......CC.',
    '............'],
  [ICON.ROLL]: [
    '............',
    '....WWWW....',
    '...W....W...',
    '..W......W..',
    '..W.....WWW.',
    '..W......W..',
    '...W........',
    '....WW......',
    '............',
    'CCCCC.......',
    '..CCCCCCC...',
    '............'],
  [ICON.PARRY]: [
    '............',
    '..WWWWWWWW..',
    '..WCCCCCCW..',
    '..WCCWWCCW..',
    '..WCWWWWCW..',
    '..WCCWWCCW..',
    '..WCCWWCCW..',
    '...WCCCCW...',
    '...WCCCCW...',
    '....WCCW....',
    '.....WW.....',
    '............'],
  [ICON.USE]: [
    '.....WW.....',
    '.....WW.....',
    '.....WW.....',
    '..WWWWWWWW..',
    '...WWWWWW...',
    '....WWWW....',
    '.....WW.....',
    '.y........y.',
    '.y........y.',
    '.yyyyyyyyyy.',
    '.YYYYYYYYYY.',
    '............'],
  [ICON.MAP]: [
    '............',
    '.WWW....WWW.',
    '.W.WCCCCW.W.',
    '.WWW....WWW.',
    '..C......C..',
    '..C......C..',
    '..C......C..',
    '.WWW....WWW.',
    '.W.WCCCCWyW.',
    '.WWW....WWW.',
    '............',
    '............'],
  [ICON.PAUSE]: [
    '..........',
    '..........',
    '..WW..WW..',
    '..WW..WW..',
    '..WW..WW..',
    '..WW..WW..',
    '..WW..WW..',
    '..WW..WW..',
    '..........',
    '..........'],
  [ICON.HEART]: [
    '.rr.rr.',
    'rWrrrrr',
    'rrrrrrr',
    '.rrrrr.',
    '..rrr..',
    '...r...'],
  [ICON.I_DMG]: [
    '......W',
    '.....W.',
    '....W..',
    '.W.W...',
    '..W....',
    '.W.W...',
    'W......'],
  [ICON.I_SPD]: [
    '.......',
    'W..W...',
    '.W..W..',
    '..W..W.',
    '.W..W..',
    'W..W...',
    '.......'],
  [ICON.I_RNG]: [
    '.......',
    '....W..',
    '.....W.',
    'WWWWWWW',
    '.....W.',
    '....W..',
    '.......'],
  [ICON.I_CD]: [
    '.WWWWW.',
    'W..W..W',
    'W..W..W',
    'W..WW.W',
    'W.....W',
    'W.....W',
    '.WWWWW.'],
  [ICON.CHECK]: [
    '......W',
    '.....W.',
    'W...W..',
    '.W.W...',
    '..W....'],
  // ---- lane ARSENAL: ranged
  [ICON.BOW]: [
    '...SS.......',
    '..S..G......',
    '.S...G......',
    '.S....G.....',
    'S.....G.....',
    'SwwwwwwwwGGW',
    'S.....G.....',
    '.S....G.....',
    '.S...G......',
    '..S..G......',
    '...SS.......',
    '............'],
  [ICON.FROSTBOW]: [
    '...BB.......',
    '..B..C......',
    '.B...C...W..',
    '.B....C.WCW.',
    'B.....C..W..',
    'BwwwwwwwwCCW',
    'B.....C..W..',
    '.B....C.WCW.',
    '.B...C...W..',
    '..B..C......',
    '...BB.......',
    '............'],
  [ICON.DISC]: [
    '....m..m....',
    '...mmmmmm...',
    '..mSSSSSSm..',
    '.mSSkkkkSSm.',
    'mmSkmmmmkSmm',
    '..SkmWWmkS..',
    '..SkmWWmkS..',
    'mmSkmmmmkSmm',
    '.mSSkkkkSSm.',
    '..mSSSSSSm..',
    '...mmmmmm...',
    '....m..m....'],
  [ICON.XBOW]: [
    '.......s....',
    '......s.....',
    '.....s......',
    '.....s......',
    'kkkkkskkk...',
    'kSSSSSSSoyyY',
    'kkkkkskkk...',
    '..ks.s......',
    '.kss.s......',
    '.kkk..s.....',
    '.......s....',
    '............'],
  [ICON.HOSE]: [
    '............',
    '.........oy.',
    '........oyYo',
    '.kkkkkkkyYyo',
    'kSSSSSSSoyyo',
    'kssssssk.oo.',
    'kkskkkkk....',
    '.kRRk.......',
    '.kRrk.......',
    '.kRrk.......',
    '.kkkk.......',
    '............'],
  [ICON.LAUNCHER]: [
    '............',
    '.........bb.',
    '..kkkkkk.bBb',
    '.kSSSSSSk.b.',
    'kSsssssSSk..',
    'kSsbBbsSSk..',
    'kSsssssSSk..',
    '.kSSkkkkk...',
    '..kssk......',
    '..kssk......',
    '..kkkk......',
    '............'],
  [ICON.LASH]: [
    '..........P.',
    '.......PP..P',
    '.....pP..P..',
    '....p.......',
    '...p..P.....',
    '..p.........',
    '.ksk........',
    '.kSk........',
    '.kSk........',
    '.kok........',
    '.kkk........',
    '............'],
  // ---- skills
  [ICON.TURRET]: [
    '............',
    '....kkkk....',
    '...kSSSSkkkk',
    '...kSCCSSSSW',
    '...kSSSSkkkk',
    '....kkkk....',
    '.....ss.....',
    '....kssk....',
    '...kssssk...',
    '..kSSSSSSk..',
    '..kkkkkkkk..',
    '............'],
  [ICON.AEGIS]: [
    '..bbbbbbbb..',
    '.bBBBBBBBBb.',
    '.bBWWWBBBBb.',
    '.bBWBBBBBBb.',
    '.bBBBBBBBBb.',
    '.bBBBBBBBBb.',
    '..bBBBBBBb..',
    '..bBBBBBBb..',
    '...bBBBBb...',
    '....bBBb....',
    '.....bb.....',
    '............'],
  [ICON.FAN]: [
    '.........WW.',
    '.......mWm..',
    '.....mm.....',
    '...........W',
    'kk...mmmmmWW',
    'kok........W',
    'kk...mm.....',
    '.......mWm..',
    '.........WW.',
    '............',
    '............',
    '............'],
  // Lane STORY: who is speaking. Grey-white, tinted by the speaker's colour when drawn.
  [ICON.KETTLE]: [
    '...SSS...',
    '..S...S..',
    '..WWWWW..',
    'S.WWWWWW.',
    '.SWWWWWW.',
    '..WWWWWW.',
    '..WWWWWW.',
    '...SSSS..',
    '.........'],
  [ICON.COIN]: [
    '...WWW...',
    '.WWSSSWW.',
    '.WS...SW.',
    'WS..W..SW',
    'WS.W.W.SW',
    'WS..W..SW',
    '.WS...SW.',
    '.WWSSSWW.',
    '...WWW...'],
  [ICON.HEXDOT]: [
    '...WWW...',
    '..W...W..',
    '.W.....W.',
    'W...S...W',
    'W..SWS..W',
    'W...S...W',
    '.W.....W.',
    '..W...W..',
    '...WWW...'],
  [ICON.EMBER]: [
    '....S....',
    '...SS....',
    '...SWS...',
    '..SWWS...',
    '..SWWWS..',
    '.SWWWWS..',
    '.SWWWWWS.',
    '.SWWWWWS.',
    '..SSSSS..'],
  [ICON.HOURGLASS]: [
    'WWWWWWWWW',
    '.S.....S.',
    '..S...S..',
    '...SWS...',
    '....W....',
    '...S.S...',
    '..S.W.S..',
    '.S.WWW.S.',
    'WWWWWWWWW'],
  [ICON.EMBER_HOLLOW]: [
    '....W....',
    '...WW....',
    '...W.W...',
    '..W..W...',
    '..W...W..',
    '.W....W..',
    '.W.....W.',
    '.W.....W.',
    '..WWWWW..'],
  [ICON.RING]: [
    '..WWWWW..',
    '.W.....W.',
    'W..SSS..W',
    'W.S...S.W',
    'W.S...S.W',
    'W.S...S.W',
    'W..SSS..W',
    '.W.....W.',
    '..WWWWW..'],
  [ICON.CHALK]: [
    '....W....',
    '...WWW...',
    '..W.W.W..',
    '.W..W..W.',
    '....W....',
    '....W....',
    '....W....',
    '....S....',
    '..S.S.S..'],
  [ICON.CODEX]: [
    '.WWW.WWW.',
    'W...W...W',
    'W.S.W.S.W',
    'W...W...W',
    'W.S.W.S.W',
    'W...W...W',
    'W.S.W.S.W',
    'WWWWWWWWW',
    '....S....'],
};

/** Colours of the portrait map: flame 1 (edge) .. 5 (core), skull face, red armour, cyan eyes. */
const P = {
  '1': 0xb02a0c, '2': 0xf0560e, '3': 0xff8a1a, '4': 0xffc232, '5': 0xfff0a0,
  k: 0x08060a, D: 0x221e2a, d: 0x3a3442, g: 0x6a6470, G: 0xb4aab0,
  R: 0xc42a30, r: 0x8c1a28, m: 0x560f20, H: 0xff5a42, C: 0x35e6f8, c: 0xd8feff, t: 0x1a8aa8,
};
/** The flaming skull, facing right: red-armoured helmet over a dark skull, flame swept up and back. */
const SKULL_ART = [
  '..........1...............',
  '...1......11......1.......',
  '......1...121....11.......',
  '.....11...1231..121.......',
  '..1..121..12321.1231......',
  '.....12321.234212342......',
  '...1..1343234543234441....',
  '..12..1344345554344431....',
  '...12234545555555455421...',
  '..123345555kkkkkkkk5432...',
  '.1.12455kkkRHHHHRRRkk41...',
  '..12345kRRHHHRRRRRRRRk1...',
  '...1245kRRRRRRRRRrrrrrk...',
  '..12345kmrrkkkkkkkkkkkk...',
  '.1.1244kmHRkcCCkDDkcCCk...',
  '....123kmRrkttCkDDkttCk...',
  '.....12kmrrDkkkDddDkkkk...',
  '......1kmrDDDDDDkkDDddk...',
  '.......kkmDDddDDDDDDDk....',
  '........kkDkGkGkGkGkk.....',
  '.....kk..kkdgkgkgkgk......',
  '...kkRRkk.kkkkkkkkk.......',
  '..kRHHRRRkkmmmmkkkkk......',
  '.kRHRRRRRRRrkkkrRHHRkk....',
  'kRRRRrrrRRRRrrrRRRRRRRk...',
  'mrrrrrmmrrrrrrrrrrrrrmk...',
];
/** Loose sparks per flame frame, as x, y pairs. */
const SPARKS = [[2, 3, 21, 2, 1, 12], [4, 1, 19, 0, 0, 9], [1, 5, 23, 5, 3, 0], [6, 0, 16, 1, 0, 15]];

/**
 * The flaming skull portrait, 26 x 26, one of PORTRAIT_FRAMES flame frames. The skull is still;
 * the flame tongues sway a texel and shimmer between neighbouring heat colours.
 * @param {(x:number, y:number, rgb:number) => void} put
 */
export function paintPortrait(put, ox, oy, frame) {
  const N = PORTRAIT_SIZE;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) put(ox + x, oy + y, y < 17 ? 0x0c111c : 0x0a0d16);
  for (let y = 0; y < N; y++) {
    const sway = y < 8 ? Math.round(Math.sin(frame * Math.PI / 2 + y * 0.8)) : 0;
    for (let x = 0; x < N; x++) {
      let ch = SKULL_ART[y][x];
      if (ch === '.') continue;
      if (ch >= '2' && ch <= '4' && ((x * 7 + y * 13 + frame * 5) % 11) === 0) ch = String(+ch + 1);
      const tx = x + sway;
      if (tx >= 0 && tx < N) put(ox + tx, oy + y, P[ch]);
    }
  }
  const sp = SPARKS[frame % SPARKS.length];
  for (let i = 0; i < sp.length; i += 2) put(ox + sp[i], oy + sp[i + 1], i === 0 ? 0xff8a1a : 0xb02a0c);
}

function line(put, x0, y0, x1, y1, rgb) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) put(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), rgb);
}

function paintSaber(put, ox, oy) {
  // glow edge, then the hot core, then hilt and guard
  line(put, ox + 5, oy + 11, ox + 14, oy + 2, 0xff7a1a);
  line(put, ox + 4, oy + 10, ox + 13, oy + 1, 0xff7a1a);
  line(put, ox + 6, oy + 11, ox + 15, oy + 2, 0xb8480c);
  line(put, ox + 5, oy + 10, ox + 14, oy + 1, 0xfff3d0);
  line(put, ox + 1, oy + 14, ox + 4, oy + 11, 0x8a97a8);
  line(put, ox + 2, oy + 14, ox + 4, oy + 12, 0x10151f);
  put(ox + 3, oy + 10, 0xcfd8e3); put(ox + 2, oy + 9, 0xcfd8e3);
  put(ox + 5, oy + 12, 0xcfd8e3); put(ox + 6, oy + 13, 0xcfd8e3);
}

/**
 * Paint every icon into an RGBA atlas, starting at row `y0`.
 * @param {Uint8Array} bytes RGBA, `atlasW` wide
 * @returns {Uint16Array} ICON_COUNT * 4: x, y, w, h
 */
export function paintIcons(bytes, atlasW, y0) {
  const table = new Uint16Array(ICON_COUNT * 4);
  const put = (x, y, rgb) => {
    const o = (y * atlasW + x) * 4;
    bytes[o] = rgb >> 16; bytes[o + 1] = (rgb >> 8) & 255; bytes[o + 2] = rgb & 255; bytes[o + 3] = 255;
  };
  const set = (id, x, y, w, h) => { table[id * 4] = x; table[id * 4 + 1] = y; table[id * 4 + 2] = w; table[id * 4 + 3] = h; };
  for (let f = 0; f < PORTRAIT_FRAMES; f++) {
    set(ICON.PORTRAIT0 + f, f * (PORTRAIT_SIZE + 2), y0, PORTRAIT_SIZE, PORTRAIT_SIZE);
    paintPortrait(put, f * (PORTRAIT_SIZE + 2), y0, f);
  }
  // Icons in rows (lane LOOT: wraps when a row is full; the atlas is atlasW wide).
  let x = 0, y1 = y0 + PORTRAIT_SIZE + 2, rowH = 0;
  for (const key of Object.keys(MAPS)) {
    const id = Number(key), rows = MAPS[id];
    const w = rows[0].length, h = rows.length;
    if (x + w > atlasW) { x = 0; y1 += rowH + 2; rowH = 0; }
    for (let r = 0; r < h; r++) {
      if (rows[r].length !== w) throw new Error(`icons: icon ${id} row ${r} is not ${w} wide`);
      for (let c = 0; c < w; c++) {
        const ch = rows[r][c];
        if (ch === '.') continue;
        if (C[ch] === undefined) throw new Error(`icons: icon ${id} uses unknown colour '${ch}'`);
        put(x + c, y1 + r, C[ch]);
      }
    }
    set(id, x, y1, w, h);
    if (h > rowH) rowH = h;
    x += w + 2;
  }
  if (x + 16 > atlasW) { x = 0; y1 += rowH + 2; }
  set(ICON.SABER, x, y1, 16, 16);
  paintSaber(put, x, y1);
  for (let id = 0; id < ICON_COUNT; id++) if (table[id * 4 + 2] === 0) throw new Error(`icons: icon ${id} has no picture`);
  if (y1 + 16 > 256) throw new Error('icons: the atlas is full');
  return table;
}
