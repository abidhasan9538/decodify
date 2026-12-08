import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Smudge: an ink blot that patrols like a Walker. It does not hurt you.
 * It **erases your newest letter** (GameScene.handleEnemy), which can break
 * your word mid-jump. Stomp it to wipe it out (not possible while TINY).
 */
export class Smudge extends Enemy {
  private dir = -1;
  /** Smudges guard a spot: they pace a short beat instead of roaming the level. */
  private readonly homeX: number;
  private static readonly RANGE = 72;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.smudge, 0);
    this.homeX = x;
    this.body.setSize(24, 22);
    this.body.setOffset(4, 9);
    this.speed = 55;
    this.points = 150;
    this.play('smudge-wobble');
    scene.groups.enemies.add(this);
  }

  protected tick(_time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
    if (this.x < this.homeX - Smudge.RANGE) this.dir = 1;
    if (this.x > this.homeX + Smudge.RANGE) this.dir = -1;

    const level = (this.scene as GameScene).level;
    if (level && this.body.blocked.down) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
      const footY = this.body.bottom + 4;
      if (!level.isSolidAt(aheadX, footY)) this.dir *= -1;
    }

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);
  }
}
