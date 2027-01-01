<script lang="ts">
  import { page } from '$app/state';
  import { PROFILE_CONTENT, getLocalizedText } from '#lib/content/profile.ts';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const projectsHref = $derived(localizePath('/projects/', locale));
  const fipHref = $derived(localizePath('/projects/fip/', locale));
  const fingptHref = $derived(localizePath('/projects/fingpt-micro/', locale));
  const resumeHref = $derived(localizePath('/resume/', locale));
  const activeCvPdf = $derived(PORTFOLIO_SECTIONS.resume.pdfUrls[locale]);
  const contact = PORTFOLIO_SECTIONS.contact;
</script>

<article class="profile-pane" aria-labelledby="profile-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.profile.paneTitle}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <div class="hero">
      <h1 id="profile-heading" class="hero-name">{PROFILE_CONTENT.fullName}</h1>
      <p class="hero-role">{PROFILE_CONTENT.title[locale]}</p>
      <p class="hero-edu">{PROFILE_CONTENT.education[locale]}</p>

      <div class="bio-paragraphs">
        {#each PROFILE_CONTENT.biography[locale] as paragraph (paragraph)}
          <p class="hero-summary">{paragraph}</p>
        {/each}
      </div>
    </div>

    <section class="section" aria-labelledby="focus-heading">
      <div class="section-header">
        <h2 id="focus-heading" class="section-title">{dict.profile.focusHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      <dl class="focus-list">
        {#each PROFILE_CONTENT.focusAreas as area (area.id)}
          <div class="focus-row">
            <dt class="focus-term">{getLocalizedText(area.label, locale)}</dt>
            <dd class="focus-sep" aria-hidden="true">—</dd>
            <dd class="focus-detail">{getLocalizedText(area.detail, locale)}</dd>
          </div>
        {/each}
      </dl>
    </section>

    <section class="section" aria-labelledby="research-heading">
      <div class="section-header">
        <h2 id="research-heading" class="section-title">
          {dict.profile.currentResearchHeading}
        </h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      <div class="research-grid">
        <div class="research-card">
          <p class="research-title">
            <a href={fipHref}>{dict.profile.fipTitle}</a>
          </p>
          <p class="research-meta">{dict.profile.fipMeta}</p>
          <p class="research-note">{dict.profile.fipNote}</p>
        </div>

        <div class="research-card">
          <p class="research-title">
            <a href={fingptHref}>{dict.profile.fingptTitle}</a>
          </p>
          <p class="research-meta">{dict.profile.fingptMeta}</p>
          <p class="research-note">{dict.profile.fingptNote}</p>
        </div>
      </div>
    </section>

    <div class="cta-row">
      <a href={projectsHref} class="tui-action">[ {dict.profile.ctaExploreProjects} ]</a>
      {#if activeCvPdf}
        <a href={activeCvPdf} download class="tui-action" data-testid="profile-cv-download">
          [ {dict.profile.ctaDownloadCvPdf} ]
        </a>
      {/if}
      <a href={resumeHref} class="tui-action" data-testid="profile-resume-link">
        [ {dict.profile.ctaDownloadCv} ]
      </a>
    </div>

    <div class="profile-links" aria-label={dict.profile.linksHeading} data-testid="profile-links">
      <a href={contact.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>
      {#if contact.linkedinUrl}
        <span class="link-sep" aria-hidden="true">·</span>
        <a href={contact.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a>
      {/if}
      {#if contact.email}
        <span class="link-sep" aria-hidden="true">·</span>
        <a href={`mailto:${contact.email}`}>{contact.email}</a>
      {/if}
    </div>

    {#if !activeCvPdf}
      <p class="honest-note">{dict.profile.cvPendingNote}</p>
    {/if}
  </div>
</article>

<style>
  .profile-pane {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .pane-header {
    padding: 0.55rem 1rem;
    border-bottom: 1px solid var(--border-subtle);
    display: flex;
    align-items: center;
    justify-content: space-between;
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

  .hero {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }

  .hero-name {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.25;
  }

  .hero-role {
    margin: 0;
    font-size: var(--text-base);
    color: var(--text-primary);
  }

  .hero-edu {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-muted);
  }

  .bio-paragraphs {
    margin-top: 0.55rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .hero-summary {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    max-width: 68ch;
    line-height: 1.62;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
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

  .focus-list {
    margin: 0;
    padding: 0 0 0 0.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .focus-row {
    display: grid;
    grid-template-columns: minmax(195px, 245px) auto 1fr;
    align-items: baseline;
    gap: 0.65rem;
    font-size: var(--text-sm);
  }

  .focus-term {
    color: var(--text-primary);
    font-weight: 500;
  }

  .focus-sep {
    margin: 0;
    color: var(--text-muted);
  }

  .focus-detail {
    margin: 0;
    color: var(--text-secondary);
  }

  .research-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .research-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.75rem 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .research-title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }

  .research-meta {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .research-note {
    margin: 0.2rem 0 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
    line-height: 1.55;
  }

  .cta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.85rem;
    padding-top: 0.25rem;
  }

  .tui-action {
    display: inline-flex;
    align-items: center;
    background: transparent;
    border: 1px solid var(--border-subtle);
    color: var(--accent-strong);
    font-size: var(--text-sm);
    padding: 0.35rem 0.65rem;
    cursor: pointer;
    min-height: 34px;
  }

  .tui-action:hover {
    text-decoration: none;
    background-color: var(--bg-hover);
    border-color: var(--accent);
    color: var(--text-primary);
  }

  .profile-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .link-sep {
    color: var(--border-primary);
  }

  .honest-note {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  @media (max-width: 720px) {
    .research-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .focus-row {
      grid-template-columns: 1fr;
      gap: 0.1rem;
      padding-bottom: 0.35rem;
      border-bottom: 1px dashed var(--border-subtle);
    }

    .focus-sep {
      display: none;
    }

    .tui-action {
      min-height: 40px;
    }
  }
</style>
