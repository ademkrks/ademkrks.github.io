import { describe, expect, it } from 'vitest';
import { PROFILE_CONTENT, ProfileContentSchema } from '#lib/content/profile.ts';
import { PROJECT_SLUGS } from '#lib/content/projects.ts';
import { DICTIONARIES } from '#lib/i18n/dictionary.ts';
import { THEME_IDS } from '#lib/validation/preferences.ts';

describe('profile content and i18n integrity', () => {
  it('validates profile content against strict Zod schema with all 13 projects and 5 focus areas', () => {
    const result = ProfileContentSchema.safeParse(PROFILE_CONTENT);
    expect(result.success).toBe(true);
    expect(PROFILE_CONTENT.projectTree.map((p) => p.slug)).toEqual([...PROJECT_SLUGS]);
    expect(PROFILE_CONTENT.focusAreas).toHaveLength(5);
    expect(PROFILE_CONTENT.biography.en).toHaveLength(3);
    expect(PROFILE_CONTENT.biography.tr).toHaveLength(3);
    expect(PROFILE_CONTENT.biography.en.join(' ')).toContain('FinGPT Micro');
    expect(PROFILE_CONTENT.biography.tr.join(' ')).toContain('FinGPT Micro');
    expect(PROFILE_CONTENT.title.en).toBe('Computer Engineering Student');
    expect(PROFILE_CONTENT.title.tr).toBe('Bilgisayar Mühendisliği Öğrencisi');
  });

  it('provides complete English and Turkish labels for all themes and navigation items', () => {
    for (const locale of ['en', 'tr'] as const) {
      const dict = DICTIONARIES[locale];
      for (const theme of THEME_IDS) {
        expect(dict.themes[theme].length).toBeGreaterThan(0);
      }
      expect(dict.nav.certifications.length).toBeGreaterThan(0);
      expect(dict.nav.openSource.length).toBeGreaterThan(0);
      expect(dict.profile.fipTitle).toContain('FIP');
      expect(dict.profile.fingptTitle).toContain('FinGPT Micro');
    }
  });
});
