import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { COMBAT, ECLIPSE, STORY, STORY_COLOURS as COLOUR, STORY_TIMING } from '@/config/story';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { playStoryPose, storyEffect, storySheet, storyTexture } from '@/content/storyArt';
import { StoryBoss } from '@/entities/StoryBoss';
import type { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';
import { gameState } from '@/systems/GameState';
import type { Hollow, Verdict } from '@/systems/Karma';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import { StoryModal } from '@/ui/StoryModal';
import { bodyRect } from '@/utils/combatGeometry';
import type { CombatAction, StoryArena } from '@/types';

type Gate = Phaser.GameObjects.Rectangle & { body: Phaser.Physics.Arcade.StaticBody };
interface Beam {
  art: Phaser.GameObjects.Arc;
  trail: Phaser.GameObjects.Ellipse;
  sprite?: Phaser.GameObjects.Sprite;
  speed: number;
  originX: number;
  remaining: number;
}

export class StoryLevel {
  readonly modal: StoryModal;
  private readonly markers;
  private readonly tileSize;
  private gates: Gate[] = [];
  private boss?: StoryBoss;
  private cleared = false;
  private introStarted = false;
  private survivorSeen = false;
  private codexSeen = false;
  private codexImage?: Phaser.GameObjects.Image;
  private darkening?: Phaser.GameObjects.Rectangle;
  private skyMark?: Phaser.GameObjects.Arc;
  private survivor?: Phaser.GameObjects.Sprite;
  private strikeReadyAt = 0;
  private beamReadyAt = 0;
  private guardReadyAt = 0;
  private silenceUntil = 0;
  private beam?: Beam;
  private bossStompReadyAt = 0;
  private bootsImage?: Phaser.GameObjects.Image;
  private iceFloor?: Gate;
  private runeWard?: Gate;

  constructor(private readonly scene: GameScene) {
    this.modal = new StoryModal(scene);
    this.markers = scene.levelDef.story;
    this.tileSize = scene.level.tileSize;
    const arena = this.markers?.arena;
    if (arena) {
      if (arena.boss !== 'vael') this.cleared = gameState.karma.snapshot[arena.boss] !== null;
      this.makeGates(arena.left, arena.right, arena.floor);
      if (arena.boss === 'ysolde') this.makeIceFloor(arena);
      if (arena.boss === 'rho') this.makeRuneWard(arena);
    }
    if (this.markers?.survivorAt !== undefined) this.decorateCrash();
    if (scene.levelDef.id === '1-6') this.decorateEclipse();
    if (this.markers?.bootsAt !== undefined && !gameState.boots) {
      this.bootsImage = scene.add
        .image((this.markers.bootsAt + 0.5) * this.tileSize, 15 * this.tileSize - 16, TEX.spring)
        .setTint(COLOUR.hero)
        .setDepth(DEPTH.items);
    }
    if (this.markers?.codexAt !== undefined) {
      const codex = storySheet(scene, 'nullcodex');
      this.codexImage = scene.add
        .image(
          (this.markers.codexAt + 0.5) * this.tileSize,
          15 * this.tileSize - 22,
          codex ?? TEX.stone,
          0,
        )
        .setDepth(DEPTH.items);
      if (!codex) this.codexImage.setTint(COLOUR.gold);
    }
    bus.emit('boss:changed', null);
    this.refreshHud();
  }

  get canFinish(): boolean {
    return (
      !this.modal.open &&
      (!this.markers?.arena || this.cleared) &&
      (this.markers?.codexAt === undefined || this.codexSeen)
    );
  }

  get silenced(): boolean {
    return this.scene.time.now < this.silenceUntil;
  }

  update(delta: number): void {
    if (this.modal.open) return;
    const player = this.scene.player;
    const x = player.x / this.tileSize;
    if (this.markers?.wind && x >= this.markers.wind[0] && x <= this.markers.wind[1]) {
      player.body.setVelocityX(player.body.velocity.x + COMBAT.wind.push);
    }
    const bootsAt = this.markers?.bootsAt;
    if (bootsAt !== undefined && !gameState.boots && x >= bootsAt) {
      gameState.boots = true;
      this.bootsImage?.destroy();
      bus.emit('toast', { text: 'Antigravity boots · press jump again in midair' });
      this.save();
    }
    const survivorAt = this.markers?.survivorAt;
    if (survivorAt !== undefined && !this.survivorSeen) {
      const ramp = Phaser.Math.Clamp((x - 2) / survivorAt, 0, 1);
      this.darkening?.setAlpha(ramp * 0.28);
      this.skyMark?.setAlpha(ramp * 0.35).setScale(1 + ramp * 0.4);
      if (x >= survivorAt) {
        this.survivorSeen = true;
        sfx.music('silence');
        this.modal.dialogue(
          STORY.survivor,
          () => {
            if (this.survivor && !playStoryPose(this.survivor, 'survivor', 'death'))
              this.survivor.setAlpha(0.38);
            this.corruptCrash();
            sfx.music('tension');
          },
          STORY_TIMING.silenceMs,
        );
        return;
      }
    }
    const codexAt = this.markers?.codexAt;
    if (codexAt !== undefined && !this.codexSeen && x >= codexAt) {
      this.codexSeen = true;
      const learned = gameState.karma.learnTheCall();
      const codexArt =
        this.codexImage?.texture.key === 'story-nullcodex' ? this.codexImage : undefined;
      codexArt?.setFrame(1);
      this.save();
      this.modal.dialogue(STORY.codex, () => {
        if (learned) codexArt?.setFrame(2);
        this.refreshHud();
      });
      return;
    }
    const arena = this.markers?.arena;
    if (arena && !this.introStarted && !this.cleared && x >= arena.left + 1.5) {
      this.introStarted = true;
      if (gameState.karma.snapshot.ysolde === 'freed' && gameState.respawnTile === undefined) {
        gameState.respawnTile = arena.left - 1;
        gameState.restoreLife();
        this.save();
        bus.emit('toast', { text: 'Ysolde left a safe checkpoint.' });
      }
      if (arena.boss === 'kael') {
        this.vaelEntrance(arena);
        return;
      }
      this.beginFight(arena);
    }
    this.tryBossStomp();
    if (this.modal.open) return;
    this.updateBeam(delta);
    if (!this.modal.open) this.boss?.update(delta);
    this.syncIceFloor();
    this.syncRuneWard();
  }

  key(event: KeyboardEvent): void {
    if (this.modal.open) return;
    if (event.repeat) return;
    if (event.code === 'KeyX') this.action('melee');
    if (event.code === 'KeyC') this.action('beam');
    if (event.code === 'KeyV' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      this.action('dodge');
    }
  }

  action(name: CombatAction): void {
    if (this.modal.open) return;
    if (name === 'melee') this.melee();
    if (name === 'beam') this.fireBeam();
    if (name === 'dodge') this.scene.player.dodge(gameState.karma.snapshot.rho === 'consumed');
  }

  absorbLifeDamage(): boolean {
    const now = this.scene.time.now;
    if (gameState.karma.snapshot.kael !== 'consumed' || now < this.guardReadyAt) return false;
    this.guardReadyAt = now + STORY_TIMING.guardMs;
    bus.emit('toast', { text: 'Dread Guard absorbed the hit.' });
    return true;
  }

  private melee(): void {
    const now = this.scene.time.now;
    const p = this.scene.player;
    if (now < this.strikeReadyAt || p.dead) return;
    this.strikeReadyAt = now + COMBAT.melee.cooldownMs;
    p.playVisualAction('melee');
    const width = COMBAT.melee.reach;
    const y = p.body.center.y - COMBAT.melee.height / 2;
    const range = new Phaser.Geom.Rectangle(
      p.direction > 0 ? p.x - 6 : p.x + 6 - width,
      y,
      width,
      COMBAT.melee.height,
    );
    const swish = this.scene.add
      .ellipse(range.centerX, range.centerY, width, 18, COLOUR.hero, 0.44)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: swish,
      alpha: 0,
      duration: COMBAT.melee.effectMs,
      onComplete: () => swish.destroy(),
    });
    if (this.boss?.alive && Phaser.Geom.Intersects.RectangleToRectangle(range, this.boss.bounds)) {
      if (this.boss.strike('melee', COMBAT.melee.damage, p.x)) sfx.stomp();
      return;
    }
    for (const object of this.scene.groups.enemies.getChildren()) {
      const enemy = object as Enemy;
      if (enemy.alive && Phaser.Geom.Intersects.RectangleToRectangle(range, bodyRect(enemy.body))) {
        this.scene.damageEnemy(enemy, COMBAT.melee.damage);
        break;
      }
    }
  }

  private fireBeam(): void {
    const now = this.scene.time.now;
    if (!gameState.beam || now < this.beamReadyAt || this.beam) return;
    const p = this.scene.player;
    this.beamReadyAt = now + COMBAT.beam.cooldownMs;
    p.playVisualAction('beam');
    const dark =
      gameState.karma.anyConsumed ||
      (this.boss?.id === 'vael' && gameState.karma.ending === 'dark');
    const color = dark ? COLOUR.corruption : COLOUR.hero;
    const art = this.scene.add
      .circle(p.x, p.body.center.y, COMBAT.beam.radius, color)
      .setStrokeStyle(3, dark ? COLOUR.warning : COLOUR.gold)
      .setDepth(DEPTH.effects);
    const trail = this.scene.add
      .ellipse(p.x - p.direction * 19, p.body.center.y, 50, 8, color, 0.47)
      .setDepth(DEPTH.effects - 1);
    const sprite = storyEffect(
      this.scene,
      art.x,
      art.y,
      dark ? 'gaze_dark' : 'gaze_light',
      DEPTH.effects,
    );
    if (sprite) {
      sprite.setFlipX(p.direction < 0);
      art.setVisible(false);
    }
    this.beam = {
      art,
      trail,
      sprite,
      speed: p.direction * COMBAT.beam.speed,
      originX: p.x,
      remaining: COMBAT.beam.lifeMs,
    };
    sfx.gaze(dark);
    this.refreshHud();
  }

  private updateBeam(delta: number): void {
    const beam = this.beam;
    if (!beam) return;
    beam.remaining -= delta;
    beam.art.x += (beam.speed * delta) / 1000;
    beam.trail.x += (beam.speed * delta) / 1000;
    beam.sprite?.setPosition(beam.art.x, beam.art.y);
    const shape = new Phaser.Geom.Circle(beam.art.x, beam.art.y, COMBAT.beam.radius);
    if (this.boss?.alive && Phaser.Geom.Intersects.CircleToRectangle(shape, this.boss.bounds)) {
      const damage = COMBAT.beam.damage;
      this.boss.strike('beam', damage, beam.originX);
      beam.remaining = 0;
    } else {
      for (const object of this.scene.groups.enemies.getChildren()) {
        const enemy = object as Enemy;
        if (enemy.alive && Phaser.Geom.Intersects.CircleToRectangle(shape, bodyRect(enemy.body))) {
          this.scene.damageEnemy(enemy, COMBAT.beam.damage);
          storyEffect(this.scene, beam.art.x, beam.art.y, 'impact', DEPTH.effects, true);
          beam.remaining = 0;
          break;
        }
      }
    }
    if (beam.remaining <= 0 || this.scene.level.isSolidAt(beam.art.x, beam.art.y)) {
      beam.art.destroy();
      beam.trail.destroy();
      beam.sprite?.destroy();
      this.beam = undefined;
    }
  }

  private tryBossStomp(): void {
    const boss = this.boss;
    const player = this.scene.player;
    const now = this.scene.time.now;
    if (!boss?.alive || player.tiny || now < this.bossStompReadyAt || player.body.velocity.y < 40)
      return;
    const b = player.body;
    if (
      b.bottom > boss.bounds.top + 18 ||
      !Phaser.Geom.Intersects.RectangleToRectangle(boss.bounds, bodyRect(b))
    )
      return;
    this.bossStompReadyAt = now + COMBAT.melee.cooldownMs;
    if (boss.strike('stomp', COMBAT.melee.damage, player.x)) {
      player.bounce();
      if (gameState.karma.snapshot.ysolde === 'consumed') boss.freeze(STORY_TIMING.frostMs);
      sfx.stomp();
    }
  }

  private makeGates(left: number, right: number, floor: number): void {
    const height = floor * this.tileSize;
    for (const x of [left * this.tileSize, right * this.tileSize]) {
      const gate = this.scene.add
        .rectangle(x, height / 2, 10, height, COLOUR.corruption, 0.32)
        .setDepth(DEPTH.tiles - 1)
        .setVisible(false) as Gate;
      this.scene.physics.add.existing(gate, true);
      this.scene.level.solids.add(gate);
      gate.body.enable = false;
      this.gates.push(gate);
    }
  }

  private makeIceFloor(arena: StoryArena): void {
    const width = (arena.right - arena.left) * this.tileSize;
    const y = arena.floor * this.tileSize;
    const ice = this.scene.add
      .rectangle(((arena.left + arena.right) * this.tileSize) / 2, y, width, 6, COLOUR.frost, 0.8)
      .setDepth(DEPTH.oneway)
      .setVisible(false) as Gate;
    this.scene.physics.add.existing(ice, true);
    this.scene.level.oneways.add(ice);
    ice.body.checkCollision.down = false;
    ice.body.checkCollision.left = false;
    ice.body.checkCollision.right = false;
    ice.body.enable = false;
    this.iceFloor = ice;
  }

  private syncIceFloor(): void {
    const ice = this.iceFloor;
    if (!ice) return;
    const height = this.scene.iceActive ? (this.boss?.floodHeight ?? 0) : 0;
    if (!height) {
      ice.body.enable = false;
      ice.setVisible(false);
      return;
    }
    const floor = (this.markers?.arena?.floor ?? 0) * this.tileSize - height;
    if (ice.body.enable && ice.body.top === floor) return;
    ice.setY(floor + ice.height / 2).setVisible(true);
    ice.body.updateFromGameObject();
    ice.body.enable = true;
    const player = this.scene.player;
    if (player.body.bottom > floor && player.x >= ice.body.left && player.x <= ice.body.right) {
      // The new ice lifts the player to its surface rather than trapping them in the collider.
      player.body.reset(player.x, floor);
    }
  }

  private makeRuneWard(arena: StoryArena): void {
    const height = arena.floor * this.tileSize;
    const ward = this.scene.add
      .rectangle(0, height / 2, 18, height, COLOUR.corruption, 0.39)
      .setStrokeStyle(2, COLOUR.warning, 0.5)
      .setDepth(DEPTH.tiles - 1)
      .setVisible(false) as Gate;
    this.scene.physics.add.existing(ward, true);
    this.scene.groups.runewalls.add(ward);
    ward.body.enable = false;
    this.runeWard = ward;
  }

  private syncRuneWard(): void {
    const ward = this.runeWard;
    if (!ward) return;
    const x = this.boss?.phaseWallAt;
    ward.setVisible(x !== undefined);
    if (x === undefined) {
      ward.body.enable = false;
      return;
    }
    if (ward.x !== x) {
      ward.setX(x);
      ward.body.updateFromGameObject();
    }
    const p = this.scene.player;
    // Wait until the player clears the new ward instead of spawning a blocker inside them.
    ward.body.enable = p.ghost || p.body.right <= ward.body.left || p.body.left >= ward.body.right;
  }

  private beginFight(arena: StoryArena): void {
    for (const gate of this.gates) {
      gate.setVisible(true);
      gate.body.enable = true;
    }
    this.boss = new StoryBoss(
      this.scene,
      arena.boss,
      arena.left * this.tileSize,
      arena.right * this.tileSize,
      arena.floor * this.tileSize,
      {
        hurt: (x) => this.scene.takeStoryHit(x),
        silence: (duration) => {
          this.silenceUntil = this.scene.time.now + duration;
          this.scene.clearStorySpell();
          this.refreshHud();
          bus.emit('toast', { text: 'SILENCE · letters lose their power briefly.' });
        },
        reversal: () => this.reverseFinale(),
        defeated: () => this.handleBossDefeat(arena.boss),
      },
    );
  }

  private vaelEntrance(arena: StoryArena): void {
    const x = (arena.left + 7) * this.tileSize;
    const y = (arena.floor - 2.6) * this.tileSize;
    const camera = this.scene.cameras.main;
    const texture = storyTexture(this.scene, 'vael', 'idle');
    const vael = this.scene.add
      .sprite(x, y - 120, texture ?? TEX.runewall)
      .setAlpha(0)
      .setDepth(DEPTH.enemies);
    if (texture) {
      if (!playStoryPose(vael, 'vael', 'drift', { reverse: true }))
        playStoryPose(vael, 'vael', 'idle');
    } else vael.setTint(COLOUR.corruption);
    vael.setDisplaySize(58, 104);
    const silhouettes = ['choir', 'bulwark', 'unseen'].map((role, index) => {
      const offset = index - 1;
      return this.scene.add
        .image(
          x + offset * 58,
          y + 26 + Math.abs(offset) * 14,
          storyTexture(this.scene, role, 'idle') ?? TEX.walker,
          0,
        )
        .setDisplaySize(52, 52)
        .setTint(0x9375ad)
        .setAlpha(0)
        .setDepth(DEPTH.enemies - 1);
    });
    this.scene.tweens.add({ targets: vael, y, alpha: 1, duration: 640, ease: 'Sine.easeOut' });
    const cast = this.scene.time.delayedCall(640, () => playStoryPose(vael, 'vael', 'cast'));
    this.scene.tweens.add({ targets: silhouettes, alpha: 0.65, delay: 540, duration: 350 });
    camera.stopFollow();
    camera.pan(x, GAME.HEIGHT / 2, 380, 'Sine.easeInOut', true);
    camera.shake(250, 0.003);
    sfx.music('silence');
    this.modal.dialogue(STORY.firstVael, () => {
      camera.panEffect.reset();
      camera.startFollow(this.scene.player, true, 0.14, 0.14);
      cast.remove();
      this.scene.tweens.killTweensOf(vael);
      if (playStoryPose(vael, 'vael', 'drift', { once: true })) {
        this.scene.tweens.add({
          targets: vael,
          alpha: 0,
          duration: 500,
          onComplete: () => vael.destroy(),
        });
      } else vael.destroy();
      for (const art of silhouettes) {
        this.scene.tweens.killTweensOf(art);
        art.destroy();
      }
      sfx.music('storm');
      this.beginFight(arena);
    });
  }

  private reverseFinale(): void {
    this.scene.player.body.stop();
    this.scene.player.squash(1.32, 0.62);
    this.scene.player.playVisualAction('hurt');
    const light = gameState.karma.ending === 'light';
    sfx.music('silence');
    this.modal.dialogue(light ? STORY.light : STORY.dark, () => {
      gameState.beam = true;
      this.beamReadyAt = 0;
      this.boss?.awaken(light);
      sfx.music('finale');
      sfx.decoded();
      this.refreshHud();
    });
  }

  private handleBossDefeat(id: StoryBoss['id']): void {
    gameState.addKill();
    this.scene.cameras.main.shake(160, 0.004);
    if (id === 'vael') {
      const light = gameState.karma.ending === 'light';
      this.scene.cameras.main.setBackgroundColor(light ? 0x735677 : COLOUR.ink);
      if (!light) this.scene.player.setTint(COLOUR.warning);
      this.releaseNames(light);
      this.modal.dialogue(light ? STORY.dawn : STORY.darkness, () => {
        this.openExit();
        this.scene.completeStoryFinale();
      });
    } else {
      if (id === 'kael') gameState.beam = true;
      this.modal.choice(id, (choice) => this.resolveChoice(id, choice));
    }
  }

  private resolveChoice(id: Hollow, choice: Verdict): void {
    if (gameState.karma.choose(id, choice) && id === 'kael' && choice === 'freed') {
      gameState.maxLives += 1;
      gameState.restoreLife();
    }
    this.refreshHud();
    this.save();
    storyEffect(
      this.scene,
      this.boss?.x ?? this.scene.player.x,
      this.scene.player.y - 28,
      choice === 'freed' ? 'spirit_wisp' : 'dark_wisp',
      DEPTH.effects,
      true,
    );
    if (choice === 'freed') {
      sfx.decoded();
      const lines = id === 'rho' && gameState.karma.allFreed ? STORY.archiveOpen : STORY.freed;
      this.modal.dialogue(
        lines,
        () => this.openExit(),
        0,
        storySheet(this.scene, `${id}_portrait_fallen`),
      );
    } else {
      sfx.erase();
      this.openExit();
    }
  }

  private openExit(): void {
    this.cleared = true;
    for (const gate of this.gates) {
      gate.setVisible(false);
      gate.body.enable = false;
    }
    bus.emit('boss:changed', null);
  }

  private releaseNames(light: boolean): void {
    const x = light ? (this.boss?.x ?? this.scene.player.x) : this.scene.player.x;
    const y = this.scene.player.y - 82;
    const letters = [...'KAELRHOYSOLDE'];
    for (const [index, letter] of letters.entries()) {
      const angle = (Phaser.Math.PI2 * index) / letters.length;
      const glyph = this.scene.add
        .text(x, y, letter, { fontSize: '16px', color: light ? '#ffe597' : '#ff78be' })
        .setOrigin(0.5)
        .setDepth(DEPTH.effects);
      const reach = light ? 145 : 30;
      this.scene.tweens.add({
        targets: glyph,
        x: x + Math.cos(angle) * reach,
        y: y - (light ? 145 : 0) + Math.sin(angle) * reach,
        alpha: light ? 0 : 0.92,
        duration: 1050,
      });
    }
  }

  private decorateCrash(): void {
    this.darkening = this.scene.add
      .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, COLOUR.ink)
      .setScrollFactor(0)
      .setDepth(DEPTH.clouds + 1)
      .setAlpha(0);
    this.skyMark = this.scene.add
      .circle(780, 130, 62, COLOUR.ink)
      .setStrokeStyle(7, COLOUR.corruption, 0.67)
      .setScrollFactor(0)
      .setDepth(DEPTH.clouds + 2)
      .setAlpha(0);
    const floor = 15 * this.tileSize;
    this.scene.add
      .image(148, floor - 19, TEX.platform)
      .setRotation(-0.12)
      .setTint(0xca7b45)
      .setDepth(DEPTH.tiles - 1);
    this.scene.add
      .particles(151, floor - 34, TEX.ink, {
        speedY: { min: -36, max: -22 },
        speedX: { min: -10, max: 10 },
        lifespan: 1200,
        alpha: { start: 0.36, end: 0 },
        scale: { start: 0.45, end: 1.5 },
        frequency: 220,
      })
      .setDepth(DEPTH.items);
    this.survivor = this.scene.add
      .sprite(
        ((this.markers?.survivorAt ?? 0) + 0.5) * this.tileSize,
        floor - 12,
        storyTexture(this.scene, 'survivor', 'idle') ?? TEX.npc,
      )
      .setTint(COLOUR.paper)
      .setDepth(DEPTH.npcs);
    playStoryPose(this.survivor, 'survivor', 'idle');
    this.survivor.setDisplaySize(34, 32);
  }

  private decorateEclipse(): void {
    const { x, y, radius, rim, glow } = ECLIPSE;
    const sky = this.scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH.hills - 1);
    sky.fillStyle(COLOUR.corruption, 0.16).fillCircle(x, y, radius + glow);
    sky.fillStyle(COLOUR.warning, 0.65).fillCircle(x, y, radius + rim);
    sky.fillStyle(0x080611, 1).fillCircle(x, y, radius);
    sky.setName('story-eclipse');
  }

  private corruptCrash(): void {
    this.scene.tweens.add({ targets: this.darkening, alpha: 0.65, duration: STORY_TIMING.fadeMs });
    this.scene.tweens.add({
      targets: this.skyMark,
      alpha: 0.7,
      scale: 1.5,
      duration: STORY_TIMING.fadeMs,
    });
    const floor = 15 * this.tileSize;
    for (const tile of [28, 34, 47]) {
      const x = tile * this.tileSize;
      this.scene.add
        .image(x, floor - 13, TEX.runewall)
        .setDisplaySize(12, 24)
        .setTint(COLOUR.ink)
        .setDepth(DEPTH.tiles - 1);
      this.scene.add
        .particles(x, floor - 10, TEX.ink, {
          speedY: { min: -28, max: -10 },
          speedX: { min: -15, max: 15 },
          lifespan: 1400,
          alpha: { start: 0.28, end: 0 },
          scale: { start: 0.4, end: 1.7 },
          frequency: 420,
          maxParticles: 7,
          tint: COLOUR.corruption,
        })
        .setDepth(DEPTH.items - 1);
    }
  }

  private refreshHud(): void {
    bus.emit('story:changed', {
      beam: gameState.beam,
      beamReadyAt: this.beamReadyAt,
      silenceUntil: this.silenceUntil,
    });
  }

  private save(): void {
    save.saveRun(gameState.checkpoint);
  }
}
