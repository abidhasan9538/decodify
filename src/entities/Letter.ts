import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A glyph-stone. Touching it adds its letter to the spellbook.
 *
 * Stones never disappear, so a level can never softlock: walk off a stone and
 * back on to add its letter again. GameScene does the touch detection each
 * frame (`touching` tracks whether the player was already on it).
 */
export class Letter extends Phaser.GameObjects.Container {
  readonly char: string;
  readonly bounds: Phaser.Geom.Rectangle;
  touching = false;

  private glyph: Phaser.GameObjects.Text;
  private stone: Phaser.GameObjects.Image;
  private useful = false;

  constructor(scene: GameScene, x: number, y: number, char: string) {
    super(scene, x, y);
    this.char = char.trim().charAt(0).toUpperCase() || '?';

    // The stone stands on the floor of its tile (the tile centre is y).
    this.stone = scene.add.image(0, -4, TEX.stone);
    this.glyph = scene.add
      .text(0, -3, this.char, {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#7ffcef',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, '#4ff0e0', 8, false, true);
    this.add([this.stone, this.glyph]);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);

    this.bounds = new Phaser.Geom.Rectangle(x - 12, y - 20, 24, 36);
    scene.letters.push(this);

    // Idle motion: the glyph floats, offset per stone so rows do not bob in sync.
    scene.tweens.add({
      targets: this.glyph,
      y: -7,
      duration: 900,
      delay: (x * 37) % 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Brighten stones whose letter moves you toward a word. */
  setUseful(useful: boolean): void {
    if (useful === this.useful) return;
    this.useful = useful;
    this.glyph.setColor(useful ? '#d9fffb' : '#5fa9a3');
    this.glyph.setShadow(0, 0, useful ? '#4ff0e0' : '#000000', useful ? 10 : 0, false, true);
    this.stone.setAlpha(useful ? 1 : 0.8);
  }

  /** Feedback when touched: a squash on the stone and a pop on the glyph. */
  pulse(): void {
    this.scene.tweens.killTweensOf(this.stone);
    this.stone.setScale(1.15, 0.85);
    this.scene.tweens.add({
      targets: this.stone,
      scaleX: 1,
      scaleY: 1,
      duration: 220,
      ease: 'Back.easeOut',
    });
    const ghost = this.scene.add
      .text(this.x, this.y - 8, this.char, {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: ghost,
      y: ghost.y - 36,
      alpha: 0,
      scale: 1.8,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => ghost.destroy(),
    });
  }
}
