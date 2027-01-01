import { describe, expect, it } from 'vitest';
import { renderSafeMarkdown } from '#lib/content/markdown.server.ts';
import { ContactFormSchema, isSafeExternalUrl } from '#lib/validation/url.ts';

describe('build-time Markdown sanitizer and URL/form validation', () => {
  it('strips scripts, event handlers, iframes, and dangerous protocols from Markdown', () => {
    const malicious = [
      '## Title',
      '',
      'Safe **bold** and `code`.',
      '',
      '<script>alert("xss")</script>',
      '',
      '<img src="x" onerror="alert(1)" />',
      '',
      '<iframe src="https://evil.example"></iframe>',
      '',
      '[bad](javascript:alert(1)) and [good](https://github.com/ademkrks/movie-shelf)'
    ].join('\n');

    const html = renderSafeMarkdown(malicious);

    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<code>code</code>');
    expect(html).toContain('href="https://github.com/ademkrks/movie-shelf"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('allows only https:, http:, and mailto: external URLs', () => {
    expect(isSafeExternalUrl('https://ademkrks.dev')).toBe(true);
    expect(isSafeExternalUrl('mailto:test@example.com')).toBe(true);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeExternalUrl('file:///etc/passwd')).toBe(false);
  });

  it('validates contact form input and rejects filled honeypot spam', () => {
    const valid = ContactFormSchema.safeParse({
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
      company: 'Analytical Engines',
      subject: 'Collaboration inquiry',
      message: 'Interested in discussing data pipelines.',
      honeypot: ''
    });
    expect(valid.success).toBe(true);

    const spam = ContactFormSchema.safeParse({
      fullName: 'Bot User',
      email: 'bot@example.com',
      subject: 'Promo',
      message: 'Spam payload content here.',
      honeypot: 'filled-by-bot'
    });
    expect(spam.success).toBe(false);
  });

  it('highlights fenced code blocks with strictly allowlisted tok-* classes and renders safe tables while stripping unknown classes', () => {
    const md = [
      '```ts',
      '// deterministic validator',
      'export const limit = 42;',
      'const label = "verified";',
      '```',
      '',
      '| Stage | Status |',
      '| --- | --- |',
      '| Ingestion | Active |',
      '',
      '<span class="evil-injected-class">text</span>'
    ].join('\n');

    const html = renderSafeMarkdown(md);
    expect(html).toContain('class="code-block"');
    expect(html).toContain('class="language-ts"');
    expect(html).toContain('class="tok-kw"');
    expect(html).toContain('class="tok-str"');
    expect(html).toContain('class="tok-num"');
    expect(html).toContain('class="tok-com"');
    expect(html).toContain('<table>');
    expect(html).not.toContain('evil-injected-class');
  });
});
