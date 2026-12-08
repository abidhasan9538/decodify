# AGENTS.md

Instructions for AI coding agents (Codex, Claude, Cursor, Copilot) working on this repo.

**Handover:** before continuing the build, fixing a bug or playtesting, read
[docs/HANDOVER.md](docs/HANDOVER.md) (current state, open work, engine gotchas, how to drive the game).
Before changing gameplay, read [docs/DESIGN.md](docs/DESIGN.md).

## What this is

**Decodify: Spell It to Survive**, our Decode December 2026 hackathon entry, built on the
Decodify starter (Phaser 3.90 + TypeScript + Vite). Touching letter stones fills a 5-letter
buffer; the longest dictionary word the buffer ends with (`HOP`, `ICE`, `TINY`, `GHOST`) is the
player's power.

## Hard rules (breaking any of these can disqualify us)

1. Keep the name **Decodify**: `index.html` `<title>`, `package.json` `name`, the first heading of
   `README.md`, and the literal `DECODIFY` in `src/scenes/BootScene.ts`. `npm run check` enforces this.
2. Keep the `U` shortcut on Level Select (`src/scenes/LevelSelectScene.ts`) that calls `save.unlockAll`.
3. `npm run check` must exit 0 before every push.
4. API keys live only in `.env.local`. Commit source only: `.env.local`, `node_modules` and `dist/` stay out of git.
5. Every AI feature must work offline: `ask`/`askLines` return `null` on failure, so show fallback
   content first and run model calls in the background, outside the game loop.
6. Third-party assets need a credit line in `README.md`.

## Verify

- `npm run validate` after every level JSON edit.
- `npm run check` is the full gate: identity, secret scan, validate, typecheck, unit tests, build.

## Where things go

| Task | Do this |
|---|---|
| New object type | class in `src/entities/`, then `registerEntity('type', …)` in the PARTICIPANT ZONE of `src/content/index.ts` |
| New level | JSON in `src/levels/world1/` with `"theme": "winter"`, then add it to `src/levels/worlds.ts` |
| Game rules / state | plain TS modules in `src/systems/` with **no Phaser import**, unit-tested in `tests/unit/` |
| HUD changes | listen on the event bus (`src/core/EventBus.ts`); add event types to `GameEvents` in `src/types.ts` |
| Physics numbers | `src/config/physics.ts` (`TUNING`); tune live with `~` |
| Sound | `src/systems/Sfx.ts` (Web Audio synth, no files) |

## Conventions

- Strict TypeScript: precise types, no `any`, no `@ts-ignore`.
- Import with the `@/` alias (`@/systems/Spellbook`).
- Keep `GameScene` about rules; put plumbing in `src/systems/`.
- Register colliders and overlaps once in `create()`.
- Juice (shake, hitstop, flash) is visual only: shake the camera, leave physics bodies alone. Hitstop < 0.15 s, ≤ 3 bright flashes per second.
- Comments explain *why*.
