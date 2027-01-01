import {
  PREFERENCES_STORAGE_KEY,
  THEME_IDS,
  parseStoredPreferences,
  serializePreferences,
  type Locale,
  type RainDensity,
  type RainSpeed,
  type ResolvedPreferences,
  type ThemeId
} from '#lib/validation/preferences.ts';

class PreferencesStore {
  theme = $state<ThemeId>('sage');
  lang = $state<Locale>('en');
  motion = $state<boolean>(true);
  rainSpeed = $state<RainSpeed>('normal');
  rainDensity = $state<RainDensity>('medium');
  rightPanelOpen = $state<boolean>(true);
  initialized = $state<boolean>(false);

  init(routeLocale?: Locale): void {
    if (typeof window === 'undefined') {
      if (routeLocale) {
        this.lang = routeLocale;
      }
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raw: string | null;
    try {
      raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    } catch {
      raw = null;
    }

    const resolved = parseStoredPreferences(raw, prefersReducedMotion);
    this.theme = resolved.theme;
    this.lang = routeLocale ?? resolved.lang;
    this.motion = resolved.motion;
    this.rainSpeed = resolved.rainSpeed;
    this.rainDensity = resolved.rainDensity;
    this.rightPanelOpen = resolved.rightPanelOpen;
    this.initialized = true;
    this.applyDomAttributes();
  }

  private getSnapshot(): ResolvedPreferences {
    return {
      theme: this.theme,
      lang: this.lang,
      motion: this.motion,
      rainSpeed: this.rainSpeed,
      rainDensity: this.rainDensity,
      rightPanelOpen: this.rightPanelOpen
    };
  }

  private persist(): void {
    if (typeof window === 'undefined') return;
    this.applyDomAttributes();
    try {
      window.localStorage.setItem(
        PREFERENCES_STORAGE_KEY,
        serializePreferences(this.getSnapshot())
      );
    } catch {
      // Ignore storage quota or private browsing errors gracefully.
    }
  }

  private applyDomAttributes(): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = this.theme;
    document.documentElement.dataset.motion = this.motion ? 'on' : 'off';
    document.documentElement.lang = this.lang;
  }

  setTheme(theme: ThemeId): void {
    this.theme = theme;
    this.persist();
  }

  cycleTheme(): ThemeId {
    const idx = THEME_IDS.indexOf(this.theme);
    const next = THEME_IDS[(idx + 1) % THEME_IDS.length] ?? 'sage';
    this.setTheme(next);
    return next;
  }

  setLang(lang: Locale): void {
    this.lang = lang;
    this.persist();
  }

  setMotion(enabled: boolean): void {
    this.motion = enabled;
    this.persist();
  }

  toggleMotion(): boolean {
    this.setMotion(!this.motion);
    return this.motion;
  }

  setRainSpeed(speed: RainSpeed): void {
    this.rainSpeed = speed;
    this.persist();
  }

  setRainDensity(density: RainDensity): void {
    this.rainDensity = density;
    this.persist();
  }

  toggleRightPanel(): boolean {
    this.rightPanelOpen = !this.rightPanelOpen;
    this.persist();
    return this.rightPanelOpen;
  }

  setRightPanelOpen(open: boolean): void {
    this.rightPanelOpen = open;
    this.persist();
  }
}

export const preferences = new PreferencesStore();
