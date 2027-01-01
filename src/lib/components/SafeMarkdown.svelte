<script lang="ts">
  interface Props {
    /** Pre-sanitized HTML generated strictly at build/prerender time via renderSafeMarkdown(). */
    sanitizedHtml: string;
  }

  let { sanitizedHtml }: Props = $props();
</script>

<div class="safe-markdown">
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- Strictly pre-sanitized at build time with DOMPurify + jsdom -->
  {@html sanitizedHtml}
</div>

<style>
  .safe-markdown {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.65;
    max-width: 68ch;
  }

  .safe-markdown :global(p) {
    margin: 0 0 0.75rem;
  }

  .safe-markdown :global(p:last-child) {
    margin-bottom: 0;
  }

  .safe-markdown :global(h2),
  .safe-markdown :global(h3),
  .safe-markdown :global(h4) {
    color: var(--text-primary);
    margin: 1.1rem 0 0.45rem;
    font-weight: 600;
  }

  .safe-markdown :global(strong) {
    color: var(--text-primary);
    font-weight: 600;
  }

  .safe-markdown :global(ul),
  .safe-markdown :global(ol) {
    margin: 0.4rem 0 0.75rem;
    padding-left: 1.25rem;
  }

  .safe-markdown :global(li) {
    margin-bottom: 0.3rem;
  }

  .safe-markdown :global(blockquote) {
    margin: 0.75rem 0;
    padding: 0.55rem 0.85rem;
    border-left: 2px solid var(--accent);
    background-color: var(--bg-panel-elevated);
    color: var(--text-secondary);
  }

  .safe-markdown :global(pre.code-block) {
    margin: 0.75rem 0;
    padding: 0.75rem 0.9rem;
    background-color: var(--bg-panel-elevated);
    border: 1px solid var(--border-subtle);
    overflow-x: auto;
    line-height: 1.5;
  }

  .safe-markdown :global(pre.code-block code) {
    background: transparent;
    border: none;
    padding: 0;
    font-size: var(--text-xs);
    color: var(--text-primary);
  }

  .safe-markdown :global(code) {
    background-color: var(--bg-panel-elevated);
    padding: 0.1rem 0.3rem;
    border: 1px solid var(--border-subtle);
    color: var(--text-primary);
    font-size: var(--text-xs);
  }

  .safe-markdown :global(.tok-kw) {
    color: var(--accent-strong);
    font-weight: 600;
  }

  .safe-markdown :global(.tok-str) {
    color: var(--status-ok);
  }

  .safe-markdown :global(.tok-num) {
    color: var(--status-warn);
  }

  .safe-markdown :global(.tok-com) {
    color: var(--text-muted);
    font-style: italic;
  }

  .safe-markdown :global(.tok-type) {
    color: var(--accent);
  }

  .safe-markdown :global(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 0.75rem 0;
    font-size: var(--text-xs);
  }

  .safe-markdown :global(th),
  .safe-markdown :global(td) {
    border: 1px solid var(--border-subtle);
    padding: 0.4rem 0.55rem;
    text-align: left;
  }

  .safe-markdown :global(th) {
    color: var(--text-primary);
    background-color: var(--bg-panel-elevated);
  }

  .safe-markdown :global(a) {
    color: var(--accent-strong);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
