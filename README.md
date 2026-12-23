# Skybound

[Play Skybound](https://tmhon6.github.io/hollow_island/) · [Games](https://tmhon6.github.io/games/)

Skybound v1.28 opens with the Spire. Choose a character to see their ability, then select **Enter the island**. Your last choice is highlighted. A saved battle keeps its original hero.

The first time you enter the island, a skippable tutorial lets you choose a tower, pair it with a second one, pick an upgrade and practice a dodge and counter. Select **Skip tutorial** at any step, or choose **The Gate → Replay tutorial** to practice again. Practice uses separate gold and leaves your saved battle intact.

Defend the Spire on ten floating islands. Visit the Gate to play, the Mirror to change sides, and the Armory to equip towers. Click a building, its sign or its navigation button. You can also walk with WASD or the arrows and press E at a station.

## Defending the island

- Before sending a wave, open the forecast to see the types and numbers approaching from each direction. Dashed arrows mark their routes on the island. The forecast covers the initial wave. Bosses can call for help during combat.
- Your hero follows nearby attackers. Tap **Strike** or press **J** three times in quick succession for an area attack that can interrupt a heavy enemy. When the pulse warning says **Dodge now**, tap **Dodge** or press **K**. A successful dodge readies a finisher immediately. A missed dodge briefly staggers the hero.
- The Tidecaller soaks enemies. Piercing line, lance and explosive attacks do 45% more damage to soaked, stunned or chilled targets. Fan attacks deal 35% more damage to burning targets and keep the fire going.
- Upgrade a tower once, then spend 60 gold on either **Power** or **Reach**. Power adds damage or strengthens nearby allies for support towers. Reach extends range. The choice stays with that tower and the existing eight upgrade paths remain available.
- Bosses summon an escort and become faster and stronger at low health. Select a blessing when offered to continue. After battle, expand the damage and kill totals to compare each tower by grid position. In raids the breakdown shows the Keeper’s defense.

## Raids and progression

- Choose **The Gate → Raid the Spire** to attack as Devils, Angels, Raiders or Aliens. Choose a gate and deploy a squad to start the two-minute siege. Supply refills over time. Repeated deployments at one gate draw guards. Switch gates or send armored troops while the gate is guarded. Tap a defending tower to temporarily disable it, and use Charge to speed up your troops. Raids save separately from defense.
- All 16 heroes wear clothing and gear based on their selection art. Moving shadows follow the terrain, and the Mirror lets you inspect and customize your hero.
- Your hero turns smoothly and plants each boot on the island. The six stations, companions, towers, enemies and four faction Spires have 3D models. Drag the battle view to look around the island and zoom in to inspect towers and the Spire. The 15-second opening and 16-second ending show the island, the approaching army, the defender, and the outcome. Click the scene or press Escape to skip. Reduced motion shows one still for about five seconds.
- At the Summoning Dais, choose a banner and select any tower to preview its art, ability, and odds. Ten summons cost the same as nine singles. Select a revealed tower to inspect it in the Armory.
- Pick from 50 towers across seven summon banners and the starting Archer. Tidecaller, Wind Dancer and Sunlance are also available from the start. They strike a circle, a fan and a line respectively.
- Equip eight towers, or ten with Wider Banner. Select a tower and an open tile to build. Click a placed tower to upgrade or sell it.
- Open Daily Tower and choose **Begin the climb**. New climbs use Dawn Shoal on Normal and the same approach routes for everyone on each local calendar date. Your hero, equipped towers and earned bonuses still apply. Send three waves per floor and defeat the Warden on floor five. The daily challenge at the Task Board lasts 12 waves. Both have their own checkpoints and rewards.
- Music starts with your first interaction. Use the music button or M to toggle it. The original score uses Web Audio and follows the lobby, islands, battles and results.

On phones, drag to move around the island. During defense, hold an open tile to preview a tower’s range and tap to build. Drag the battlefield to rotate it.

Progress is saved in the current browser. A battle stays paused while you visit the lobby. Returning to an active wave in the same tab preserves the action. Active defenses save every four seconds, on key actions and when leaving the page. Reloading restores the most recent checkpoint, including enemies, shots, cooldowns, pending blessings and victory choices. Older saves remain playable. Quests only require unlocked factions.

The game runs from `index.html` with WebGL and no build step. Keep `art/` alongside the page for illustrated skies, terrain, characters, units and scenery. Serve the project over HTTP, for example with `python3 -m http.server`. The page loads Three.js from cdnjs. The UI embeds subsets of Lora and Jost with their SIL Open Font Licenses.

Run the gameplay regression checks with `node tests/gameplay.cjs`. They use the rules in `index.html` with isolated saves and no browser or renderer.

© 2026 TM Hong. All rights reserved. Free to play for personal use.

## Art credits

- `art/people.js`: heads, hands and bodies adapted from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), (c) 2020 Microsoft, MIT License (full text in the file).
- `art/hero/*.js`: 3D shapes built from this game's own hero paintings with [TripoSR](https://github.com/VAST-AI-Research/TripoSR) (MIT License), then repainted from the same paintings. One file per hero, loaded only when that hero is used.
