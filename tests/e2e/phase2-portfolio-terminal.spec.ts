import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Phase 2 — Portfolio, Terminal, VFS & Interactive Architecture', () => {
  test('supports direct static URL navigation and hard reloads in EN and TR', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    const routes: Array<{ path: string; expectedText: string }> = [
      { path: '/projects/', expectedText: 'Financial Intelligence Platform (FIP)' },
      { path: '/projects/fip/', expectedText: 'PROJECT INSPECTOR / fip' },
      { path: '/projects/movieshelf/', expectedText: 'https://github.com/ademkrks/movie-shelf' },
      { path: '/tr/projects/fip/', expectedText: 'PROJE İNCELEME / fip' },
      { path: '/skills/', expectedText: 'Technical Skills' },
      { path: '/experience/', expectedText: 'Nokta Bilgisayar' },
      { path: '/open-source/', expectedText: 'Dreamshift' },
      { path: '/notes/', expectedText: 'No engineering notes have been published yet.' },
      {
        path: '/certifications/',
        expectedText: 'Object-Oriented Programming with C++'
      },
      { path: '/resume/', expectedText: 'Harran University' },
      { path: '/contact/', expectedText: 'aliademkarakass@gmail.com' },
      { path: '/github/', expectedText: 'Public GitHub Activity' }
    ];

    for (const route of routes) {
      await page.goto(route.path);
      await expect(page.getByText(route.expectedText).first()).toBeVisible();
      await page.reload();
      await expect(page.getByText(route.expectedText).first()).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('executes terminal navigation, VFS isolation, autocomplete, history, and Ctrl+L', async ({
    page
  }) => {
    await page.goto('/');
    const input = page.getByTestId('terminal-input');
    const pane = page.getByTestId('terminal-pane');

    // Tab autocomplete
    await input.fill('theme am');
    await input.press('Tab');
    await expect(input).toHaveValue('theme amber');
    await input.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'amber');

    // Virtual filesystem navigation including cd .. and OS escape rejection
    await input.fill('cd projects/fip');
    await input.press('Enter');
    await input.fill('pwd');
    await input.press('Enter');
    await expect(pane).toContainText('/projects/fip');

    await input.fill('cd ..');
    await input.press('Enter');
    await input.fill('pwd');
    await input.press('Enter');
    await expect(pane).toContainText('/projects');

    await input.fill('cat /etc/passwd');
    await input.press('Enter');
    await expect(pane).toContainText('Access denied');

    // XSS payload rendered strictly as inert text
    await input.fill('<img src=x onerror=alert(1)>');
    await input.press('Enter');
    await expect(page.locator('img[src="x"]')).toHaveCount(0);

    // Command history with ArrowUp
    await input.press('ArrowUp');
    await expect(input).toHaveValue('<img src=x onerror=alert(1)>');

    // Clear with Ctrl+L
    await input.press('Control+l');
    await expect(pane).not.toContainText('Access denied');

    // Inspect project architecture via terminal command
    await input.fill('inspect fip --architecture');
    await input.press('Enter');
    await expect(page).toHaveURL(/\/projects\/fip\/#architecture$/);
    await expect(page.getByTestId('architecture-diagram')).toBeVisible();
  });

  test('opens Ctrl+K command palette and navigates to MovieShelf via keyboard', async ({
    page
  }) => {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('command-palette')).toBeVisible();

    const search = page.getByTestId('command-palette-input');
    await search.fill('MovieShelf');
    await search.press('Enter');

    await expect(page).toHaveURL(/\/projects\/movieshelf\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'MovieShelf' })).toBeVisible();
  });

  test('inspects interactive FIP SVG architecture diagram via click and keyboard with zero axe violations', async ({
    page
  }) => {
    await page.goto('/projects/fip/');

    const inspector = page.getByTestId('arch-node-inspector');
    await expect(inspector).toContainText('Market Data Ingestion');
    await expect(inspector).toContainText('[IMPLEMENTED]');

    // Click Planned ML Research node
    await page.getByTestId('arch-node-ml-research').click();
    await expect(inspector).toContainText('Forecasting, Regime & News Research');
    await expect(inspector).toContainText('[PLANNED]');

    // Keyboard activation on Storage node
    const storageNode = page.getByTestId('arch-node-storage');
    await storageNode.focus();
    await storageNode.press('Enter');
    await expect(inspector).toContainText('DuckDB + Apache Parquet');

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });

  test('keeps language synchronized across project routes when switching EN <-> TR', async ({
    page
  }) => {
    await page.goto('/projects/fip/');
    await page.getByTestId('lang-tr').click();
    await expect(page).toHaveURL(/\/tr\/projects\/fip\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    await expect(page.getByText('PROJE İNCELEME / fip')).toBeVisible();

    await page.getByTestId('lang-en').click();
    await expect(page).toHaveURL(/\/projects\/fip\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('validates contact form states (validation, honeypot, loading, success, rate-limit, network error) with strictly mocked Formspree requests', async ({
    page
  }) => {
    let mode: 'success' | 'rate_limit' | 'network_error' = 'success';
    let interceptedCount = 0;
    let lastPayload: Record<string, unknown> | null = null;
    const deferred: { release: (() => void) | null } = { release: null };

    await page.route('https://formspree.io/f/myejvrga', async (route) => {
      interceptedCount += 1;
      lastPayload = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>;

      if (mode === 'rate_limit') {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Too many requests' })
        });
        return;
      }

      if (mode === 'network_error') {
        await route.abort('failed');
        return;
      }

      await new Promise<void>((resolve) => {
        deferred.release = resolve;
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true })
      });
    });

    await page.goto('/contact/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('contact-unconfigured-notice')).toHaveCount(0);
    await expect(page.getByTestId('contact-submit')).toBeEnabled();
    await expect(page.getByTestId('contact-direct-email-btn')).toHaveAttribute(
      'href',
      'mailto:aliademkarakass@gmail.com'
    );

    // 1. Validation error (empty fields -> blocked locally, zero network calls)
    await page.getByTestId('contact-submit').click();
    await expect(page.getByTestId('contact-status')).toContainText(
      'Please check the required fields'
    );
    expect(interceptedCount).toBe(0);

    // 2. Honeypot filled -> blocked locally as spam, zero network calls
    await page.fill('#contact-fullname', 'Ada Lovelace');
    await page.fill('#contact-email', 'ada@example.org');
    await page.fill('#contact-subject', 'Research inquiry');
    await page.fill('#contact-message', 'Testing honeypot spam protection on the form.');
    await page.locator('#contact-gotcha').fill('spam-bot', { force: true });
    await page.getByTestId('contact-submit').click();
    await expect(page.getByTestId('contact-status')).toContainText(
      'Please check the required fields'
    );
    expect(interceptedCount).toBe(0);
    await page.locator('#contact-gotcha').fill('', { force: true });

    // 3. Loading + Success state (mocked 200 OK)
    mode = 'success';
    await page.getByTestId('contact-submit').click();
    await expect(page.getByTestId('contact-submit')).toBeDisabled();
    await expect(page.getByTestId('contact-submit')).toContainText('Sending...');
    await expect.poll(() => deferred.release).not.toBeNull();
    deferred.release?.();
    await expect(page.getByTestId('contact-status')).toContainText(
      'Message delivered successfully.'
    );
    await expect(page.getByTestId('contact-submit')).toBeEnabled();
    expect(interceptedCount).toBe(1);
    expect(lastPayload).toMatchObject({
      name: 'Ada Lovelace',
      email: 'ada@example.org',
      subject: 'Research inquiry'
    });
    await expect(page.locator('#contact-fullname')).toHaveValue('');

    // 4. Rate-limit state (mocked HTTP 429)
    mode = 'rate_limit';
    await page.fill('#contact-fullname', 'Grace Hopper');
    await page.fill('#contact-email', 'grace@example.org');
    await page.fill('#contact-subject', 'Rate limit check');
    await page.fill('#contact-message', 'Verifying 429 rate-limit feedback message.');
    await page.getByTestId('contact-submit').click();
    await expect(page.getByTestId('contact-status')).toContainText('Too many requests right now');
    expect(interceptedCount).toBe(2);

    // 5. Network error state (aborted request)
    mode = 'network_error';
    await page.getByTestId('contact-submit').click();
    await expect(page.getByTestId('contact-status')).toContainText(
      'Submission failed due to a network or service error'
    );
    expect(interceptedCount).toBe(3);
  });
});
