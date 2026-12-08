import { registerEntity } from '@/core/Registry';
import { WALKER_TOUGH } from '@/config/story';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Smudge } from '@/entities/enemies/Smudge';
import { Crawl, RuneWall } from '@/entities/Barriers';
import { Letter } from '@/entities/Letter';
import { Water } from '@/entities/Water';
import { createOracle } from '@/content/oracle';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => {
  const enemy = new Walker(scene, spec.x, spec.y);
  if (spec.variant === 'tough') {
    enemy.health = WALKER_TOUGH.health;
    enemy.speed = WALKER_TOUGH.speed;
    enemy.setTint(0xdcb9ff);
  }
  return enemy;
});

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

// Decodify: Spell It to Survive. See docs/DESIGN.md section 4.

registerEntity('letter', (scene, spec) => new Letter(scene, spec.x, spec.y, String(spec.char ?? '?')));

registerEntity('water', (scene, spec) => new Water(scene, spec.x, spec.y, Number(spec.w ?? 1)).zone);

registerEntity('crawl', (scene, spec) => {
  new Crawl(scene, spec.x, spec.y, Number(spec.w ?? 1));
  return scene.add.zone(spec.x, spec.y, 1, 1);
});

registerEntity('runewall', (scene, spec) => {
  new RuneWall(scene, spec.x, spec.y, Number(spec.h ?? 1));
  return scene.add.zone(spec.x, spec.y, 1, 1);
});

registerEntity('enemy.smudge', (scene, spec) => new Smudge(scene, spec.x, spec.y));

registerEntity('npc.oracle', (scene, spec) => createOracle(scene, spec));

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
