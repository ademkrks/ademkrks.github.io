<script lang="ts">
  import { page } from '$app/state';
  import SafeMarkdown from '#lib/components/SafeMarkdown.svelte';
  import type { NoteEntry } from '#lib/content/sections.ts';
  import ArchitectureDiagram from '#lib/diagrams/ArchitectureDiagram.svelte';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  interface Props {
    note: NoteEntry;
    renderedHtml: string;
  }

  let { note, renderedHtml }: Props = $props();

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const notesHref = $derived(localizePath('/notes/', locale));
</script>

<article class="view-pane" aria-labelledby="note-detail-heading">
  <header class="pane-header">
    <span class="pane-title">NOTES / {note.slug}</span>
    <a href={notesHref} class="back-link">&lt;- {dict.sections.notes.backToNotes}</a>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <header class="note-hero">
      <h1 id="note-detail-heading" class="note-heading">{note.title[locale]}</h1>
      <p class="note-meta">
        <time datetime={note.publishedAt}>{note.publishedAt}</time>
        {#if note.updatedAt}
          · {locale === 'tr' ? 'Güncellendi:' : 'Updated:'}
          <time datetime={note.updatedAt}>{note.updatedAt}</time>
        {/if}
        {#if note.readingTimeMinutes}
          · {note.readingTimeMinutes} {locale === 'tr' ? 'dk okuma' : 'min read'}
        {/if}
      </p>
      {#if note.tags.length > 0}
        <p class="note-tags">{note.tags.map((t) => `#${t}`).join('  ')}</p>
      {/if}
    </header>

    <section class="section">
      <SafeMarkdown sanitizedHtml={renderedHtml} />
    </section>

    {#if note.diagram}
      <section class="section" aria-labelledby="note-diagram-heading">
        <div class="section-header">
          <h2 id="note-diagram-heading" class="section-title">
            {dict.sections.notes.diagramHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ArchitectureDiagram diagram={note.diagram} />
      </section>
    {/if}

    {#if note.references.length > 0}
      <section class="section" aria-labelledby="note-refs-heading">
        <div class="section-header">
          <h2 id="note-refs-heading" class="section-title">
            {dict.sections.notes.referencesHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ul class="ref-list">
          {#each note.references as ref (ref.url)}
            <li>
              <a href={ref.url} target="_blank" rel="noopener noreferrer" class="ref-link">
                {ref.title} -&gt;
              </a>
            </li>
          {/each}
        </ul>
      </section>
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
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .pane-title {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-secondary);
  }

  .back-link {
    font-size: var(--text-xs);
    color: var(--accent-strong);
    white-space: nowrap;
  }

  .pane-body {
    flex: 1;
    overflow-y: auto;
    padding: 1.15rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
  }

  .note-hero {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .note-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .note-meta {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .note-tags {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--accent);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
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

  .ref-list {
    margin: 0;
    padding-left: 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: var(--text-xs);
  }

  .ref-link {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    color: var(--accent-strong);
  }
</style>
