<script lang="ts">
  import '../app.css';
  import { onMount, type Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import BinaryRain from '#lib/components/BinaryRain.svelte';
  import CommandPalette from '#lib/components/CommandPalette.svelte';
  import RightPanel from '#lib/components/RightPanel.svelte';
  import SeoHead from '#lib/components/SeoHead.svelte';
  import Sidebar from '#lib/components/Sidebar.svelte';
  import StatusBar from '#lib/components/StatusBar.svelte';
  import TerminalPane from '#lib/components/TerminalPane.svelte';
  import TopBar from '#lib/components/TopBar.svelte';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath, stripLocalePrefix } from '#lib/i18n/locale.ts';
  import { preferences } from '#lib/stores/preferences.svelte.ts';
  import { terminal } from '#lib/stores/terminal.svelte.ts';
  import type { Locale } from '#lib/validation/preferences.ts';

  type MobileTab = 'content' | 'navigation' | 'github' | 'terminal';

  interface Props {
    children: Snippet;
  }

  let { children }: Props = $props();
  let mobileTab = $state<MobileTab>('content');
  let terminalRef: TerminalPane | null = null;

  const routeLocale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(routeLocale));

  onMount(() => {
    preferences.init(routeLocale);

    const handleGlobalKeydown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        terminal.togglePalette();
      }
    };

    window.addEventListener('keydown', handleGlobalKeydown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeydown);
    };
  });

  $effect(() => {
    if (preferences.initialized && preferences.lang !== routeLocale) {
      preferences.setLang(routeLocale);
    } else if (!preferences.initialized) {
      preferences.lang = routeLocale;
    }
  });

  async function handleNavigatePath(targetPath: string): Promise<void> {
    mobileTab = 'content';
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- internal static path from localizePath()
    await goto(targetPath);
  }

  async function handleNavigateLocale(next: Locale): Promise<void> {
    const basePath = stripLocalePrefix(page.url.pathname);
    const targetPath = localizePath(basePath, next);
    if (page.url.pathname !== targetPath) {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- internal static path from localizePath()
      await goto(targetPath);
    }
  }

  function handleHelpClick(): void {
    terminal.run('help', routeLocale, {
      onNavigate: handleNavigatePath,
      onLocaleChange: handleNavigateLocale
    });
    mobileTab = 'terminal';
    terminalRef?.focusInput();
  }
</script>

<SeoHead />

<a class="skip-link" href="#main-content">{dict.skipToContent}</a>

<BinaryRain />

<div class="tui-shell" data-testid="tui-shell">
  <TopBar onNavigateLocale={handleNavigateLocale} />

  <div class="mobile-tabs" role="tablist" aria-label="Mobile workspace views">
    <button
      type="button"
      role="tab"
      class={['mobile-tab', mobileTab === 'content' && 'mobile-tab--active']}
      aria-selected={mobileTab === 'content'}
      onclick={() => (mobileTab = 'content')}
      data-testid="mobile-tab-content"
    >
      {dict.mobileTabs.content}
    </button>
    <button
      type="button"
      role="tab"
      class={['mobile-tab', mobileTab === 'navigation' && 'mobile-tab--active']}
      aria-selected={mobileTab === 'navigation'}
      onclick={() => (mobileTab = 'navigation')}
      data-testid="mobile-tab-navigation"
    >
      {dict.mobileTabs.navigation}
    </button>
    <button
      type="button"
      role="tab"
      class={['mobile-tab', mobileTab === 'github' && 'mobile-tab--active']}
      aria-selected={mobileTab === 'github'}
      onclick={() => (mobileTab = 'github')}
      data-testid="mobile-tab-github"
    >
      {dict.mobileTabs.github}
    </button>
    <button
      type="button"
      role="tab"
      class={['mobile-tab', mobileTab === 'terminal' && 'mobile-tab--active']}
      aria-selected={mobileTab === 'terminal'}
      onclick={() => (mobileTab = 'terminal')}
      data-testid="mobile-tab-terminal"
    >
      {dict.mobileTabs.terminal}
    </button>
  </div>

  <div
    class={['workspace-grid', !preferences.rightPanelOpen && 'workspace-grid--right-collapsed']}
    data-mobile-tab={mobileTab}
  >
    <div class="pane-slot pane-slot--sidebar">
      <Sidebar onSelectMobileView={() => (mobileTab = 'content')} />
    </div>

    <main id="main-content" class="pane-slot pane-slot--center" tabindex="-1">
      {@render children()}
    </main>

    {#if preferences.rightPanelOpen}
      <div class="pane-slot pane-slot--right">
        <RightPanel collapsible={true} />
      </div>
    {:else}
      <div class="pane-slot pane-slot--right pane-slot--mobile-only">
        <RightPanel collapsible={false} />
      </div>
    {/if}
  </div>

  <div class={['terminal-slot', mobileTab === 'terminal' && 'terminal-slot--mobile-active']}>
    <TerminalPane
      bind:this={terminalRef}
      onNavigatePath={handleNavigatePath}
      onNavigateLocale={handleNavigateLocale}
    />
  </div>

  <StatusBar onHelpClick={handleHelpClick} />
</div>

<CommandPalette onNavigatePath={handleNavigatePath} onNavigateLocale={handleNavigateLocale} />

<style>
  .tui-shell {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto auto;
    gap: var(--pane-gap);
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    max-width: 1520px;
    margin: 0 auto;
    padding: var(--outer-pad);
  }

  .mobile-tabs {
    display: none;
  }

  .workspace-grid {
    display: grid;
    grid-template-columns: 225px minmax(0, 1fr) 280px;
    gap: var(--pane-gap);
    min-height: 0;
  }

  .workspace-grid--right-collapsed {
    grid-template-columns: 225px minmax(0, 1fr);
  }

  .pane-slot {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .pane-slot--sidebar > :global(*) {
    flex: 1;
  }

  .pane-slot--center {
    background-color: var(--bg-panel-surface);
    border: 1px solid var(--border-primary);
  }

  .pane-slot--right > :global(*) {
    flex: 1;
  }

  .pane-slot--mobile-only {
    display: none;
  }

  .terminal-slot {
    min-width: 0;
  }

  @media (max-width: 1120px) and (min-width: 961px) {
    .workspace-grid {
      grid-template-columns: 195px minmax(0, 1fr) 235px;
    }
  }

  @media (max-width: 960px) {
    .tui-shell {
      height: auto;
      min-height: 100vh;
      min-height: 100dvh;
      overflow: visible;
      grid-template-rows: auto auto 1fr auto;
      padding: 0.5rem;
      gap: 0.5rem;
    }

    .mobile-tabs {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.3rem;
      background-color: var(--bg-panel-surface);
      border: 1px solid var(--border-primary);
      padding: 0.25rem;
    }

    .mobile-tab {
      background: transparent;
      border: 1px solid transparent;
      color: var(--text-secondary);
      font-size: var(--text-xs);
      padding: 0.45rem 0.2rem;
      min-height: 38px;
      cursor: pointer;
    }

    .mobile-tab--active {
      background-color: var(--accent);
      color: var(--accent-contrast);
      font-weight: 600;
    }

    .workspace-grid,
    .workspace-grid--right-collapsed {
      grid-template-columns: minmax(0, 1fr);
    }

    .pane-slot--sidebar,
    .pane-slot--center,
    .pane-slot--right,
    .pane-slot--mobile-only,
    .terminal-slot {
      display: none;
    }

    .workspace-grid[data-mobile-tab='content'] .pane-slot--center {
      display: flex;
    }

    .workspace-grid[data-mobile-tab='navigation'] .pane-slot--sidebar {
      display: flex;
    }

    .workspace-grid[data-mobile-tab='github'] .pane-slot--right {
      display: flex;
    }

    .workspace-grid[data-mobile-tab='terminal'] {
      display: none;
    }

    .terminal-slot--mobile-active {
      display: flex;
      flex-direction: column;
    }

    .terminal-slot--mobile-active > :global(*) {
      flex: 1;
    }
  }
</style>
