import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A freezing pool, `w` tiles wide and one tile tall. It kills on contact,
 * unless the player holds ICE: then it is solid ice (see GameScene, where the
 * collider only separates while ICE is active).
 */
export class Water {
  readonly zone: Phaser.GameObjects.Zone;
  private tiles: Phaser.GameObjects.Image[] = [];
  private frozen = false;
  private baseY: number;

  constructor(
    private scene: GameScene,
    x: number,
    y: number,
    widthTiles: number,
  ) {
    const size = GAME.TILE_SIZE;
    const w = Math.max(1, Math.round(widthTiles));
    this.baseY = y;
    // x, y arrive as the centre of the left-most tile.
    const left = x - size / 2;
    const top = y - size / 2;

    for (let i = 0; i < w; i++) {
      const tile = scene.add
        .image(left + size / 2 + i * size, y, TEX.water)
        .setDepth(DEPTH.hazards);
      this.tiles.push(tile);
      this.bob(tile, i);
    }

    // Flush with the tile top, so frozen ice is level with the ground beside it.
    this.zone = scene.add.zone(left + (w * size) / 2, top + size / 2, w * size, size);
    scene.physics.add.existing(this.zone, true);
    scene.groups.water.add(this.zone);
    scene.waters.push(this);
  }

  /** A gentle bob so the surface looks alive. */
  private bob(tile: Phaser.GameObjects.Image, index: number): void {
    this.scene.tweens.add({
      targets: tile,
      y: this.baseY + 2,
      duration: 800,
      delay: index * 120,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Swap the art, sweeping left to right. Physics is handled by GameScene. */
  setFrozen(frozen: boolean, instant = false): void {
    if (frozen === this.frozen) return;
    this.frozen = frozen;
    this.tiles.forEach((tile, i) => {
      const apply = () => {
        this.scene.tweens.killTweensOf(tile);
        tile.setTexture(frozen ? TEX.ice : TEX.water);
        tile.y = this.baseY;
        tile.setScale(1.2, 0.8);
        this.scene.tweens.add({
          targets: tile,
          scaleX: 1,
          scaleY: 1,
          duration: 160,
          ease: 'Back.easeOut',
          onComplete: () => {
            if (!this.frozen) this.bob(tile, i);
          },
        });
      };
      if (instant) apply();
      else this.scene.time.delayedCall(i * 35, apply);
    });
  }
}
