import { describe, expect, it } from 'vitest';
import { Karma, HOLLOWS, storyDestination } from '@/systems/Karma';
import { gameState } from '@/systems/GameState';
import { SaveManager, type StorageLike } from '@/systems/SaveManager';

function storage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('Hollow choices and finale routing', () => {
  it('locks a Hollow choice for the duration of the run', () => {
    const karma = new Karma();
    expect(karma.choose('ysolde', 'consumed')).toBe(true);
    expect(karma.choose('ysolde', 'freed')).toBe(false);
    expect(karma.snapshot.ysolde).toBe('consumed');
    expect(karma.learnTheCall()).toBe(false);
  });

  it('routes a run with no choices straight to the dark finale', () => {
    const karma = new Karma();
    expect(storyDestination('1-4', '1-5', karma)).toBe('1-6');
    expect(karma.ending).toBe('dark');
    expect(storyDestination('1-1', '1-2', karma)).toBe('1-2');
  });

  it('requires both three freed names and the learned call for light', () => {
    const karma = new Karma();
    for (const name of HOLLOWS) karma.choose(name, 'freed');
    expect(storyDestination('1-4', '1-5', karma)).toBe('1-5');
    expect(karma.ending).toBe('dark');
    expect(karma.learnTheCall()).toBe(true);
    expect(karma.ending).toBe('light');
  });

  it('restores choices after saving and preserves them across scene restarts', () => {
    const store = storage();
    gameState.startRun('1-4');
    gameState.karma.choose('kael', 'freed');
    new SaveManager(store).saveRun(gameState.checkpoint);
    const checkpoint = new SaveManager(store).run;
    expect(checkpoint).not.toBeNull();
    if (!checkpoint) return;
    gameState.startRun('1-4');
    gameState.resume(checkpoint);
    gameState.startLevel('1-4');
    expect(gameState.karma.choose('kael', 'consumed')).toBe(false);
    expect(gameState.karma.snapshot.kael).toBe('freed');
    gameState.startRun('1-4');
    expect(gameState.karma.snapshot.kael).toBeNull();
  });

  it('leaves the saved run alone when a judge previews the light finale', () => {
    const save = new SaveManager(storage());
    gameState.startRun('1-2');
    save.saveRun(gameState.checkpoint);
    gameState.startRun('1-6');
    gameState.preview = true;
    save.saveRun(gameState.checkpoint);
    expect(save.run?.levelId).toBe('1-2');
  });
});
