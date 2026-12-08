import { askLines } from '@/ai/client';
import { Npc } from '@/entities/Npc';
import type { GameScene } from '@/scenes/GameScene';
import { cleanRiddles } from '@/systems/riddles';
import type { SpawnSpec } from '@/types';

/**
 * The Oracle: an NPC who gives a riddle for the word a level needs.
 *
 * AI bonus track, built to fail safe:
 *  1. the hand-written riddle from level JSON is shown immediately;
 *  2. a model is asked for fresh riddles in the background (never awaited in
 *     the game loop); `askLines` returns null on any failure or timeout;
 *  3. only a clean reply replaces the lines, and it is cached per level so a
 *     restart does not ask again.
 * With no gateway configured the game is identical.
 */

const cache = new Map<string, string[]>();
// Ask once per level and word per session: a failed call (no gateway, offline)
// is not retried on every restart, so the fallback riddle simply stays.
const asked = new Set<string>();

export function createOracle(scene: GameScene, spec: SpawnSpec): Npc {
  const word = String(spec.word ?? '').toUpperCase();
  const fallback = Array.isArray(spec.lines) ? spec.lines.map(String) : ['Letters are power here.'];
  const key = `${scene.levelDef.id}:${word}`;

  const npc = new Npc(scene, spec.x, spec.y, { name: 'Oracle', lines: cache.get(key) ?? fallback });
  npc.setTint(0xb9a6ff);

  if (import.meta.env.VITE_AI_ENABLED === 'true' && word && !cache.has(key) && !asked.has(key)) {
    asked.add(key);
    const prompt =
      `You are the Oracle in a winter platformer where players spell words to gain powers. ` +
      `Write exactly 3 short riddle lines (max 12 words each) hinting at the word "${word}" ` +
      `without ever writing it. One line per riddle, no numbering, no quotes.`;
    void askLines(prompt, { temperature: 0.9 })
      .then((lines) => {
        const riddles = cleanRiddles(lines, word);
        if (!riddles) return;
        cache.set(key, riddles);
        if (npc.active) npc.setLines(riddles);
      })
      .catch(() => undefined);
  }

  return npc;
}
