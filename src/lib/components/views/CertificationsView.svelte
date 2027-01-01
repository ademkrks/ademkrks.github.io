<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
</script>

<article class="view-pane" aria-labelledby="certifications-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.certifications.paneTitle}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="certifications-heading" class="page-heading">
      {dict.sections.certifications.heading}
    </h1>

    {#if PORTFOLIO_SECTIONS.certifications.length === 0}
      <div class="empty-box" data-testid="certifications-empty">
        <p class="empty-primary">{dict.sections.certifications.emptyState}</p>
        <p class="empty-secondary">{dict.sections.certifications.honestNote}</p>
      </div>
    {:else}
      <p class="scope-note" data-testid="certifications-scope-note">
        {dict.sections.certifications.courseScopeNote}
      </p>

      <ul class="cert-list" data-testid="certifications-list">
        {#each PORTFOLIO_SECTIONS.certifications as cert (cert.id)}
          <li class="cert-card" data-testid={`cert-${cert.id}`}>
            <h2 class="cert-title">{cert.title[locale]}</h2>
            <p class="cert-meta">
              {cert.issuer}
              {#if cert.issuedDate}
                · <time datetime={cert.issuedDate}>{cert.issuedDate}</time>
              {:else}
                · {dict.sections.certifications.dateNotSpecified}
              {/if}
              {#if cert.credentialId}
                · ID: {cert.credentialId}
              {/if}
            </p>
            {#if cert.credentialUrl}
              <a
                href={cert.credentialUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="cert-link"
              >
                [ {dict.sections.certifications.verifyCredential} -&gt; ]
              </a>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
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
    gap: 1rem;
  }

  .page-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .empty-box {
    border: 1px dashed var(--border-primary);
    background-color: var(--bg-panel-elevated);
    padding: 0.9rem 1rem;
    max-width: 64ch;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .empty-primary {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-primary);
  }

  .empty-secondary {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .scope-note {
    margin: 0;
    max-width: 68ch;
    font-size: var(--text-xs);
    color: var(--text-secondary);
    line-height: 1.55;
    border-left: 2px solid var(--border-primary);
    padding-left: 0.7rem;
  }

  .cert-list {
    list-style: none;
    margin: 0;
    padding: 0;
    max-width: 68ch;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .cert-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem;
  }

  .cert-title {
    margin: 0;
    font-size: var(--text-base);
    color: var(--text-primary);
  }

  .cert-meta {
    margin: 0.25rem 0 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
</style>
