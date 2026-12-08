import { bus } from '@/core/EventBus';
import { Karma, type KarmaProgress } from '@/systems/Karma';

export interface StoryCheckpoint {
  levelId: string;
  karma: KarmaProgress;
  boots: boolean;
  beam: boolean;
  lives: number;
  maxLives: number;
  kills: number;
  coins: number;
  score: number;
  respawnTile?: number;
  preview?: boolean;
}

/**
 * Run state that must survive a scene restart: lives, coins, score, kills.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  maxLives = 3;
  karma = new Karma();
  boots = false;
  beam = false;
  respawnTile?: number;
  preview = false;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  kills = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';
  private killsAtLevelStart = 0;

  startRun(levelId: string): void {
    this.reset();
    // A judge can enter a late level with the tools that level requires.
    this.boots = ['1-3', '1-4', '1-5', '1-6'].includes(levelId);
    this.beam = this.boots;
    this.startLevel(levelId);
  }

  resume(checkpoint: StoryCheckpoint): void {
    this.reset();
    this.karma = new Karma(checkpoint.karma);
    this.boots = checkpoint.boots;
    this.beam = checkpoint.beam;
    this.maxLives = checkpoint.maxLives;
    this.lives = checkpoint.lives > 0 ? checkpoint.lives : this.maxLives;
    this.kills = checkpoint.kills;
    this.coins = checkpoint.coins;
    this.score = checkpoint.score;
    this.startLevel(checkpoint.levelId);
    this.respawnTile = checkpoint.respawnTile;
    this.preview = checkpoint.preview === true;
  }

  get checkpoint(): StoryCheckpoint {
    return {
      levelId: this.currentLevelId, karma: this.karma.snapshot, boots: this.boots, beam: this.beam,
      lives: this.lives, maxLives: this.maxLives, kills: this.killsAtLevelStart, coins: this.coins, score: this.score,
      respawnTile: this.respawnTile,
      preview: this.preview,
    };
  }

  /** Begin a level or retry the current level. */
  startLevel(levelId: string): void {
    const restarting = levelId === this.currentLevelId;
    this.currentLevelId = levelId;
    this.levelCoins = 0;

    // A retry respawns enemies, so only keep kills earned before this level.
    if (restarting) this.setKills(this.killsAtLevelStart);
    else {
      this.killsAtLevelStart = this.kills;
      this.respawnTile = undefined;
    }
  }

  addKill(): void {
    this.setKills(this.kills + 1);
  }

  private setKills(kills: number): void {
    if (this.kills === kills) return;
    this.kills = kills;
    bus.emit('kills:changed', { kills });
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  restoreLife(): void {
    this.lives = Math.min(this.maxLives, this.lives + 1);
    bus.emit('lives:changed', { lives: this.lives });
  }

  reset(): void {
    this.lives = 3;
    this.maxLives = 3;
    this.karma = new Karma();
    this.boots = false;
    this.beam = false;
    this.respawnTile = undefined;
    this.preview = false;
    this.coins = 0;
    this.score = 0;
    this.kills = 0;
    this.killsAtLevelStart = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
  }
}

export const gameState = new GameState();
