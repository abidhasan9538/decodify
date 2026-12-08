import type Phaser from 'phaser';
import type { VisualSpriteSpec } from '@/core/animations';

interface ArtFile {
  key: string;
  file: string;
}

interface EnvironmentLayer extends ArtFile {
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  scrollFactor: number;
  /** A loaded sky covers the view and can replace the procedural backdrop. */
  sky?: boolean;
}

export const LEVEL_ONE_ART: {
  layers: readonly EnvironmentLayer[];
  hero?: ArtFile & VisualSpriteSpec & { frameWidth: number; frameHeight: number };
} = { layers: [] };

export function preloadLevelOneArt(scene: Phaser.Scene): void {
  const base = `${import.meta.env.BASE_URL}assets/level-1/`;
  for (const { key, file } of LEVEL_ONE_ART.layers) {
    scene.load.image(key, base + file);
  }

  const hero = LEVEL_ONE_ART.hero;
  if (hero) {
    scene.load.spritesheet(hero.key, base + hero.file, {
      frameWidth: hero.frameWidth,
      frameHeight: hero.frameHeight,
    });
  }
}
