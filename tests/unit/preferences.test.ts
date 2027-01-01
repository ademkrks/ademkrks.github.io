import { describe, expect, it } from 'vitest';
import {
  THEME_IDS,
  parseStoredPreferences,
  serializePreferences,
  type ResolvedPreferences
} from '#lib/validation/preferences.ts';

describe('preferences validation and persistence', () => {
  it('returns calm defaults respecting prefers-reduced-motion when storage is empty', () => {
    const standard = parseStoredPreferences(null, false);
    expect(standard.theme).toBe('sage');
    expect(standard.lang).toBe('en');
    expect(standard.motion).toBe(true);
    expect(standard.rightPanelOpen).toBe(true);

    const reduced = parseStoredPreferences(null, true);
    expect(reduced.motion).toBe(false);
  });

  it('preserves explicit stored motion preference even when reduced-motion is set', () => {
    const raw = JSON.stringify({
      theme: 'amber',
      lang: 'tr',
      motion: true,
      rainSpeed: 'slow',
      rainDensity: 'low',
      rightPanelOpen: false
    });
    const parsed = parseStoredPreferences(raw, true);
    expect(parsed).toEqual({
      theme: 'amber',
      lang: 'tr',
      motion: true,
      rainSpeed: 'slow',
      rainDensity: 'low',
      rightPanelOpen: false
    });
  });

  it('falls back safely on corrupted JSON or disallowed theme values', () => {
    expect(parseStoredPreferences('{bad-json', false).theme).toBe('sage');
    expect(parseStoredPreferences(JSON.stringify({ theme: 'neon-cyber' }), false).theme).toBe(
      'sage'
    );
  });

  it('round-trips all five approved themes', () => {
    for (const theme of THEME_IDS) {
      const input: ResolvedPreferences = {
        theme,
        lang: 'en',
        motion: false,
        rainSpeed: 'brisk',
        rainDensity: 'high',
        rightPanelOpen: true
      };
      const serialized = serializePreferences(input);
      expect(parseStoredPreferences(serialized, false)).toEqual(input);
    }
  });
});
