/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

import type { BossId } from '@/config/story';
import type { Ending } from '@/systems/Karma';

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring';
export type CombatAction = 'melee' | 'beam' | 'dodge';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

export interface StoryArena {
  boss: BossId;
  left: number;
  right: number;
  floor: number;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional background for the play scene. */
  backdrop?: BackdropName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /** Story markers use the same tile coordinates as the map. */
  story?: {
    survivorAt?: number;
    bootsAt?: number;
    codexAt?: number;
    wind?: readonly [number, number];
    arena?: StoryArena;
  };
}

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'winter';
export type BackdropName = 'dark-planet' | 'deep-night';

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Falling snow and snowy tiles. */
  snow?: boolean;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'kills:changed': { kills: number };
  'boss:changed': { name: string; health: number; maxHealth: number; cue: string } | null;
  'story:changed': { beamReadyAt: number; beam: boolean; silenceUntil: number };
  'combat:input': CombatAction;
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  /** The letter buffer changed. See src/systems/Spellbook.ts. */
  'spell:changed': {
    letters: string[];
    word: string | null;
    previous: string | null;
    reason: 'add' | 'erase' | 'clear';
  };
  'tuning:changed': { key: string; value: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  nextLevelId?: string;
  ending?: Ending;
}
