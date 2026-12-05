# Design

- **The game.** `~/Projects/misdeal/DESIGN.md` holds the full design: the burial and Call It, Peek and tells, six stackers, the run and the Back Room, Pit Bosses, dealer tricks, marked cards, and licences, Heat and the Daily Shoe.
- **Colour.** Misdeal's machines use cyan, `#3DF2FF`, on deep violet, from its title art. Stacko keeps its pink.
- **Key art.** `public/arcade/key/misdeal.webp` and the Corridor screen are the same 448 by 370 WebP, cut from the centre of the title art at quality 80 (about 24 KB, like Stacko's).
- **Sound.** One Web Audio context, made on the first tap or key. `/arcade/quiet.js` loads first, so a hidden page goes silent.
- **Riftwalk.** Misdeal is in the Lab list of `hall.js`, so the Lab monitors page through it with the other Lab games.
- **Corridor light slots.** Fifty-two cabinets take 208 of the hall shader's uniform vectors, 222 with the rest. WebGL2 guarantees 224, so the hall has room for one more cabinet before those arrays need a uniform block.
