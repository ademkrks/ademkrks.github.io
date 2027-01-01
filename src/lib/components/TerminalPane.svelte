<script lang="ts">
  import { tick } from 'svelte';
  import { page } from '$app/state';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';
  import { terminal } from '#lib/stores/terminal.svelte.ts';
  import type { Locale } from '#lib/validation/preferences.ts';

  interface Props {
    onNavigatePath: (path: string) => void;
    onNavigateLocale: (locale: Locale) => void;
  }

  let { onNavigatePath, onNavigateLocale }: Props = $props();

  let inputValue = $state('');
  let historyIndex = $state(-1);
  let outputEl: HTMLDivElement | null = null;
  let inputEl: HTMLInputElement | null = null;

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const promptText = $derived(terminal.getPrompt());

  async function scrollToBottom(): Promise<void> {
    await tick();
    if (outputEl) {
      outputEl.scrollTop = outputEl.scrollHeight;
    }
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const cmd = inputValue;
    inputValue = '';
    historyIndex = -1;
    terminal.run(cmd, locale, {
      onNavigate: onNavigatePath,
      onLocaleChange: onNavigateLocale
    });
    await scrollToBottom();
  }

  async function handleKeydown(event: KeyboardEvent): Promise<void> {
    if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      terminal.clear();
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && inputValue.trim().length > 0) {
      event.preventDefault();
      const { completed, candidates } = terminal.autocomplete(inputValue);
      if (completed) {
        inputValue = completed;
      } else if (candidates.length > 1) {
        terminal.append('info', `${dict.terminal.autocompleteHint} ${candidates.join('  ')}`);
        await scrollToBottom();
      }
      return;
    }

    const hist = terminal.history;
    if (event.key === 'ArrowUp' && hist.length > 0) {
      event.preventDefault();
      const nextIdx = historyIndex === -1 ? hist.length - 1 : Math.max(0, historyIndex - 1);
      historyIndex = nextIdx;
      inputValue = hist[nextIdx] ?? '';
    } else if (event.key === 'ArrowDown' && historyIndex !== -1) {
      event.preventDefault();
      const nextIdx = historyIndex + 1;
      if (nextIdx >= hist.length) {
        historyIndex = -1;
        inputValue = '';
      } else {
        historyIndex = nextIdx;
        inputValue = hist[nextIdx] ?? '';
      }
    }
  }

  export function focusInput(): void {
    inputEl?.focus();
  }
</script>

<section class="terminal-pane" aria-label={dict.terminal.regionLabel} data-testid="terminal-pane">
  <div class="terminal-output" bind:this={outputEl} aria-live="polite" aria-atomic="false">
    {#each terminal.entries as entry (entry.id)}
      <div class="term-line term-line--{entry.kind}">
        {entry.isBootLine ? dict.terminal.bootLine : entry.text}
      </div>
    {/each}
  </div>

  <form class="terminal-form" onsubmit={handleSubmit} autocomplete="off">
    <label for="tui-terminal-input" class="prompt-label">
      <span class="sr-only">{dict.terminal.inputLabel}</span>
      <span aria-hidden="true">{promptText}</span>
    </label>
    <input
      bind:this={inputEl}
      id="tui-terminal-input"
      type="text"
      class="terminal-input"
      bind:value={inputValue}
      placeholder={dict.terminal.placeholder}
      autocapitalize="off"
      spellcheck="false"
      onkeydown={handleKeydown}
      data-testid="terminal-input"
    />
  </form>
</section>

<style>
  .terminal-pane {
    display: flex;
    flex-direction: column;
    background-color: var(--bg-panel-surface);
    border: 1px solid var(--border-primary);
    padding: 0.6rem 0.85rem;
    gap: 0.35rem;
    min-height: 112px;
    max-height: 165px;
  }

  .terminal-output {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.18rem;
    font-size: var(--text-sm);
    line-height: 1.45;
  }

  .term-line {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .term-line--command {
    color: var(--text-primary);
  }

  .term-line--output {
    color: var(--text-secondary);
  }

  .term-line--info {
    color: var(--accent-strong);
  }

  .term-line--error {
    color: var(--status-err);
  }

  .terminal-form {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    border-top: 1px solid var(--border-subtle);
    padding: 0.35rem 0.25rem 0.1rem;
  }

  .terminal-form:focus-within {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }

  .prompt-label {
    color: var(--accent);
    font-size: var(--text-sm);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .terminal-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: 0;
    color: var(--text-primary);
    font-size: var(--text-sm);
    caret-color: var(--accent-strong);
    padding: 0.15rem 0;
  }

  .terminal-input:focus {
    outline: none;
  }

  .terminal-input::placeholder {
    color: var(--text-muted);
  }

  @media (max-width: 960px) {
    .terminal-pane {
      max-height: none;
      min-height: 240px;
    }

    .terminal-input {
      font-size: 16px;
    }
  }
</style>
