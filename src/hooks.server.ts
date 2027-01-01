import type { Handle } from '@sveltejs/kit/hooks';
import { detectRouteLocale } from '#lib/i18n/locale.ts';

export const handle: Handle = async ({ event, resolve }) => {
  const locale = detectRouteLocale(event.url.pathname);
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace('%lang%', locale)
  });
};
