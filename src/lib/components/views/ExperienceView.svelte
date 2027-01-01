<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const edu = PORTFOLIO_SECTIONS.resume.education;
</script>

<article class="view-pane" aria-labelledby="experience-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.experience.paneTitle}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="experience-heading" class="page-heading">{dict.sections.experience.heading}</h1>

    {#if PORTFOLIO_SECTIONS.experience.length === 0}
      <div class="empty-box">
        <p class="empty-primary">{dict.sections.experience.emptyState}</p>
        <p class="empty-secondary">{dict.sections.experience.honestNote}</p>
      </div>
    {:else}
      <ol class="timeline" data-testid="experience-timeline">
        {#each PORTFOLIO_SECTIONS.experience as item (item.id)}
          <li class="timeline-item">
            <h2 class="item-role">{item.role[locale]}</h2>
            <p class="item-meta">{item.organization} · {item.period[locale]}</p>
            <p class="item-summary">{item.summary[locale]}</p>
            {#if item.relatedProjectSlug}
              <p class="item-action">
                <a
                  href={localizePath(`/projects/${item.relatedProjectSlug}/`, locale)}
                  class="tui-link"
                >
                  [ {dict.sections.experience.relatedProjectLabel}: {item.relatedProjectSlug} -&gt; ]
                </a>
              </p>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}

    <section class="section" aria-labelledby="exp-edu-heading" data-testid="experience-education">
      <div class="section-header">
        <h2 id="exp-edu-heading" class="section-title">
          {dict.sections.experience.educationHeading}
        </h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      <div class="timeline-item">
        <h3 class="item-role">{edu.institution[locale]}</h3>
        <p class="item-meta">{edu.program[locale]} · {edu.status[locale]}</p>
        <p class="item-summary">
          {dict.sections.experience.graduationProjectLabel}:
          <a href={localizePath('/projects/fip/', locale)}>{edu.graduationProject[locale]}</a>
        </p>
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
    gap: 1.15rem;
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

  .timeline {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .timeline-item {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.9rem 1rem;
    max-width: 68ch;
  }

  .item-role {
    margin: 0;
    font-size: var(--text-base);
    color: var(--text-primary);
  }

  .item-meta {
    margin: 0.2rem 0 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .item-summary {
    margin: 0.45rem 0 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.6;
  }

  .item-action {
    margin: 0.6rem 0 0;
  }

  .tui-link {
    font-size: var(--text-xs);
    color: var(--accent-strong);
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }
  }
</style>
