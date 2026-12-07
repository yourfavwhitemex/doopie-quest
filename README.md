# Doopie Quest

**Catch them, feed them, watch them grow.**

![Doopie Quest banner](press/banner.png)

Doopie Quest is a 16-bit pixel-art creature-collecting adventure that runs in your browser. You play as a Doodles explorer with a catcher on his backpack, out to find, raise and evolve 39 species of Doopies, 128 forms in all. Battle wild Doopies in the meadow, lake and forest, beat your rival and the region's challengers, then head through the old blast door to the snowy Starfall Plateau.

It plays on desktop or phone, with no account and no install. Progress saves in your browser.

## Play

Play it online at **https://doopiequest.victorianuestra.com**.

To play locally, the folder has to be served over HTTP, because browsers won't load 3D models from a file opened directly:

```
npm start
```

Then open the address it prints (http://localhost:8000). Any static server works too, for example `python3 -m http.server`.

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Move | WASD or arrow keys | Thumbstick |
| Run | Shift | Push the stick all the way |
| Talk, interact, advance text | E or Space | Action button |
| Doopie Dex | X | ◉ button |
| Menu (party, bag, storage, map, quests, settings, save) | M or Tab | ☰ button |
| Pause | Esc | ❚❚ button |
| Battle choices | Click, or keys 1–6 | Tap |

## The region

1. **Cloverdew Town**: wake up at home, then choose your partner at Professor Maple's lab: Frae, Ellie or Pyon.
2. **Petalpath Meadow**: tall grass, roaming Doopies and your rival Juniper at the north end.
3. **Mistlewood Forest and Lake Lumi**: Scout Fern in the trees; Angler Coral on the dock across the Sunbridge.
4. **Lilac Ridge**: Hiker Basil waits up the canyon.
5. **Glimmer Hollow**: the cave challenge against Warden Sable.
6. **Starfall Plateau**: through the blast door to the snowy outpost, the research station, Meteor Crater and the launch site, where Commander Nova holds the Comet Badge.

## What's in it

- **39 species, 128 forms**, each with its own Idle and Move animation, cry and Dex entry.
- **Turn-based battles** on a five-way affinity wheel (Bloom, Splash, Spark, Breeze, Pebble), with statuses, XP, levels and evolution you can postpone.
- **The backpack catcher**: weaken a wild Doopie, then pull it into the glass case on your back. A Doopie that faints gives you one last chance to catch it.
- **Food that every species reacts to differently**: 25 foods, each with a favorite, flavors it likes and one it dislikes.
- **A Doopie Dex** with a 3D viewer and the hand-drawn character sheets for every stage.
- **A party of six** plus storage, a shop, quests, hidden items, treasure chests and an in-game map.
- **16-bit everything**: a pixel renderer with a 15-bit palette, dithering and 1-pixel outlines; pixel tiles, pixel fonts and frames, pixel art for the Dex; 8-bit chiptune music and sound.

## Publish with GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Set **Branch** to **main** and the folder to **/ (root)**, then select **Save**.

After a minute or two the game is live, and the press kit is at `/press/`. The `CNAME` file points the site at `doopiequest.victorianuestra.com`; that needs a DNS `CNAME` record for `doopiequest` pointing to `yourfavwhitemex.github.io`. Every push to `main` updates it.

## Project layout

```
index.html, style.css      The game page and interface
src/                       Game code (ES modules, no build step): pixel renderer, world, battles, Dex, UI, audio
vendor/three/              Three.js r187 (MIT), bundled so it works offline
assets/                    Doopie models, environment kits, characters, textures, effects, fonts, art
press/                     Media kit page, trailer, logo, key art, banner, screenshots
tests/playtest.js          Automated playthrough on desktop and phone (Playwright)
tests/serve.js             Small static server used by `npm start` and the tests
tools/                     Scripts that rebuild game data and web packs from the source asset packs
docs/DEVELOPMENT.md        Detailed notes: systems, rules, animation, branding, assets, unfinished features
```

## Testing

```
npm install
npx playwright install chromium
npm test
```

The test plays the first part of the game on a desktop-sized screen: choosing a starter, the town gate, a wild battle and capture, the party menu, healing, the rival battle, evolution, then saving, reloading and continuing. It then checks the touch controls and the Dex on a phone-sized screen, and saves screenshots to `tests/shots/`. It runs on a software renderer, so a full run takes several minutes.

## Press kit

Open `press/index.html` for the fact sheet, ready-to-paste descriptions, screenshots, the trailer and logo files.

## Credits

- **Doopies, Doodle Dude explorer, character sheets, key art and Doodles branding:** supplied by the project owner. The Doodles name and logo belong to Doodles.
- **Environment, furniture, food, space and character-animation kits:** Kenney and KayKit, CC0 (licenses in `assets/env/`).
- **Visual effects:** PVFX Foundry spritesheets, CC0 (`assets/vfx/`).
- **Fonts:** Pixelify Sans (Stefie Justprince) and Press Start 2P (CodeMan38), SIL Open Font License (`assets/fonts/`).
- **Music and sound effects:** HAP 8-Bit SFX & Music Pack by Hunter Audio Production, used under its in-game licence. Only the files the game plays are included; the pack itself is not redistributed.
- **Pixel tools:** frames after NES.css (MIT, B.C.Rikko); collect and confetti effects from pixelfx (MIT, Patch); battle wipe after Universal Transition Shader (CC0, cashew-olddew). Pixel-render approach after Pixel Plays and LutLight2D.
- **Engine:** Three.js, MIT.
- Code was made for this game. Species cries and footsteps are synthesized in the browser.
