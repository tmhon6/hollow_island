# Hollow Island

[Play Hollow Island](https://tmhon6.github.io/hollow_island/) · [Games](https://tmhon6.github.io/games/)

Defend the Spire on ten floating islands. Visit the Gate to play, the Mirror to change sides, and the Armory to equip towers. Click a building, its sign or its navigation button. You can also walk with WASD or the arrows and press E at a station.

- Choose **The Gate → Raid the Spire** to attack as Devils, Angels, Raiders or Aliens. Choose a gate and deploy a squad to start the two-minute siege. Supply refills over time. Tap a defending tower to temporarily disable it, and use Charge to speed up your troops. Raids save separately from defense.
- The 3D lobby hero faces the last direction you walked. Drag the battle view to look around the island and zoom in to inspect towers and the Spire. Opening and ending scenes reflect the sides and outcome. Use Skip to continue immediately.
- Pick from 50 towers across seven summon banners and the starting Archer. Tidecaller, Wind Dancer and Sunlance are also available from the start. They strike a circle, a fan and a line respectively.
- Equip eight towers, or ten with Wider Banner. Select a tower and an open tile to build. Click a placed tower to upgrade or sell it.
- Open Daily Tower and choose **Begin the climb**. Send three waves per floor and defeat the Warden on floor five. The daily challenge at the Task Board lasts 12 waves. Both have their own checkpoints and rewards.
- Music starts with your first interaction. Use the music button or M to toggle it. The original score uses Web Audio and follows the lobby, islands, battles and results.

Progress is saved in the current browser. A battle stays paused while you visit the lobby. Returning to an active wave in the same tab preserves the action. Reloading during a defense wave restarts that wave.

The game runs from `index.html` with WebGL and no build step. Keep `art/` alongside the page for illustrated skies, terrain, characters, units and scenery. Serve the project over HTTP, for example with `python3 -m http.server`. The page loads Three.js and two fonts from public CDNs.

© 2026 TM Hong. All rights reserved. Free to play for personal use.
