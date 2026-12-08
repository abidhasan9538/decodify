import type { BossId } from '@/config/story';

export type BossAttack =
  | 'charge'
  | 'slam'
  | 'shield'
  | 'lances'
  | 'tide'
  | 'pools'
  | 'line'
  | 'copies'
  | 'phase'
  | 'unwriting'
  | 'wave'
  | 'hand'
  | 'silence'
  | 'drift';

export const ATTACK_NAME: Record<BossAttack, string> = {
  charge: 'SHIELD CHARGE',
  slam: 'GROUND SLAM',
  shield: 'SHIELD THROW',
  lances: 'ICE LANCES',
  tide: 'BLACK TIDE',
  pools: 'MIRROR POOLS',
  line: 'LINE DASH',
  copies: 'SHADOW COPIES',
  phase: 'PHASE WALL',
  unwriting: 'UNWRITING',
  wave: 'ERASURE WAVE',
  hand: 'ECLIPSE HAND',
  silence: 'SILENCE',
  drift: 'DRIFT',
};

interface BossSpec {
  name: string;
  health: number;
  width: number;
  height: number;
  color: number;
  attacks: readonly BossAttack[];
}

export const BOSSES: Record<BossId, BossSpec> = {
  kael: {
    name: 'THE BULWARK',
    health: 5,
    width: 51,
    height: 65,
    color: 0x73647f,
    attacks: ['charge', 'slam', 'shield'],
  },
  ysolde: {
    name: 'THE DROWNED CHOIR',
    health: 6,
    width: 48,
    height: 72,
    color: 0x586a9d,
    attacks: ['lances', 'tide', 'pools'],
  },
  rho: {
    name: 'THE UNSEEN',
    health: 6,
    width: 42,
    height: 62,
    color: 0x513061,
    attacks: ['line', 'copies', 'phase'],
  },
  vael: {
    name: 'VAEL, THE LONG DARK',
    health: 12,
    width: 66,
    height: 104,
    color: 0x281737,
    attacks: ['unwriting', 'wave', 'hand', 'drift'],
  },
};

export const BOSS_RULES = {
  phaseTwoRatio: 0.5,
  defeatRatio: 0.25,
  finishHealth: 1,
  restMs: 540,
  warningMs: 930,
  fastWarningMs: 660,
  handWarningMs: 1050,
  activeMs: 410,
  chargeMs: 930,
  tideMs: 950,
  risingTideMs: 1500,
  silenceMs: 4000,
  stunMs: 1250,
  fastStunMs: 920,
  dashSpeed: 690,
  fastDashSpeed: 820,
  phaseWardDistance: 72,
  projectileSpeed: 235,
  waveSpeed: 330,
  projectileMs: 3300,
  projectileRadius: 8,
  shieldRadius: 15,
  shieldReturnMs: 520,
  spread: 0.21,
  tideHeight: 30,
  highTideHeight: 43,
  handHeight: 112,
  handWidth: 78,
  groundAttackHeight: 24,
  spiritCount: 3,
  spiritDamage: 1,
  spiritRange: 210,
  wallGap: 16,
} as const;
