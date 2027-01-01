import type { RainDensity, RainSpeed } from '#lib/validation/preferences.ts';

export interface RainParticle {
  x: number;
  y: number;
  /** Pixels per second, independent of monitor refresh rate */
  velocityY: number;
  glyph: '0' | '1';
  alpha: number;
}

export interface BinaryRainConfig {
  enabled: boolean;
  speed: RainSpeed;
  density: RainDensity;
  color: string;
  opacity: number;
}

export interface RainScheduler {
  requestFrame: (cb: FrameRequestCallback) => number;
  cancelFrame: (id: number) => void;
  now: () => number;
}

const SPEED_MULTIPLIER: Record<RainSpeed, number> = {
  slow: 0.6,
  normal: 1.0,
  brisk: 1.45
};

const DENSITY_MULTIPLIER: Record<RainDensity, number> = {
  low: 0.55,
  medium: 1.0,
  high: 1.45
};

/**
 * Computes a bounded particle count scaled to viewport width so mobile
 * and ultra-wide displays stay sparse, calm, and lightweight.
 */
export function computeParticleCap(width: number, density: RainDensity): number {
  const safeWidth = Math.max(0, width);
  let baseCap: number;
  if (safeWidth < 480) {
    baseCap = 16;
  } else if (safeWidth < 768) {
    baseCap = 28;
  } else if (safeWidth < 1200) {
    baseCap = 46;
  } else {
    baseCap = 62;
  }
  const scaled = Math.round(baseCap * DENSITY_MULTIPLIER[density]);
  return Math.max(8, Math.min(84, scaled));
}

export function createParticles(
  width: number,
  height: number,
  density: RainDensity,
  rng: () => number = Math.random
): RainParticle[] {
  const count = computeParticleCap(width, density);
  const particles: RainParticle[] = [];
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);

  for (let i = 0; i < count; i++) {
    const r = rng();
    particles.push({
      x: Math.floor(rng() * safeW),
      y: rng() * safeH,
      // 10 to 27 px/sec -> calm, unhurried drift at any refresh rate
      velocityY: 10 + r * 17,
      glyph: r > 0.5 ? '1' : '0',
      alpha: 0.55 + rng() * 0.45
    });
  }

  return particles;
}

export class BinaryRainEngine {
  private ctx: CanvasRenderingContext2D | null;
  private scheduler: RainScheduler;
  private config: BinaryRainConfig;
  private rng: () => number;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private particles: RainParticle[] = [];
  private rafId: number | null = null;
  private lastFrameTime: number | null = null;
  private documentHidden = false;
  private frameCount = 0;
  private lastNotifiedRunning: boolean | null = null;
  private onRunningChange?: (running: boolean) => void;

  constructor(
    ctx: CanvasRenderingContext2D | null,
    config: BinaryRainConfig,
    scheduler?: RainScheduler,
    onRunningChange?: (running: boolean) => void,
    rng: () => number = Math.random
  ) {
    this.ctx = ctx;
    this.config = { ...config };
    this.scheduler = scheduler ?? {
      requestFrame: (cb) => window.requestAnimationFrame(cb),
      cancelFrame: (id) => window.cancelAnimationFrame(id),
      now: () => performance.now()
    };
    this.onRunningChange = onRunningChange;
    this.rng = rng;
  }

  isRunning(): boolean {
    return this.rafId !== null;
  }

  getFrameCount(): number {
    return this.frameCount;
  }

  getParticleCount(): number {
    return this.particles.length;
  }

  getParticles(): readonly RainParticle[] {
    return this.particles;
  }

  resize(width: number, height: number, dpr = 1): void {
    this.width = Math.max(0, width);
    this.height = Math.max(0, height);
    this.dpr = Math.max(1, Math.min(2, dpr));
    this.particles = createParticles(this.width, this.height, this.config.density, this.rng);

    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    if (!this.shouldRun()) {
      this.clearCanvas();
    }
  }

  updateConfig(partial: Partial<BinaryRainConfig>): void {
    const prevDensity = this.config.density;
    this.config = { ...this.config, ...partial };

    if (partial.density && partial.density !== prevDensity && this.width > 0 && this.height > 0) {
      this.particles = createParticles(this.width, this.height, this.config.density, this.rng);
    }

    this.syncLoopState();
  }

  setDocumentHidden(hidden: boolean): void {
    this.documentHidden = hidden;
    this.syncLoopState();
  }

  start(): void {
    this.config.enabled = true;
    this.syncLoopState();
  }

  stop(): void {
    this.config.enabled = false;
    this.haltLoop(true);
  }

  destroy(): void {
    this.haltLoop(true);
    this.particles = [];
    this.ctx = null;
  }

  private notifyRunning(running: boolean): void {
    if (this.lastNotifiedRunning === running) return;
    this.lastNotifiedRunning = running;
    this.onRunningChange?.(running);
  }

  private shouldRun(): boolean {
    return this.config.enabled && !this.documentHidden && this.width > 0 && this.height > 0;
  }

  private syncLoopState(): void {
    if (this.shouldRun()) {
      if (this.rafId === null) {
        this.lastFrameTime = null;
        this.rafId = this.scheduler.requestFrame(this.tick);
        this.notifyRunning(true);
      }
    } else {
      this.haltLoop(!this.config.enabled);
    }
  }

  private haltLoop(shouldClear: boolean): void {
    if (this.rafId !== null) {
      this.scheduler.cancelFrame(this.rafId);
      this.rafId = null;
    }
    this.lastFrameTime = null;
    if (shouldClear) {
      this.clearCanvas();
    }
    this.notifyRunning(false);
  }

  private clearCanvas(): void {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  private tick = (timestamp: number): void => {
    if (!this.shouldRun()) {
      this.haltLoop(!this.config.enabled);
      return;
    }

    const prev = this.lastFrameTime ?? timestamp;
    // Clamp delta to 100ms so background tab resumption never teleports glyphs.
    const deltaSeconds = Math.min(Math.max((timestamp - prev) / 1000, 0), 0.1);
    this.lastFrameTime = timestamp;

    this.step(deltaSeconds);
    this.render();
    this.frameCount += 1;

    this.rafId = this.scheduler.requestFrame(this.tick);
  };

  step(deltaSeconds: number): void {
    const multiplier = SPEED_MULTIPLIER[this.config.speed];
    const h = this.height;
    if (h <= 0) return;

    for (const p of this.particles) {
      p.y += p.velocityY * multiplier * deltaSeconds;
      if (p.y > h + 16) {
        p.y = -12;
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.font = '14px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = this.config.color;

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0.08, Math.min(1, p.alpha * this.config.opacity));
      ctx.fillText(p.glyph, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }
}
