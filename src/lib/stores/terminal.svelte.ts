import { preferences } from '#lib/stores/preferences.svelte.ts';
import {
  autocompleteInput,
  executeCommand,
  type CommandResult,
  type OutputLineKind
} from '#lib/terminal/registry.ts';
import type { Locale } from '#lib/validation/preferences.ts';

export interface TerminalEntry {
  id: number;
  kind: OutputLineKind;
  text: string;
  isBootLine?: boolean;
}

const MAX_ENTRIES = 180;
const MAX_HISTORY = 80;

export interface TerminalCallbacks {
  onNavigate?: (path: string) => void;
  onLocaleChange?: (locale: Locale) => void;
}

class TerminalStore {
  entries = $state<TerminalEntry[]>([
    {
      id: 1,
      kind: 'command',
      text: 'visitor@ademkrks:~$ whoami'
    },
    {
      id: 2,
      kind: 'output',
      text: 'Ali Adem Karakaş — Computer Engineering Student (Harran University)',
      isBootLine: true
    }
  ]);

  history = $state<string[]>(['whoami']);
  cwd = $state<string>('/');
  paletteOpen = $state<boolean>(false);
  private nextId = 3;

  getPrompt(): string {
    const dir = this.cwd === '/' ? '~' : this.cwd;
    return `visitor@ademkrks:${dir}$`;
  }

  append(kind: OutputLineKind, text: string): void {
    this.entries = [...this.entries.slice(-(MAX_ENTRIES - 1)), { id: this.nextId++, kind, text }];
  }

  clear(): void {
    this.entries = [];
  }

  openPalette(): void {
    this.paletteOpen = true;
  }

  closePalette(): void {
    this.paletteOpen = false;
  }

  togglePalette(): void {
    this.paletteOpen = !this.paletteOpen;
  }

  autocomplete(rawInput: string): { completed: string | null; candidates: string[] } {
    return autocompleteInput(rawInput, this.cwd);
  }

  run(rawInput: string, locale: Locale, callbacks: TerminalCallbacks = {}): CommandResult {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { lines: [] };
    }

    const prompt = this.getPrompt();
    this.append('command', `${prompt} ${trimmed}`);
    this.history = [...this.history.slice(-(MAX_HISTORY - 1)), trimmed];

    const result = executeCommand(trimmed, {
      locale,
      cwd: this.cwd,
      history: this.history,
      theme: preferences.theme,
      motion: preferences.motion
    });

    if (result.clear) {
      this.clear();
      return result;
    }

    if (result.nextCwd) {
      this.cwd = result.nextCwd;
    }

    if (result.setTheme) {
      preferences.setTheme(result.setTheme);
    }

    if (typeof result.setMotion === 'boolean') {
      preferences.setMotion(result.setMotion);
    }

    if (result.setLocale) {
      preferences.setLang(result.setLocale);
      callbacks.onLocaleChange?.(result.setLocale);
    }

    for (const line of result.lines) {
      this.append(line.kind, line.text);
    }

    if (result.navigateTo) {
      callbacks.onNavigate?.(result.navigateTo);
    }

    return result;
  }
}

export const terminal = new TerminalStore();
