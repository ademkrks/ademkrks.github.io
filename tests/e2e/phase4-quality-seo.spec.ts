import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Phase 4 — SEO, Static Prerendering, Content Infrastructure & Quality', () => {
  test('delivers verified SEO metadata, canonical, hreflang, OG tags, and JSON-LD in prerendered HTML without client JS', async ({
    request,
    page
  }) => {
    // Check raw prerendered HTML responses directly (no JavaScript required)
    const homeHtml = await (await request.get('/')).text();
    expect(homeHtml).toContain('Ali Adem Karakaş');
    expect(homeHtml).toContain('Harran University');
    expect(homeHtml).toContain('rel="canonical" href="https://ademkrks.dev/"');
    expect(homeHtml).toContain('hreflang="en" href="https://ademkrks.dev/"');
    expect(homeHtml).toContain('hreflang="tr" href="https://ademkrks.dev/tr/"');
    expect(homeHtml).toContain('hreflang="x-default" href="https://ademkrks.dev/"');
    expect(homeHtml).toContain('property="og:image" content="https://ademkrks.dev/og-image.png"');
    expect(homeHtml).toContain('application/ld+json');

    const fipTrHtml = await (await request.get('/tr/projects/fip/')).text();
    expect(fipTrHtml).toContain('Financial Intelligence Platform (FIP)');
    expect(fipTrHtml).toContain('rel="canonical" href="https://ademkrks.dev/tr/projects/fip/"');
    expect(fipTrHtml).toContain('hreflang="en" href="https://ademkrks.dev/projects/fip/"');

    // Verify sitemap.xml, robots.txt, and og-image.png
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain('<urlset');
    expect(sitemapXml).toContain('<loc>https://ademkrks.dev/</loc>');
    expect(sitemapXml).toContain('<loc>https://ademkrks.dev/tr/</loc>');
    expect(sitemapXml).toContain('<loc>https://ademkrks.dev/projects/fip/</loc>');
    expect(sitemapXml).toContain('hreflang="tr"');

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    expect(await robotsRes.text()).toContain('Sitemap: https://ademkrks.dev/sitemap.xml');

    const ogRes = await request.get('/og-image.png');
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()['content-type']).toContain('image/png');

    // Verify JSON-LD parses cleanly in browser with zero console/CSP errors
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/', { waitUntil: 'networkidle' });
    const jsonLdRaw = await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent();
    const parsedLd = JSON.parse(jsonLdRaw ?? '{}') as Record<string, unknown>;
    expect(parsedLd['@context']).toBe('https://schema.org');
    expect(errors).toEqual([]);
  });

  test('serves active EN/TR CV PDFs, bilingual certifications, public contact links, and passes WCAG 2.2 AA', async ({
    page,
    request
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // Verify both static CV PDFs are served cleanly with PDF content-type
    const enPdfRes = await request.get('/cv/ali-adem-karakas-cv-en.pdf');
    expect(enPdfRes.status()).toBe(200);
    expect(enPdfRes.headers()['content-type']).toContain('application/pdf');
    expect((await enPdfRes.body()).byteLength).toBeGreaterThan(10000);

    const trPdfRes = await request.get('/cv/ali-adem-karakas-cv-tr.pdf');
    expect(trPdfRes.status()).toBe(200);
    expect(trPdfRes.headers()['content-type']).toContain('application/pdf');
    expect((await trPdfRes.body()).byteLength).toBeGreaterThan(10000);

    // Resume EN mode defaults to English CV preview and exposes both EN and TR downloads
    await page.goto('/resume/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('cv-slots')).toBeVisible();
    await expect(page.getByTestId('cv-last-updated')).toContainText('2027-01-01');
    await expect(page.getByTestId('cv-en-download')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-en.pdf'
    );
    await expect(page.getByTestId('cv-tr-download')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-tr.pdf'
    );
    await expect(page.locator('[data-testid="cv-preview-frame"] iframe')).toHaveAttribute(
      'src',
      '/cv/ali-adem-karakas-cv-en.pdf'
    );

    // Explicit switch to Turkish preview in English mode
    await page.getByTestId('cv-tr-preview-btn').click();
    await expect(page.locator('[data-testid="cv-preview-frame"] iframe')).toHaveAttribute(
      'src',
      '/cv/ali-adem-karakas-cv-tr.pdf'
    );

    // Turkish mode defaults to Turkish CV preview
    await page.goto('/tr/resume/', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-testid="cv-preview-frame"] iframe')).toHaveAttribute(
      'src',
      '/cv/ali-adem-karakas-cv-tr.pdf'
    );

    for (const route of [
      '/resume/',
      '/notes/',
      '/certifications/',
      '/tr/certifications/',
      '/contact/',
      '/tr/resume/',
      '/tr/contact/'
    ]) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(axe.violations, `Axe violations on ${route}`).toEqual([]);
    }

    expect(errors).toEqual([]);
  });
});
