import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import {
  STORY_COLOURS,
  STORY_TIMING,
  TRUE_NAMES,
  type DialogueLine,
  type Speaker,
} from '@/config/story';
import type { Hollow, Verdict } from '@/systems/Karma';
import { storySheet, storyTexture } from '@/content/storyArt';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';

const SPEAKER_COLOR: Record<Speaker, number> = {
  Survivor: STORY_COLOURS.paper,
  Hero: STORY_COLOURS.hero,
  Vael: STORY_COLOURS.corruption,
  Spirit: STORY_COLOURS.gold,
  Nullcodex: STORY_COLOURS.gold,
};

/** Non-blocking overlay with one exit path for keyboard, pointer and scene cleanup. */
export class StoryModal {
  private panel?: Phaser.GameObjects.Container;
  private keyInput?: (event: KeyboardEvent) => void;
  private afterClose?: () => void;
  private enableInputAt = 0;

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', this.onKeyDown, true);
    });
  }

  get open(): boolean {
    return !!this.panel;
  }

  dialogue(
    lines: readonly DialogueLine[],
    done: () => void,
    finalPauseMs = 0,
    portraitKey?: string,
  ): void {
    if (this.open) return;
    const panel = this.show(done);
    const portrait = this.scene.add.text(102, 350, '', { fontFamily: GAME.MONO, fontSize: '27px' });
    const image = this.scene.add.image(116, 377, '__DEFAULT').setVisible(false);
    const title = this.scene.add.text(150, 342, '', {
      fontFamily: GAME.FONT,
      fontSize: '22px',
      fontStyle: 'bold',
    });
    const words = this.scene.add.text(150, 382, '', {
      fontFamily: GAME.FONT,
      fontSize: '22px',
      color: '#eee7ff',
      wordWrap: { width: 690 },
    });
    let index = 0;
    const update = () => {
      const [speaker, text] = lines[index];
      const color = Phaser.Display.Color.IntegerToColor(SPEAKER_COLOR[speaker]);
      const hex = Phaser.Display.Color.RGBToString(color.red, color.green, color.blue, 0, '#');
      portrait.setText(speaker === 'Vael' ? '◈' : '◇').setColor(hex);
      const texture =
        (speaker === 'Spirit' ? portraitKey : undefined) ??
        storyTexture(this.scene, speaker.toLowerCase(), 'portrait');
      portrait.setVisible(!texture);
      if (texture) {
        const flare = speaker === 'Vael' && /^(Rise|Every name)/.test(text);
        const frame = flare && this.scene.textures.get(texture).has('1') ? 1 : undefined;
        image.setTexture(texture, frame).setDisplaySize(48, 48);
      }
      image.setVisible(!!texture);
      title.setText(speaker).setColor(hex);
      words.setText(text);
      this.enableInputAt =
        this.scene.time.now +
        (index === lines.length - 1 ? finalPauseMs : 0) +
        STORY_TIMING.transitionMs;
    };
    const advance = () => {
      if (this.scene.time.now < this.enableInputAt) return;
      index += 1;
      if (index === lines.length) this.close();
      else update();
    };
    const next = new Button(this.scene, 690, 480, 'Next  ↵', {
      width: 132,
      height: 36,
      onClick: advance,
    });
    const skip = new Button(this.scene, 829, 480, 'Skip  Esc', {
      width: 132,
      height: 36,
      onClick: () => this.close(),
    });
    panel.add([portrait, image, title, words, next, skip]);
    this.keyInput = (event) => {
      if (event.code === 'Escape') this.close();
      else if (event.code === 'Enter' || event.code === 'Space') advance();
    };
    update();
  }

  choice(hollow: Hollow, done: (choice: Verdict) => void): void {
    if (this.open) return;
    let decision: Verdict = 'freed';
    const panel = this.show(() => done(decision));
    const portrait = storySheet(this.scene, `${hollow}_portrait_hollow`);
    const title = this.scene.add.text(170, 345, `Choose the fate of ${TRUE_NAMES[hollow]}`, {
      fontFamily: GAME.FONT,
      fontSize: '25px',
      color: '#eee7ff',
    });
    const detail = this.scene.add.text(
      170,
      385,
      'Restore the Hollow?s name or absorb their power.',
      {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#d1c5e6',
      },
    );
    const choose = (value: Verdict) => {
      if (this.scene.time.now < this.enableInputAt) return;
      decision = value;
      this.close();
    };
    if (portrait) panel.add(this.scene.add.image(120, 379, portrait).setDisplaySize(56, 56));
    panel.add([
      title,
      detail,
      new Button(this.scene, 340, 467, 'FREE  [F]', {
        width: 220,
        primary: true,
        onClick: () => choose('freed'),
      }),
      new Button(this.scene, 620, 467, 'CONSUME  [C]', {
        width: 220,
        onClick: () => choose('consumed'),
      }),
    ]);
    this.keyInput = (event) => {
      if (event.code === 'KeyF') choose('freed');
      else if (event.code === 'KeyC') choose('consumed');
    };
  }

  // Capture dialogue and choice keys before they reach gameplay.
  private onKeyDown = (event: KeyboardEvent): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (this.open && !event.repeat) this.keyInput?.(event);
  };

  private show(done: () => void): Phaser.GameObjects.Container {
    this.scene.physics.pause();
    this.scene.scene.bringToTop();
    input.clearForModal();
    window.addEventListener('keydown', this.onKeyDown, true);
    this.afterClose = done;
    this.enableInputAt = this.scene.time.now + STORY_TIMING.transitionMs;
    const panel = this.scene.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 1);
    panel.add([
      this.scene.add
        .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x0a0715, 0.35)
        .setInteractive(),
      this.scene.add
        .rectangle(GAME.WIDTH / 2, 417, 840, 197, 0x161028, 0.98)
        .setStrokeStyle(2, 0x7356a6),
    ]);
    this.panel = panel;
    return panel;
  }

  private close(): void {
    const done = this.afterClose;
    this.panel?.destroy();
    this.panel = undefined;
    this.keyInput = undefined;
    this.afterClose = undefined;
    this.scene.scene.bringToTop(SCENES.HUD);
    this.scene.physics.resume();
    window.removeEventListener('keydown', this.onKeyDown, true);
    input.clearForModal();
    done?.();
  }
}
