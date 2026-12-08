export const HOLLOWS = ['kael', 'ysolde', 'rho'] as const;
export type Hollow = (typeof HOLLOWS)[number];
export type Verdict = 'freed' | 'consumed';
export type Ending = 'light' | 'dark';

export interface KarmaProgress {
  kael: Verdict | null;
  ysolde: Verdict | null;
  rho: Verdict | null;
  learnedTheCall: boolean;
}

function verdict(value: unknown): Verdict | null {
  return value === 'freed' || value === 'consumed' ? value : null;
}

export class Karma {
  private progress: KarmaProgress;

  constructor(raw?: Partial<KarmaProgress>) {
    this.progress = {
      kael: verdict(raw?.kael),
      ysolde: verdict(raw?.ysolde),
      rho: verdict(raw?.rho),
      learnedTheCall: false,
    };
    this.progress.learnedTheCall = this.allFreed && raw?.learnedTheCall === true;
  }

  get snapshot(): KarmaProgress {
    return { ...this.progress };
  }

  get allFreed(): boolean {
    return HOLLOWS.every((name) => this.progress[name] === 'freed');
  }

  get anyConsumed(): boolean {
    return HOLLOWS.some((name) => this.progress[name] === 'consumed');
  }

  get ending(): Ending {
    return this.allFreed && this.progress.learnedTheCall ? 'light' : 'dark';
  }

  choose(name: Hollow, choice: Verdict): boolean {
    if (this.progress[name] !== null) return false;
    this.progress[name] = choice;
    return true;
  }

  learnTheCall(): boolean {
    if (!this.allFreed) return false;
    this.progress.learnedTheCall = true;
    return true;
  }
}

/** The Archive is optional. Judge access through Level Select is separate. */
export function storyDestination(
  levelId: string,
  normalNext: string | undefined,
  karma: Karma,
): string | undefined {
  if (levelId === '1-4' && !karma.allFreed) return '1-6';
  return normalNext;
}
