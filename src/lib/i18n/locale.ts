import type { NavSectionId } from '#lib/i18n/dictionary.ts';
import type { Locale } from '#lib/validation/preferences.ts';

export function detectRouteLocale(pathname: string): Locale {
  return pathname === '/tr' || pathname.startsWith('/tr/') ? 'tr' : 'en';
}

export function stripLocalePrefix(pathname: string): string {
  const normalized = pathname.endsWith('/') ? pathname : `${pathname}/`;
  if (normalized === '/tr/') {
    return '/';
  }
  if (normalized.startsWith('/tr/')) {
    return normalized.slice(3);
  }
  return normalized;
}

export function localizePath(basePath: string, locale: Locale): string {
  const clean = basePath.startsWith('/') ? basePath : `/${basePath}`;
  const withTrailing = clean.endsWith('/') ? clean : `${clean}/`;
  const stripped = stripLocalePrefix(withTrailing);
  if (locale === 'tr') {
    return stripped === '/' ? '/tr/' : `/tr${stripped}`;
  }
  return stripped;
}

export function detectActiveSection(pathname: string): NavSectionId {
  const base = stripLocalePrefix(pathname);
  if (base === '/') return 'profile';
  if (base.startsWith('/projects/')) return 'projects';
  if (base.startsWith('/open-source/')) return 'openSource';
  if (base.startsWith('/github/')) return 'github';
  if (base.startsWith('/experience/')) return 'experience';
  if (base.startsWith('/skills/')) return 'skills';
  if (base.startsWith('/notes/')) return 'notes';
  if (base.startsWith('/certifications/')) return 'certifications';
  if (base.startsWith('/resume/')) return 'resume';
  if (base.startsWith('/contact/')) return 'contact';
  return 'profile';
}

export function detectActiveProjectSlug(pathname: string): string | null {
  const base = stripLocalePrefix(pathname);
  const match = base.match(/^\/projects\/([a-z0-9-]+)\/$/);
  return match?.[1] ?? null;
}
