import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Two barriers that a word unlocks:
 *
 *  - Crawl: an ink slab filling the top 18 px of each tile in a row, leaving a
 *    14 px gap. Glyph is 24 px tall, so only TINY (12 px) fits underneath.
 *  - RuneWall: a full-height ink pillar that GHOST walks through.
 *
 * Both are plain static bodies in their own groups; GameScene decides when
 * they collide.
 */

const SIZE = GAME.TILE_SIZE;
export const CRAWL_SLAB_HEIGHT = 18;

export class Crawl {
  constructor(scene: GameScene, x: number, y: number, widthTiles: number) {
    const w = Math.max(1, Math.round(widthTiles));
    const left = x - SIZE / 2;
    const top = y - SIZE / 2;

    for (let i = 0; i < w; i++) {
      scene.add.image(left + SIZE / 2 + i * SIZE, y, TEX.crawl).setDepth(DEPTH.platforms);
    }

    const zone = scene.add.zone(left + (w * SIZE) / 2, top + CRAWL_SLAB_HEIGHT / 2, w * SIZE, CRAWL_SLAB_HEIGHT);
    scene.physics.add.existing(zone, true);
    scene.groups.crawls.add(zone);
  }
}

export class RuneWall {
  private tiles: Phaser.GameObjects.Image[] = [];

  constructor(scene: GameScene, x: number, y: number, heightTiles: number) {
    const h = Math.max(1, Math.round(heightTiles));
    const top = y - SIZE / 2;

    for (let i = 0; i < h; i++) {
      const tile = scene.add.image(x, top + SIZE / 2 + i * SIZE, TEX.runewall).setDepth(DEPTH.platforms);
      this.tiles.push(tile);
    }
    // The runes pulse slowly so the wall reads as magical, not as ground.
    scene.tweens.add({
      targets: this.tiles,
      alpha: 0.8,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const zone = scene.add.zone(x, top + (h * SIZE) / 2, SIZE - 8, h * SIZE);
    scene.physics.add.existing(zone, true);
    scene.groups.runewalls.add(zone);
    scene.runeWalls.push(this);
  }

  /** Translucent while the player is a ghost, so they see they can pass. */
  setPassable(passable: boolean): void {
    for (const tile of this.tiles) tile.setTint(passable ? 0x8f7bd8 : 0xffffff);
    this.tiles[0]?.scene.tweens.killTweensOf(this.tiles);
    for (const tile of this.tiles) tile.setAlpha(passable ? 0.35 : 1);
    if (!passable) {
      this.tiles[0]?.scene.tweens.add({
        targets: this.tiles,
        alpha: 0.8,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }
}
