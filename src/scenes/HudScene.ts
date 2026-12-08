import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { BUFFER_SIZE, candidates } from '@/systems/Spellbook';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private killsText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private slots: Phaser.GameObjects.Rectangle[] = [];
  private slotText: Phaser.GameObjects.Text[] = [];
  private powerText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.killsText = this.add
      .text(260, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 150, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.createSpellHud();
    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('kills:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('spell:changed', (change) => this.onSpell(change)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  /* ---------------------------------------------------------- spelling */

  private createSpellHud(): void {
    // Scene instances are reused on restart: drop the previous run's objects.
    this.slots = [];
    this.slotText = [];
    const size = 34;
    const gap = 8;
    const y = 82;
    const total = BUFFER_SIZE * size + (BUFFER_SIZE - 1) * gap;
    const left = GAME.WIDTH / 2 - total / 2 + size / 2;

    this.add
      .rectangle(GAME.WIDTH / 2, y + 4, total + 210, 62, 0x0b1220, 0.45)
      .setDepth(DEPTH.hud - 1);

    for (let i = 0; i < BUFFER_SIZE; i++) {
      const x = left + i * (size + gap);
      const slot = this.add
        .rectangle(x, y, size, size, 0x1d2436, 0.95)
        .setStrokeStyle(2, 0x4ff0e0, 0.35)
        .setDepth(DEPTH.hud);
      const text = this.add
        .text(x, y, '', { fontFamily: GAME.MONO, fontSize: '20px', fontStyle: 'bold', color: '#d9fffb' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      this.slots.push(slot);
      this.slotText.push(text);
    }

    this.powerText = this.add
      .text(left - size / 2 - 14, y, 'NO POWER', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#9fb4cc',
        align: 'right',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.hintText = this.add
      .text(left + total - size / 2 + 14, y, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#7fa3c4',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 12, GAME.HEIGHT - 10, 'M  mute', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffffff',
      })
      .setOrigin(1, 1)
      .setAlpha(0.45)
      .setDepth(DEPTH.hud);

    this.banner = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 40, '', {
        fontFamily: GAME.FONT,
        fontSize: '56px',
        fontStyle: 'bold',
        color: '#e9fffd',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setShadow(0, 0, '#4ff0e0', 18, true, true)
      .setDepth(DEPTH.hud + 5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 + 10, '', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud + 5)
      .setAlpha(0);
  }

  private onSpell(change: {
    letters: string[];
    word: string | null;
    previous: string | null;
    reason: 'add' | 'erase' | 'clear';
  }): void {
    const { letters, word, previous, reason } = change;
    // Right-align the letters so the newest is always in the last slot.
    const offset = BUFFER_SIZE - letters.length;
    const wordStart = word ? letters.length - word.length : letters.length;

    for (let i = 0; i < BUFFER_SIZE; i++) {
      const index = i - offset;
      const char = index >= 0 ? letters[index] : '';
      const inWord = index >= wordStart && index >= 0;
      this.slotText[i].setText(char).setColor(inWord ? '#0b1220' : '#d9fffb');
      this.slots[i]
        .setFillStyle(inWord ? 0x4ff0e0 : 0x1d2436, 0.95)
        .setStrokeStyle(2, 0x4ff0e0, inWord ? 1 : 0.35);
    }

    this.powerText.setText(word ? `POWER  ${word}` : 'NO POWER').setColor(word ? '#4ff0e0' : '#9fb4cc');
    const next = candidates(letters);
    this.hintText.setText(next.length > 0 && !word ? `→ ${next.join(' / ')}` : '');

    if (reason === 'clear') return;

    const newest = this.slotText[BUFFER_SIZE - 1];
    const newestSlot = this.slots[BUFFER_SIZE - 1];
    if (reason === 'add') {
      this.tweens.killTweensOf([newest, newestSlot]);
      newest.setScale(1.8);
      newestSlot.setScale(1.2);
      this.tweens.add({ targets: [newest, newestSlot], scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
    if (reason === 'erase') {
      this.inkSplash(newestSlot.x, newestSlot.y);
    }

    if (word && word !== previous) this.showBanner(`DECODED: ${word}`, POWER_TEXT[word] ?? '');
    else if (previous && !word) this.crackSlots();
  }

  private showBanner(title: string, subtitle: string): void {
    this.tweens.killTweensOf([this.banner, this.bannerSub]);
    this.banner.setText(title).setAlpha(1).setScale(0.4);
    this.bannerSub.setText(subtitle).setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.bannerSub, alpha: 1, duration: 200, delay: 150 });
    this.tweens.add({
      targets: [this.banner, this.bannerSub],
      alpha: 0,
      y: '-=12',
      delay: 1100,
      duration: 380,
      onComplete: () => {
        this.banner.y = GAME.HEIGHT / 2 - 40;
        this.bannerSub.y = GAME.HEIGHT / 2 + 10;
      },
    });
  }

  /** The word broke: the slots flash red and shiver. */
  private crackSlots(): void {
    for (const slot of this.slots) {
      slot.setStrokeStyle(2, 0xff4d6d, 1);
      this.tweens.add({ targets: slot, x: slot.x + 3, duration: 40, yoyo: true, repeat: 3 });
    }
    this.time.delayedCall(260, () => {
      for (const slot of this.slots) slot.setStrokeStyle(2, 0x4ff0e0, 0.35);
    });
  }

  private inkSplash(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const drop = this.add.circle(x, y, 3 + Math.random() * 4, 0x0d0f1a).setDepth(DEPTH.hud + 1);
      const angle = Math.random() * Math.PI * 2;
      const dist = 20 + Math.random() * 30;
      this.tweens.add({
        targets: drop,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.3,
        duration: 420,
        ease: 'Cubic.easeOut',
        onComplete: () => drop.destroy(),
      });
    }
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    this.killsText.setText(`KILLS ${gameState.kills}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}

const POWER_TEXT: Record<string, string> = {
  HOP: 'You can leap tall walls',
  ICE: 'Freezing water turns to floor',
  TINY: 'Small enough for any crack',
  GHOST: 'Rune-walls cannot hold you',
};
