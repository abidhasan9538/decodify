import Phaser from 'phaser';
import {
  registerVisualAnimations,
  visualAnimationKey,
  type VisualSpriteSpec,
} from '@/core/animations';
import manifest from './story-sprites.json';

interface SpriteEntry {
  file: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
  frameRate: number;
  loop: boolean;
}

function validEntry(entry: Partial<SpriteEntry>): entry is SpriteEntry {
  return (
    !!entry &&
    typeof entry.file === 'string' &&
    /^[a-z0-9_-]+\.(png|webp)$/i.test(entry.file) &&
    [entry.frameWidth, entry.frameHeight, entry.frames, entry.frameRate].every(
      (value) => typeof value === 'number' && Number.isInteger(value) && value > 0,
    ) &&
    typeof entry.loop === 'boolean'
  );
}

const rawManifest: unknown = manifest;
const spriteList = Array.isArray(rawManifest)
  ? rawManifest
  : rawManifest &&
      typeof rawManifest === 'object' &&
      'sprites' in rawManifest &&
      Array.isArray(rawManifest.sprites)
    ? rawManifest.sprites
    : [rawManifest];
const entries = spriteList.filter(
  (entry): entry is SpriteEntry => typeof entry === 'object' && entry !== null && validEntry(entry),
);

function keyFor(file: string): string {
  return `story-${file.replace(/\.[^.]+$/, '')}`;
}

export function preloadStoryArt(scene: Phaser.Scene): void {
  const base = `${import.meta.env.BASE_URL}assets/sprites/`;
  for (const { file, frameWidth, frameHeight, frames } of entries) {
    if (frames === 1) {
      scene.load.image(keyFor(file), base + file);
      continue;
    }
    scene.load.spritesheet(keyFor(file), base + file, {
      frameWidth,
      frameHeight,
      endFrame: frames - 1,
    });
  }
}

export function registerStoryArt(scene: Phaser.Scene): void {
  for (const { file, frames, frameRate, loop } of entries) {
    const key = keyFor(file);
    if (!scene.textures.exists(key)) continue;
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    if (frames === 1) continue;
    registerVisualAnimations(scene, {
      key,
      width: 1,
      height: 1,
      originY: 1,
      clips: {
        play: {
          frames: Array.from({ length: frames }, (_, index) => index),
          frameRate,
          repeat: loop ? -1 : 0,
        },
      },
    });
  }
}

export function storySheet(scene: Phaser.Scene, name: string): string | undefined {
  const key = `story-${name}`;
  return scene.textures.exists(key) ? key : undefined;
}

export function storyTexture(scene: Phaser.Scene, role: string, pose: string): string | undefined {
  return storySheet(scene, `${role}_${pose}`);
}

export function playStoryPose(
  sprite: Phaser.GameObjects.Sprite,
  role: string,
  pose: string,
  options: { reverse?: boolean; once?: boolean } = {},
): boolean {
  const key = storyTexture(sprite.scene, role, pose);
  if (!key) return false;
  const animation = visualAnimationKey(key, 'play');
  if (!sprite.scene.anims.exists(animation)) {
    sprite.anims.stop();
    sprite.setTexture(key);
  } else if (options.reverse) {
    sprite.anims.playReverse(animation, true);
  } else {
    sprite.play(options.once ? { key: animation, repeat: 0 } : animation, !options.once);
  }
  return true;
}

export function storyEffect(
  scene: Phaser.Scene,
  x: number,
  y: number,
  pose: string,
  depth: number,
  once = false,
): Phaser.GameObjects.Sprite | undefined {
  const key = storyTexture(scene, 'fx', pose);
  if (!key) return undefined;
  const art = scene.add.sprite(x, y, key, 0).setDepth(depth);
  if (once) art.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => art.destroy());
  playStoryPose(art, 'fx', pose, { once });
  return art;
}

export function storyHero(scene: Phaser.Scene): VisualSpriteSpec | undefined {
  const key = storyTexture(scene, 'hero', 'idle');
  if (!key) return undefined;
  const animationKeys: Record<string, string> = {};
  for (const { file } of entries) {
    const sheet = keyFor(file);
    if (!sheet.startsWith('story-hero_')) continue;
    animationKeys[sheet.slice('story-hero_'.length)] = visualAnimationKey(sheet, 'play');
  }
  return { key, width: 32, height: 32, originY: 29 / 32, clips: {}, animationKeys };
}
