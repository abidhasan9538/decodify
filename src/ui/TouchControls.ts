import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { input } from '@/systems/InputManager';
import type { CombatAction } from '@/types';

/**
 * On-screen controls for touch devices.
 *
 * They talk to the same InputManager as the keyboard, so the player code does
 * not know or care which one is in use. Add buttons here for new actions.
 */
export class TouchControls {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {
    scene.input.addPointer(3);

    this.makeButton(76, GAME.HEIGHT - 76, 38, '◀', 'left');
    this.makeButton(168, GAME.HEIGHT - 76, 38, '▶', 'right');
    this.makeButton(GAME.WIDTH - 84, GAME.HEIGHT - 92, 46, '⤒', 'jump');
    this.makeAction(GAME.WIDTH - 189, GAME.HEIGHT - 68, 'X', 'melee');
    this.makeAction(GAME.WIDTH - 264, GAME.HEIGHT - 68, 'V', 'dodge');
    this.makeAction(GAME.WIDTH - 186, GAME.HEIGHT - 145, 'C', 'beam');
  }

  private makeAction(x: number, y: number, label: string, action: CombatAction): void {
    const circle = this.scene.add.circle(x, y, 29, 0x172039, 0.67).setStrokeStyle(2, 0xffffff, 0.25)
      .setDepth(DEPTH.hud).setInteractive();
    const glyph = this.scene.add.text(x, y, label, { fontFamily: GAME.FONT, fontSize: '20px' })
      .setOrigin(0.5).setDepth(DEPTH.hud);
    circle.on('pointerdown', () => bus.emit('combat:input', action));
    this.objects.push(circle, glyph);
  }

  private makeButton(
    x: number,
    y: number,
    radius: number,
    glyph: string,
    action: 'left' | 'right' | 'jump',
  ): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0xffffff, 0.16)
      .setStrokeStyle(2, 0xffffff, 0.35)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.8)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(0xffffff, down ? 0.34 : 0.16);
    };

    circle.on('pointerdown', () => press(true));
    circle.on('pointerup', () => press(false));
    circle.on('pointerout', () => press(false));
    circle.on('pointerupoutside', () => press(false));

    this.objects.push(circle, label);
  }

  destroy(): void {
    input.setTouch('left', false);
    input.setTouch('right', false);
    input.setTouch('jump', false);
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }
}
