<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
</script>

<article class="view-pane" aria-labelledby="notes-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.notes.paneTitle}</span>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="notes-heading" class="page-heading">{dict.sections.notes.heading}</h1>

    {#if PORTFOLIO_SECTIONS.notes.length === 0}
      <div class="empty-box" data-testid="notes-empty-state">
        <p class="empty-primary">{dict.sections.notes.emptyState}</p>
        <p class="empty-secondary">{dict.sections.notes.pipelineNote}</p>
      </div>
    {:else}
      <ul class="notes-list">
        {#each PORTFOLIO_SECTIONS.notes as note (note.slug)}
          <li class="note-card">
            <div class="note-head">
              <h2 class="note-title">
                <a href={localizePath(`/notes/${note.slug}/`, locale)} class="note-link">
                  {note.title[locale]}
                </a>
              </h2>
              <time class="note-date" datetime={note.publishedAt}>{note.publishedAt}</time>
            </div>
            <p class="note-summary">{note.summary[locale]}</p>
            {#if note.tags.length > 0}
              <p class="note-tags">{note.tags.map((t) => `#${t}`).join('  ')}</p>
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
    line-height: 1.55;
  }

  .notes-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .note-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .note-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .note-title {
    margin: 0;
    font-size: var(--text-base);
    color: var(--text-primary);
  }

  .note-link {
    color: var(--accent-strong);
  }

  .note-date {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .note-summary {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.55;
  }

  .note-tags {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--accent);
  }
</style>
