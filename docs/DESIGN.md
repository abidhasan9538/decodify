# Decodify: Spell It to Survive (game design)

> In Decodify you don't find power-ups. You **spell** them.

This is the single source of truth for what we are building. If code and this file disagree,
fix one of them in the same commit.

## 1. Pitch

Winter has frozen every word in the Archive. You are **Glyph**, a tiny ink spirit. Glyph-stones
with letters stand all over each level. **The last letters you touched spell your power.**
Touch H, O, P and you can jump much higher. Touch I, C, E and the deadly freezing water turns
into floor. Touch one wrong letter and the word breaks.

Every level is a small decoding puzzle: *which word do I need here, and in what order do I touch
the letters?*

## 2. Core rule

| Rule | Value |
|---|---|
| Letter buffer | the last **5** letters touched; the oldest falls off |
| Active power | the **longest dictionary word the buffer ends with**, or none |
| Dictionary | `HOP`, `ICE`, `TINY`, `GHOST` (none is a suffix of another) |
| Only one power at a time | spelling a new word replaces the old one |
| Glyph-stones | never disappear. A stone adds its letter once per touch; walk off it and back on to add it again |
| Death / `R` restart | the buffer is cleared (stones are permanent, so a level can never softlock) |

Examples (buffer, then active word):
- `H O P` → **HOP**
- `H O P I` → none (the word broke)
- `H O P I C E` → buffer `O P I C E` → **ICE**
- `T I N Y` → **TINY**, then touching `G` → buffer `T I N Y G` → none

The rule lives in a pure module with no Phaser import (`src/systems/Spellbook.ts`), so it is
unit-tested in `tests/unit/spellbook.test.ts`.

## 3. Powers

Measured against the starter physics (`src/config/physics.ts`: gravity 1900, jumpVelocity 650,
maxRun 265, tile 32 px, hero body 16×24):

| Word | Effect | Numbers | Level rule it creates |
|---|---|---|---|
| **HOP** | jump velocity ×1.3 | max height 3.5 → ~5.9 tiles; max gap ~5 → ~7 tiles | walls 5 tiles tall need HOP |
| **ICE** | every `water` pool becomes solid ice. Without ICE, water kills | water pools ≥ 9 tiles wide (no jump crosses them) | water forces ICE |
| **TINY** | hero scale 0.5, body 8×12; cannot stomp enemies | normal body is 24 px tall | `crawl` gaps are 14 px tall: only TINY fits |
| **GHOST** | pass through `runewall`; hero turns translucent | runewalls fill a full column | runewalls force GHOST |

Each power is a small change in existing code: HOP scales `TUNING.jumpVelocity` in `Player`;
ICE toggles a collider vs overlap on the `water` group; TINY uses `setScale` plus body resize;
GHOST is a process callback on the player/runewall collider (`() => !player.ghost`).

## 4. Entities (level JSON `objects`)

All are registered in `src/content/index.ts` with `registerEntity()`. Coordinates are tiles.

| Type | JSON example | Behaviour |
|---|---|---|
| `letter` | `{ "type": "letter", "x": 6, "y": 11, "char": "H" }` | glyph-stone, bobs gently, glows when its letter would complete a word |
| `water` | `{ "type": "water", "x": 12, "y": 12, "w": 9 }` | freezing pool, `w` tiles wide, 1 tall. Kills unless ICE; with ICE it is solid and drawn frozen |
| `runewall` | `{ "type": "runewall", "x": 20, "y": 8, "h": 4 }` | ink wall `h` tiles tall, from row `y` downward. Solid unless GHOST; put solid tiles above it so it cannot be jumped |
| `crawl` | `{ "type": "crawl", "x": 30, "y": 11, "w": 4 }` | slab filling the top 18 px of each tile, leaving a 14 px gap: only TINY passes |
| `enemy.smudge` | `{ "type": "enemy.smudge", "x": 15, "y": 10 }` | see section 5 |
| `npc.oracle` | `{ "type": "npc.oracle", "x": 3, "y": 11, "word": "ICE", "lines": ["Cold makes rivers walkable."] }` | riddle NPC, AI-backed (section 8) |

## 5. Original enemy: the Smudge

An ink blot that patrols like `Walker` (copy `src/entities/enemies/Walker.ts`).

- **Touching it does not hurt you. It erases your newest letter** (`Spellbook.popLast()`), with
  the normal knockback and invulnerability window. Losing a letter can break your word mid-jump.
- Stomp it to destroy it (not possible while TINY).
- Visual: a wobbling blot with one eye. On erase, a black ink splash flies off the letter slot in the HUD.

Each enemy defeated by a stomp adds one to the HUD kill counter. Completing a level carries the
total into the next level. Restarting after a death or restarting manually restores the total from
when the level began. A new run starts at zero.

## 6. Levels

The starter levels 1-1 and 1-2 stay first (reskinned to `winter`, plus one Oracle line each).
New levels teach one idea each, then combine them.

| Id | Name | Teaches | Beat-by-beat |
|---|---|---|---|
| 1-3 | First Word | HOP, breaking a word | Oracle: "Some walls only bow to a bigger leap." H, O, P stones in a row, then a 5-tile wall. After it, a lone `X` stone sits before a second 5-tile wall: touch it and HOP breaks, so you walk back to re-spell. |
| 1-4 | Thin Ice | ICE, switching words | 9-tile water pool (needs ICE). On the far side, a 5-tile wall needs HOP, so you re-spell mid-level. Decoy stones teach suffix matching: `H I C E` still gives ICE. |
| 1-5 | Small Talk | TINY, Smudge | crawl tunnels with stones inside them. Smudges patrol near stone rows and erase letters. Ending: TINY through a crawl into the goal. |
| 1-6 | The Long Word (stretch) | GHOST, everything | runewalls, water, crawl and Smudges together. GHOST is 5 letters, so the whole buffer must be clean. |

Authoring rules:
- Copy `src/levels/world1/_template.json`, set `"theme": "winter"`, add it to `src/levels/worlds.ts`.
- Run `npm run validate` after every edit.
- Every puzzle must be solvable from a cleared buffer (death clears it).
- Put the needed stones **before** the obstacle and in view of it.
- One new idea per screen; a breather after every hard section.

## 7. Feel and polish

Follow `game-feel` tiers (small / medium / large). Every event fires 3+ channels together.

| Event | Tier | Feedback |
|---|---|---|
| touch a stone | small | stone flashes, letter flies to its HUD slot, a pitched blip (pitch rises with buffer length) |
| word completed | large | ~80 ms hitstop, "DECODED: ICE" banner with overshoot ease, chord chime, camera zoom punch, letters glow in the HUD |
| word broken | medium | HUD letters crack and fade, low buzz, small shake |
| Smudge erase | medium | ink splash from the HUD slot, smear sound, knockback |
| ICE on | medium | water freezes left to right, crackle |
| jump / land | small | squash and stretch, snow puff on landing |
| death / goal | large | existing burst + shake, sound |

Rules from the vetted skills:
- Shake uses decaying trauma, never random per-frame jitter.
- Hitstop stays under 0.15 s.
- At most 3 bright flashes per second.
- One palette for everything (`winter` theme).
- Idle motion on stones, Oracle and Smudges.

Audio is synthesized with Web Audio in `src/systems/Sfx.ts` (no audio files). `M` mutes, and the
setting is saved with `SaveManager`. The AudioContext starts on the first key press.

## 8. AI bonus: the Oracle (stretch)

- On level start, `npc.oracle` calls `askLines()` from `src/ai/client.ts` with the level's
  `word`, the death count and the current buffer, asking for 3 short riddle lines that never
  say the word itself.
- It never awaits in the game loop. When lines arrive it calls `Npc.setLines()`.
- **Fallback:** the `lines` from the level JSON are shown immediately and stay if the call
  returns `null` (offline, timeout, bad reply). The game is identical with the gateway off.
- Never hardcode keys; `.env.local` is never committed.

## 9. Visual identity

- Theme `winter`: pale blue sky, white and grey-blue hills, falling snow particles.
- Glyph-stones: dark slate with a glowing cyan letter. The ink spirit hero is dark with a cyan scarf.
- Title keeps **DECODIFY** (the check gate requires it) with the tagline "Spell it to survive".

## 10. Out of scope (do not build)

Word combining, more than 4 words, an inventory, a level editor, a story cutscene, multiple worlds.
