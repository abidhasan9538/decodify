import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { Karma } from '@/systems/Karma';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every level in the world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private static readonly COLUMNS = 3;
  private cards: Card[] = [];
  private selected = 0;
  private judgeMode = false;
  private judgeLight = false;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    // Scene instances are reused on restart (U unlock): drop the old cards.
    this.cards = [];
    const theme = resolveTheme('winter');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 64, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 106, this.judgeLight ? 'Judge preview · light finale enabled' : 'Beat a level to unlock the next one', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#e6f0ff',
        stroke: '#1b2a44',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    let worldIndex = 0;
    for (const world of WORLDS) {
      this.add
        .text(GAME.WIDTH / 2, 168 + worldIndex * 210, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#ffe9a8',
          stroke: '#1b2a44',
          strokeThickness: 4,
        })
        .setOrigin(0.5);

      world.levels.forEach((level, localIndex) => {
        this.createCard(world, level, localIndex, 168 + worldIndex * 210);
      });
      worldIndex += 1;
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        'ARROWS  select    ENTER  play    1-6  quick play    U  unlock all    N  clear run    ESC  back',
        { fontFamily: GAME.MONO, fontSize: '13px', color: '#ffffff', stroke: '#1b2a44', strokeThickness: 4 },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.move(-LevelSelectScene.COLUMNS));
    this.input.keyboard?.on('keydown-DOWN', () => this.move(LevelSelectScene.COLUMNS));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      this.judgeMode = true;
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-J', () => {
      if (this.judgeMode) {
        this.judgeLight = !this.judgeLight;
        this.scene.restart();
      }
    });
    this.input.keyboard?.on('keydown-N', () => {
      save.clearRun();
      gameState.reset();
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(world: World, level: LevelDef, localIndex: number, y: number): void {
    const checkpoint = save.run;
    const unlocked = save.isUnlocked(level.id) && (level.id !== '1-5' || this.judgeMode || new Karma(checkpoint?.karma).allFreed);
    // Three columns, as many rows as needed: six levels no longer fit in one row.
    const width = 250;
    const height = 132;
    const gap = 26;
    const columns = Math.min(LevelSelectScene.COLUMNS, world.levels.length);
    const col = localIndex % LevelSelectScene.COLUMNS;
    const row = Math.floor(localIndex / LevelSelectScene.COLUMNS);
    const total = columns * width + (columns - 1) * gap;
    const x = GAME.WIDTH / 2 - total / 2 + width / 2 + col * (width + gap);
    const cy = y + 86 + row * (height + 18);

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -16, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '21px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 30 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(0, 16, best ? `best  ${best.coins} coins  ·  ${best.score} pts` : 'not played yet', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 18, unlocked ? (checkpoint?.levelId === level.id ? 'RESUME' : 'PLAY') : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, cy, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    const checkpoint = save.run;
    const preview = this.judgeLight && ['1-5', '1-6'].includes(card.level.id);
    if (checkpoint?.levelId === card.level.id && !preview) gameState.resume(checkpoint);
    else gameState.startRun(card.level.id);
    if (preview) {
      gameState.preview = true;
      gameState.karma = new Karma({ kael: 'freed', ysolde: 'freed', rho: 'freed', learnedTheCall: card.level.id === '1-6' });
    }
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
