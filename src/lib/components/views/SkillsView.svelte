<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
</script>

<article class="view-pane" aria-labelledby="skills-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.skills.paneTitle}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="skills-heading" class="page-heading">{dict.sections.skills.heading}</h1>
    <p class="intro">{dict.sections.skills.intro}</p>

    <div class="groups">
      {#each PORTFOLIO_SECTIONS.skills as group (group.id)}
        <section
          class="group-card"
          aria-labelledby={`skill-${group.id}`}
          data-testid={`skill-group-${group.id}`}
        >
          <h2 id={`skill-${group.id}`} class="group-title">{group.title[locale]}</h2>

          <ul class="skill-list">
            {#each group.items as item (item.name)}
              <li class="skill-row">
                <div class="skill-top">
                  <span class="skill-name">{item.label ? item.label[locale] : item.name}</span>
                  {#if item.stage === 'learning'}
                    <span class="stage-badge">[{dict.sections.skills.learningBadge}]</span>
                  {/if}
                </div>

                {#if item.projectSlugs.length > 0}
                  <div class="project-links" aria-label={dict.sections.skills.projectsLabel}>
                    {#each item.projectSlugs as slug (slug)}
                      <a
                        href={localizePath(`/projects/${slug}/`, locale)}
                        class="proj-pill"
                        data-testid={`skill-link-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${slug}`}
                      >
                        {slug}
                      </a>
                    {/each}
                  </div>
                {/if}
              </li>
            {/each}
          </ul>

          <p class="group-note">{group.note[locale]}</p>
        </section>
      {/each}
    </div>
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

  .intro {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    max-width: 68ch;
    line-height: 1.58;
  }

  .groups {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .group-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 0.95rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .group-title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }

  .skill-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .skill-row {
    border-bottom: 1px dashed var(--border-subtle);
    padding-bottom: 0.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .skill-row:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }

  .skill-top {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .skill-name {
    font-size: var(--text-sm);
    color: var(--text-primary);
    font-weight: 500;
  }

  .stage-badge {
    font-size: var(--text-xs);
    color: var(--status-warn);
  }

  .project-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }

  .proj-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.1rem 0.4rem;
    min-height: 24px;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel);
    color: var(--accent-strong);
    font-size: var(--text-xs);
  }

  .proj-pill:hover {
    text-decoration: none;
    border-color: var(--accent);
    background-color: var(--bg-hover);
    color: var(--text-primary);
  }

  .group-note {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
    line-height: 1.5;
  }

  @media (max-width: 720px) {
    .groups {
      grid-template-columns: 1fr;
    }

    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .proj-pill {
      min-height: 30px;
      padding: 0.2rem 0.5rem;
    }
  }
</style>
