## Direction
The opening scene stays an afternoon at Loon Lake. A red floatplane leads the visitor between games through faceted landscapes. Bank above a river between little landmarks, pass through starlight, and fly through a ring into the next illustration. Use different routes and colors for different regions. The existing covers remain the reference for saturated color, angular silhouettes and scale.

## Motion and rendering
Use scroll position as a reversible playhead. Follow the [MDN animation clock](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) for travel initiated by a button or a wheel. Input should be able to interrupt travel. Adapt the [Three.js perspective camera](https://threejs.org/manual/pages/cameras.html) for mobile framing and its [batched geometry example](https://threejs.org/manual/pages/optimize-lots-of-objects.html) for a low draw count. Use the locally shipped Three.js library. Keep a lighter path when graphics acceleration is unavailable. Reduced motion skips the flight.

## Checks
Inspect multiple positions in the first flight on desktop and mobile and sample other routes. Check a recognizable plane, clear silhouettes and a readable arrival. Verify forward, backward, interrupted and instant navigation, low graphics support, game links and reduced motion.
