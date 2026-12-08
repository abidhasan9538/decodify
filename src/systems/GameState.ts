import { bus } from '@/core/EventBus';

/**
 * Run state that must survive a scene restart: lives, coins, score, kills.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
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
    this.startLevel(levelId);
  }

  /** Begin a level or retry the current level. */
  startLevel(levelId: string): void {
    const restarting = levelId === this.currentLevelId;
    this.currentLevelId = levelId;
    this.levelCoins = 0;

    // A retry respawns enemies, so only keep kills earned before this level.
    if (restarting) this.setKills(this.killsAtLevelStart);
    else this.killsAtLevelStart = this.kills;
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

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.kills = 0;
    this.killsAtLevelStart = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
  }
}

export const gameState = new GameState();
