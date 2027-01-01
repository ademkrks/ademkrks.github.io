<script lang="ts">
  import { page } from '$app/state';
  import {
    OG_IMAGE_HEIGHT,
    OG_IMAGE_URL,
    OG_IMAGE_WIDTH,
    buildRouteSeoMetadata,
    serializeJsonLd
  } from '#lib/seo/metadata.ts';

  const seo = $derived(buildRouteSeoMetadata(page.url.pathname));
  const jsonLdScript = $derived(
    `<script type="application/ld+json">${serializeJsonLd(seo.jsonLd)}<` + '/script>'
  );
</script>

<svelte:head>
  <title>{seo.title}</title>
  <meta name="description" content={seo.description} />
  <meta name="theme-color" content="#0d110e" />

  <link rel="canonical" href={seo.canonicalUrl} />
  <link rel="alternate" hreflang="en" href={seo.enAlternateUrl} />
  <link rel="alternate" hreflang="tr" href={seo.trAlternateUrl} />
  <link rel="alternate" hreflang="x-default" href={seo.enAlternateUrl} />

  <meta property="og:site_name" content="ademkrks.dev" />
  <meta property="og:type" content={seo.ogType} />
  <meta property="og:title" content={seo.title} />
  <meta property="og:description" content={seo.description} />
  <meta property="og:url" content={seo.canonicalUrl} />
  <meta property="og:locale" content={seo.ogLocale} />
  <meta property="og:locale:alternate" content={seo.ogLocaleAlternate} />
  <meta property="og:image" content={OG_IMAGE_URL} />
  <meta property="og:image:width" content={String(OG_IMAGE_WIDTH)} />
  <meta property="og:image:height" content={String(OG_IMAGE_HEIGHT)} />
  <meta property="og:image:alt" content={seo.ogImageAlt} />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={seo.title} />
  <meta name="twitter:description" content={seo.description} />
  <meta name="twitter:image" content={OG_IMAGE_URL} />
  <meta name="twitter:image:alt" content={seo.ogImageAlt} />

  <!-- eslint-disable-next-line svelte/no-at-html-tags -- Escaped Schema.org JSON-LD generated from verified static metadata -->
  {@html jsonLdScript}
</svelte:head>
