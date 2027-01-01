<script lang="ts">
  import { page } from '$app/state';
  import {
    PROJECTS,
    PROJECT_CATEGORIES,
    getProjectsByCategory,
    type ProjectCategory
  } from '#lib/content/projects.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const openSourceHref = $derived(localizePath('/open-source/', locale));

  let selectedCategory = $state<ProjectCategory | 'all'>('all');

  const visibleCategoryGroups = $derived(
    (selectedCategory === 'all' ? PROJECT_CATEGORIES : [selectedCategory]).map((category) => ({
      category,
      projects: getProjectsByCategory(category)
    }))
  );
</script>

<article class="view-pane" aria-labelledby="projects-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.projects.paneTitle}</span>
    <span class="count-meta">{PROJECTS.length}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="projects-heading" class="page-heading">{dict.nav.projects}</h1>

    <div
      class="filter-bar"
      role="group"
      aria-label={locale === 'tr' ? 'Proje kategorisi filtresi' : 'Project category filter'}
      data-testid="project-category-filter"
    >
      <button
        type="button"
        class={['filter-btn', selectedCategory === 'all' && 'filter-btn--active']}
        aria-pressed={selectedCategory === 'all'}
        onclick={() => (selectedCategory = 'all')}
        data-testid="cat-filter-all"
      >
        {dict.projects.categoryAll}
      </button>
      {#each PROJECT_CATEGORIES as cat (cat)}
        <button
          type="button"
          class={['filter-btn', selectedCategory === cat && 'filter-btn--active']}
          aria-pressed={selectedCategory === cat}
          onclick={() => (selectedCategory = cat)}
          data-testid={`cat-filter-${cat}`}
        >
          {dict.projects.categoryLabels[cat]} ({getProjectsByCategory(cat).length})
        </button>
      {/each}
    </div>

    {#each visibleCategoryGroups as { category, projects: categoryProjects } (category)}
      <section
        class="category-section"
        aria-labelledby={`cat-heading-${category}`}
        data-testid={`project-category-${category}`}
      >
        <div class="section-header">
          <h2 id={`cat-heading-${category}`} class="section-title">
            {dict.projects.categoryLabels[category]} ({categoryProjects.length})
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>

        <div class="project-list">
          {#each categoryProjects as project (project.slug)}
            <section
              class={['project-card', project.featured && 'project-card--featured']}
              aria-labelledby={`proj-${project.slug}`}
              data-testid={`project-card-${project.slug}`}
            >
              <div class="card-top">
                <h3 id={`proj-${project.slug}`} class="card-title">{project.name}</h3>
                <div class="badges">
                  {#if project.featured}
                    <span class="badge badge--featured">[{dict.projects.featuredBadge}]</span>
                  {/if}
                  <span class="badge">[{dict.projects.statusLabels[project.status]}]</span>
                  <span class="badge">[{dict.projects.visibilityLabels[project.visibility]}]</span>
                </div>
              </div>

              <p class="card-desc">{project.shortDescription[locale]}</p>

              {#if project.techStack.length > 0}
                <p class="card-stack">{project.techStack.join(' · ')}</p>
              {/if}

              <div class="card-actions">
                <a href={localizePath(`/projects/${project.slug}/`, locale)} class="tui-link-btn">
                  [ {dict.projects.openProject} ]
                </a>
                {#if project.architecture}
                  <a
                    href={`${localizePath(`/projects/${project.slug}/`, locale)}#architecture`}
                    class="tui-link-btn"
                  >
                    [ {dict.projects.viewArchitecture} ]
                  </a>
                {/if}
                {#if project.publicRepoUrl}
                  <a
                    href={project.publicRepoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="tui-link-btn"
                  >
                    [ GitHub -&gt; ]
                  </a>
                {/if}
              </div>
            </section>
          {/each}
        </div>
      </section>
    {/each}

    <aside class="oss-callout" aria-label={dict.nav.openSource} data-testid="oss-separate-callout">
      <p class="oss-text">{dict.projects.openSourceCallout}</p>
      <a href={openSourceHref} class="tui-link-btn">
        [ {dict.projects.openSourceLinkLabel} -&gt; ]
      </a>
    </aside>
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

  .count-meta {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .pane-body {
    flex: 1;
    overflow-y: auto;
    padding: 1.15rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
  }

  .page-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .filter-btn {
    background: var(--bg-panel-elevated);
    border: 1px solid var(--border-subtle);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    padding: 0.32rem 0.65rem;
    min-height: 32px;
    cursor: pointer;
  }

  .filter-btn:hover {
    border-color: var(--border-primary);
    color: var(--text-primary);
  }

  .filter-btn--active {
    background-color: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
    font-weight: 600;
  }

  .category-section {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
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

  .project-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .project-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .project-card--featured {
    border-color: var(--border-primary);
  }

  .card-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .card-title {
    margin: 0;
    font-size: var(--text-base);
    font-weight: 600;
    color: var(--text-primary);
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .badge {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .badge--featured {
    color: var(--accent-strong);
    font-weight: 600;
  }

  .card-desc {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.58;
  }

  .card-stack {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    padding-top: 0.2rem;
  }

  .tui-link-btn {
    display: inline-flex;
    align-items: center;
    padding: 0.3rem 0.6rem;
    border: 1px solid var(--border-subtle);
    color: var(--accent-strong);
    font-size: var(--text-xs);
    min-height: 32px;
  }

  .tui-link-btn:hover {
    text-decoration: none;
    border-color: var(--accent);
    background-color: var(--bg-hover);
    color: var(--text-primary);
  }

  .oss-callout {
    border: 1px dashed var(--border-primary);
    background-color: var(--bg-panel-elevated);
    padding: 0.8rem 0.95rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
  }

  .oss-text {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
    max-width: 62ch;
    line-height: 1.5;
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .tui-link-btn,
    .filter-btn {
      min-height: 38px;
    }
  }
</style>
