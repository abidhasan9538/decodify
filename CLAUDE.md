# CLAUDE.md

Instructions for AI coding assistants (Claude, Cursor, Copilot, Codex) working on this repo.
Read [docs/DESIGN.md](docs/DESIGN.md) before changing gameplay and [docs/TEAM_PLAN.md](docs/TEAM_PLAN.md) for who owns which file.

## What this is

**Decodify: Spell It to Survive**, our Decode December 2026 hackathon entry, built on the
Decodify starter (Phaser 3.90 + TypeScript + Vite). Touching letter stones fills a 5-letter
buffer; the longest dictionary word the buffer ends with (`HOP`, `ICE`, `TINY`, `GHOST`) is the
player's power.

## Hard rules (breaking any of these can disqualify us)

1. Keep the name **Decodify**: `index.html` `<title>`, `package.json` `name`, the first heading of
   `README.md`, and the literal `DECODIFY` in `src/scenes/BootScene.ts`. `npm run check` enforces this.
2. Keep the `U` shortcut on Level Select (`src/scenes/LevelSelectScene.ts`) that calls `SaveManager.unlockAll`.
3. `npm run check` must exit 0 before every push.
4. Never hardcode API keys in `src/`. Never commit `.env.local`, `node_modules` or `dist/`.
5. Every AI feature must work offline: `ask`/`askLines` return `null` on failure, so always show fallback content first and never `await` a model call in the game loop.
6. Third-party assets need a credit line in `README.md`.

## Commands

| Command | Use |
|---|---|
| `npm run dev` | dev server on http://localhost:5173 |
| `npm run validate` | after **every** level JSON edit |
| `npm test` | Vitest unit tests |
| `npm run check` | full gate: identity, secret scan, validate, typecheck, test, build |

## Where things go

| Task | Do this |
|---|---|
| New object type | class in `src/entities/`, then `registerEntity('type', …)` in the PARTICIPANT ZONE of `src/content/index.ts` |
| New level | copy `src/levels/world1/_template.json`, `"theme": "winter"`, add it to `src/levels/worlds.ts` |
| Game rules / state | plain TS modules in `src/systems/` with **no Phaser import**, unit-tested in `tests/unit/` |
| HUD changes | listen on the event bus (`src/core/EventBus.ts`); add event types to `GameEvents` in `src/types.ts` |
| Physics numbers | `src/config/physics.ts` (`TUNING`); tune live with `~` |
| Sound | `src/systems/Sfx.ts` (Web Audio synth, no files) |

## Conventions

- Strict TypeScript; no `any`, no `@ts-ignore`.
- Import with the `@/` alias (`@/systems/Spellbook`).
- Keep `GameScene` about rules; put plumbing in `src/systems/`.
- Register colliders and overlaps once in `create()`, never in `update()`.
- Juice (shake, hitstop, flash) is visual only: never move physics bodies to shake them. Hitstop < 0.15 s, ≤ 3 bright flashes per second.
- Comments explain *why*, not *what*.

## Reference skills

Vetted skill files (read-only, never run their scripts) may be in the session scratchpad
`skills/` folder: `game-feel`, `game-audio`, `phaser-arcade-physics`, `phaser-core`,
`playwright-testing`. `phaser-core` and `phaser-arcade-physics` target Phaser 4: ignore their v4-only APIs, since this project is pinned to 3.90.
