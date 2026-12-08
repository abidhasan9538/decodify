import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '@/core/EventBus';
import { gameState } from '@/systems/GameState';

describe('run kill counter', () => {
  beforeEach(() => {
    gameState.startRun('1-1');
  });

  it('adds one per defeat and publishes the updated total', () => {
    const onKillsChanged = vi.fn();
    const unsubscribe = bus.on('kills:changed', onKillsChanged);

    expect(gameState.kills).toBe(0);
    gameState.addKill();
    gameState.addKill();
    unsubscribe();

    expect(gameState.kills).toBe(2);
    expect(onKillsChanged.mock.calls).toEqual([[{ kills: 1 }], [{ kills: 2 }]]);
  });

  it('keeps the total when the result screen and game scene start the next level', () => {
    gameState.addKill();
    gameState.startLevel('1-2');
    gameState.startLevel('1-2');

    expect(gameState.kills).toBe(1);

    gameState.addKill();
    gameState.startLevel('1-3');
    expect(gameState.kills).toBe(2);
  });

  it('restores the entry total after a death and publishes the rollback', () => {
    gameState.addKill();
    gameState.startLevel('1-2');
    gameState.addKill();

    const onKillsChanged = vi.fn();
    const unsubscribe = bus.on('kills:changed', onKillsChanged);
    expect(gameState.loseLife()).toBe(true);
    gameState.startLevel('1-2');
    unsubscribe();

    expect(gameState.kills).toBe(1);
    expect(onKillsChanged.mock.calls).toEqual([[{ kills: 1 }]]);
  });

  it('discards kills from each attempt when the player restarts repeatedly', () => {
    gameState.addKill();
    gameState.startLevel('1-2');

    gameState.addKill();
    gameState.startLevel('1-2');
    expect(gameState.kills).toBe(1);

    gameState.addKill();
    gameState.addKill();
    gameState.startLevel('1-2');
    expect(gameState.kills).toBe(1);
  });

  it('clears both the total and the entry total when a new run starts on the same level', () => {
    gameState.addKill();
    gameState.startLevel('1-2');
    gameState.addKill();

    gameState.startRun('1-2');
    expect(gameState.kills).toBe(0);

    gameState.addKill();
    gameState.startLevel('1-2');
    expect(gameState.kills).toBe(0);
  });
});
