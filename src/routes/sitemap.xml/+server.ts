import { localizePath } from '#lib/i18n/locale.ts';
import { SITE_ORIGIN, getAllSitemapBasePaths } from '#lib/seo/metadata.ts';

export const prerender = true;

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function GET(): Response {
  const basePaths = getAllSitemapBasePaths();
  const entries: string[] = [];

  for (const basePath of basePaths) {
    const enUrl = `${SITE_ORIGIN}${localizePath(basePath, 'en')}`;
    const trUrl = `${SITE_ORIGIN}${localizePath(basePath, 'tr')}`;

    for (const loc of [enUrl, trUrl]) {
      entries.push(
        [
          '  <url>',
          `    <loc>${escapeXml(loc)}</loc>`,
          `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />`,
          `    <xhtml:link rel="alternate" hreflang="tr" href="${escapeXml(trUrl)}" />`,
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enUrl)}" />`,
          '  </url>'
        ].join('\n')
      );
    }
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
    ''
  ].join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8'
    }
  });
}
