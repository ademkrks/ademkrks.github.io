import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const THEMES = ['sage', 'amber', 'slate', 'graphite', 'ivory'] as const;

type RainCanvas = HTMLCanvasElement & { getRainFrameCount?: () => number };

test.describe('Phase 1 — Foundation & Carry-Forward Regression Checks', () => {
  test('renders Profile screen cleanly with zero console or page errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Ali Adem Karakaş' })).toBeVisible();
    await expect(page.getByText('Harran University — Final Year')).toBeVisible();
    await expect(page.getByText('Financial Intelligence Platform (FIP)').first()).toBeVisible();
    await expect(page.getByTestId('nav-certifications')).toBeVisible();
    await expect(page.getByTestId('right-panel')).toBeVisible();
    await expect(page.getByTestId('terminal-pane')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('switches all five themes and persists selection across reload without flash', async ({
    page
  }) => {
    await page.goto('/');
    const select = page.getByTestId('theme-select');

    for (const theme of THEMES) {
      await select.selectOption(theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    }

    await select.selectOption('amber');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'amber');
    await expect(select).toHaveValue('amber');
  });

  test('collapses and expands the right GitHub panel on desktop', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('right-panel')).toBeVisible();

    await page.getByTestId('right-panel-collapse').click();
    await expect(page.getByTestId('right-panel')).toBeHidden();

    await page.getByTestId('right-panel-toggle').click();
    await expect(page.getByTestId('right-panel')).toBeVisible();
  });

  test('starts and halts Binary Rain loop cleanly without per-frame DOM attribute mutations', async ({
    page
  }) => {
    await page.goto('/');
    const canvas = page.getByTestId('binary-rain-canvas');

    await expect(canvas).toHaveAttribute('data-rain-running', 'true');
    // Confirm data-rain-frames attribute is no longer mutated in the DOM
    await expect(canvas).not.toHaveAttribute('data-rain-frames', /.+/);

    await page.waitForTimeout(160);
    const runningFrames = await canvas.evaluate(
      (el) => (el as RainCanvas).getRainFrameCount?.() ?? 0
    );
    expect(runningFrames).toBeGreaterThan(0);

    // Turn motion OFF and confirm RAF halts completely
    await page.getByTestId('motion-toggle').click();
    await expect(canvas).toHaveAttribute('data-rain-running', 'false');
    const stoppedFrames1 = await canvas.evaluate(
      (el) => (el as RainCanvas).getRainFrameCount?.() ?? 0
    );
    await page.waitForTimeout(200);
    const stoppedFrames2 = await canvas.evaluate(
      (el) => (el as RainCanvas).getRainFrameCount?.() ?? 0
    );
    expect(stoppedFrames2).toBe(stoppedFrames1);

    // Turn motion back ON and confirm RAF resumes
    await page.getByTestId('motion-toggle').click();
    await expect(canvas).toHaveAttribute('data-rain-running', 'true');
    await page.waitForTimeout(160);
    const resumedFrames = await canvas.evaluate(
      (el) => (el as RainCanvas).getRainFrameCount?.() ?? 0
    );
    expect(resumedFrames).toBeGreaterThan(stoppedFrames2);
  });

  test('respects prefers-reduced-motion on first load', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const canvas = page.getByTestId('binary-rain-canvas');
    await expect(canvas).toHaveAttribute('data-rain-running', 'false');
    await page.waitForTimeout(150);
    const frames = await canvas.evaluate((el) => (el as RainCanvas).getRainFrameCount?.() ?? 0);
    expect(frames).toBe(0);
  });

  test('displays visible keyboard focus indicator on terminal input form', async ({ page }) => {
    await page.goto('/');
    const input = page.getByTestId('terminal-input');
    await input.focus();

    const outlineStyle = await page
      .locator('.terminal-form')
      .evaluate((el) => window.getComputedStyle(el).outlineStyle);
    const outlineWidth = await page
      .locator('.terminal-form')
      .evaluate((el) => window.getComputedStyle(el).outlineWidth);

    expect(outlineStyle).toBe('solid');
    expect(parseFloat(outlineWidth)).toBeGreaterThanOrEqual(2);
  });

  test('renders mobile 360px layout with compact header, clear tab labels, and zero overflow', async ({
    page
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    await expect(page.getByTestId('mobile-tab-content')).toHaveText('Content');
    await expect(page.getByTestId('mobile-tab-navigation')).toHaveText('Menu');
    await expect(page.getByTestId('mobile-tab-github')).toHaveText('GitHub');
    await expect(page.getByTestId('mobile-tab-terminal')).toHaveText('Terminal');

    await page.getByTestId('mobile-tab-navigation').click();
    await expect(page.getByTestId('nav-certifications')).toBeVisible();

    await page.getByTestId('mobile-tab-github').click();
    await expect(page.getByRole('heading', { name: 'GITHUB ACTIVITY' })).toBeVisible();

    await page.getByTestId('mobile-tab-terminal').click();
    await expect(page.getByTestId('terminal-input')).toBeVisible();
  });

  for (const theme of THEMES) {
    test(`passes automated WCAG 2.2 AA accessibility checks on "${theme}" theme`, async ({
      page
    }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByTestId('theme-select').selectOption(theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(results.violations, `Axe violations on theme "${theme}"`).toEqual([]);
    });
  }
});
