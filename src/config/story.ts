import type { Hollow } from '@/systems/Karma';

export type Speaker = 'Survivor' | 'Hero' | 'Vael' | 'Spirit' | 'Nullcodex';
export type DialogueLine = readonly [speaker: Speaker, line: string];
export type BossId = Hollow | 'vael';

export const STORY_COLOURS = {
  hero: 0x3fe0c5,
  gold: 0xf2c14e,
  corruption: 0xb03aff,
  warning: 0xff2e6e,
  ink: 0x120b21,
  paper: 0xeee7ff,
  frost: 0x8ad8ff,
} as const;

export const STORY = {
  survivor: [
    ['Survivor', 'He has come... and he will not stop.'],
    ['Hero', 'Who? Who has come?'],
    ['Survivor', 'The destroyer of worlds... the darkness from which all fear was born...'],
    ['Survivor', 'Vael... the Long Dark.'],
    ['Hero', 'The survivor goes still. The light begins to fade.'],
  ],
  firstVael: [
    [
      'Vael',
      "You fought to rewrite this world's fate. Yet every path you chose led you here... to me.",
    ],
    ['Vael', 'Rise, my Hollows. Let this wanderer fall... and be forgotten.'],
  ],
  freed: [['Spirit', 'Find the others. Free us all, and we will answer.']],
  archiveOpen: [['Spirit', 'You remembered us. Now let us remember the way.']],
  codex: [['Nullcodex', "A freed soul will return if called by its people's name: the Fallen."]],
  light: [
    ['Vael', 'Every name you speak, I will unwrite. Even yours.'],
    ['Hero', 'I may not be powerful enough to stop you... but I am not alone.'],
    ['Hero', 'TO ME, MY FALLEN!'],
  ],
  dark: [
    ['Vael', 'Every name you speak, I will unwrite. Even yours.'],
    ['Hero', 'Then let the dark answer the dark.'],
  ],
  dawn: [['Hero', 'The names return to the sky. Dawn follows.']],
  darkness: [['Hero', 'The sky stays black. Broken letters begin to circle the explorer.']],
} as const satisfies Record<string, readonly DialogueLine[]>;

export const TRUE_NAMES: Record<Hollow, string> = { kael: 'KAEL', ysolde: 'YSOLDE', rho: 'RHO' };

export const STORY_TIMING = {
  fadeMs: 4200,
  silenceMs: 650,
  transitionMs: 240,
  rewardCheckpointMs: 15000,
  guardMs: 10000,
  frostMs: 1200,
  spiritMs: 1300,
} as const;

export const ECLIPSE = { x: 723, y: 183, radius: 152, rim: 8, glow: 20 } as const;
export const WALKER_TOUGH = { health: 2, speed: 75 } as const;

export const COMBAT = {
  melee: { reach: 64, height: 48, damage: 1, cooldownMs: 320, effectMs: 140 },
  dodge: { speed: 470, durationMs: 140, cooldownMs: 650 },
  shadowStep: { speed: 575, durationMs: 185, cooldownMs: 520 },
  beam: { damage: 2, speed: 720, cooldownMs: 2200, lifeMs: 1250, radius: 9 },
  boots: { secondJumpVelocity: 520, gravityCompensation: -960, floatMs: 240 },
  wind: { push: 44 },
  capProjectiles: 24,
} as const;

export const STORY_AUDIO = {
  quiet: { level: 0.115, pitch: 1 },
  tension: { level: 0.14, pitch: 0.8 },
  storm: { level: 0.13, pitch: 0.65 },
  archive: { level: 0.11, pitch: 1.15 },
  finale: { level: 0.19, pitch: 0.85 },
  silence: { level: 0, pitch: 1 },
} as const;
