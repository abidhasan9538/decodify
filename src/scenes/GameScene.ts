import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Coin } from '@/entities/Coin';
import type { RuneWall } from '@/entities/Barriers';
import type { Letter } from '@/entities/Letter';
import type { Water } from '@/entities/Water';
import { Smudge } from '@/entities/enemies/Smudge';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import { spellbook, usefulLetters, type SpellChange } from '@/systems/Spellbook';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  /** Freezing pools (solid only while ICE). */
  water: Phaser.Physics.Arcade.StaticGroup;
  /** Crawl slabs (only TINY fits under). */
  crawls: Phaser.Physics.Arcade.StaticGroup;
  /** Rune-walls (GHOST passes through). */
  runewalls: Phaser.Physics.Arcade.StaticGroup;
}

/** How much higher HOP jumps (jump velocity multiplier). See docs/DESIGN.md. */
export const HOP_SCALE = 1.3;

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  /** Spawned by entities while the level builds. */
  letters: Letter[] = [];
  waters: Water[] = [];
  runeWalls: RuneWall[] = [];

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    this.letters = [];
    this.waters = [];
    this.runeWalls = [];
    // Hitstop pauses physics; never let a pause leak into a restart.
    this.physics.resume();
    this.cameras.main.setZoom(1);
    gameState.startLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE, def.backdrop);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      water: this.physics.add.staticGroup(),
      crawls: this.physics.add.staticGroup(),
      runewalls: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const spawn = this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    this.player.on('landed', () => {
      this.burst(this.player.x, this.player.y, 0xffffff, 5, TEX.snowflake);
    });

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();

    // Every (re)start begins with an empty buffer. Stones are permanent, so
    // every puzzle is solvable from here.
    this.applySpell(spellbook.clear(), true);

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    this.player.update(time, delta);
    this.carryRiders();
    this.touchLetters();
    this.growIfRoom();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    // Crawl slabs always block; only TINY is small enough to pass beneath.
    this.physics.add.collider(this.player, this.groups.crawls);
    this.physics.add.collider(this.groups.enemies, this.groups.crawls);

    // Rune-walls block everyone except a GHOST.
    this.physics.add.collider(this.player, this.groups.runewalls, undefined, () => !this.player.ghost);
    this.physics.add.collider(this.groups.enemies, this.groups.runewalls);

    // Water: solid ice while ICE is spelled, deadly otherwise.
    this.physics.add.collider(this.player, this.groups.water, undefined, () => this.iceActive);
    this.physics.add.collider(this.groups.enemies, this.groups.water);
    this.physics.add.overlap(this.player, this.groups.water, () => {
      if (!this.iceActive) this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    sfx.coin();
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping =
      !player.tiny && player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      gameState.addKill();
      player.bounce();
      sfx.stomp();
      gameState.addScore(enemy.points);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (enemy instanceof Smudge) {
      // A Smudge never hurts. It erases your newest letter instead.
      if (!player.hurt(enemy.x, this.time.now)) return;
      sfx.erase();
      this.burst(player.x, player.y - 16, 0x0d0f1a, 10, TEX.ink);
      this.cameras.main.shake(90, 0.004);
      this.applySpell(spellbook.popLast());
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    sfx.hurt();
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    sfx.jump(true);
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    sfx.die();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    sfx.goal();
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------- spelling */

  get iceActive(): boolean {
    return spellbook.word === 'ICE';
  }

  /** Add a letter each time the player steps onto a stone (not every frame). */
  private touchLetters(): void {
    const body = this.player.body;
    const rect = new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
    for (const letter of this.letters) {
      const touching = Phaser.Geom.Intersects.RectangleToRectangle(rect, letter.bounds);
      if (touching && !letter.touching) {
        letter.pulse();
        this.applySpell(spellbook.push(letter.char));
        letter.touching = true;
      } else if (letter.touching) {
        // Re-arm only after stepping off sideways: hopping in place on a stone
        // would otherwise spell "HOOOP" and feel like a bug.
        // The margin covers TINY shrinking the body off the stone's edge.
        const b = letter.bounds;
        letter.touching = rect.right > b.left - 8 && rect.left < b.right + 8;
      }
    }
  }

  /**
   * Apply a spellbook change: powers, feedback, HUD event.
   * `quiet` skips sound and juice (used on level start).
   */
  private applySpell(change: SpellChange, quiet = false): void {
    const word = change.word;
    const player = this.player;

    player.jumpScale = word === 'HOP' ? HOP_SCALE : 1;
    player.ghost = word === 'GHOST';
    if (word === 'TINY') player.setTiny(true);
    // Growing back is deferred to growIfRoom(), so you never get stuck in a crawl.

    const ice = word === 'ICE';
    const wasIce = change.previous === 'ICE';
    for (const water of this.waters) water.setFrozen(ice, quiet);
    for (const wall of this.runeWalls) wall.setPassable(word === 'GHOST');

    const useful = usefulLetters(change.letters);
    for (const letter of this.letters) letter.setUseful(useful.has(letter.char));

    bus.emit('spell:changed', change);
    if (quiet) return;

    if (word && word !== change.previous) {
      this.decodedJuice();
      if (ice) sfx.freeze();
    } else if (change.previous && !word) {
      sfx.broken();
      this.cameras.main.shake(110, 0.004);
      if (wasIce) sfx.freeze();
    } else if (change.reason === 'add') {
      sfx.letter(change.letters.length - 1);
    }
  }

  /** The big moment: a word completes. */
  private decodedJuice(): void {
    sfx.decoded();
    this.burst(this.player.x, this.player.y - 16, 0x4ff0e0, 16);
    // Short hitstop (< 0.15 s) sells the impact without eating input.
    this.physics.pause();
    this.time.delayedCall(80, () => this.physics.resume());
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    cam.setZoom(1);
    this.tweens.add({ targets: cam, zoom: 1.06, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
  }

  /** TINY ended: grow back only when there is headroom. */
  private growIfRoom(): void {
    const player = this.player;
    if (!player.tiny || spellbook.word === 'TINY') return;
    const body = player.body;
    const w = player.spec.body.width;
    const h = player.spec.body.height;
    const x = body.center.x - w / 2;
    const y = body.bottom - h;
    const blockers = this.physics.overlapRect(x, y + 1, w, h - 2, false, true) as Phaser.Physics.Arcade.StaticBody[];
    const blocked = blockers.some((other) => {
      const object = other.gameObject;
      return (
        this.level.solids.contains(object) ||
        this.groups.crawls.contains(object) ||
        (this.groups.runewalls.contains(object) && !player.ghost)
      );
    });
    if (!blocked) player.setTiny(false);
  }

  /* ------------------------------------------------------------ effects */

  private burst(x: number, y: number, tint: number, quantity: number, texture: string = TEX.particle): void {
    const emitter = this.add.particles(x, y, texture, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
