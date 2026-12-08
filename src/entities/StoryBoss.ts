import Phaser from 'phaser';
import { ATTACK_NAME, BOSSES, BOSS_RULES as RULES, type BossAttack } from '@/config/bosses';
import { COMBAT, STORY_COLOURS as COLOUR, STORY_TIMING, type BossId } from '@/config/story';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { playStoryPose, storyEffect, storyTexture } from '@/content/storyArt';
import type { GameScene } from '@/scenes/GameScene';
import { bodyRect } from '@/utils/combatGeometry';

type Stage = 'rest' | 'warning' | 'attack' | 'stunned';
type Strike = 'melee' | 'stomp' | 'beam' | 'spirit';

interface Shot {
  art: Phaser.GameObjects.Arc;
  sprite?: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  age: number;
  boomerang: boolean;
}

const BOSS_ART: Record<BossId, string> = {
  kael: 'bulwark',
  ysolde: 'choir',
  rho: 'unseen',
  vael: 'vael',
};
const SPIRIT_ART = ['kael', 'ysolde', 'rho'] as const;

/** A scripted actor with a visible warning before every damaging action. */
export class StoryBoss {
  readonly bounds = new Phaser.Geom.Rectangle();
  private readonly spec;
  private readonly art: Phaser.GameObjects.Sprite;
  private readonly ornament: Phaser.GameObjects.Graphics;
  private readonly warning: Phaser.GameObjects.Graphics;
  private readonly shots: Shot[] = [];
  private readonly decoys: Phaser.GameObjects.Image[] = [];
  private hp: number;
  private elapsed = 0;
  private attackIndex = 0;
  private attack: BossAttack;
  private stage: Stage = 'rest';
  private stageMs: number = RULES.restMs;
  private facing = 1;
  private targetX = 0;
  private targetY = 0;
  private wardX = 0;
  private canFinalBlow = false;
  private finaleStarted = false;
  private spirits: Phaser.GameObjects.Sprite[] = [];
  private spiritElapsed = 0;
  private readonly halo?: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: GameScene,
    readonly id: BossId,
    readonly left: number,
    readonly right: number,
    private readonly floor: number,
    private readonly callbacks: {
      hurt: (x: number) => void;
      silence: (duration: number) => void;
      reversal: () => void;
      defeated: () => void;
    },
  ) {
    this.spec = BOSSES[id];
    this.hp = this.spec.health;
    this.attack = this.spec.attacks[0];
    const imported = storyTexture(scene, BOSS_ART[id], 'idle');
    const texture =
      imported ?? (id === 'vael' ? TEX.runewall : id === 'ysolde' ? TEX.npc : TEX.walker);
    this.art = scene.add
      .sprite((left + right) / 2, floor, texture, 0)
      .setOrigin(0.5, 1)
      .setDisplaySize(this.spec.width, this.spec.height)
      .setDepth(DEPTH.enemies);
    if (!imported) this.art.setTint(this.spec.color);
    else this.playPose('idle');
    this.ornament = scene.add.graphics().setDepth(DEPTH.enemies + 1);
    this.warning = scene.add.graphics().setDepth(DEPTH.items + 1);
    if (id === 'vael')
      this.halo = scene.add
        .text(this.art.x, floor - this.spec.height - 12, '⟡  A  ·  E  ·  R  ⟡', {
          fontSize: '16px',
          color: '#ff8ccd',
          fontFamily: 'monospace',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.effects);
    this.syncBody();
    this.publish();
  }

  get alive(): boolean {
    return this.hp > 0;
  }
  get x(): number {
    return this.art.x;
  }
  get phaseTwo(): boolean {
    return this.hp <= this.spec.health * RULES.phaseTwoRatio;
  }
  private get guardsFront(): boolean {
    return this.id === 'kael' && !this.phaseTwo;
  }
  private get tideHeight(): number {
    return this.phaseTwo ? RULES.highTideHeight : RULES.tideHeight;
  }
  get floodHeight(): number {
    return this.alive && this.attack === 'tide' && this.stage === 'attack' ? this.tideHeight : 0;
  }

  get phaseWallAt(): number | undefined {
    return this.alive && this.attack === 'phase' && this.stage === 'attack'
      ? this.wardX
      : undefined;
  }

  update(delta: number): void {
    if (!this.alive) return;
    this.elapsed += delta;
    if (this.stage === 'warning') this.drawWarning();
    if (this.stage === 'attack') this.activeAttack(delta);
    if (!this.alive) return;
    if (this.elapsed >= this.stageMs) this.advance();
    this.updateShots(delta);
    this.updateSpirits(delta);
    this.syncBody();
  }

  strike(source: Strike, damage: number, fromX?: number): boolean {
    if (!this.alive || (this.finaleStarted && !this.canFinalBlow)) return false;
    if (
      this.guardsFront &&
      (this.stage !== 'stunned' || (fromX !== undefined && (fromX - this.art.x) * this.facing > 0))
    )
      return false;
    if (this.id === 'rho' && this.stage === 'attack') return false;

    const remaining = Math.max(0, this.hp - damage);
    if (
      this.id === 'vael' &&
      !this.finaleStarted &&
      remaining <= this.spec.health * RULES.defeatRatio
    ) {
      this.finaleStarted = true;
      this.hp = Math.ceil(this.spec.health * RULES.defeatRatio);
      this.clearDanger();
      this.setStage('stunned', RULES.stunMs);
      this.callbacks.reversal();
      return true;
    }
    this.hp =
      this.id === 'vael' && source !== 'beam' ? Math.max(RULES.finishHealth, remaining) : remaining;
    this.scene.tweens.add({ targets: this.art, alpha: 0.5, duration: 90, yoyo: true });
    storyEffect(this.scene, this.art.x, this.bounds.centerY, 'impact', DEPTH.effects, true);
    this.publish();
    if (!this.alive) {
      const playingDefeat = this.playPose(this.id === 'vael' ? 'death' : 'defeat');
      this.clearDanger();
      this.ornament.clear();
      this.halo?.destroy();
      const clipDuration = playingDefeat ? (this.art.anims.currentAnim?.duration ?? 0) : 0;
      this.scene.tweens.add({
        targets: this.art,
        alpha: 0,
        delay: Math.max(0, clipDuration - 260),
        duration: 260,
      });
      this.callbacks.defeated();
    } else if (this.playPose('hurt')) {
      const hurtKey = this.art.anims.currentAnim?.key;
      this.art.once(
        Phaser.Animations.Events.ANIMATION_COMPLETE,
        (animation: Phaser.Animations.Animation) => {
          if (this.alive && animation.key === hurtKey) this.playStagePose();
        },
      );
    }
    return true;
  }

  awaken(allies: boolean): void {
    this.canFinalBlow = true;
    if (allies) {
      for (let index = 0; index < RULES.spiritCount; index += 1) {
        const role = SPIRIT_ART[index];
        const texture = storyTexture(this.scene, role, 'spirit_idle');
        const spirit = this.scene.add
          .sprite(this.left, this.floor - 25, texture ?? TEX.npc)
          .setAlpha(0.72)
          .setDepth(DEPTH.player + 1);
        if (texture) this.playSpirit(spirit, role, 'appear');
        else spirit.setTint(index === 1 ? COLOUR.gold : COLOUR.hero);
        spirit.setDisplaySize(38, 45);
        this.spirits.push(spirit);
      }
    }
  }

  private playSpirit(
    spirit: Phaser.GameObjects.Sprite,
    role: string,
    pose: 'appear' | 'attack',
  ): void {
    if (playStoryPose(spirit, role, `spirit_${pose}`, { once: true })) {
      spirit.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () =>
        playStoryPose(spirit, role, 'spirit_idle'),
      );
    } else {
      playStoryPose(spirit, role, 'spirit_idle');
    }
  }

  freeze(duration: number): void {
    if (!this.alive) return;
    this.warning.clear();
    this.clearDecoys();
    this.setStage('stunned', duration);
  }

  private advance(): void {
    switch (this.stage) {
      case 'rest': {
        const attacks =
          this.id === 'vael' && this.phaseTwo
            ? [...this.spec.attacks, 'silence' as const]
            : this.spec.attacks;
        this.attack = attacks[this.attackIndex % attacks.length];
        this.attackIndex += 1;
        const player = this.scene.player;
        this.targetX = player.x;
        this.targetY = player.body.center.y;
        this.facing = player.x < this.art.x ? -1 : 1;
        const duration =
          this.attack === 'hand'
            ? RULES.handWarningMs
            : this.phaseTwo
              ? RULES.fastWarningMs
              : RULES.warningMs;
        this.setStage('warning', duration);
        break;
      }
      case 'warning':
        this.startAttack();
        break;
      case 'attack':
        this.warning.clear();
        this.clearDecoys();
        this.setStage('stunned', this.phaseTwo ? RULES.fastStunMs : RULES.stunMs);
        break;
      case 'stunned':
        this.setStage('rest', RULES.restMs);
        break;
    }
  }

  private startAttack(): void {
    this.warning.clear();
    const duration =
      this.attack === 'charge'
        ? RULES.chargeMs
        : this.attack === 'tide'
          ? this.phaseTwo
            ? RULES.risingTideMs
            : RULES.tideMs
          : RULES.activeMs;
    this.setStage('attack', duration);
    if (this.attack === 'phase') {
      this.wardX = Phaser.Math.Clamp(
        this.art.x + this.facing * RULES.phaseWardDistance,
        this.left + 45,
        this.right - 45,
      );
    }
    const aim = Math.atan2(this.targetY - this.bounds.centerY, this.targetX - this.art.x);
    switch (this.attack) {
      case 'shield':
        this.spawnShot(aim, RULES.projectileSpeed, true);
        break;
      case 'lances':
        this.volley(aim, 3);
        break;
      case 'unwriting':
        this.volley(aim, this.phaseTwo ? 5 : 3);
        break;
      case 'slam':
      case 'wave':
        this.spawnShot(0, RULES.waveSpeed, false, this.floor - RULES.projectileRadius);
        this.spawnShot(Math.PI, RULES.waveSpeed, false, this.floor - RULES.projectileRadius);
        break;
      case 'silence':
        this.callbacks.silence(RULES.silenceMs);
        break;
      case 'pools':
      case 'drift':
        this.art.x = this.targetX < (this.left + this.right) / 2 ? this.right - 70 : this.left + 70;
        this.scene.tweens.add({
          targets: this.art,
          alpha: { from: 0.18, to: 1 },
          duration: RULES.activeMs,
        });
        break;
    }
  }

  private activeAttack(delta: number): void {
    const player = bodyRect(this.scene.player.body);
    if (
      this.attack === 'charge' ||
      this.attack === 'line' ||
      this.attack === 'phase' ||
      this.attack === 'copies'
    ) {
      if (this.attack === 'copies') this.drawWarning(true);
      const edge = this.spec.width / 2 + RULES.wallGap;
      const speed = this.phaseTwo ? RULES.fastDashSpeed : RULES.dashSpeed;
      const next = this.art.x + (this.facing * speed * delta) / 1000;
      this.art.x = Phaser.Math.Clamp(next, this.left + edge, this.right - edge);
      this.syncBody();
      const phaseSlash = this.attack === 'phase';
      const hit = Phaser.Geom.Intersects.RectangleToRectangle(this.bounds, player);
      if (hit && !(phaseSlash && (this.scene.player.ghost || this.scene.player.tiny)))
        this.callbacks.hurt(this.art.x);
      if (next !== this.art.x) this.elapsed = this.stageMs;
    } else if (this.attack === 'tide' || this.attack === 'hand') {
      this.drawWarning(true);
      const region =
        this.attack === 'tide'
          ? new Phaser.Geom.Rectangle(
              this.left,
              this.floor - this.tideHeight,
              this.right - this.left,
              this.tideHeight,
            )
          : new Phaser.Geom.Rectangle(
              this.targetX - RULES.handWidth / 2,
              this.floor - RULES.handHeight,
              RULES.handWidth,
              RULES.handHeight,
            );
      if (
        Phaser.Geom.Intersects.RectangleToRectangle(region, player) &&
        !(this.attack === 'tide' && this.scene.iceActive)
      ) {
        this.callbacks.hurt(this.targetX);
      }
    }
  }

  private drawWarning(active = false): void {
    const g = this.warning.clear();
    const color =
      active && this.attack === 'tide' && this.scene.iceActive ? COLOUR.frost : COLOUR.warning;
    g.lineStyle(active ? 4 : 2, color, active ? 0.85 : 0.65);
    if (this.attack === 'tide') {
      g.fillStyle(color, active ? 0.42 : 0.14).fillRect(
        this.left,
        this.floor - this.tideHeight,
        this.right - this.left,
        this.tideHeight,
      );
    } else if (this.attack === 'hand') {
      g.fillStyle(color, active ? 0.58 : 0.2).fillRect(
        this.targetX - RULES.handWidth / 2,
        this.floor - RULES.handHeight,
        RULES.handWidth,
        RULES.handHeight,
      );
    } else if (
      this.attack === 'lances' ||
      this.attack === 'shield' ||
      this.attack === 'unwriting'
    ) {
      g.lineBetween(this.art.x, this.bounds.centerY, this.targetX, this.targetY);
    } else if (this.attack === 'copies' || this.attack === 'pools' || this.attack === 'drift') {
      const copy =
        this.attack === 'copies' ? storyTexture(this.scene, 'unseen', 'copy') : undefined;
      for (let index = 0; index < (this.phaseTwo ? 3 : 2); index += 1) {
        const x = Phaser.Math.Linear(
          this.left + 55,
          this.right - 55,
          index / (this.phaseTwo ? 2 : 1),
        );
        if (copy) {
          this.decoys[index] ??= this.scene.add
            .image(x, this.floor, copy)
            .setOrigin(0.5, 1)
            .setDisplaySize(this.spec.height, this.spec.height)
            .setDepth(DEPTH.enemies)
            .setAlpha(0.65);
        } else {
          g.fillStyle(COLOUR.corruption, 0.25).fillRect(
            x - 12,
            this.floor - this.spec.height,
            24,
            this.spec.height,
          );
        }
      }
    } else {
      g.lineBetween(
        this.left,
        this.floor - RULES.groundAttackHeight,
        this.right,
        this.floor - RULES.groundAttackHeight,
      );
      if (this.attack === 'phase')
        g.strokeRect(this.art.x - 28, this.floor - this.spec.height, 56, this.spec.height);
    }
  }

  private volley(aim: number, count: number): void {
    for (let index = 0; index < count; index += 1) {
      this.spawnShot(aim + (index - (count - 1) / 2) * RULES.spread, RULES.projectileSpeed);
    }
  }

  private spawnShot(
    angle: number,
    speed: number,
    boomerang = false,
    y = this.bounds.centerY,
  ): void {
    if (this.shots.length >= COMBAT.capProjectiles) return;
    const radius = boomerang ? RULES.shieldRadius : RULES.projectileRadius;
    const art = this.scene.add
      .circle(this.art.x, y, radius, this.id === 'ysolde' ? COLOUR.frost : COLOUR.corruption)
      .setStrokeStyle(2, COLOUR.warning)
      .setDepth(DEPTH.effects);
    const pose =
      this.attack === 'lances' ? 'ice_lance' : this.id === 'vael' ? 'ink_orb' : undefined;
    const sprite = pose ? storyEffect(this.scene, art.x, art.y, pose, DEPTH.effects) : undefined;
    if (sprite) {
      sprite.setRotation(angle);
      art.setVisible(false);
    }
    this.shots.push({
      art,
      sprite,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      boomerang,
    });
  }

  private updateShots(delta: number): void {
    for (let index = this.shots.length - 1; index >= 0; index -= 1) {
      const shot = this.shots[index];
      if (
        shot.boomerang &&
        shot.age < RULES.shieldReturnMs &&
        shot.age + delta >= RULES.shieldReturnMs
      ) {
        shot.vx *= -1;
        shot.vy *= -1;
      }
      shot.age += delta;
      shot.art.x += (shot.vx * delta) / 1000;
      shot.art.y += (shot.vy * delta) / 1000;
      shot.sprite?.setPosition(shot.art.x, shot.art.y);
      const circle = new Phaser.Geom.Circle(shot.art.x, shot.art.y, shot.art.radius);
      const hit = Phaser.Geom.Intersects.CircleToRectangle(
        circle,
        bodyRect(this.scene.player.body),
      );
      if (hit) this.callbacks.hurt(shot.art.x);
      if (
        hit ||
        shot.age > RULES.projectileMs ||
        shot.art.x < this.left - 48 ||
        shot.art.x > this.right + 48
      ) {
        this.shots.splice(index, 1);
        shot.art.destroy();
        shot.sprite?.destroy();
      }
    }
  }

  private updateSpirits(delta: number): void {
    if (!this.spirits.length) return;
    const p = this.scene.player;
    const inRange = Math.abs(p.x - this.art.x) < RULES.spiritRange;
    const anchor = inRange ? this.art.x : p.x;
    for (const [index, spirit] of this.spirits.entries()) {
      spirit.x = Phaser.Math.Linear(spirit.x, anchor - 36 + 36 * index, Math.min(1, delta / 200));
      spirit.y = this.floor - 28 - 9 * Math.sin(this.scene.time.now / 260 + index);
    }
    this.spiritElapsed += delta;
    if (inRange && this.spiritElapsed >= STORY_TIMING.spiritMs) {
      this.spiritElapsed = 0;
      for (const [index, spirit] of this.spirits.entries()) {
        spirit.setFlipX(spirit.x > this.art.x);
        this.playSpirit(spirit, SPIRIT_ART[index], 'attack');
      }
      this.strike('spirit', RULES.spiritDamage);
    }
  }

  private syncBody(): void {
    this.bounds.setTo(
      this.art.x - this.spec.width / 2,
      this.floor - this.spec.height,
      this.spec.width,
      this.spec.height,
    );
    if (this.halo) this.halo.x = this.art.x;
    this.art.setFlipX(this.facing < 0);
    this.ornament.clear();
    if (this.art.texture.key.startsWith('story-')) return;
    if (this.guardsFront) {
      this.ornament
        .fillStyle(COLOUR.paper, 0.72)
        .fillRoundedRect(this.art.x + this.facing * 21 - 7, this.floor - 51, 15, 46, 4);
    } else if (this.id === 'rho') {
      this.ornament
        .lineStyle(4, COLOUR.warning, 0.85)
        .lineBetween(
          this.art.x - 7,
          this.bounds.y + 23,
          this.art.x - this.facing * 30,
          this.bounds.y + 29,
        );
    } else {
      this.ornament
        .fillStyle(COLOUR.warning, 0.95)
        .fillCircle(this.art.x - 5, this.bounds.y + 18, 2)
        .fillCircle(this.art.x + 5, this.bounds.y + 18, 2);
    }
  }

  private setStage(stage: Stage, ms: number): void {
    this.stage = stage;
    this.stageMs = ms;
    this.elapsed = 0;
    this.playStagePose();
    this.publish();
  }

  private playStagePose(): void {
    if (this.stage === 'warning') {
      if (this.id === 'vael') {
        if (this.attack === 'drift') this.playPose('drift');
        else this.playPose('idle');
      } else if (!this.playPose('telegraph')) this.playPose('idle');
    } else if (this.stage === 'attack') {
      if (this.id === 'vael')
        this.playPose(
          this.attack === 'drift'
            ? 'drift'
            : this.attack === 'hand' || this.attack === 'wave'
              ? 'slam'
              : 'cast',
          this.attack === 'drift',
        );
      else if (!this.playPose('attack')) this.playPose('move');
    } else this.playPose('idle');
  }

  private playPose(pose: string, reverse = false): boolean {
    if (!playStoryPose(this.art, BOSS_ART[this.id], pose, { reverse })) return false;
    this.art
      .clearTint()
      .setDisplaySize((this.spec.height * this.art.width) / this.art.height, this.spec.height);
    return true;
  }

  private publish(): void {
    let cue = '';
    if (this.stage === 'warning') cue = ATTACK_NAME[this.attack];
    else if (this.id === 'vael' && this.canFinalBlow && this.hp === RULES.finishHealth)
      cue = 'FINISH WITH GAZE BEAM';
    else if (this.stage === 'stunned')
      cue = this.guardsFront ? 'ATTACK FROM BEHIND' : 'OPEN TO ATTACK';
    bus.emit('boss:changed', {
      name: this.spec.name,
      health: this.hp,
      maxHealth: this.spec.health,
      cue,
    });
  }

  private clearDanger(): void {
    this.warning.clear();
    this.clearDecoys();
    this.shots.splice(0).forEach(({ art, sprite }) => {
      art.destroy();
      sprite?.destroy();
    });
  }

  private clearDecoys(): void {
    this.decoys.splice(0).forEach((decoy) => decoy.destroy());
  }
}
