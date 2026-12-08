/**
 * The spelling rule at the heart of Decodify: the last letters you touched
 * spell your power.
 *
 * Pure TypeScript with no Phaser import, so the whole rule is unit-tested in
 * tests/unit/spellbook.test.ts. See docs/DESIGN.md section 2.
 */

export const WORDS = ['HOP', 'ICE', 'TINY', 'GHOST'] as const;
export type Word = (typeof WORDS)[number];

/** How many letters the buffer remembers. Long enough for GHOST. */
export const BUFFER_SIZE = 5;

/** The longest dictionary word the buffer ends with, or null. */
export function activeWord(
  letters: readonly string[],
  dict: readonly string[] = WORDS,
): string | null {
  const text = letters.join('');
  let best: string | null = null;
  for (const word of dict) {
    if (text.endsWith(word) && (best === null || word.length > best.length)) best = word;
  }
  return best;
}

/**
 * Words the player is part-way through spelling: some non-empty tail of the
 * buffer is a proper prefix of the word. Used for HUD hints and stone glow.
 */
export function candidates(
  letters: readonly string[],
  dict: readonly string[] = WORDS,
): string[] {
  const text = letters.join('');
  const found: string[] = [];
  for (const word of dict) {
    for (let len = Math.min(text.length, word.length - 1); len > 0; len--) {
      if (word.startsWith(text.slice(text.length - len))) {
        found.push(word);
        break;
      }
    }
  }
  return found;
}

/**
 * Letters that would move the player closer to some word: the next letter of
 * every candidate, plus the first letter of every word (a fresh start).
 */
export function usefulLetters(
  letters: readonly string[],
  dict: readonly string[] = WORDS,
): Set<string> {
  const text = letters.join('');
  const useful = new Set<string>();
  for (const word of dict) {
    useful.add(word[0]);
    for (let len = Math.min(text.length, word.length - 1); len > 0; len--) {
      if (word.startsWith(text.slice(text.length - len))) useful.add(word[len]);
    }
  }
  return useful;
}

export type SpellReason = 'add' | 'erase' | 'clear';

export interface SpellChange {
  letters: string[];
  word: string | null;
  previous: string | null;
  reason: SpellReason;
}

/** The player's letter buffer. */
export class Spellbook {
  private buffer: string[] = [];

  constructor(
    private readonly dict: readonly string[] = WORDS,
    private readonly size = BUFFER_SIZE,
  ) {}

  get letters(): string[] {
    return [...this.buffer];
  }

  get word(): string | null {
    return activeWord(this.buffer, this.dict);
  }

  /** Add one letter; the oldest falls off when the buffer is full. */
  push(char: string): SpellChange {
    const previous = this.word;
    const letter = char.trim().charAt(0).toUpperCase();
    if (letter) {
      this.buffer.push(letter);
      if (this.buffer.length > this.size) this.buffer.shift();
    }
    return this.change(previous, 'add');
  }

  /** Erase the newest letter (what a Smudge does). */
  popLast(): SpellChange {
    const previous = this.word;
    this.buffer.pop();
    return this.change(previous, 'erase');
  }

  clear(): SpellChange {
    const previous = this.word;
    this.buffer = [];
    return this.change(previous, 'clear');
  }

  private change(previous: string | null, reason: SpellReason): SpellChange {
    return { letters: this.letters, word: this.word, previous, reason };
  }
}

/** The run's spellbook. Cleared whenever a level (re)starts. */
export const spellbook = new Spellbook();
