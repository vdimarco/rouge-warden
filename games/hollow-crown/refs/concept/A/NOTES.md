# Concept set A: warm dusk fantasy

Role: concept artist, direction A (amber and teal, mossy ruins, glowing lanterns, gold crowns). Date: 2026-12-06.
Look target: 3D rendered as pixel art, high top-down three-quarter camera, 1px outlines, toon bands, colored light pools.

## Kept files

| File | Source | Model | Seed | Pass |
| --- | --- | --- | --- | --- |
| `01-battlefield.webp` | `01-battlefield-nb-0.png` | fal-ai/nano-banana (16:9) | not returned | text to image |
| `02-base.webp` | `edit/02e-0.png` | fal-ai/nano-banana/edit, inputs: `02-base-nb-0.png` + battlefield | not returned | consistency edit |
| `03-jungle-camp.webp` | `03-jungle-camp-nb-0.png` | fal-ai/nano-banana (16:9) | not returned | text to image |
| `04-hero-lineup.webp` | `edit/04e-1.png` | fal-ai/nano-banana/edit, inputs: `04-hero-lineup-nb-1.png` + battlefield | not returned | consistency edit |
| `05-creep-clash.webp` | `05-creep-clash-nb-0.png` | fal-ai/nano-banana (16:9) | not returned | text to image |
| `06-boss-lair.webp` | `edit/06e-0.png` | fal-ai/nano-banana/edit, inputs: `06-boss-lair-nb-0.png` + battlefield | not returned | consistency edit |

Raw files are in `refs/_raw/conceptA/` (git-ignored). The style anchor for every edit is `01-battlefield`.

## Runs
- Round 1: each shot with fal-ai/nano-banana (2 images, aspect 16:9) and fal-ai/bytedance/seedream/v4/text-to-image (2 images, landscape_16_9). 24 images.
  Seedream seeds: battlefield 372847236, base 1744013263, jungle 610262966, heroes 207166717, creeps 343069117, boss 603603217.
- Round 2 (consistency): nano-banana/edit on base, heroes and boss, with the battlefield image as the second input. 6 images.
- Round 3: one more hero edit (`04f`) to fix the two Veilwood heroes. Both results were worse (one dropped Wren, one kept the stone fist on Wren). Not kept.

## What works
- nano-banana wins every shot for this look: real high game camera, small readable units, crisp pixel clusters, dark outlines, toon bands, warm pools against teal shadow. It reads as a playable lane game.
- Seedream gives richer detail and nicer characters, but the camera is low and cinematic, not a game view, and it has bad habits (below).
- Edit with "match the style of the second image" moves a floating diorama into a continuous landscape (base, boss) and keeps the pixel scale the same across the set.
- The hero edit fixed Brannoc (now a stout bearded man with a kiln on his back, not a pot creature) and Mirrow (wings folded as a cloak, teal eye-spots, sickle claws).
- Faction light reads at a glance: Emberhold things glow amber from inside, Veilwood things glow teal and violet.

## What fails
- The words "gold crown motifs" are taken literally: little crown icons stamped on walls, banners and tiles (strong in Seedream, still a few in nano-banana). Next time drop that phrase and say "brass ring sigil" instead.
- Seedream paints random flat blue and pink blobs on the ground (it reads "colored pools of light" as puddles of paint). Avoid "pools" with Seedream; say "glow on the ground".
- Seedream draws the Crown ring and the boss crown as an intact royal crown. Wrong for our story (a broken ring shard).
- nano-banana likes floating island dioramas with a glowing cut edge (boss, base, jungle nb-1). Ask for "continuous landscape, no edges" or edit with the battlefield.
- Hero lineup still has errors: Sela lost the candle hat and holds a torch staff, not a lantern crossbow; Gorrum stands upright, not knuckle-walking on stone fists; Wren has a stone fist and the shards float beside the hood, not as a halo. One more edit made it worse. Use per-hero turnaround sheets instead of a lineup to lock each hero.
- Boss crown shard is a smooth crescent, cleaner than "jagged broken shard". The boss lair keeps an octagon edge at the bottom.
- Creep clash is darker than dusk; reads as night.

## Prompts
Text-to-image prompts (same text for both models):

- `01-battlefield`: A wide view of a fantasy valley battlefield at dusk. A straight scar of black glassy rock runs diagonally as a lane, lined with mossy broken stone ruins. A shallow silver-teal river crosses it; over the crossing stands a giant cracked ring of glass and stone half buried, arching over the water, glowing faintly gold inside. On the warm south-west side a round brick lighthouse tower with a glowing brazier lens on top; on the cool north-east side a tall thin living tree tower with a hanging teal crystal pod. Pines, ferns, small bushes, glowing lanterns on posts along the lane.

- `02-base`: A fantasy base on a raised round terracotta plaza at dusk. In the centre, a huge glowing amber crystal shard the size of a house, held in a brass cage on a round clay plinth, casting strong golden light over the plaza. Around it brick chimneys, kilns with glowing mouths, drying racks of clay pots, crimson banners with a brass ring sigil, braziers on every corner, brick stairs going down to three ramps. Two tall brass-capped lighthouse towers guard the stairs. Mossy edges, teal dusk shadows.

- `03-jungle-camp`: A forest clearing at night in a fantasy jungle with giant violet glowing mushrooms, roots like walls, mossy stones and ruined brick kiln walls. In the clearing a monster camp: a big mossy rock troll with a cairn of stones on its back, two small pebble creatures, beside a smouldering old kiln that casts orange light. Fireflies, teal glow from crystal clusters, a narrow path with bushes. Deep blue moonlight, strong colored light pools.

- `04-hero-lineup`: A lineup of six original fantasy heroes standing on a mossy stone platform at dusk, each lit by its own small light. Left to right: (1) a very wide short stout man with a round clay kiln on his back with a glowing orange mouth and a little chimney, holding a huge iron coal shovel; (2) a slim woman in a long crimson coat and a tall stovepipe hat with a lit candle on top, holding a brass lantern crossbow; (3) an old hunched glassblower with a leather apron, brass goggles and a long blowpipe staff with a glowing amber glass bead; (4) a thin hooded moth-woman wrapped in folded violet moth wings with teal eye-spots and two hooked sickle claws and feathery antennae; (5) a tall hunched tree-ape walking on huge stone fists, mossy head with small antler branches, glowing teal cracks in his bark; (6) a tall narrow figure in a bell-shaped layered midnight blue robe holding a crystal tuning-fork staff, three small cyan crystal shards orbiting the head. The left three are lit warm amber, the right three cool teal and violet. Characters are small chunky pixel figures, full body, evenly spaced.

- `05-creep-clash`: Two small armies clash in a lane on a ruined paved road at dusk. From the left: short clay soldiers with round shields and glowing lantern-shaped helmets, a thin youth throwing glowing coals with a sling, and a squat clay kiln on four legs pushed by a stoker lobbing a fat glowing coal. From the right: walking tree stumps with bark shields and glowing teal sap cracks, small figures under mushroom-cap hoods flicking violet glowing spore puffs, and a big beetle carrying a cracked teal crystal geode on its back. Sparks, embers and teal shards fly at the clash point, each with a small colored light. Broken flagstones, moss, grass tufts.

- `06-boss-lair`: A crater lair of black glass rock with glowing orange lava rivulets and rising embers, steam where the lava meets a teal river at one edge. In the middle a huge tortoise-lion boss made of black glass with magma cracks glowing orange through its shell, a mane of slow flames, and a jagged broken shard of a giant glass crown fused to its back like a crown. Two entrances, a cut stone stair down the rim, mossy ruins at the crater lip, strong orange light from below on everything, teal dusk sky light on the rim.

Shared style suffix (appended to every prompt):

> Style: modern 3D scene rendered as pixel art, low-resolution lit 3D diorama upscaled with nearest neighbour, crisp square pixel clusters, clean 1-pixel dark outlines around every object, toon-banded cel shading with three light bands, bright rim light, soft colored pools of point light on the ground, no blur, no anti-aliasing, no painterly brushwork. Camera: high top-down three-quarter orthographic view, 50 degrees down, like a lane battle strategy game. Palette: warm dusk, amber and gold light against deep teal and blue-violet shadows, mossy green ruins, glowing lanterns, gold crown motifs. Original fantasy world, no text, no UI, no logos.

- edit `02e`: Redraw the first image, a fantasy base plaza, as part of a continuous landscape seen from the same high three-quarter game camera as the second image, not a floating island: the round terracotta plaza sits on a raised plateau in mossy dusk ground with pines, ferns and ruins around it, and three ramps lead down into lanes. Match the exact rendering style, pixel size, outline weight, toon shading and dusk lighting of the second image (the battlefield). Keep the glowing amber crystal shard in a brass cage at the centre as the strongest warm light, the brick chimneys, kilns with glowing mouths, racks of clay pots, crimson banners with a brass ring sigil, corner braziers, and two brass-capped lighthouse towers guarding the stairs. Warm light pools over the plaza, teal shadows outside.

- edit `04e`: Redraw the first image, a lineup of six fantasy heroes on a mossy stone platform at dusk, keeping their order, colors and camera. Match the exact rendering style, pixel size, outline weight, toon shading and dusk lighting of the second image (the battlefield). Fixes: hero 1 must be a very wide, short, stout bearded man (a person, not a pot) in a leather apron, carrying a round clay kiln strapped on his back with a glowing orange mouth and a little smoking chimney, holding a huge iron coal shovel. Hero 4 is a thin hunched hooded moth-woman whose violet moth wings are folded around her body like a cloak, with two teal eye-spots visible on the folded wings, feathery antennae above the hood, and a hooked sickle claw in each hand. Hero 5 is a tall hunched tree-ape walking on his knuckles on two huge grey stone fists. Hero 6 floats in a bell-shaped midnight blue robe, crystal tuning-fork staff, three small cyan crystal shards orbiting the head. Each hero casts a small colored light pool on the stones: warm amber for the first three, teal and violet for the last three. Keep characters small and chunky, full body, readable silhouettes.

- edit `06e`: Redraw the first image, a boss lair, as part of a continuous landscape seen from the same high three-quarter game camera as the second image, not a floating island: a crater sunk into mossy dusk ground with pines and ruins around its rim. Match the exact rendering style, pixel size, outline weight, toon shading and dusk lighting of the second image (the battlefield). Inside the crater: black glass floor with glowing orange lava rivulets, rising ember pixels, and a teal river touching one edge with white steam. In the middle a huge tortoise-lion beast of black glass with magma cracks glowing through its shell and a mane of flame; fused to its back sticks up a single jagged broken shard of pale glass and stone, curved like a piece of a giant ring, glowing gold inside. A cut stone stair down the rim and a second entrance gap. Strong orange light from below on the beast and walls, teal dusk light on the rim.

- edit `04f`: Edit this image of six heroes. Keep the first four heroes, the platform, camera, lighting and pixel style exactly. Fix only the two on the right: the tall tree-ape (hero 5) must hunch forward and walk on his knuckles on two huge grey stone fists, with glowing teal cracks in his bark and a small mossy head with two short antler branches. The robed figure on the far right (hero 6) has slim hands, no stone fists, a bell-shaped layered midnight-blue robe that hides the feet, holds a crystal tuning-fork staff, and three small glowing cyan crystal shards orbit in a ring around the hood like a halo.

