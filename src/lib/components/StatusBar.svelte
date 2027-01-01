<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';
  import { terminal } from '#lib/stores/terminal.svelte.ts';

  interface Props {
    onHelpClick: () => void;
  }

  let { onHelpClick }: Props = $props();
  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const resumeHref = $derived(localizePath('/resume/', locale));
  const activeCvPdf = $derived(PORTFOLIO_SECTIONS.resume.pdfUrls[locale]);
</script>

<footer class="status-bar" aria-label="Keyboard shortcuts and quick actions">
  <div class="shortcuts">
    <span class="shortcut"><kbd>[Tab]</kbd> {dict.statusBar.focus}</span>
    <span class="shortcut"><kbd>[Enter]</kbd> {dict.statusBar.open}</span>
    <button type="button" class="shortcut-btn" onclick={onHelpClick} data-testid="status-help-btn">
      <kbd>[?]</kbd>
      {dict.statusBar.help}
    </button>
    <button
      type="button"
      class="shortcut-btn"
      onclick={() => terminal.openPalette()}
      data-testid="status-palette-btn"
    >
      <kbd>[Ctrl+K]</kbd>
      {dict.statusBar.commands}
    </button>
  </div>

  <div class="status-actions">
    <span class="pipe" aria-hidden="true">|</span>
    {#if activeCvPdf}
      <a href={activeCvPdf} download class="cv-btn" data-testid="status-cv-btn">
        [ {dict.profile.ctaDownloadCvPdf} ]
      </a>
    {:else}
      <a href={resumeHref} class="cv-btn" data-testid="status-cv-btn">
        [ {dict.statusBar.downloadCv} ]
      </a>
    {/if}
  </div>
</footer>

<style>
  .status-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: 0.4rem 0.85rem;
    background-color: var(--bg-panel-surface);
    border: 1px solid var(--border-primary);
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .shortcuts {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.85rem;
  }

  .shortcut {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }

  kbd {
    font-family: inherit;
    color: var(--text-primary);
    font-weight: 500;
  }

  .shortcut-btn,
  .cv-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-primary);
    font-size: var(--text-xs);
    padding: 0.15rem 0.35rem;
    cursor: pointer;
    min-height: 26px;
  }

  .shortcut-btn:hover,
  .cv-btn:hover {
    text-decoration: none;
    color: var(--accent-strong);
    background-color: var(--bg-hover);
    border-color: var(--border-subtle);
  }

  .status-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .pipe {
    color: var(--border-primary);
  }

  @media (max-width: 600px) {
    .shortcuts {
      gap: 0.45rem;
    }

    .pipe {
      display: none;
    }

    .shortcut-btn,
    .cv-btn {
      min-height: 36px;
    }
  }
</style>
