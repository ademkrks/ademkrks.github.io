import { z } from 'zod';

export const THEME_IDS = ['sage', 'amber', 'slate', 'graphite', 'ivory'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const LOCALES = ['en', 'tr'] as const;
export type Locale = (typeof LOCALES)[number];

export const RAIN_SPEEDS = ['slow', 'normal', 'brisk'] as const;
export type RainSpeed = (typeof RAIN_SPEEDS)[number];

export const RAIN_DENSITIES = ['low', 'medium', 'high'] as const;
export type RainDensity = (typeof RAIN_DENSITIES)[number];

export const PreferencesSchema = z.object({
  theme: z.enum(THEME_IDS).default('sage'),
  lang: z.enum(LOCALES).default('en'),
  motion: z.boolean().optional(),
  rainSpeed: z.enum(RAIN_SPEEDS).default('normal'),
  rainDensity: z.enum(RAIN_DENSITIES).default('medium'),
  rightPanelOpen: z.boolean().default(true)
});

export type StoredPreferences = z.infer<typeof PreferencesSchema>;

export interface ResolvedPreferences {
  theme: ThemeId;
  lang: Locale;
  motion: boolean;
  rainSpeed: RainSpeed;
  rainDensity: RainDensity;
  rightPanelOpen: boolean;
}

export const PREFERENCES_STORAGE_KEY = 'ademkrks.preferences.v1';

export function parseStoredPreferences(
  raw: string | null,
  prefersReducedMotion: boolean
): ResolvedPreferences {
  const defaults: ResolvedPreferences = {
    theme: 'sage',
    lang: 'en',
    motion: !prefersReducedMotion,
    rainSpeed: 'normal',
    rainDensity: 'medium',
    rightPanelOpen: true
  };

  if (!raw) {
    return defaults;
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    const result = PreferencesSchema.safeParse(parsedJson);
    if (!result.success) {
      return defaults;
    }

    return {
      theme: result.data.theme,
      lang: result.data.lang,
      motion: result.data.motion ?? !prefersReducedMotion,
      rainSpeed: result.data.rainSpeed,
      rainDensity: result.data.rainDensity,
      rightPanelOpen: result.data.rightPanelOpen
    };
  } catch {
    return defaults;
  }
}

export function serializePreferences(prefs: ResolvedPreferences): string {
  return JSON.stringify({
    theme: prefs.theme,
    lang: prefs.lang,
    motion: prefs.motion,
    rainSpeed: prefs.rainSpeed,
    rainDensity: prefs.rainDensity,
    rightPanelOpen: prefs.rightPanelOpen
  });
}
