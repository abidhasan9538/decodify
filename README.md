# Decodify: Spell It to Survive

**To Me, My Fallen** follows a stranded explorer restoring the names Vael erased.

> In Decodify you don't find power-ups. You **spell** them.

Our entry for the **Decode December 2026 Online Preliminary Hackathon**, built on the Decodify
platformer starter (Phaser 3 + TypeScript + Vite).

Winter has frozen every word in the Archive. You are **Glyph**, a tiny ink spirit. Glyph-stones
with letters stand all over each level, and **the last letters you touched spell your power**.
Touch H, O, P to jump higher. Touch I, C, E to freeze deadly water into floor. Touch one wrong
letter and the word breaks.

Full design: [docs/DESIGN.md](docs/DESIGN.md) · Team plan: [docs/TEAM_PLAN.md](docs/TEAM_PLAN.md)

## Quick start

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

Open the printed URL, press **Enter** twice to reach Level 1. On Level Select, press **`U`** to unlock every level.

## Controls

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or Left / Right |
| Navigate Level Select | arrow keys, `Enter` to play, `1`-`9` quick play |
| Jump | `Space`, `W`, `Z`, or Up |
| Melee / dodge | `X` / `V` (or Shift) |
| Gaze Beam | `C` after defeating Kael |
| Dialogue | `Enter` to advance, `Esc` to skip, or use the on-screen buttons |
| Free a Hollow / Consume it | `F` / `C`, or select **FREE** / **CONSUME** on the choice screen |
| Pause | `Esc` or `P` (then `Q` to quit to Level Select) |
| Restart level (clears your letters) | `R` |
| Mute / unmute sound | `M` |
| Unlock all levels (Level Select) | `U` |
| Preview the light finale (Level Select after `U`) | Toggle `J`, then select `1-6` |
| Clear the current run checkpoint (Level Select) | `N` |
| Physics tuning panel | `~` (backtick) |
| Erase saved progress | `R` twice on the title screen |

## How spelling works

- Touching a glyph-stone adds its letter to a 5-letter buffer (shown in the HUD). The oldest letter falls off.
- Your power is the **longest word your buffer ends with**. `H O P` gives HOP; `H I C E` still gives ICE.
- Stones never disappear: step off and back on to use one again. Dying or pressing `R` clears the buffer.

| Word | Power |
| :--- | :--- |
| **HOP** | jump 1.3x higher: clears walls 5 tiles tall |
| **ICE** | freezing water freezes into solid floor (without ICE it kills you) |
| **TINY** | shrink to half size and slip under crawl slabs; you cannot stomp while tiny, and you grow back once a new word replaces TINY and there is headroom |
| **GHOST** | turn translucent and walk through ink rune-walls |

The HUD shows your 5 letter slots, the active power, and which words your newest letters could still
become (`→ HOP / GHOST`), so the rule teaches itself. Completing a word triggers a short hitstop, a
chime, a camera punch-in and a **DECODED** banner; breaking one cracks the slots with a buzz.

The HUD also counts defeated enemies and bosses. Kills carry into the next level. Restarting a
level restores the count you had when you entered it, and a new run starts at zero.

## Levels

| Id | Name | What's new |
| :--- | :--- | :--- |
| 1-1 | Crash Landing | Learn HOP and melee, then meet a wounded survivor as the sky darkens. |
| 1-2 | The Disturbance | Find antigravity boots, double-jump across the break, then fight Kael. |
| 1-3 | The Drowned Reach | HOP through the ruins, freeze black water, and face Ysolde beneath a planet. |
| 1-4 | The Severed Wind | Cross the pools, use GHOST and TINY, and face Rho. |
| 1-5 | The Hollow Archive | Optional Level 4.5. Follow a TINY and HOP puzzle to the Nullcodex. |
| 1-6 | The Long Dark | Use the four powers to reach Vael. Deliver the final blow with the Gaze Beam. |

The game saves the latest run checkpoint in the browser. Choose **Resume** on its card to keep
the run's locked choices. Free all three Hollows to visit the Archive, then read the Nullcodex to
unlock the light ending. Direct judge entry into the finale defaults to dark. Pressing `N` clears
the active run and keeps level unlocks and best scores.

## Custom mechanics and entities

| Name | What it does | Code |
| :--- | :--- | :--- |
| Spellbook | pure, unit-tested rule that turns your letter buffer into a power | `src/systems/Spellbook.ts` |
| Glyph-stone (`letter`) | adds its letter to your buffer; stones that fit a word you could still spell glow brighter | `src/entities/Letter.ts` |
| Freezing water (`water`) | kills you, unless you hold ICE; freezes tile by tile | `src/entities/Water.ts` |
| Crawl gap (`crawl`) | a low slab only TINY fits under | `src/entities/Barriers.ts` |
| Rune-wall (`runewall`) | only GHOST passes | `src/entities/Barriers.ts` |
| **Smudge** (`enemy.smudge`) | original enemy: touching it erases your newest letter instead of hurting you; stomp it first | `src/entities/enemies/Smudge.ts` |
| Oracle (`npc.oracle`) | gives a riddle for the word you need (AI or hand-written) | `src/content/oracle.ts` |
| Synth audio | every sound effect and the music-box loop are made with Web Audio, no files | `src/systems/Sfx.ts` |
| Juice | hitstop, DECODED banner, squash and stretch, shake, ink and snow particles, falling snow | `src/scenes/GameScene.ts`, `HudScene.ts` |
| Winter theme | snowy tiles, palette and snowfall for every level and menu | `src/config/theme.ts`, `src/core/background.ts` |

## Offline AI behaviour (bonus track)

With `VITE_AI_ENABLED=true` in `.env.local`, the Oracle can ask an OpenAI-compatible `/v1` endpoint (via `src/ai/client.ts`) for a fresh riddle
about the level's word. Its hand-written riddle from the level JSON appears immediately and stays
if the call fails, times out, or no gateway is configured. The call is never awaited in the game
loop; replies pass through `cleanRiddles` (`src/systems/riddles.ts`, unit-tested), which drops lines
that are too long or give the answer away, and are cached per level. **The game plays identically with AI
switched off.** No API keys are stored in the repo; configure `.env.local` (never committed) as in [docs/AI.md](docs/AI.md).

## Credits

- Starter kit: [Decodify Starter](https://github.com/Forkship/Decodify_Starter) by the Decode December organizers.
- Engine: [Phaser 3](https://phaser.io) (MIT).
- Art: procedural canvas art from the starter, extended by our team.
- Bosses, spirit allies, portraits, the Nullcodex, and combat effects: original Decodify sprite handoff supplied by the team.
- Audio: synthesized at runtime with the Web Audio API; no audio files.
- Built with help from AI coding assistants, as allowed by the rules.

## Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run check` | Decodify identity check, secret scan, `validate`, `typecheck`, `test`, `build` |
| `npm run validate` | validate every level JSON |
| `npm test` | Vitest unit tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | build static files into `dist/` |
| `npm run preview` | serve the production build |
| `npm run test:e2e` | Playwright smoke test (`npx playwright install chromium` once) |

## Project map

```text
src/
  systems/Spellbook.ts    letter buffer -> active word (pure, unit-tested)
  systems/riddles.ts      filter for AI riddles (pure, unit-tested)
  systems/Sfx.ts          Web Audio synth sound effects and music
  entities/               Player, Walker, Coin, Npc, Goal, ... + our entities
  content/index.ts        entity registrations (level JSON "type" -> class)
  levels/                 worlds.ts + world1/*.json
  scenes/                 Boot, Title, LevelSelect, Game, HUD, Pause, Result
  config/                 physics tuning, themes, game constants
  ai/client.ts            optional OpenAI-compatible client
docs/                     DESIGN.md, TEAM_PLAN.md + starter guides
tests/unit/               Vitest tests
```

## For judges

On Level Select press **`U`** to unlock every level. The starter's original guides are still in
`docs/` (CHALLENGES, EXTENDING, LEVEL_FORMAT, AI, TUNING, ASSETS, CHARACTERS).
