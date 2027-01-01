<script lang="ts">
  import { page } from '$app/state';
  import { PROFILE_CONTENT } from '#lib/content/profile.ts';
  import { getDictionary, type NavSectionId } from '#lib/i18n/dictionary.ts';
  import {
    detectActiveProjectSlug,
    detectActiveSection,
    detectRouteLocale,
    localizePath
  } from '#lib/i18n/locale.ts';

  interface Props {
    onSelectMobileView?: () => void;
  }

  let { onSelectMobileView }: Props = $props();
  let projectsExpanded = $state(true);

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const activeSection = $derived(detectActiveSection(page.url.pathname));
  const activeProjectSlug = $derived(detectActiveProjectSlug(page.url.pathname));
  const dict = $derived(getDictionary(locale));

  const NAV_ITEMS: Array<{ id: NavSectionId; basePath: string }> = [
    { id: 'profile', basePath: '/' },
    { id: 'projects', basePath: '/projects/' },
    { id: 'openSource', basePath: '/open-source/' },
    { id: 'github', basePath: '/github/' },
    { id: 'experience', basePath: '/experience/' },
    { id: 'skills', basePath: '/skills/' },
    { id: 'notes', basePath: '/notes/' },
    { id: 'certifications', basePath: '/certifications/' },
    { id: 'resume', basePath: '/resume/' },
    { id: 'contact', basePath: '/contact/' }
  ];
</script>

<nav class="sidebar" aria-label={dict.navGroups.sections}>
  <ul class="nav-list">
    {#each NAV_ITEMS as item (item.id)}
      <li>
        <a
          href={localizePath(item.basePath, locale)}
          class={['nav-item', item.id === activeSection && 'nav-item--active']}
          aria-current={item.id === activeSection ? 'page' : undefined}
          onclick={() => onSelectMobileView?.()}
          data-testid={`nav-${item.id}`}
        >
          <span class="nav-prefix" aria-hidden="true">&gt;</span>
          <span>{dict.nav[item.id]}</span>
        </a>
      </li>
    {/each}
  </ul>

  <div class="sidebar-divider" aria-hidden="true"></div>

  <div class="tree-section">
    <button
      type="button"
      class="tree-root"
      aria-expanded={projectsExpanded}
      onclick={() => (projectsExpanded = !projectsExpanded)}
    >
      <span class="tree-caret" aria-hidden="true">{projectsExpanded ? '▼' : '▶'}</span>
      <span class="tree-folder-icon" aria-hidden="true">[dir]</span>
      <span>{dict.navGroups.projectsTree}</span>
    </button>

    {#if projectsExpanded}
      <ul class="tree-list">
        {#each PROFILE_CONTENT.projectTree as project, index (project.slug)}
          <li>
            <a
              href={localizePath(`/projects/${project.slug}/`, locale)}
              class={['tree-item', project.slug === activeProjectSlug && 'tree-item--active']}
              aria-current={project.slug === activeProjectSlug ? 'page' : undefined}
              onclick={() => onSelectMobileView?.()}
              data-testid={`tree-${project.slug}`}
            >
              <span class="tree-branch" aria-hidden="true">
                {index === PROFILE_CONTENT.projectTree.length - 1 ? '└─' : '├─'}
              </span>
              <span class="tree-name">{project.name}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</nav>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    background-color: var(--bg-panel-surface);
    border: 1px solid var(--border-primary);
    padding: 0.65rem 0.55rem;
    min-height: 0;
    overflow-y: auto;
  }

  .nav-list,
  .tree-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .nav-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.32rem 0.5rem;
    background: transparent;
    border: 0;
    color: var(--text-primary);
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
    min-height: 32px;
  }

  .nav-item:hover {
    text-decoration: none;
    background-color: var(--bg-hover);
    color: var(--accent-strong);
  }

  .nav-item--active {
    background-color: var(--accent);
    color: var(--accent-contrast);
    font-weight: 600;
  }

  .nav-item--active:hover {
    background-color: var(--accent-strong);
    color: var(--accent-contrast);
  }

  .nav-prefix {
    color: inherit;
    opacity: 0.85;
  }

  .sidebar-divider {
    height: 1px;
    background-color: var(--border-subtle);
    margin: 0.7rem 0.25rem;
  }

  .tree-section {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .tree-root {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.25rem 0.35rem;
    background: transparent;
    border: 0;
    color: var(--text-secondary);
    font-size: var(--text-sm);
    cursor: pointer;
    text-align: left;
    min-height: 30px;
  }

  .tree-root:hover {
    color: var(--text-primary);
    background-color: var(--bg-hover);
  }

  .tree-caret {
    font-size: 0.65rem;
    color: var(--accent);
  }

  .tree-folder-icon {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .tree-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.22rem 0.45rem 0.22rem 0.75rem;
    background: transparent;
    border: 0;
    color: var(--text-secondary);
    font-size: var(--text-xs);
    text-align: left;
    cursor: pointer;
    min-height: 28px;
  }

  .tree-item:hover {
    text-decoration: none;
    color: var(--accent-strong);
    background-color: var(--bg-hover);
  }

  .tree-item--active {
    background-color: var(--accent);
    color: var(--accent-contrast);
    font-weight: 600;
  }

  .tree-item--active:hover {
    background-color: var(--accent-strong);
    color: var(--accent-contrast);
  }

  .tree-item--active .tree-branch {
    color: var(--accent-contrast);
  }

  .tree-branch {
    color: var(--border-primary);
    user-select: none;
  }

  .tree-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 960px) {
    .nav-item,
    .tree-root,
    .tree-item {
      min-height: 40px;
    }
  }
</style>
