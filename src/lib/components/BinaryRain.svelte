<script lang="ts">
  import { onMount } from 'svelte';
  import { preferences } from '#lib/stores/preferences.svelte.ts';
  import { BinaryRainEngine } from '#lib/components/binary-rain-engine.ts';

  type RainCanvasElement = HTMLCanvasElement & {
    getRainFrameCount?: () => number;
  };

  let canvasEl: RainCanvasElement | null = null;
  let engine: BinaryRainEngine | null = null;
  let running = $state(false);

  function readThemeRainStyle(): { color: string; opacity: number } {
    if (typeof window === 'undefined') {
      return { color: '#82a688', opacity: 0.48 };
    }
    const styles = window.getComputedStyle(document.documentElement);
    const color = styles.getPropertyValue('--rain-color').trim() || '#82a688';
    const parsedOpacity = Number.parseFloat(styles.getPropertyValue('--rain-opacity').trim());
    return {
      color,
      opacity: Number.isFinite(parsedOpacity) ? parsedOpacity : 0.48
    };
  }

  function resizeCanvas(): void {
    if (!canvasEl || !engine) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvasEl.width = Math.floor(width * dpr);
    canvasEl.height = Math.floor(height * dpr);
    canvasEl.style.width = `${width}px`;
    canvasEl.style.height = `${height}px`;
    engine.resize(width, height, dpr);
  }

  onMount(() => {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    const rainStyle = readThemeRainStyle();

    engine = new BinaryRainEngine(
      ctx,
      {
        enabled: preferences.motion,
        speed: preferences.rainSpeed,
        density: preferences.rainDensity,
        color: rainStyle.color,
        opacity: rainStyle.opacity
      },
      undefined,
      (isRunning) => {
        running = isRunning;
      }
    );

    canvasEl.getRainFrameCount = () => engine?.getFrameCount() ?? 0;

    resizeCanvas();
    engine.setDocumentHidden(document.hidden);

    const handleResize = (): void => resizeCanvas();
    const handleVisibility = (): void => {
      engine?.setDocumentHidden(document.hidden);
    };

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const handleReducedMotionChange = (event: MediaQueryListEvent): void => {
      if (event.matches) {
        preferences.setMotion(false);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    mediaQuery?.addEventListener('change', handleReducedMotionChange);

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      mediaQuery?.removeEventListener('change', handleReducedMotionChange);
      if (canvasEl) {
        delete canvasEl.getRainFrameCount;
      }
      engine?.destroy();
      engine = null;
    };
  });

  $effect(() => {
    // Re-sync whenever theme, motion, speed, or density changes.
    const currentTheme = preferences.theme;
    const enabled = preferences.motion;
    const speed = preferences.rainSpeed;
    const density = preferences.rainDensity;

    if (!engine) return;
    void currentTheme;
    const rainStyle = readThemeRainStyle();
    engine.updateConfig({
      enabled,
      speed,
      density,
      color: rainStyle.color,
      opacity: rainStyle.opacity
    });
  });
</script>

<canvas
  bind:this={canvasEl}
  class="binary-rain"
  aria-hidden="true"
  data-testid="binary-rain-canvas"
  data-rain-running={running ? 'true' : 'false'}
></canvas>

<style>
  .binary-rain {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    display: block;
  }
</style>
