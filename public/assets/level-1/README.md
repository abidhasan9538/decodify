# Level 1 visual prototype

Put the original runtime exports here. Suggested subfolders are `environment/`, `terrain/`,
`props/`, `characters/`, and `effects/`. Use WebP for painted scenery and PNG or lossless WebP
where the art needs transparency and crisp edges.

Add entries to `LEVEL_ONE_ART` in `src/content/levelOneArt.ts` when files are ready. `file` is
relative to this directory. Give each image or sheet its own `key`. An empty configuration loads
no new files, so the game can run while the art is being made.

## Environment layers

Set `x` and `y` to the bottom-left position in the game, and `width` and `height` to the size
on screen at normal zoom. A 1920×1080 sky can be drawn at 960×540 with `x: 0`, `y: 540`,
`scrollFactor: 0`, `depth: -100`, and `sky: true`. Use higher depths for mountains and ruins.
Start with scroll factors around `0.15` for distant mountains and `0.4` for ruins. Keep physical
terrain at its original scale and position.

An imported layer marked `sky: true` replaces the procedural backdrop when it loads. Give that
image an opaque background and enough coverage for the whole view. Other loaded layers can
also appear over the default backdrop. Choose their depth with the default hills at `-50`,
clouds at `-40`, and terrain at `0` in mind.

## Hero sheet

Use `frameWidth` and `frameHeight` for the exported cell size, and `width` and `height` for the
desired size in game units. `originY` is the foot position divided by the frame height. For
example, feet at row 116 on a 128 px frame use `116 / 128`. Keep the foot position consistent.

The movement clip names are `idle`, `run`, `jump`, and `fall`. Optional clips include `land`,
`hurt`, and `death`. Each clip lists its own frame numbers, frame rate, and optional `repeat`
(`-1` loops). Missing movement clips use the existing hero art. Phaser numbers grid frames from
left to right, then top to bottom.

Future gameplay can call `player.playVisualAction('melee')`, `player.playVisualAction('dodge')`,
or another configured name. The display sprite plays that clip once and then returns to the
current movement pose. These clips are presentation only. Gameplay decides when actions are
allowed and when they affect other objects.

For the separate campaign sheets, copy the manifest entries into `src/content/story-sprites.json`
and place the files under `public/assets/sprites/`. Each entry has `file`, `frameWidth`, `frameHeight`,
`frames`, `frameRate`, and `loop`. Use a role and pose in the filename, such as `vael_idle.png`,
`kael_charge.png`, `hero_melee.png`, `survivor_death.png`, or `fallen-rho_idle.png`. Portraits use
`role_portrait.png`. The game keeps using its built-in textures when an optional sheet is absent.
