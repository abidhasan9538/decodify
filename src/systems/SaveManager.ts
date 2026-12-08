import { SAVE_KEY } from '@/config/game';
import type { StoryCheckpoint } from '@/systems/GameState';
import { Karma } from '@/systems/Karma';

// The active run has its own key so existing unlocks and bests keep their format.
const RUN_KEY = 'decodify.story-run.v1';

/** Minimal storage interface so the save system is testable in Node. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BestEntry {
  coins: number;
  score: number;
}

export interface SaveData {
  version: 1;
  /** Level ids the player may enter. */
  unlocked: string[];
  /** Personal bests per level id. */
  best: Record<string, BestEntry>;
}

const DEFAULT_UNLOCKED = ['1-1'];

function defaultSave(): SaveData {
  return { version: 1, unlocked: [...DEFAULT_UNLOCKED], best: {} };
}

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Progress persistence. Deliberately boring: one JSON blob, one version field.
 *
 * If you add fields later, bump `version` and extend `migrate()` so old saves
 * keep working instead of silently resetting a participant's progress.
 */
export class SaveManager {
  private data: SaveData;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = this.load();
  }

  private load(): SaveData {
    if (!this.storage) return defaultSave();
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      return this.migrate(JSON.parse(raw) as Partial<SaveData>);
    } catch {
      return defaultSave();
    }
  }

  private migrate(raw: Partial<SaveData>): SaveData {
    if (raw.version !== 1) return defaultSave();
    return {
      version: 1,
      unlocked:
        Array.isArray(raw.unlocked) && raw.unlocked.length > 0
          ? [...new Set([...DEFAULT_UNLOCKED, ...raw.unlocked])]
          : [...DEFAULT_UNLOCKED],
      best: raw.best && typeof raw.best === 'object' ? raw.best : {},
    };
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Private mode / quota — progress simply will not persist.
    }
  }

  get snapshot(): SaveData {
    return {
      version: this.data.version,
      unlocked: [...this.data.unlocked],
      best: { ...this.data.best },
    };
  }

  isUnlocked(levelId: string): boolean {
    return this.data.unlocked.includes(levelId);
  }

  unlock(levelId: string): void {
    if (this.isUnlocked(levelId)) return;
    this.data.unlocked.push(levelId);
    this.persist();
  }

  /** Unlock every provided level id (used by the Level Select judge shortcut). */
  unlockAll(levelIds: string[]): void {
    let changed = false;
    for (const id of levelIds) {
      if (!this.isUnlocked(id)) {
        this.data.unlocked.push(id);
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  bestFor(levelId: string): BestEntry | undefined {
    return this.data.best[levelId];
  }

  recordBest(levelId: string, entry: BestEntry): void {
    const previous = this.data.best[levelId];
    this.data.best[levelId] = {
      coins: Math.max(previous?.coins ?? 0, entry.coins),
      score: Math.max(previous?.score ?? 0, entry.score),
    };
    this.persist();
  }

  get run(): StoryCheckpoint | null {
    try {
      const text = this.storage?.getItem(RUN_KEY);
      if (!text) return null;
      const value = JSON.parse(text) as Partial<StoryCheckpoint>;
      if (!value || typeof value.levelId !== 'string' || !/^1-[1-6]$/.test(value.levelId)) return null;
      const count = (n: number | undefined, fallback: number) =>
        typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : fallback;
      const maxLives = Math.max(3, Math.min(4, count(value.maxLives, 3)));
      return {
        levelId: value.levelId, karma: new Karma(value.karma).snapshot, boots: value.boots === true,
        beam: value.beam === true, maxLives, lives: Math.min(maxLives, count(value.lives, maxLives)),
        kills: count(value.kills, 0), coins: count(value.coins, 0), score: count(value.score, 0),
        respawnTile: typeof value.respawnTile === 'number' && Number.isFinite(value.respawnTile) ? value.respawnTile : undefined,
      };
    } catch {
      return null;
    }
  }

  saveRun(checkpoint: StoryCheckpoint): void {
    if (checkpoint.preview) return;
    try { this.storage?.setItem(RUN_KEY, JSON.stringify(checkpoint)); } catch { /* Private mode. */ }
  }

  clearRun(): void {
    try { this.storage?.removeItem(RUN_KEY); } catch { /* Private mode. */ }
  }

  reset(): void {
    this.clearRun();
    this.data = defaultSave();
    this.persist();
  }
}

export const save = new SaveManager();
