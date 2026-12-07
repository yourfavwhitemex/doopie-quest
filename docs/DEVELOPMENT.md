# Doopie Quest

An overhead 3D creature-collecting adventure built with Three.js (r187, bundled in `vendor/`). It uses your Doopie model pack (39 species, 128 stages) and your Kenney/KayKit environment kits.

## Run it

The game is plain ES modules with no build step, but browsers block module and model loading from `file://`, so serve the folder over HTTP:

```bash
cd doopie-quest
python3 -m http.server 8000
# then open http://localhost:8000
```

Any static server works (`npx serve`, VS Code Live Server, nginx…). No internet connection is needed.

## Controls

| | Desktop | Touch |
|---|---|---|
| Move | WASD / arrow keys | Left stick |
| Run | Shift | Push the stick all the way |
| Talk / interact / advance text | E or Space | Green action button (label changes with context) |
| Menu | ☰ button or M | ☰ button |
| Pause | Esc or ❚❚ | ❚❚ button |
| Battle buttons | Click, or keys 1–6 | Tap |

## The playable slice

1. Wake up at home, then visit Professor Maple's lab and choose **Frae** (Bloom), **Ellie** (Splash) or **Pyon** (Spark).
2. Leave Cloverdew Town through the north gate (it's blocked until you have a partner).
3. Explore Route 1 (Petalpath Meadow).
4. Battle wild Doopies: walk through tall grass, or bump into one that's wandering and has spotted you (“!”).
5. Weaken one, then Capture with your backpack catcher. The capture menu shows the estimated odds.
6. Open ☰ → Party to inspect, rename, reorder or set your lead.
7. Heal at the Healing Center (or at home).
8. Battle your rival Juniper at the north end of Route 1.
9. Level up to the evolution level (Frae/Ellie: 10, Pyon: 12). Evolve, or postpone and evolve later from the Party menu.
10. Save from the menu, reload the page, and Continue.

After that: Scout Fern (Mistlewood Forest), Angler Coral (on the Lake Lumi dock, across the Sunbridge) and Hiker Basil (up the canyon on Lilac Ridge). Then the regional challenge against **Warden Sable** inside Glimmer Hollow. The cave guard lets you in once you've beaten Juniper and Basil. There are also hidden sparkles, five treasure chests, ten signs and a shop.

## Doopie Dex

The Dex is a Pokédex-style device modeled on your **Doopie Dex Species Guide v1.0**: the Doopie Dex logo (taken from the guide), a "NAME | number" row for each species, colored stage tiles with checkboxes, and grey "?" tiles where stages haven't been revealed. Open it with the pink **◉** button, the **X** key, or **Menu → Dex**.

- **Checklist:** stages you've seen show their art, unseen ones show as silhouettes, and caught forms get a ✓. It shows Seen/39, Caught/39 and Forms/128 counters, and you can filter by seen, caught or affinity, or search by name.
- **Entry pages:** a live, rotatable 3D model (drag to spin; toggle its Idle/Move clips), stage switcher, category, Dex entry text, height and weight, affinity strengths and weaknesses, stats, an evolution chain with levels, where to find it, moves by level, tastes it has shown you, the reference sheet, and a **Cry** button (each species has its own). Use ‹ › to page through species.
- The numbers beside each name (QB 771 … Lint 148) are copied exactly as printed in the guide. The guide doesn't say what they measure, so the game just shows them.
- **Your character sheets:** every Dex tile, party slot and portrait uses the hand-drawn art cropped from your uploaded character sheets (`assets/portraits/`). Each entry page shows the selected stage's Original · Front · Side · Back strip under the 3D model (`assets/sheetrows/`), and the full sheet further down (tap to enlarge). Five species without an uploaded sheet (Ghiddo, Nibb, Meep, Binky, Hazel) use the sheets from the Playable pack. `tools/crop_sheet_rows.py` regenerates the strips.
- A new quest, *Fill the Doopie Dex*, tracks how many of the 39 species you've caught.

## Facing

The animated Doopie pack is modeled facing +Z, while the game treats −Z as "front". `loadDoopie` finds each model's face from its part names (pupils, then eyes/mouth, then belly, else backs/wings/tails) and turns it around when needed, so all 128 stages face the way they move. In battle, both Doopies square up to each other. While roaming, your partner turns to watch nearby wild Doopies and they look back, and every wild battle opens with a short face-off.

## Sizes

People and items are scaled up relative to the world, and Doopies are not. `CHAR_SCALE` (1.3) in `src/characters.js` sets the size of the explorer, townsfolk and trainers. `ITEM_SCALE` (1.35) in `src/world/world.js` sets the size of chests, signposts, food to pick up and hidden-item sparkles. In battle, the explorer is 2.0 units tall.

## 16-bit look

The whole game is drawn as 16-bit pixel art.

- **Pixel renderer (`src/pixel.js`):** the 3D scene renders into a small target, about 240–300 game pixels on the short side of the screen, and the browser scales it up by a whole number with `image-rendering: pixelated`. A post pass snaps every pixel to the game's 15-bit palette (`src/data/palette.js`, 5 bits per channel like the SNES), with a light 4×4 Bayer dither, and draws 1-pixel outlines where depth jumps. The overworld camera moves in whole game pixels, so nothing shimmers. Shadows are hard-edged. It's the same pipeline for battles; the Dex viewer draws at a third of its size.
- **Terrain:** the painted ground textures were turned into 128×128, 7-colour tiles (`tools/pixelate_terrain.py`). Each pixel shows one tile layer, with dithered borders between layers.
- **2D art:** the title and loading art, Dex portraits, character-sheet strips and full sheets, food icons and the Dex logo were pixelated with `tools/pixelate_art.py`. Each output pixel is either outline ink or the median colour of its block, then limited to a few 15-bit colours.
- **Interface:** Pixelify Sans and Press Start 2P (SIL OFL, embedded in `assets/fonts/fonts.css`). Frames, buttons and bars use NES.css's pixel-corner border technique (MIT), recoloured. `--px` is one game pixel, set from the renderer's scale, so the interface and the world share one pixel grid.
- **Battle transition (`src/transition.js`):** two flashes, then a staggered diamond wipe in game pixels. It's based on the Shape mode of Universal Transition Shader (CC0).
- **Effects:** pixel sprite sheets from PVFX Foundry (CC0), plus pixelfx's collect burst and confetti (MIT).
- **Sound:** music loops and sound effects from the HAP 8-Bit SFX & Music Pack (Hunter Audio Production), which is licensed for use inside games. Only the 7 loops and 25 effects the game plays are included, as MP3s in `assets/audio/`; the pack itself isn't redistributed. Species cries and footsteps stay synthesized.
- The Doodles wordmark on the title screen is kept as supplied (single colour, not pixelated), per the brand guidelines.

## Animation

- **Doopies:** they now use your **Doopie_Dex_128_Animated** pack. Every stage plays its authored **Idle** and **Move** clips (walk, hop, flutter, roll or bob, depending on the design) in the overworld, in battle (lunges and projectiles use Move), during evolution and in the Dex viewer. The old code-driven hopping remains only as a fallback for models without clips.
- **Doodle Dude** is auto-rigged at load time to the KayKit Rig_Medium skeleton from your Character Animations pack. The skeleton is posed in its idle pose, its joints are moved to his proportions, and each named body part (legs, shoes, sleeves, hands, head, backpack and wand) is bound to its bones. The hose blends between the hand and the backpack, and the outline shell copies the weights from the nearest surface. He then plays the pack's own clips: Idle, Walking and Running in the overworld, and Interact while capturing, Cheering when a catch succeeds and Hit when it breaks free in battle. If the rig ever fails to build, he falls back to the static model.

## Terrain textures

Your hand-painted texture sets (Grass, Beach, Mud, Ice, Water, Desert, Fire Grass, Burned Earth, Magical Forest) are blended into the terrain per vertex, following the same biome rules as before. Each layer is softened toward the pastel palette:

| Biome | Texture |
|---|---|
| Meadow | Grass 14 |
| Mistlewood | Magical Forest 1 |
| Paths | Desert 5 |
| Shores | Desert 1 |
| Shallows | Beach 2 |
| Plaza | Mud 8 cobbles |
| Cliffs | Mud 2, tinted lavender |
| Ridge top | Grass 18 |
| Cave | Magical Forest 2 |
| Plateau snow | Ice 5 |
| Frozen pond | Ice 2 |
| Crater | Burned Earth 1 |
| Launch site | Fire Grass 1, scorched |
| Water | Water 6, scrolling |

Battle arenas use the matching texture for their floor. The `.png` files in `assets/terrain/` are 128 px, 7-colour pixel tiles made by `tools/pixelate_terrain.py`; swap any of them to change a biome. The normal/height/AO maps aren't used, to keep the cel-shaded look. The Water_1 and Mud zips were damaged, but all their textures were recovered. Magical_Forrest_2 is identical to Magical_Forrest.

## Region 2: Starfall Plateau

Beating Warden Sable opens the old blast door behind the Glimmer Hollow altar. The tunnel leads north to **Starfall Plateau**, a snowy highland built from your Space Base, Space Station, Space Kit, Tower Defense and Nature kits:

- **Starfall Outpost:** base modules, a landing pad with a lander, solar panels, wind turbines and a campfire. Quartermaster Bram sells supplies and food.
- **Starfall Research Station:** an enterable building made from Space Station kit walls. Medic Juno heals you (and it becomes your respawn point), Dr. Lumen gives story hints, and there's a Storage terminal.
- **Frostglow Fields:** snowy encounter grass (Splash/Breeze-leaning Doopies, Lv 12–16).
- **Meteor Crater:** a recessed crater with the meteor, crystals and a crashed UFO, plus Zib the stranded alien (crater encounters, Lv 13–18).
- **Frostglass Pond:** frozen and walkable.
- **Skyward Launch Site:** a rocket, satellite dish and hangar. **Commander Nova** waits on the launch pad for the second regional challenge (**Comet Badge**).
- New trainers: Researcher Pell, Ranger Tundra and Pilot Vega. New quests: *Beyond the Hollow*, *Frostbite Trail* and *The Starfall Challenge*. New snow/crater/launch battle arenas and a snow music theme.

## Animated townsfolk

NPCs now use the rigged KayKit mannequin from your Character Animations pack. Each one is tinted with its own skin/shirt/trouser colors, and some wear a hat attached to the head bone. They play the pack's clips: idle, walking/running, an *Interact* gesture when you talk to them, fishing (Fisher Tam, Angler Coral) and cheering (the pond skater). Three townsfolk walk patrol loops in Cloverdew, on Route 1 and at the outpost, and stop to face you when you come near. Scout Fern, Warden Sable and Zib keep their own kit models. Doodle Dude and the Doopies are still unrigged, so they keep whole-body motion.

## Visual effects

Battle and overworld effects come from your **PVFX Foundry** pixel spritesheets (CC0):

- Each affinity has its own hit effect (leaf storm, water splash, static burst/lightning strike, wind gust/whirlwind, rock shatter/earth spike), and plain moves use impact sparks.
- Critical hits, buff/debuff auras, heals, level-ups, faints, the catcher's capture burst and evolution all have their own effects.
- Statuses show a looping icon over the Doopie for as long as they last: sleep Z's (Drowsy), stun stars (Dizzy), poison bubbles (Prickled).
- In the overworld, the campfires are animated, and a Doopie shows hearts (or dizzy stars) when you feed it food it likes (or dislikes).

## Other kits now in use

- **Nature Kit:** flowers (replacing my code-made ones), lily pads on Lake Lumi, a canoe, a corn and wheat field by the farm, forest mushrooms, a stone statue, stumps and logs, and green pines on the plateau.
- **Furniture Kit:** furnished interiors (bed, kitchen, TV, table and rug at home; bookcases in the shop; beds and plants in the Healing Center). The lab and Healing Center also use Space Station computers.
- **Modular Buildings:** three extra houses around Cloverdew (decorative, not enterable).
- **Character sheets:** each species' revised illustrated sheet appears in the Species Guide once you've seen it (tap to enlarge).
- **Survival Kit 2** is identical to the Survival Kit already in use. The **Doopie_Dex_128_Playable** pack's 128 models are identical to the original pack. Only its character sheets were new.

## Your explorer and the backpack catcher

You play as the supplied **Doodle Dude explorer** (`assets/player/Explorer.glb`, with its optional outline shell). He catches Doopies with the device on his backpack:

- **During a wild battle**, choose **Capture**. He aims the catcher wand and the Doopie is pulled through it into the glass case. The case wobbles and the gauge needle swings while the catch is decided.
- **After a battle**, if a wild Doopie faints you get one last chance to catch it with the catcher (the odds are shown on each option).
- Each attempt uses one **pod**: Pastel Pod (×1.0) or Glitter Pod (×1.6), sold at the Petal Shop.
- Your most recent catch rides along inside the glass case on your back.

## Food

25 foods from your Food Kit can be bought at **Chef Mallow's snack stall** (south of the plaza). They can also be found lying around each area, or dropped after battles. Feed them from the **Bag**, or with **Party → Feed**.

Every food has a base effect: heal, cure status, XP, a permanent stat boost (capped at +12 per stat), or a full heal (pizza). **Every Doopie species reacts differently:**

| Reaction | When | Effect |
|---|---|---|
| 💖 Loves it! | the species' one favorite food | ×2, plus +30 XP and a bonus |
| 😊 Likes it | the flavor matching its affinity (Bloom→Fresh, Splash→Seafood, Spark→Sweet, Breeze→Fluffy, Pebble→Hearty) | ×1.5 |
| 😖 Not a fan… | the species' one disliked flavor | ×0.5, no stat boost |
| 🙂 Okay | anything else | normal |

Tastes are discovered as you feed. They show in the Party inspect panel, the Species Guide, and the feed menu. All of this is generated from data in `src/data/food.js`, so it's easy to hand-tune per species.

## Rules at a glance

- **Affinity wheel:** Bloom › Splash › Spark › Breeze › Pebble › Bloom. Each affinity is strong (×1.5) against the next and weak (×0.67) against the previous. A move matching its user's affinity gets ×1.25.
- **Stats:** HP, Attack, Defense and Speed, plus levels and XP. Turn order is by Speed, and ties always go to the player. Switching, items, capturing and running happen before moves.
- **Status:** Drowsy (can't act for 1–3 turns), Prickled (loses 1/10 HP each turn), Dizzy (1 in 3 chance to stumble, lasts 3 turns). Status raises capture odds.
- **Capture odds** depend on remaining HP, status, the creature's stage and the pod (Pastel ×1.0, Glitter ×1.6).
- **Party** holds up to 6. Extra captures go to Storage (☰ → Storage, or the terminal in the Healing Center).
- **Evolution** is data-driven from the manifest: stage N evolves into stage N+1 of the same species. 3-stage lines evolve at Lv 12/26, 4-stage lines at 10/20/32. Evolving keeps the nickname, level, XP and moves, recalculates stats, and unlocks the next move early.

## Project layout

```
index.html, style.css      HTML/CSS interface over the canvas
src/main.js                game controller (overworld, NPCs, trainers, roaming Doopies, quests, save glue)
src/world/layout.js        region geography, buildings, paths, encounter tables
src/world/terrain.js       heightfield terrain (hills, cliffs, canyon, crater, lake, river, beach, cave)
src/world/world.js         buildings from modular pieces, instanced vegetation, collision, occlusion fading
src/battle.js              battle arena scene, animations, rules engine, capture, evolution sequence
src/ui.js                  dialogs, menus, guide, map, settings, battle panels
src/assets.js              loaders, on-demand Doopie models, OBJ+MTL fallback, missing-file reporting
src/data/species.js        GENERATED from the manifest (tools/build_data.py)
src/data/gamedata.js       affinities, moves, learnsets, items, stat formulas
src/data/story.js          NPCs, trainers, signs, chests, hidden items, quests
assets/doopies/            your GLB + OBJ/MTL models and manifest.json
assets/env/                your environment kits (GLB / glTF), including the Food Kit
assets/player/             the Doodle Dude explorer (GLB + optional outline OBJ/MTL)
assets/food-icons/         menu icons made from the Food Kit previews
src/data/food.js           foods, flavors and per-species taste rules
assets/thumbs/             dex/party icons made from the pack's preview renders
```

Optional web-host packing (used for the published version, where only a few file types can be served):
`python3 tools/make_pack.py <root>` bundles env/player/icons/thumbnails into `assets/pack.json`, and
`python3 tools/bundle_doopies.py assets/doopies <out>` writes one base64 JSON per species. They're loaded on demand. Without these files, the game simply loads the plain files.

To regenerate the species data after changing the model pack:
`python3 tools/build_data.py <path-to-Doopie_Game_Models> .` (needs Pillow).

## Notes on assets

- **Doopies** load on demand (party lead, visible wild creatures, battle participants), not all 128 at once. GLB is preferred. If a GLB fails, the matching OBJ+MTL is used instead (this fallback has no outline shell, since the outline OBJs aren't loaded). Any file that can't be loaded is named in an on-screen error and in the console, and a labeled "MISSING MODEL" marker appears instead of a stand-in creature.
- **Outlines:** the GLB outline shells ship with inward-facing normals, so they're kept front-face culled. Back-face culling turns the whole creature black.
- **Animation:** the models are unrigged, so creatures use whole-body hops, turns, bobbing, recoil and lunges only.
- **Environment:** trees, bushes, rocks and grass come from KayKit Forest Nature and the Kenney Mini Forest, Survival and Graveyard kits. Buildings are assembled from the Kenney Fantasy Town modular pieces. Everything is scaled uniformly to keep its proportions and texture colors.
- **Two of your zips were damaged** (Graveyard Kit and KayKit Forest Nature Pack were truncated and missing their zip directory). All model files inside were recovered and validated. Only the archive index was lost.
- **Not supplied, so made originally in code:** flowers (small instanced pastel flowers), most NPCs (chibi characters built from primitives; Scout Fern and Warden Sable use the kit characters), and species cries and footsteps (synthesized with WebAudio). Music and other sound effects come from the HAP 8-Bit pack.
- **Explorer:** the mesh is static (no rig), so walking uses a whole-body bob, waddle and lean, plus a wobbling gauge needle. The glass case uses the README settings (opacity 0.17, no depth write, double-sided, render order 10).
- **Map images:** none were attached, so the region layout is an original design. Send them and the geography can be matched.

## Unfinished / not in this build

- Two regions exist (Pastelle lowlands and Starfall Plateau). Nothing lies beyond the launch site yet, and the game says so after the Starfall Challenge.
- Doopie animation is limited to the two clips per stage in your pack (Idle, Move); there are no attack or faint clips, so those still use whole-body motion. Doodle Dude's auto-rig is rigid per body part (no soft skin weighting), so fast clips can show small gaps at the joints. There's no trading, no held items and no move tutors.
- Storage can be opened from the menu anywhere (handy for testing). Restrict it to the terminal if you want the classic rule.
- The in-game map is a top-down render of the 3D world, not your illustrated maps.
- Balance has been playtested only through the first-slice steps.
