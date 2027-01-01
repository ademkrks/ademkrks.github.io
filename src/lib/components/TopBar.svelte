<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';
  import { preferences } from '#lib/stores/preferences.svelte.ts';
  import {
    RAIN_DENSITIES,
    RAIN_SPEEDS,
    THEME_IDS,
    type Locale,
    type RainDensity,
    type RainSpeed,
    type ThemeId
  } from '#lib/validation/preferences.ts';

  interface Props {
    onNavigateLocale: (locale: Locale) => void;
  }

  let { onNavigateLocale }: Props = $props();
  let motionMenuOpen = $state(false);

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));

  function handleThemeSelect(event: Event): void {
    const target = event.currentTarget as HTMLSelectElement;
    preferences.setTheme(target.value as ThemeId);
  }

  function handleSpeedSelect(event: Event): void {
    const target = event.currentTarget as HTMLSelectElement;
    preferences.setRainSpeed(target.value as RainSpeed);
  }

  function handleDensitySelect(event: Event): void {
    const target = event.currentTarget as HTMLSelectElement;
    preferences.setRainDensity(target.value as RainDensity);
  }

  function switchLocale(next: Locale): void {
    preferences.setLang(next);
    onNavigateLocale(next);
  }

  const homeHref = $derived(locale === 'tr' ? resolve('/tr') : resolve('/'));
</script>

<header class="top-bar" aria-label="Site controls">
  <div class="top-bar__brand-row">
    <a href={homeHref} class="brand-link" aria-label="ademkrks.dev home">
      <span class="prompt-chevron" aria-hidden="true">&gt;</span>
      <span>ademkrks.dev</span>
    </a>

    <div class="control-group mobile-lang" role="group" aria-label={dict.topBar.languageLabel}>
      <button
        type="button"
        class={['ctrl-btn', locale === 'en' && 'ctrl-btn--active']}
        aria-pressed={locale === 'en'}
        onclick={() => switchLocale('en')}
        data-testid="mobile-lang-en"
      >
        EN
      </button>
      <span class="sep" aria-hidden="true">/</span>
      <button
        type="button"
        class={['ctrl-btn', locale === 'tr' && 'ctrl-btn--active']}
        aria-pressed={locale === 'tr'}
        onclick={() => switchLocale('tr')}
        data-testid="mobile-lang-tr"
      >
        TR
      </button>
    </div>
  </div>

  <div class="top-bar__identity">{dict.meta.ownerRoleShort}</div>

  <div class="top-bar__controls">
    <div class="control-group desktop-lang" role="group" aria-label={dict.topBar.languageLabel}>
      <button
        type="button"
        class={['ctrl-btn', locale === 'en' && 'ctrl-btn--active']}
        aria-pressed={locale === 'en'}
        onclick={() => switchLocale('en')}
        data-testid="lang-en"
      >
        EN
      </button>
      <span class="sep" aria-hidden="true">/</span>
      <button
        type="button"
        class={['ctrl-btn', locale === 'tr' && 'ctrl-btn--active']}
        aria-pressed={locale === 'tr'}
        onclick={() => switchLocale('tr')}
        data-testid="lang-tr"
      >
        TR
      </button>
    </div>

    <span class="pipe desktop-lang" aria-hidden="true">|</span>

    <label class="theme-control">
      <span class="ctrl-label">{dict.topBar.themeLabel}:</span>
      <select
        class="ctrl-select"
        aria-label={dict.topBar.themeLabel}
        value={preferences.theme}
        onchange={handleThemeSelect}
        data-testid="theme-select"
      >
        {#each THEME_IDS as themeId (themeId)}
          <option value={themeId}>{dict.themes[themeId]}</option>
        {/each}
      </select>
    </label>

    <span class="pipe" aria-hidden="true">|</span>

    <div class="motion-wrapper">
      <button
        type="button"
        class="ctrl-btn"
        aria-pressed={preferences.motion}
        onclick={() => preferences.toggleMotion()}
        data-testid="motion-toggle"
      >
        <span class="ctrl-label">{dict.topBar.motionLabel}:</span>
        <span class="ctrl-value">
          {preferences.motion ? dict.topBar.motionOn : dict.topBar.motionOff}
        </span>
      </button>
      <button
        type="button"
        class="ctrl-btn ctrl-btn--icon"
        aria-expanded={motionMenuOpen}
        aria-label={dict.topBar.motionSettings}
        title={dict.topBar.motionSettings}
        onclick={() => (motionMenuOpen = !motionMenuOpen)}
        data-testid="motion-settings-toggle"
      >
        [=]
      </button>

      {#if motionMenuOpen}
        <div
          class="motion-popover"
          role="dialog"
          aria-label={dict.topBar.motionSettings}
          data-testid="motion-popover"
        >
          <label class="popover-row">
            <span>{dict.topBar.speedLabel}</span>
            <select
              class="ctrl-select"
              value={preferences.rainSpeed}
              onchange={handleSpeedSelect}
              data-testid="rain-speed-select"
            >
              {#each RAIN_SPEEDS as speed (speed)}
                <option value={speed}>{dict.rainSpeeds[speed]}</option>
              {/each}
            </select>
          </label>
          <label class="popover-row">
            <span>{dict.topBar.densityLabel}</span>
            <select
              class="ctrl-select"
              value={preferences.rainDensity}
              onchange={handleDensitySelect}
              data-testid="rain-density-select"
            >
              {#each RAIN_DENSITIES as density (density)}
                <option value={density}>{dict.rainDensities[density]}</option>
              {/each}
            </select>
          </label>
        </div>
      {/if}
    </div>

    <span class="pipe desktop-only" aria-hidden="true">|</span>

    <button
      type="button"
      class="ctrl-btn desktop-only"
      aria-expanded={preferences.rightPanelOpen}
      title={dict.topBar.toggleRightPanel}
      onclick={() => preferences.toggleRightPanel()}
      data-testid="right-panel-toggle"
    >
      {preferences.rightPanelOpen ? dict.topBar.hideGitHubPanel : dict.topBar.showGitHubPanel}
    </button>
  </div>
</header>

<style>
  .top-bar {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--space-3);
    padding: 0.45rem 0.85rem;
    background-color: var(--bg-panel-surface);
    border: 1px solid var(--border-primary);
    font-size: var(--text-sm);
    position: relative;
    z-index: 10;
  }

  .top-bar__brand-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .brand-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--text-primary);
    font-weight: 600;
    white-space: nowrap;
  }

  .brand-link:hover {
    text-decoration: none;
    color: var(--accent-strong);
  }

  .prompt-chevron {
    color: var(--accent);
  }

  .top-bar__identity {
    text-align: center;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .top-bar__controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.4rem;
  }

  .control-group,
  .theme-control,
  .motion-wrapper {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    position: relative;
  }

  .control-group.mobile-lang {
    display: none;
  }

  .ctrl-label {
    color: var(--text-muted);
  }

  .ctrl-value {
    color: var(--text-primary);
  }

  .sep,
  .pipe {
    color: var(--border-primary);
    user-select: none;
  }

  .ctrl-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-secondary);
    font-size: var(--text-sm);
    padding: 0.2rem 0.35rem;
    cursor: pointer;
    line-height: 1.2;
    min-height: 28px;
  }

  .ctrl-btn:hover {
    color: var(--text-primary);
    background-color: var(--bg-hover);
    border-color: var(--border-subtle);
  }

  .ctrl-btn--active {
    color: var(--accent-contrast);
    background-color: var(--accent);
    font-weight: 600;
  }

  .ctrl-btn--active:hover {
    color: var(--accent-contrast);
    background-color: var(--accent-strong);
  }

  .ctrl-btn--icon {
    color: var(--text-muted);
    padding: 0.2rem 0.25rem;
  }

  .ctrl-select {
    background-color: var(--bg-panel-elevated);
    color: var(--text-primary);
    border: 1px solid var(--border-subtle);
    font-size: var(--text-sm);
    padding: 0.15rem 0.35rem;
    min-height: 28px;
    cursor: pointer;
  }

  .ctrl-select:hover {
    border-color: var(--border-primary);
  }

  .motion-popover {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 30;
    min-width: 190px;
    padding: var(--space-3);
    background-color: var(--bg-panel);
    border: 1px solid var(--border-primary);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .popover-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  @media (max-width: 1024px) {
    .top-bar {
      grid-template-columns: 1fr auto;
    }

    .top-bar__identity {
      display: none;
    }
  }

  @media (max-width: 960px) {
    .desktop-only {
      display: none;
    }
  }

  @media (max-width: 600px) {
    .top-bar {
      grid-template-columns: 1fr;
      gap: 0.35rem;
      padding: 0.4rem 0.6rem;
      font-size: var(--text-xs);
    }

    .control-group.mobile-lang {
      display: inline-flex;
    }

    .control-group.desktop-lang,
    .pipe.desktop-lang {
      display: none;
    }

    .top-bar__controls {
      justify-content: space-between;
      gap: 0.3rem;
      flex-wrap: nowrap;
    }

    .pipe {
      display: none;
    }

    .ctrl-btn,
    .ctrl-select {
      font-size: var(--text-xs);
      min-height: 34px;
      padding: 0.15rem 0.3rem;
    }
  }
</style>
