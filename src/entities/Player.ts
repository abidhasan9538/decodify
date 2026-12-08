import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
} as const;

/**
 * The reference character controller.
 *
 * The feel comes from four things working together:
 *   1. acceleration toward a target speed (not instant velocity)
 *   2. a variable-height jump (release early to cut the jump)
 *   3. coyote time (jump shortly after leaving a ledge)
 *   4. a jump buffer (press slightly before landing)
 *
 * All numbers live in src/config/physics.ts and are live-editable with `~`.
 *
 * Want your own hero? Subclass this in src/content/player.ts and override
 * `update()` — see docs/EXTENDING.md.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  private invulnUntil = 0;
  private facing = 1;
  private wasGrounded = true;
  private fallSpeed = 0;

  /** Jump velocity multiplier. HOP sets it above 1. */
  jumpScale = 1;
  /** TINY: half size, can slip under crawl slabs, cannot stomp. */
  tiny = false;
  /** GHOST: drawn translucent; GameScene lets it pass rune-walls. */
  ghost = false;
  /** Visual scale multiplier for squash and stretch (never touches the body). */
  private feet = 29;
  private squashX = 1;
  private squashY = 1;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    // Anchor at the feet so squash, stretch and TINY all keep the feet planted.
    this.feet = spec.body.offsetY + spec.body.height;
    this.setOrigin(0.5, this.feet / 32);
    this.applyScale();
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(TUNING.maxRun * 2.2, TUNING.maxFall);

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- horizontal movement -------------------------------------------
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = dir * TUNING.maxRun;
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    if (dir !== 0) {
      this.facing = dir;
      this.setFlipX(dir < 0);
    }

    // --- jump ------------------------------------------------------------
    // A grounded jump wins. If there is no coyote time left, the subclass gets
    // a chance to spend the press on an air jump instead.
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-TUNING.jumpVelocity * this.jumpScale);
        sfx.jump(this.jumpScale > 1);
        this.squash(0.75, 1.3);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- animation -------------------------------------------------------
    const vx = Math.abs(this.body.velocity.x);
    if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else if (vx > 18) {
      this.play(PLAYER_ANIM.run, true);
    } else {
      this.play(PLAYER_ANIM.idle, true);
    }

    // --- landing -----------------------------------------------------------
    if (onGround && !this.wasGrounded && this.fallSpeed > 260) {
      this.squash(1.3, 0.72);
      sfx.land();
      this.emit('landed', this.fallSpeed);
    }
    this.wasGrounded = onGround;
    this.fallSpeed = Math.max(0, this.body.velocity.y);

    // --- invulnerability blink -------------------------------------------
    const base = this.ghost ? 0.5 : 1;
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : base);

    // --- squash and stretch eases back to rest -----------------------------
    const ease = Math.min(1, dt * 14);
    this.squashX += (1 - this.squashX) * ease;
    this.squashY += (1 - this.squashY) * ease;
    if (Math.abs(this.squashX - 1) < 0.01) this.squashX = 1;
    if (Math.abs(this.squashY - 1) < 0.01) this.squashY = 1;
    this.applyScale();
  }

  /**
   * Squash and stretch are applied through the scale, but the physics body is
   * sized from the *base* scale only (see applyScale), so collisions never wobble.
   */
  squash(x: number, y: number): void {
    this.squashX = x;
    this.squashY = y;
    this.applyScale();
  }

  /** Grow or shrink for TINY. The sprite is anchored at its feet, so they stay put. */
  setTiny(tiny: boolean): void {
    if (tiny === this.tiny) return;
    this.tiny = tiny;
    this.squash(tiny ? 1.4 : 0.7, tiny ? 0.6 : 1.4);
  }

  /** The current body height in px (for "is there room to grow?" checks). */
  fullHeight(): number {
    return this.spec.body.height;
  }

  /**
   * Scale = size (TINY) x squash. The body is resized to cancel the squash,
   * so the hitbox only ever reflects the base size and never wobbles.
   */
  private applyScale(): void {
    const base = this.tiny ? 0.5 : 1;
    const sx = base * this.squashX;
    const sy = base * this.squashY;
    const body = this.body;
    const oldW = body.width;
    const oldH = body.height;
    const w = this.spec.body.width * base;
    const h = this.spec.body.height * base;

    this.setScale(sx, sy);
    // Arcade multiplies source size and offset by the sprite scale, so feed it
    // unscaled numbers. The offsets keep the body centred and its bottom on the feet.
    body.setSize(w / sx, h / sy, false);
    body.setOffset(16 - w / 2 / sx, this.feet - h / sy);
    // Arcade only refreshes its cached scale (and so width/height) in
    // preUpdate; sync it now so the rest of this frame sees the real size.
    body.updateBounds();

    // Keep the feet and centre where they are for the rest of this frame. The
    // previous-frame positions move too, so postUpdate does not read the
    // resize as motion and drag the sprite with it.
    const dx = (oldW - body.width) / 2;
    const dy = oldH - body.height;
    if (dx !== 0 || dy !== 0) {
      for (const v of [body.position, body.prev, body.prevFrame]) {
        v.x += dx;
        v.y += dy;
      }
    }
    body.updateCenter();
  }

  /** A stomp bounce. Refills the jump so chaining feels good. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
  }

  /**
   * Extension hook for extra air jumps.
   *
   * The default does nothing. Override it in a `Player` subclass, apply your
   * own upward velocity, and return `true` when you have handled the press.
   * See docs/CHALLENGES.md, challenge 8.
   */
  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
  }

  /**
   * Take a hit. Returns false when still invulnerable (nothing happened).
   */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.invulnUntil = time + TUNING.invulnMs;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);

    this.setTint(0xff8a8a);
    this.scene.time.delayedCall(150, () => this.clearTint());
    return true;
  }

  /** Death animation. The scene decides when to restart. */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -260);
    this.body.setAllowGravity(true);
    this.play(PLAYER_ANIM.hurt, true);
    this.setTint(0xff6b6b);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 48,
      duration: 550,
      delay: 120,
    });
  }
}
