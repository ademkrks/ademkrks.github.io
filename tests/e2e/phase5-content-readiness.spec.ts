import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ALL_PROJECT_SLUGS = [
  'fip',
  'fingpt-micro',
  'milevora',
  'movieshelf',
  'ciphergroup',
  'vault',
  'business-lead-finder',
  'soru-havuzu',
  'digital-maintenance-issue-tracker',
  'esya-takasi',
  'nasa-space-apps',
  'efsane-vadisi-rpg',
  'cpp-ecommerce'
];

const INTERNAL_DRAFT_TITLES = [
  'Preventing Look-Ahead Bias in Financial Machine Learning',
  'Building a Reliable Financial Data Pipeline',
  'Building a GPT Model from Scratch',
  'Understanding Causal Self-Attention',
  'Multi-Tenant Architecture in Logistics Software'
];

test.describe('Phase 5 — Complete Content Integration, 13 Projects, OSS, Skills & Production Readiness', () => {
  test('renders all 13 projects grouped into 3 categories and supports deep links & reloads', async ({
    page
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/projects/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('project-category-featured')).toBeVisible();
    await expect(page.getByTestId('project-category-engineering')).toBeVisible();
    await expect(page.getByTestId('project-category-experiments_academic')).toBeVisible();
    await expect(page.getByTestId('oss-separate-callout')).toBeVisible();

    for (const slug of ALL_PROJECT_SLUGS) {
      await expect(page.getByTestId(`project-card-${slug}`)).toBeVisible();
    }

    // Deep-link verification for all 13 EN routes + representative TR routes
    for (const slug of ALL_PROJECT_SLUGS) {
      await page.goto(`/projects/${slug}/`, { waitUntil: 'networkidle' });
      await expect(page.getByText(`PROJECT INSPECTOR / ${slug}`)).toBeVisible();
    }

    // FinGPT Micro roadmap + interactive architecture diagram
    await page.goto('/projects/fingpt-micro/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('project-roadmap')).toContainText('Phase 1');
    await expect(page.getByTestId('project-roadmap')).toContainText('COMPLETED');
    await expect(page.getByTestId('project-roadmap')).toContainText('NEXT MILESTONE');
    await expect(page.getByTestId('architecture-diagram')).toBeVisible();
    await page.getByTestId('arch-node-gpt-model').click();
    await expect(page.getByTestId('arch-node-inspector')).toContainText('GPT Model');
    await expect(page.getByTestId('arch-node-inspector')).toContainText('[PLANNED]');

    // Turkish deep link + reload
    await page.goto('/tr/projects/fingpt-micro/', { waitUntil: 'networkidle' });
    await expect(page.getByText('PROJE İNCELEME / fingpt-micro')).toBeVisible();
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('PROJE İNCELEME / fingpt-micro')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('verifies open-source contributions, evidence-based skills links, experience, and draft exclusion', async ({
    page,
    request
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // Open Source Contributions — assert structural invariants and valid dynamic status badges
    // (never hardcode mutable production PR states so live snapshot updates cannot break CI)
    await page.goto('/open-source/', { waitUntil: 'networkidle' });
    for (const prNumber of [8031, 8129, 8109]) {
      const card = page.getByTestId(`oss-pr-${prNumber}`);
      await expect(card).toBeVisible();
      await expect(card).toContainText(/\[(MERGED|OPEN|CLOSED|STATUS UNKNOWN)\]/);
      await expect(
        card.locator(`a[href="https://github.com/dreamshiftdev/dreamshift/pull/${prNumber}"]`)
      ).toBeVisible();
    }

    // Evidence-based Skills -> click associated project pill navigates to FinGPT Micro
    await page.goto('/skills/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('skill-group-programming-languages')).toBeVisible();
    await expect(page.getByTestId('skill-group-ai-ml')).toContainText(
      'LLM Architecture (Learning)'
    );
    await page.getByTestId('skill-link-pytorch-fingpt-micro').click();
    await expect(page).toHaveURL(/\/projects\/fingpt-micro\/$/);

    // Experience & Education
    await page.goto('/experience/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('experience-timeline')).toContainText('Nokta Bilgisayar');
    await expect(page.getByTestId('experience-timeline')).toContainText(
      '3 August 2026 — 11 September 2026'
    );
    await expect(page.getByTestId('experience-education')).toContainText('Harran University');

    // Draft Engineering Notes excluded from prerendered pages and sitemap.xml
    const notesHtml = await (await request.get('/notes/')).text();
    const sitemapXml = await (await request.get('/sitemap.xml')).text();
    for (const draft of INTERNAL_DRAFT_TITLES) {
      expect(notesHtml).not.toContain(draft);
      expect(sitemapXml).not.toContain(draft);
    }
    expect(sitemapXml).toContain('<loc>https://ademkrks.dev/projects/fingpt-micro/</loc>');
    expect(sitemapXml).toContain('<loc>https://ademkrks.dev/open-source/</loc>');
    expect(sitemapXml).toContain('<loc>https://ademkrks.dev/tr/open-source/</loc>');

    // WCAG 2.2 AA axe-core checks on key new/updated routes
    for (const route of [
      '/',
      '/projects/',
      '/projects/fingpt-micro/',
      '/projects/milevora/',
      '/open-source/',
      '/skills/',
      '/experience/',
      '/tr/',
      '/tr/open-source/'
    ]) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(axe.violations, `Axe violations on ${route}`).toEqual([]);
    }

    expect(errors).toEqual([]);
  });

  test('localizes virtual filesystem outputs and errors across EN <-> TR when switching from project page and active terminal', async ({
    page
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Start on EN project page and switch to Turkish via TopBar
    await page.goto('/projects/fingpt-micro/', { waitUntil: 'networkidle' });
    await page.getByTestId('lang-tr').click();
    await expect(page).toHaveURL(/\/tr\/projects\/fingpt-micro\/$/);

    const input = page.getByTestId('terminal-input');
    const pane = page.getByTestId('terminal-pane');

    // Run VFS commands in Turkish and verify real Turkish content & error messages
    await input.fill('cat /projects/fingpt-micro/roadmap.md');
    await input.press('Enter');
    await expect(pane).toContainText('Aşama 1 — Veri Boru Hattı [TAMAMLANDI]');
    await expect(pane).toContainText('Aşama 2 — GPT Mimarisi [SONRAKİ HEDEF]');

    await input.fill('cat /profile/about.md');
    await input.press('Enter');
    await expect(pane).toContainText(
      'Harran Üniversitesi Bilgisayar Mühendisliği son sınıf öğrencisiyim.'
    );

    await input.fill('cat /etc/passwd');
    await input.press('Enter');
    await expect(pane).toContainText('Erişim reddedildi');

    // 2. Switch back to English FROM THE ACTIVE TERMINAL (`lang en`)
    await input.fill('lang en');
    await input.press('Enter');
    await expect(page).toHaveURL(/\/projects\/fingpt-micro\/$/);

    await input.fill('clear');
    await input.press('Enter');
    await input.fill('cat /projects/fingpt-micro/roadmap.md');
    await input.press('Enter');
    await expect(pane).toContainText('Phase 1 — Data Pipeline [COMPLETED]');

    // 3. Switch back to Turkish FROM THE ACTIVE TERMINAL (`lang tr`)
    await input.fill('lang tr');
    await input.press('Enter');
    await expect(page).toHaveURL(/\/tr\/projects\/fingpt-micro\/$/);

    await input.fill('cat /projects/fip/architecture.md');
    await input.press('Enter');
    await expect(pane).toContainText('FIP Üst Düzey Araştırma Mimarisi');
    await expect(pane).toContainText('## Bileşenler');

    expect(errors).toEqual([]);
  });

  test('verifies final owner-approved contact links, EN/TR CV download controls, and bilingual BTK Akademi certificates across desktop, mobile, and terminal', async ({
    page
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Desktop Profile & StatusBar CV download links follow active locale
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('profile-cv-download')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-en.pdf'
    );
    await expect(page.getByTestId('status-cv-btn')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-en.pdf'
    );
    await expect(page.getByTestId('profile-links')).toContainText('aliademkarakass@gmail.com');

    await page.goto('/tr/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('profile-cv-download')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-tr.pdf'
    );
    await expect(page.getByTestId('status-cv-btn')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-tr.pdf'
    );

    // 2. Bilingual BTK Akademi course certificates (no fabricated dates or broken verify links)
    await page.goto('/certifications/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('cert-btk-c-programming')).toContainText('C Programming');
    await expect(page.getByTestId('cert-btk-cpp-oop')).toContainText(
      'Object-Oriented Programming with C++'
    );
    await expect(page.getByTestId('cert-btk-dart-programming')).toContainText('Dart Programming');
    await expect(page.locator('[data-testid="certifications-list"] a')).toHaveCount(0);
    await expect(page.locator('[data-testid="certifications-list"] time')).toHaveCount(0);

    await page.goto('/tr/certifications/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('cert-btk-c-programming')).toContainText('C Programlama');
    await expect(page.getByTestId('cert-btk-cpp-oop')).toContainText(
      'C++ ile Nesne Yönelimli Programlama'
    );
    await expect(page.getByTestId('cert-btk-dart-programming')).toContainText('Dart Programlama');

    // 3. Contact page channels + active Formspree form + direct email alternative
    await page.goto('/contact/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('contact-email-link')).toHaveAttribute(
      'href',
      'mailto:aliademkarakass@gmail.com'
    );
    await expect(page.getByTestId('contact-linkedin-link')).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/ali-adem-karakas'
    );
    await expect(page.getByTestId('contact-github-link')).toHaveAttribute(
      'href',
      'https://github.com/ademkrks'
    );
    await expect(page.getByTestId('contact-portfolio-link')).toHaveAttribute(
      'href',
      'https://ademkrks.dev'
    );
    await expect(page.getByTestId('contact-direct-email-btn')).toHaveAttribute(
      'href',
      'mailto:aliademkarakass@gmail.com'
    );
    await expect(page.getByTestId('contact-unconfigured-notice')).toHaveCount(0);
    await expect(page.getByTestId('contact-submit')).toBeEnabled();

    // 4. Terminal commands return consistent contact, CV, and certification details
    const input = page.getByTestId('terminal-input');
    const pane = page.getByTestId('terminal-pane');
    await input.fill('resume');
    await input.press('Enter');
    await expect(pane).toContainText('/cv/ali-adem-karakas-cv-en.pdf');
    await expect(pane).toContainText('/cv/ali-adem-karakas-cv-tr.pdf');

    await input.fill('certifications');
    await input.press('Enter');
    await expect(pane).toContainText('Object-Oriented Programming with C++ (BTK Akademi)');

    // 5. Mobile 360px Contact & CV links work with zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/contact/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('contact-email-link')).toBeVisible();
    await expect(page.getByTestId('status-cv-btn')).toHaveAttribute(
      'href',
      '/cv/ali-adem-karakas-cv-en.pdf'
    );
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    expect(errors).toEqual([]);
  });
});
