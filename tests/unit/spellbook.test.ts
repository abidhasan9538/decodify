import { describe, expect, it } from 'vitest';
import {
  BUFFER_SIZE,
  Spellbook,
  WORDS,
  activeWord,
  candidates,
  usefulLetters,
} from '@/systems/Spellbook';

const spell = (book: Spellbook, text: string) => [...text].map((c) => book.push(c)).at(-1);

describe('activeWord', () => {
  it('finds a word at the end of the buffer', () => {
    expect(activeWord(['H', 'O', 'P'])).toBe('HOP');
    expect(activeWord(['X', 'I', 'C', 'E'])).toBe('ICE');
  });

  it('returns null when the word is broken', () => {
    expect(activeWord(['H', 'O', 'P', 'I'])).toBeNull();
    expect(activeWord([])).toBeNull();
  });

  it('prefers the longest matching word', () => {
    expect(activeWord(['A', 'B'], ['B', 'AB'])).toBe('AB');
  });

  it('has no word that is a suffix of another (so the rule is unambiguous)', () => {
    for (const a of WORDS) {
      for (const b of WORDS) if (a !== b) expect(a.endsWith(b)).toBe(false);
    }
  });
});

describe('Spellbook', () => {
  it('spells HOP and reports the change', () => {
    const book = new Spellbook();
    const change = spell(book, 'HOP');
    expect(change).toEqual({ letters: ['H', 'O', 'P'], word: 'HOP', previous: null, reason: 'add' });
  });

  it('keeps only the last letters; the oldest fall off', () => {
    const book = new Spellbook();
    spell(book, 'HOPICE');
    expect(book.letters).toHaveLength(BUFFER_SIZE);
    expect(book.letters.join('')).toBe('OPICE');
    expect(book.word).toBe('ICE');
  });

  it('fits GHOST, the longest word', () => {
    const book = new Spellbook();
    spell(book, 'XXGHOST');
    expect(book.word).toBe('GHOST');
  });

  it('a wrong letter breaks the word', () => {
    const book = new Spellbook();
    spell(book, 'TINY');
    const change = book.push('G');
    expect(change.previous).toBe('TINY');
    expect(change.word).toBeNull();
  });

  it('popLast erases the newest letter (Smudge)', () => {
    const book = new Spellbook();
    spell(book, 'HOP');
    const change = book.popLast();
    expect(change).toMatchObject({ letters: ['H', 'O'], word: null, previous: 'HOP', reason: 'erase' });
    expect(new Spellbook().popLast().letters).toEqual([]);
  });

  it('erasing a decoy restores the word underneath', () => {
    const book = new Spellbook();
    spell(book, 'ICEX');
    expect(book.popLast().word).toBe('ICE');
  });

  it('clear empties the buffer', () => {
    const book = new Spellbook();
    spell(book, 'ICE');
    expect(book.clear()).toMatchObject({ letters: [], word: null, previous: 'ICE', reason: 'clear' });
  });

  it('normalises input to one upper-case letter and ignores blanks', () => {
    const book = new Spellbook();
    book.push('h');
    book.push(' ');
    book.push('op');
    expect(book.letters).toEqual(['H', 'O']);
  });
});

describe('hints', () => {
  it('lists words in progress', () => {
    expect(candidates(['H', 'O'])).toEqual(['HOP']);
    // "I" alone also starts ICE, and "H" alone also starts HOP.
    expect(candidates(['T', 'I'])).toEqual(['ICE', 'TINY']);
    expect(candidates(['X', 'H'])).toEqual(['HOP']);
    expect(candidates(['G', 'H'])).toEqual(['HOP', 'GHOST']);
  });

  it('a finished word is not a candidate', () => {
    expect(candidates(['H', 'O', 'P'])).toEqual([]);
  });

  it('useful letters include next letters and every first letter', () => {
    const useful = usefulLetters(['H', 'O']);
    expect(useful.has('P')).toBe(true);
    for (const w of WORDS) expect(useful.has(w[0])).toBe(true);
    expect(useful.has('X')).toBe(false);
  });
});
