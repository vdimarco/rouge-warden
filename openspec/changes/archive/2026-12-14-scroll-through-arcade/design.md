## Interaction
Adapt the Little Infinities reader's chapter cue, adjacent artwork loading and layered weather to one game per stop. Use real vertical scrolling with a sticky viewport and equally sized snap targets. Adapt [MDN scroll-snap-stop](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-snap-stop) for a single stop per swipe. A scene boundary travels with scroll position. Explicit jumps from search, the thumbnails or shuffle skip intervening games. Opening a dialog must keep the underlying stop still.

## Rendering
Use the new daylight illustration of Loon Lake as the reference. At desktop and phone sizes look for blue water, pine green trees, warm highlights, a legible title and the angler on the dock. Avoid the old night overlay on this stop. Apply a low-poly ridge between adjacent scenes and small atmospheric details in the manner of the story reader. Follow [MDN animation timing](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) and disable these effects for reduced motion.

## Checks
Use browser tests and screenshots at 320, 390, 768, 844, 1280 and 1672 pixels wide. Test real wheel, touch drag, return, keyboard, navigation, quick selection, full catalog and alternate routes.
