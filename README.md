# Skybound

[Play Skybound](https://tmhon6.github.io/hollow_island/) · [Games](https://tmhon6.github.io/games/)

Skybound v1.23 opens in black and white with color accents. Select **Ink** beside the title to switch to full color. Select **Color** to return to ink. Your browser remembers the setting.

Defend the Spire on ten floating islands. Visit the Gate to play, the Mirror to change sides, and the Armory to equip towers. Click a building, its sign or its navigation button. You can also walk with WASD or the arrows and press E at a station.

- Choose **The Gate → Raid the Spire** to attack as Devils, Angels, Raiders or Aliens. Choose a gate and deploy a squad to start the two-minute siege. Supply refills over time. Tap a defending tower to temporarily disable it, and use Charge to speed up your troops. Raids save separately from defense.
- The illustrated hero turns as you move through the 3D lobby. Drag the battle view to look around the island and zoom in to inspect towers and the Spire. The 12-second opening and 14-second ending show the island, the approaching army, the defender, and the outcome. Click the scene or press Escape to skip. Reduced motion shows one still for four seconds.
- At the Summoning Dais, choose a banner and select any tower to preview its art, ability, and odds. Ten summons cost the same as nine singles. Select a revealed tower to inspect it in the Armory.
- Pick from 50 towers across seven summon banners and the starting Archer. Tidecaller, Wind Dancer and Sunlance are also available from the start. They strike a circle, a fan and a line respectively.
- Equip eight towers, or ten with Wider Banner. Select a tower and an open tile to build. Click a placed tower to upgrade or sell it.
- Open Daily Tower and choose **Begin the climb**. Send three waves per floor and defeat the Warden on floor five. The daily challenge at the Task Board lasts 12 waves. Both have their own checkpoints and rewards.
- Music starts with your first interaction. Use the music button or M to toggle it. The original score uses Web Audio and follows the lobby, islands, battles and results.

On phones, drag to move around the island. During defense, hold an open tile to preview a tower’s range and tap to build. Drag the battlefield to rotate it.

Progress is saved in the current browser. A battle stays paused while you visit the lobby. Returning to an active wave in the same tab preserves the action. Reloading during a defense wave restarts that wave.

The game runs from `index.html` with WebGL and no build step. Keep `art/` alongside the page for illustrated skies, terrain, characters, units and scenery. Serve the project over HTTP, for example with `python3 -m http.server`. The page loads Three.js from cdnjs. The UI embeds subsets of Lora and Jost with their SIL Open Font Licenses.

© 2026 TM Hong. All rights reserved. Free to play for personal use.
