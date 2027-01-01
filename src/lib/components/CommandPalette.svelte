<script lang="ts">
  import { tick } from 'svelte';
  import { page } from '$app/state';
  import { PROJECTS } from '#lib/content/projects.ts';
  import { getDictionary, type NavSectionId } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';
  import { preferences } from '#lib/stores/preferences.svelte.ts';
  import { terminal } from '#lib/stores/terminal.svelte.ts';
  import { THEME_IDS, type Locale } from '#lib/validation/preferences.ts';

  interface Props {
    onNavigatePath: (path: string) => void;
    onNavigateLocale: (locale: Locale) => void;
  }

  interface PaletteItem {
    id: string;
    group: 'navigation' | 'projects' | 'themes' | 'actions';
    label: string;
    hint: string;
    run: () => void;
  }

  let { onNavigatePath, onNavigateLocale }: Props = $props();

  let query = $state('');
  let activeIndex = $state(0);
  let dialogEl = $state<HTMLDivElement | null>(null);
  let searchEl = $state<HTMLInputElement | null>(null);
  let listEl = $state<HTMLUListElement | null>(null);
  let previouslyFocused: HTMLElement | null = null;

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));

  const NAV_ROUTES: Array<{ id: NavSectionId; path: string; cmd: string }> = [
    { id: 'profile', path: '/', cmd: 'whoami' },
    { id: 'projects', path: '/projects/', cmd: 'projects' },
    { id: 'openSource', path: '/open-source/', cmd: 'opensource' },
    { id: 'github', path: '/github/', cmd: 'github' },
    { id: 'experience', path: '/experience/', cmd: 'experience' },
    { id: 'skills', path: '/skills/', cmd: 'skills' },
    { id: 'notes', path: '/notes/', cmd: 'notes' },
    { id: 'certifications', path: '/certifications/', cmd: 'certifications' },
    { id: 'resume', path: '/resume/', cmd: 'resume' },
    { id: 'contact', path: '/contact/', cmd: 'contact' }
  ];

  const allItems = $derived.by<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    for (const nav of NAV_ROUTES) {
      items.push({
        id: `nav-${nav.id}`,
        group: 'navigation',
        label: dict.nav[nav.id],
        hint: nav.cmd,
        run: () => onNavigatePath(localizePath(nav.path, locale))
      });
    }

    for (const project of PROJECTS) {
      items.push({
        id: `project-${project.slug}`,
        group: 'projects',
        label: project.name,
        hint: `inspect ${project.slug}`,
        run: () => onNavigatePath(localizePath(`/projects/${project.slug}/`, locale))
      });
      if (project.architecture) {
        items.push({
          id: `project-arch-${project.slug}`,
          group: 'projects',
          label: `${project.name} — ${dict.projects.viewArchitecture}`,
          hint: `inspect ${project.slug} --architecture`,
          run: () =>
            onNavigatePath(`${localizePath(`/projects/${project.slug}/`, locale)}#architecture`)
        });
      }
    }

    for (const themeId of THEME_IDS) {
      items.push({
        id: `theme-${themeId}`,
        group: 'themes',
        label: `${dict.topBar.themeLabel}: ${dict.themes[themeId]}`,
        hint: `theme ${themeId}`,
        run: () => preferences.setTheme(themeId)
      });
    }

    items.push({
      id: 'action-motion',
      group: 'actions',
      label: `${dict.topBar.motionLabel}: ${preferences.motion ? dict.topBar.motionOff : dict.topBar.motionOn}`,
      hint: preferences.motion ? 'anim off' : 'anim on',
      run: () => preferences.toggleMotion()
    });

    items.push({
      id: 'action-lang',
      group: 'actions',
      label: locale === 'en' ? 'Switch language to Türkçe (TR)' : 'Dili İngilizce yap (EN)',
      hint: locale === 'en' ? 'lang tr' : 'lang en',
      run: () => {
        const next: Locale = locale === 'en' ? 'tr' : 'en';
        preferences.setLang(next);
        onNavigateLocale(next);
      }
    });

    return items;
  });

  const filteredItems = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
    );
  });

  function restoreFocus(): void {
    const target = previouslyFocused;
    previouslyFocused = null;
    if (target && target.isConnected) {
      target.focus();
    }
  }

  function closePalette(shouldRestoreFocus = true): void {
    terminal.closePalette();
    if (shouldRestoreFocus) {
      void tick().then(() => restoreFocus());
    } else {
      previouslyFocused = null;
    }
  }

  function scrollActiveOptionIntoView(): void {
    if (!listEl) return;
    const activeEl = listEl.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }

  $effect(() => {
    if (terminal.paletteOpen) {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        previouslyFocused = document.activeElement;
      }
      query = '';
      activeIndex = 0;
      void tick().then(() => searchEl?.focus());
    }
  });

  $effect(() => {
    if (activeIndex >= filteredItems.length) {
      activeIndex = Math.max(0, filteredItems.length - 1);
    }
  });

  $effect(() => {
    if (terminal.paletteOpen && filteredItems.length > 0) {
      void activeIndex;
      void tick().then(() => scrollActiveOptionIntoView());
    }
  });

  function selectItem(item: PaletteItem): void {
    const restoresFocus = item.group === 'themes' || item.group === 'actions';
    closePalette(restoresFocus);
    item.run();
  }

  function getFocusableElements(): HTMLElement[] {
    if (!dialogEl) return [];
    const nodes = dialogEl.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    return Array.from(nodes).filter((el) => el.offsetParent !== null);
  }

  function handleDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePalette(true);
      return;
    }

    if (event.key === 'Tab') {
      const focusables = getFocusableElements();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialogEl?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogEl?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeIndex = filteredItems.length > 0 ? (activeIndex + 1) % filteredItems.length : 0;
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeIndex =
        filteredItems.length > 0
          ? (activeIndex - 1 + filteredItems.length) % filteredItems.length
          : 0;
      return;
    }
    if (event.key === 'Enter' && document.activeElement === searchEl) {
      const selected = filteredItems[activeIndex];
      if (selected) {
        event.preventDefault();
        selectItem(selected);
      }
    }
  }
</script>

{#if terminal.paletteOpen}
  <div
    class="palette-backdrop"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) closePalette(true);
    }}
  >
    <div
      bind:this={dialogEl}
      class="palette-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={dict.palette.title}
      tabindex="-1"
      onkeydown={handleDialogKeydown}
      data-testid="command-palette"
    >
      <div class="palette-header">
        <span class="palette-title">{dict.palette.title}</span>
        <button
          type="button"
          class="palette-close"
          onclick={() => closePalette(true)}
          aria-label={dict.palette.close}
          data-testid="command-palette-close"
        >
          [Esc]
        </button>
      </div>

      <input
        bind:this={searchEl}
        type="text"
        class="palette-search"
        bind:value={query}
        placeholder={dict.palette.placeholder}
        aria-label={dict.palette.placeholder}
        aria-controls="command-palette-listbox"
        aria-activedescendant={filteredItems[activeIndex]?.id
          ? `palette-opt-${filteredItems[activeIndex]?.id}`
          : undefined}
        data-testid="command-palette-input"
      />

      <ul
        bind:this={listEl}
        id="command-palette-listbox"
        class="palette-list"
        role="listbox"
        aria-label={dict.palette.title}
        data-testid="command-palette-list"
      >
        {#if filteredItems.length === 0}
          <li class="palette-empty">{dict.palette.empty}</li>
        {:else}
          {#each filteredItems as item, idx (item.id)}
            <li
              id={`palette-opt-${item.id}`}
              role="option"
              aria-selected={idx === activeIndex}
              data-option-index={idx}
            >
              <button
                type="button"
                class={['palette-item', idx === activeIndex && 'palette-item--active']}
                onmouseenter={() => (activeIndex = idx)}
                onclick={() => selectItem(item)}
              >
                <span class="palette-item__label">{item.label}</span>
                <span class="palette-item__hint">{item.hint}</span>
              </button>
            </li>
          {/each}
        {/if}
      </ul>
    </div>
  </div>
{/if}

<style>
  .palette-backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    background-color: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 4.5rem 1rem 1rem;
  }

  .palette-dialog {
    width: 100%;
    max-width: 580px;
    background-color: var(--bg-panel);
    border: 1px solid var(--border-primary);
    display: flex;
    flex-direction: column;
    max-height: 70vh;
  }

  .palette-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .palette-title {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.05em;
    color: var(--text-secondary);
  }

  .palette-close {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-muted);
    font-size: var(--text-xs);
    padding: 0.15rem 0.35rem;
    cursor: pointer;
  }

  .palette-close:hover {
    color: var(--text-primary);
    border-color: var(--border-subtle);
  }

  .palette-search {
    width: 100%;
    border: 0;
    border-bottom: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    color: var(--text-primary);
    padding: 0.65rem 0.75rem;
    font-size: var(--text-sm);
  }

  .palette-search::placeholder {
    color: var(--text-muted);
  }

  .palette-list {
    list-style: none;
    margin: 0;
    padding: 0.35rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .palette-empty {
    padding: 0.85rem;
    font-size: var(--text-sm);
    color: var(--text-muted);
    text-align: center;
  }

  .palette-item {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.45rem 0.6rem;
    background: transparent;
    border: 0;
    color: var(--text-primary);
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
  }

  .palette-item--active {
    background-color: var(--accent);
    color: var(--accent-contrast);
  }

  .palette-item__hint {
    font-size: var(--text-xs);
    opacity: 0.8;
    white-space: nowrap;
  }
</style>
