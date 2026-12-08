import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { LEVEL_ONE_ART } from '@/content/levelOneArt';
import { TEX } from '@/core/textures';
import type { BackdropName, Theme } from '@/types';

type BackdropPalette = Pick<Theme, 'sky' | 'hillFar' | 'hillNear' | 'cloud'> & { planet?: boolean };

const STORY_BACKDROPS: Record<BackdropName, BackdropPalette> = {
  'dark-planet': {
    sky: 0x241336,
    hillFar: 0x1b112c,
    hillNear: 0x120d21,
    cloud: 0x39224b,
    planet: true,
  },
  'deep-night': {
    sky: 0x0c0918,
    hillFar: 0x120e22,
    hillNear: 0x080711,
    cloud: 0x1b142c,
  },
};

const PLANET = {
  x: 731,
  y: 198,
  radius: 157,
  haloColor: 0x9c58ba,
  haloLayers: [
    { padding: 36, alpha: 0.04 },
    { padding: 24, alpha: 0.06 },
    { padding: 13, alpha: 0.09 },
    { padding: 5, alpha: 0.14 },
  ],
  rimColor: 0x925fab,
  face: { xOffset: 8, inset: 9, color: 0x321c48 },
  bandColor: 0x56366c,
  bands: [
    { xOffset: -20, yOffset: -66, width: 210, height: 16, alpha: 0.42 },
    { xOffset: 16, yOffset: -23, width: 242, height: 23, alpha: 0.38 },
    { xOffset: -6, yOffset: 22, width: 258, height: 18, alpha: 0.31 },
    { xOffset: -12, yOffset: 67, width: 205, height: 11, alpha: 0.27 },
  ],
};

/** Returns true when the imported sky can replace the default backdrop. */
export function drawLevelOneLayers(scene: Phaser.Scene): boolean {
  let hasSky = false;
  for (const layer of LEVEL_ONE_ART.layers) {
    if (!scene.textures.exists(layer.key)) continue;
    scene.add.image(layer.x, layer.y, layer.key)
      .setOrigin(0, 1)
      .setDisplaySize(layer.width, layer.height)
      .setScrollFactor(layer.scrollFactor, 0)
      .setDepth(layer.depth);
    if (layer.sky) hasSky = true;
  }
  return hasSky;
}

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  backdrop?: BackdropName,
): void {
  const story = backdrop ? STORY_BACKDROPS[backdrop] : undefined;
  const palette = story ?? theme;
  scene.cameras.main.setBackgroundColor(palette.sky);

  if (story?.planet) {
    drawPlanet(scene);
  } else if (!story) {
    // Sun / moon, pinned to the camera.
    const sun = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH.hills - 1);
    sun.fillStyle(0xffffff, 0.18);
    sun.fillCircle(GAME.WIDTH - 150, 110, 80);
    sun.fillStyle(0xffffff, 0.3);
    sun.fillCircle(GAME.WIDTH - 150, 110, 52);
  }

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(palette.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(palette.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(palette.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }

  if (!story && theme.snow) addSnowfall(scene);
}

function drawPlanet(scene: Phaser.Scene): void {
  const { x, y, radius, haloColor, haloLayers, rimColor, face, bandColor, bands } = PLANET;
  const planet = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.hills - 1);

  for (const { padding, alpha } of haloLayers) {
    planet.fillStyle(haloColor, alpha);
    planet.fillCircle(x, y, radius + padding);
  }
  planet.fillStyle(rimColor);
  planet.fillCircle(x, y, radius);
  // Offset the dark face so the lit rim is wider on the left.
  planet.fillStyle(face.color);
  planet.fillCircle(x + face.xOffset, y, radius - face.inset);

  for (const { xOffset, yOffset, width, height, alpha } of bands) {
    planet.fillStyle(bandColor, alpha);
    planet.fillEllipse(x + xOffset, y + yOffset, width, height);
  }
}

/** Two layers of falling snow pinned to the camera: slow far flakes, faster near ones. */
function addSnowfall(scene: Phaser.Scene): void {
  const layer = (depth: number, scale: number, speed: number, alpha: number, frequency: number) =>
    scene.add
      .particles(0, -10, TEX.snowflake, {
        x: { min: -40, max: GAME.WIDTH + 40 },
        lifespan: 9000,
        speedY: { min: speed * 0.7, max: speed },
        speedX: { min: -18, max: 10 },
        scale: { min: scale * 0.6, max: scale },
        alpha,
        frequency,
        advance: 8000,
      })
      .setScrollFactor(0)
      .setDepth(depth);

  layer(DEPTH.clouds + 1, 0.6, 32, 0.6, 90);
  layer(DEPTH.effects - 1, 1, 60, 0.85, 260);
}
