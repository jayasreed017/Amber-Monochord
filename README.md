# Amber Monochord (G1660)

A ratio puzzle in HTML5 Canvas, CSS and vanilla JavaScript. Open `index.html` in a browser.

## Controls
- Drag a bridge, or select it and press A / D or ← / →.
- W / S or ↑ / ↓ changes the selected bridge.
- Click the left or right half of a gear to turn it one step.
- Space activates the chamber, E uses solvent, R restarts, Esc pauses.

## Levels
1. **The Fossilized Chamber:** one string at 1:2, no time limit.
2. **The Resin Collapse:** strings at 1:2, 2:3 and 3:1, 180 seconds, 3 solvent charges.

A ratio a:b puts the bridge at a/(a+b) of the string, within 0.6% of its length.

## Gear couplings (level 2)
Bridge 1 moves bridge 2 by −0.5 of its own movement, bridge 2 moves bridge 3 by −0.5, and bridge 3 moves bridge 1 by +0.25. Tune 1, then 2, then 3, and repeat to remove the small leftover error.

## Losing
The timer reaching zero, or resin hazard reaching 100 (25 per hit).