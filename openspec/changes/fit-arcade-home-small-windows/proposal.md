# Fit the arcade home in small windows

The machines check found four layout faults on the arcade home. They were on main before Hairline and Stacko came in.

- At 800x600 the seven collection buttons need 783px, so they wrap to a second row. The sign grows by 50px and the machines shrink. Three marquees spill: Light Years Home and Ahead of the Light show their titles on three lines, and Frostwing is cut at its sides.
- At 360x740 the sticky All Games header and the activity panel under the list leave too little room. At the end of the list the last tile stays under the header.
- From 361 to 430px wide the All Games header is 430px wide, so the board scrolls sideways and hides Menu and part of the search box.

Changes, all in `public/index.html`:

- In a window 900px wide or less, the collection buttons use 8px side padding. They stay 44px tall and fit on one row down to about 750px.
- At 700px and below, the search box shares the last row of rank buttons, and the activity panel sits above the list, beside the status line.
- At 900px and below, the header's title column shrinks and wraps. At 430px and below, the title stays for screen readers only, because the sign right above already reads COTTAGE ARCADE.

Out of scope: the games, the Corridor, the Alley, and the `/x/` page, which has no machine.
