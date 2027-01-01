import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Phase 3 — Carry-Forward Fixes & GitHub Integration', () => {
  test('handles inherited-property terminal inputs cleanly with zero uncaught errors', async ({
    page
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    const input = page.getByTestId('terminal-input');
    const pane = page.getByTestId('terminal-pane');

    for (const cmd of [
      'cat /constructor',
      'ls /__proto__',
      'git constructor',
      'git constructor --graph'
    ]) {
      await input.fill(cmd);
      await input.press('Enter');
    }

    await input.fill('git constructor ');
    await input.press('Tab');

    await expect(pane).toContainText('No such virtual file or directory');
    await expect(pane).toContainText('Usage: git');
    expect(errors).toEqual([]);
  });

  test('enforces Command Palette focus trap, Escape handling, focus restoration, and scrolling', async ({
    page
  }) => {
    await page.goto('/');
    const trigger = page.getByTestId('status-palette-btn');
    await trigger.focus();
    await trigger.click();

    const dialog = page.getByTestId('command-palette');
    const search = page.getByTestId('command-palette-input');
    await expect(dialog).toBeVisible();
    await expect(search).toBeFocused();

    // Shift+Tab wraps focus inside dialog instead of escaping to background page
    await page.keyboard.press('Shift+Tab');
    const focusedInsideAfterShiftTab = await dialog.evaluate((el) =>
      el.contains(document.activeElement)
    );
    expect(focusedInsideAfterShiftTab).toBe(true);

    // ArrowDown many times scrolls active option into view
    await search.focus();
    for (let i = 0; i < 18; i++) {
      await page.keyboard.press('ArrowDown');
    }
    const scrollTop = await page.getByTestId('command-palette-list').evaluate((el) => el.scrollTop);
    expect(scrollTop).toBeGreaterThan(0);

    // Escape from close button closes dialog and restores focus to trigger
    await page.getByTestId('command-palette-close').focus();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('displays verified public GitHub snapshot in Right Panel, /github/ page, VFS, and git commands', async ({
    page
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/github/');

    await expect(page.getByTestId('github-sync-meta')).toBeVisible();
    await expect(page.getByTestId('contribution-heatmap')).toBeVisible();
    await expect(page.getByTestId('right-panel-repos')).toBeVisible();

    // Switch through GitHub modes (Public, Selected Private Projects, Combined)
    await expect(page.getByTestId('github-mode-bar')).toBeVisible();
    await expect(page.getByTestId('right-panel-private')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Public GitHub Activity' })
    ).toBeVisible();

    // Visitor-facing UI must NOT expose internal secret variable names and must display a valid private status
    const privateStatusLine = page.getByTestId('private-sync-status-line');
    await expect(privateStatusLine).toBeVisible();
    const isUnconfigured = (await privateStatusLine.textContent())?.includes('Not configured yet');
    await expect(page.locator('body')).not.toContainText('PRIVATE_REPO_READ_TOKEN');

    await page.getByTestId('github-mode-private').click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Selected Private Project Activity' })
    ).toBeVisible();
    await expect(page.getByTestId('github-private-panel')).toBeVisible();
    for (const slug of ['fip', 'ciphergroup', 'milevora']) {
      await expect(page.getByTestId(`private-filter-${slug}`)).toContainText(
        isUnconfigured ? '(—)' : /\(\d+\)/
      );
    }
    await page.getByTestId('private-filter-fip').click();
    if (isUnconfigured) {
      await expect(page.getByTestId('private-empty-state')).toContainText(
        'Private project activity has not been synchronized yet'
      );
    }

    const axePrivate = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axePrivate.violations).toEqual([]);

    await page.getByTestId('github-mode-combined').click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Combined GitHub Activity' })
    ).toBeVisible();
    await expect(page.getByTestId('github-combined-panel')).toBeVisible();
    await expect(page.getByTestId('combined-private-count')).toHaveText(
      isUnconfigured ? '—' : /^\d+$/
    );
    await expect(page.getByTestId('combined-activity-list')).toBeVisible();

    const axeCombined = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeCombined.violations).toEqual([]);

    await page.getByTestId('github-mode-public').click();

    // Switch through GitHub tabs
    await page.getByTestId('github-tab-repos').click();
    await expect(page.getByTestId('github-tab-panel')).toContainText('ademkrks/');

    await page.getByTestId('github-tab-prs').click();
    await expect(page.getByTestId('github-tab-panel')).toBeVisible();

    await page.getByTestId('github-tab-commits').click();
    await expect(page.getByTestId('github-tab-panel')).toBeVisible();

    // Run git commands (including Phase 3.1/3.2 --public, --private, --all, --project) and VFS inspection
    const input = page.getByTestId('terminal-input');
    const pane = page.getByTestId('terminal-pane');

    await input.fill('git status');
    await input.press('Enter');
    await expect(pane).toContainText('lastSuccessfulSyncAt');
    await expect(pane).toContainText('Private Allowlist');

    await input.fill('git log --public');
    await input.press('Enter');

    await input.fill('git log --private');
    await input.press('Enter');
    if (isUnconfigured) {
      await expect(pane).toContainText('not yet enabled');
    } else {
      await expect(pane).toContainText(/\[private:(fip|ciphergroup|milevora)\]|No verified/);
    }

    await input.fill('git log --all');
    await input.press('Enter');
    await expect(pane).toContainText('[public:');

    await input.fill('git log --project fip');
    await input.press('Enter');

    await input.fill('git log --project synthetic-unlisted');
    await input.press('Enter');
    await expect(pane).toContainText('Authorized projects: fip, ciphergroup, milevora');

    await input.fill('git repos');
    await input.press('Enter');
    await expect(pane).toContainText('ademkrks/');

    await input.fill('git calendar');
    await input.press('Enter');
    await expect(pane).toContainText('Verified Public Activity Calendar');

    await input.fill('cat /github/status.json');
    await input.press('Enter');
    await expect(pane).toContainText('"username": "ademkrks"');

    await input.fill('cat /github/private-activity.json');
    await input.press('Enter');
    await expect(pane).toContainText(/"status": "(unconfigured|ok|partial|unavailable|failed)"/);

    // Turkish GitHub route works cleanly across dynamic mode headings
    await page.goto('/tr/github/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Herkese Açık GitHub Aktivitesi' })
    ).toBeVisible();
    await page.getByTestId('github-mode-private').click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Seçili Özel Proje Aktivitesi' })
    ).toBeVisible();
    await expect(page.getByTestId('github-private-panel')).toContainText(
      'Yetkilendirilmiş Özel Projeler'
    );
    await page.getByTestId('github-mode-combined').click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Birleşik GitHub Aktivitesi' })
    ).toBeVisible();

    // WCAG 2.2 AA check on /github/
    await page.goto('/github/');
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(errors).toEqual([]);
  });
});
