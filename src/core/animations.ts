import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

interface VisualClip {
  frames: readonly number[];
  frameRate: number;
  repeat?: number;
}

export interface VisualSpriteSpec {
  key: string;
  width: number;
  height: number;
  originY: number;
  clips: Readonly<Record<string, VisualClip>>;
  /** Optional clips already registered from separate sheets. */
  animationKeys?: Readonly<Record<string, string>>;
}

export function visualAnimationKey(texture: string, clip: string): string {
  return `${texture}:${clip}`;
}

export function registerVisualAnimations(scene: Phaser.Scene, spec: VisualSpriteSpec): void {
  if (!scene.textures.exists(spec.key)) return;
  const texture = scene.textures.get(spec.key);
  for (const [name, clip] of Object.entries(spec.clips)) {
    if (clip.frames.length === 0 || !clip.frames.every((frame) => texture.has(String(frame)))) continue;
    create(
      scene,
      visualAnimationKey(spec.key, name),
      clip.frames.map((frame) => ({ key: spec.key, frame })),
      clip.frameRate,
      clip.repeat ?? 0,
    );
  }
}

/**
 * Animation definitions, built from the player spec so that swapping the hero
 * sheet is a data change rather than a code change.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const frames = (indices: number[]) => indices.map((frame) => ({ key: spec.texture, frame }));

  create(scene, 'player-idle', frames(spec.anims.idle), 3, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), 1, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), 1, 0);
  create(scene, 'player-hurt', frames(spec.anims.hurt), 1, 0);

  create(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );

  create(
    scene,
    'smudge-wobble',
    [
      { key: TEX.smudge, frame: 0 },
      { key: TEX.smudge, frame: 1 },
    ],
    5,
    -1,
  );
}

function create(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}
