import { describe, expect, it } from 'vitest';
import { cleanRiddles } from '@/systems/riddles';

describe('cleanRiddles', () => {
  it('returns null when the model gave nothing (offline fallback)', () => {
    expect(cleanRiddles(null, 'ICE')).toBeNull();
    expect(cleanRiddles([], 'ICE')).toBeNull();
  });

  it('drops lines that spell out the answer, in any case', () => {
    expect(cleanRiddles(['Say ice to freeze it', 'Cold makes rivers walkable.'], 'ICE')).toEqual([
      'Cold makes rivers walkable.',
    ]);
  });

  it('strips quotes and drops lines that are too short or too long', () => {
    const long = 'x'.repeat(91);
    expect(cleanRiddles(['"A leap for the bold."', 'ok', long], 'HOP')).toEqual(['A leap for the bold.']);
  });

  it('keeps at most three lines', () => {
    expect(cleanRiddles(['one riddle', 'two riddle', 'three riddle', 'four riddle'], 'GHOST')).toHaveLength(3);
  });

  it('returns null when every line leaks the answer', () => {
    expect(cleanRiddles(['tiny tiny', 'be TINY'], 'tiny')).toBeNull();
  });
});
