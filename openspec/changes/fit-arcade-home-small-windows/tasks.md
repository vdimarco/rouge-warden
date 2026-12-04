## 1. Layout

- [x] 1.1 Collection buttons fit on one row at 800x600
- [x] 1.2 The search box shares the last row of rank buttons at 700px and below
- [x] 1.3 The activity panel sits above the list at 700px and below
- [x] 1.4 The All Games header stays inside the board from 320 to 900px wide

## 2. Checks

- [x] 2.1 `qa/arcade/machines.mjs`: the marquee and switcher parts pass at every size
- [x] 2.2 `qa/arcade/new-sort.e2e.mjs` and `qa/arcade/default-view.e2e.mjs` pass
- [x] 2.3 An independent measure at widths 320 to 1280 finds no sideways scroll, no control under 44px, and no control off screen
- [x] 2.4 Screenshots at 1280, 800, 390, 360 and 320 in `shots/`
