# Team plan: Decode December, 8 Dec 2026 (6:00–11:00 PM)

Design: [DESIGN.md](DESIGN.md). Submission deadline: **11:00 PM**. We submit by **10:50**.

## Roles

With fewer than 4 people, merge roles: 2 people = A+C and B+D; 3 people = A, B+D, C.

| Role | Owns | Files |
|---|---|---|
| **A: Core code** | spelling rule, powers, new entities | `src/systems/Spellbook.ts`, `src/entities/*`, `src/content/index.ts`, `src/entities/Player.ts`, `src/scenes/GameScene.ts` |
| **B: Levels** | 1-3 to 1-6, reskin 1-1/1-2 | `src/levels/world1/*.json`, `src/levels/worlds.ts` |
| **C: Feel and UI** | sound, HUD, theme, juice, title tagline | `src/systems/Sfx.ts`, `src/scenes/HudScene.ts`, `src/config/theme.ts`, `src/core/background.ts`, `src/scenes/BootScene.ts` |
| **D: QA and docs** | testing, README, video | `README.md`, `tests/`, video script |

One owner per file. If you must touch someone else's file, tell them first.

## Timeline

| Time | A: Core | B: Levels | C: Feel/UI | D: QA/Docs |
|---|---|---|---|---|
| 6:00–6:30 | play starter, read `GameScene.ts` | paper-sketch 1-3, 1-4 | `Sfx.ts` skeleton | README skeleton |
| 6:30–8:00 | `Spellbook` + tests, `letter` entity, HOP | 1-3 JSON (stones can be placed before the entity exists; it is skipped with a warning) | `winter` theme, snow, HUD letter slots | play every push |
| **8:00** | **checkpoint: `npm run check` green, HOP playable end to end** | | | |
| 8:00–9:15 | `water` + ICE, `crawl` + TINY, `enemy.smudge` | 1-4, 1-5 | DECODED banner, hitstop, sounds wired | unit tests, `npm run check` |
| **9:15** | **checkpoint: 3 new levels playable, check green** | | | |
| 9:15–10:15 | `runewall` + GHOST, Oracle AI (only if green) | 1-6, reskin 1-1/1-2 | juice pass, title tagline | full playthroughs, README |
| **10:15** | **FEATURE FREEZE: bug fixes only after this** | | | |
| 10:15–10:50 | fix blockers | — | record video | final README, check, submit |

## Cut order if behind

Cut in this order: 1-6 and GHOST → Oracle AI → TINY + crawl.

**Never cut:** Spellbook + HOP + ICE, the Smudge, 2 new levels (1-3, 1-4), sound, README, video.

## Git rules

- Everyone works on `main` with small commits. Before pushing: `git pull --rebase`, then `npm run check`.
- Never commit `.env.local`, `node_modules` or `dist/`.
- Hot spot: `src/content/index.ts`. Only A edits it; others ask A to register their entity.
- Push at least every 30 minutes so nobody's work is stranded.

## Definition of done (per feature)

1. It works in the browser from Level Select, with no console errors.
2. `npm run check` exits 0.
3. It is listed in `README.md`.

## Pre-submission checklist (10:15–10:50)

- [ ] **DECODIFY** on the title screen, browser tab, `package.json`, `README.md` top heading
- [ ] `npm run check` exits 0
- [ ] Fresh tab: play Level 1 to the last level; jumps, restart (`R`), pause work
- [ ] `U` on Level Select unlocks every new level
- [ ] No keys in `src/`; `.env.local` and `node_modules` not committed
- [ ] Oracle: with no AI gateway, the game plays exactly the same
- [ ] README lists levels, words, mechanics, controls, credits, offline AI behaviour
- [ ] Video 2–5 min, audio or captions work, link is public

## Video script (2–5 min)

| Time | Show | Say |
|---|---|---|
| 0:00–0:15 | spell ICE, water freezes | "In Decodify you don't find power-ups. You spell them." |
| 0:15–2:00 | play 1-3 → 1-5 | the rule, a broken word, the Smudge stealing a letter |
| 2:00–3:30 | `Spellbook.ts`, its tests, level JSON, `content/index.ts` | pure rule, unit tests, data-driven entities |
| 3:30–4:30 | Oracle with AI on, then gateway off | fallback riddle, nothing breaks |
| 4:30–5:00 | title + summary | what is original, press `U` to jump to any level |
