<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';
  import type { Locale } from '#lib/validation/preferences.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const edu = PORTFOLIO_SECTIONS.resume.education;
  const pdfUrls = PORTFOLIO_SECTIONS.resume.pdfUrls;
  const lastUpdated = PORTFOLIO_SECTIONS.resume.lastUpdated;
  const contact = PORTFOLIO_SECTIONS.contact;

  let previewSelection = $state<{ forLocale: Locale; lang: Locale } | null>(null);

  const activePreviewLang = $derived.by((): Locale | null => {
    if (
      previewSelection &&
      previewSelection.forLocale === locale &&
      pdfUrls[previewSelection.lang]
    ) {
      return previewSelection.lang;
    }
    if (pdfUrls[locale]) return locale;
    if (pdfUrls.en) return 'en';
    if (pdfUrls.tr) return 'tr';
    return null;
  });

  const activePreviewUrl = $derived(activePreviewLang ? pdfUrls[activePreviewLang] : null);
  const hasAnyPdf = $derived(Boolean(pdfUrls.en || pdfUrls.tr));

  const orderedSlots = $derived<Array<{ lang: Locale; label: string; url: string | null }>>(
    locale === 'tr'
      ? [
          { lang: 'tr', label: dict.sections.resume.turkishPdfLabel, url: pdfUrls.tr },
          { lang: 'en', label: dict.sections.resume.englishPdfLabel, url: pdfUrls.en }
        ]
      : [
          { lang: 'en', label: dict.sections.resume.englishPdfLabel, url: pdfUrls.en },
          { lang: 'tr', label: dict.sections.resume.turkishPdfLabel, url: pdfUrls.tr }
        ]
  );
</script>

<article class="view-pane" aria-labelledby="resume-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.resume.paneTitle}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="resume-heading" class="page-heading">{dict.sections.resume.heading}</h1>

    <section class="section" aria-labelledby="edu-heading">
      <div class="section-header">
        <h2 id="edu-heading" class="section-title">{dict.sections.resume.educationHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>
      <div class="info-box">
        <p class="primary-line">{edu.institution[locale]}</p>
        <p class="secondary-line">{edu.program[locale]}</p>
        <p class="muted-line">{edu.status[locale]}</p>
        <p class="muted-line">
          {dict.sections.experience.graduationProjectLabel}: {edu.graduationProject[locale]}
        </p>
      </div>
    </section>

    <section class="section" aria-labelledby="pdf-heading">
      <div class="section-header">
        <h2 id="pdf-heading" class="section-title">{dict.sections.resume.pdfHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      {#if lastUpdated}
        <p class="muted-line" data-testid="cv-last-updated">
          {dict.sections.resume.lastUpdatedLabel}: <time datetime={lastUpdated}>{lastUpdated}</time>
        </p>
      {/if}

      <div class="cv-slots-grid" data-testid="cv-slots">
        {#each orderedSlots as slot (slot.lang)}
          <div class={['cv-slot', slot.lang === locale && 'cv-slot--active']}>
            <p class="slot-title">{slot.label}</p>
            {#if slot.url}
              <div class="slot-actions">
                <a
                  href={slot.url}
                  download
                  class="download-link"
                  data-testid={`cv-${slot.lang}-download`}
                >
                  [ {dict.sections.resume.downloadAction} ]
                </a>
                <a
                  href={slot.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="download-link"
                  data-testid={`cv-${slot.lang}-open`}
                >
                  [ {dict.sections.resume.openInNewTab} ]
                </a>
                <button
                  type="button"
                  class={['preview-btn', activePreviewLang === slot.lang && 'preview-btn--active']}
                  onclick={() => (previewSelection = { forLocale: locale, lang: slot.lang })}
                  data-testid={`cv-${slot.lang}-preview-btn`}
                >
                  [ {dict.sections.resume.previewHeading} ]
                </button>
              </div>
            {:else}
              <p class="muted-line" data-testid={`cv-${slot.lang}-pending`}>
                {locale === 'tr' ? 'Henüz yüklenmedi' : 'Not uploaded yet'}
              </p>
            {/if}
          </div>
        {/each}
      </div>

      {#if hasAnyPdf && activePreviewUrl}
        <div class="preview-frame-box" data-testid="cv-preview-frame">
          <iframe
            src={activePreviewUrl}
            title={activePreviewLang === 'tr'
              ? dict.sections.resume.turkishPdfLabel
              : dict.sections.resume.englishPdfLabel}
            class="pdf-frame"
          ></iframe>
        </div>
      {:else}
        <div class="empty-box" data-testid="cv-empty-state">
          <p class="secondary-line">{dict.sections.resume.pdfUnavailable}</p>
        </div>
      {/if}
    </section>

    <section class="section" aria-labelledby="resume-contact-heading">
      <div class="section-header">
        <h2 id="resume-contact-heading" class="section-title">
          {dict.sections.resume.contactHeading}
        </h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>
      <div class="info-box" data-testid="resume-contact-links">
        <div class="contact-links-row">
          {#if contact.email}
            <a href={`mailto:${contact.email}`}>{contact.email}</a>
          {/if}
          {#if contact.linkedinUrl}
            <a href={contact.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a>
          {/if}
          <a href={contact.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href={contact.portfolioUrl} target="_blank" rel="noopener noreferrer">
            {contact.portfolioUrl.replace(/^https?:\/\//, '')}
          </a>
        </div>
      </div>
    </section>
  </div>
</article>

<style>
  .view-pane {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .pane-header {
    padding: 0.55rem 1rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .pane-title {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-secondary);
  }

  .pane-body {
    flex: 1;
    overflow-y: auto;
    padding: 1.15rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
  }

  .page-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    max-width: 70ch;
  }

  .section-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .section-title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
  }

  .section-rule {
    flex: 1;
    height: 1px;
    background-color: var(--border-subtle);
  }

  .info-box,
  .cv-slot {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .cv-slot--active {
    border-color: var(--accent);
  }

  .contact-links-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem 1.1rem;
    font-size: var(--text-xs);
  }

  .cv-slots-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem;
  }

  .slot-title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }

  .slot-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.25rem;
  }

  .empty-box {
    border: 1px dashed var(--border-primary);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 1rem;
  }

  .primary-line {
    margin: 0;
    font-size: var(--text-base);
    font-weight: 600;
    color: var(--text-primary);
  }

  .secondary-line {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.55;
  }

  .muted-line {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .download-link,
  .preview-btn {
    display: inline-flex;
    align-items: center;
    min-height: 30px;
    padding: 0.3rem 0.6rem;
    border: 1px solid var(--border-primary);
    background: transparent;
    color: var(--accent-strong);
    font-size: var(--text-xs);
    cursor: pointer;
  }

  .preview-btn--active {
    background-color: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
  }

  .preview-frame-box {
    border: 1px solid var(--border-primary);
    background-color: var(--bg-panel-elevated);
  }

  .pdf-frame {
    width: 100%;
    height: 540px;
    border: 0;
    display: block;
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .cv-slot--active {
      border-color: var(--accent);
    }

    .contact-links-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem 1.1rem;
      font-size: var(--text-xs);
    }

    .cv-slots-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
