import { describe, expect, it, vi } from 'vitest';
import {
  BinaryRainEngine,
  computeParticleCap,
  type RainScheduler
} from '#lib/components/binary-rain-engine.ts';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createMockScheduler() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const cancelled: number[] = [];
  let nowMs = 0;

  const scheduler: RainScheduler = {
    requestFrame: (cb) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      cancelled.push(id);
      callbacks.delete(id);
    },
    now: () => nowMs
  };

  return {
    scheduler,
    callbacks,
    cancelled,
    flush(timestamp: number) {
      nowMs = timestamp;
      const pending = Array.from(callbacks.entries());
      callbacks.clear();
      for (const [, cb] of pending) {
        cb(timestamp);
      }
    }
  };
}

describe('BinaryRainEngine', () => {
  it('bounds particle counts cleanly by viewport width and density', () => {
    expect(computeParticleCap(360, 'low')).toBeLessThan(computeParticleCap(360, 'high'));
    expect(computeParticleCap(360, 'medium')).toBeLessThan(computeParticleCap(1440, 'medium'));
    expect(computeParticleCap(3840, 'high')).toBeLessThanOrEqual(84);
    expect(computeParticleCap(320, 'low')).toBeGreaterThanOrEqual(8);
  });

  it('produces identical particle displacement at 60Hz and 120Hz via the actual engine loop', () => {
    const mock60 = createMockScheduler();
    const mock120 = createMockScheduler();

    const engine60 = new BinaryRainEngine(
      null,
      { enabled: true, speed: 'normal', density: 'medium', color: '#82a688', opacity: 0.48 },
      mock60.scheduler,
      undefined,
      createSeededRng(42)
    );
    const engine120 = new BinaryRainEngine(
      null,
      { enabled: true, speed: 'normal', density: 'medium', color: '#82a688', opacity: 0.48 },
      mock120.scheduler,
      undefined,
      createSeededRng(42)
    );

    engine60.resize(1280, 900, 1);
    engine120.resize(1280, 900, 1);

    engine60.start();
    engine120.start();

    // Baseline tick at t=0 initializes lastFrameTime on both engines
    mock60.flush(0);
    mock120.flush(0);

    // Advance exactly 1,000 ms at 60Hz (60 frames) vs 120Hz (120 frames)
    for (let i = 1; i <= 60; i++) {
      mock60.flush((i * 1000) / 60);
    }
    for (let i = 1; i <= 120; i++) {
      mock120.flush((i * 1000) / 120);
    }

    const particles60 = engine60.getParticles();
    const particles120 = engine120.getParticles();
    expect(particles60.length).toBeGreaterThan(0);
    expect(particles60.length).toBe(particles120.length);

    for (let i = 0; i < particles60.length; i++) {
      expect(particles60[i]?.y).toBeCloseTo(particles120[i]?.y ?? -1, 3);
    }

    engine60.destroy();
    engine120.destroy();
  });

  it('halts requestAnimationFrame when stopped or hidden and avoids per-frame state callbacks', () => {
    const mock = createMockScheduler();
    const onRunningChange = vi.fn();

    const engine = new BinaryRainEngine(
      null,
      { enabled: true, speed: 'normal', density: 'medium', color: '#82a688', opacity: 0.48 },
      mock.scheduler,
      onRunningChange,
      createSeededRng(7)
    );

    engine.resize(1280, 720, 1);
    engine.start();
    expect(engine.isRunning()).toBe(true);
    expect(onRunningChange).toHaveBeenCalledTimes(1);
    expect(onRunningChange).toHaveBeenLastCalledWith(true);

    // Run 10 frames and verify onRunningChange is NOT called per frame
    for (let i = 1; i <= 10; i++) {
      mock.flush(i * 16);
    }
    expect(engine.getFrameCount()).toBe(10);
    expect(onRunningChange).toHaveBeenCalledTimes(1);

    // Pause when tab becomes hidden
    engine.setDocumentHidden(true);
    expect(engine.isRunning()).toBe(false);
    expect(mock.callbacks.size).toBe(0);
    expect(onRunningChange).toHaveBeenCalledTimes(2);
    expect(onRunningChange).toHaveBeenLastCalledWith(false);

    // Resume when tab becomes visible
    engine.setDocumentHidden(false);
    expect(engine.isRunning()).toBe(true);
    expect(onRunningChange).toHaveBeenCalledTimes(3);
    mock.flush(200);
    expect(engine.getFrameCount()).toBe(11);

    // Hard stop when user disables motion
    engine.stop();
    expect(engine.isRunning()).toBe(false);
    expect(mock.callbacks.size).toBe(0);
    expect(onRunningChange).toHaveBeenCalledTimes(4);
    const frozenCount = engine.getFrameCount();
    mock.flush(250);
    expect(engine.getFrameCount()).toBe(frozenCount);
  });
});
