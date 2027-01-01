<script lang="ts">
  import { page } from '$app/state';
  import type { GitHubSnapshot } from '#lib/github/schema.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';

  interface Props {
    calendar: GitHubSnapshot['calendar'];
    heading?: string;
    subtext?: string;
  }

  let { calendar, heading, subtext }: Props = $props();
  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const activeDays = $derived(calendar.days.filter((d) => d.count > 0).length);
  const resolvedHeading = $derived(heading ?? dict.sections.github.calendarHeading);
  const resolvedSubtext = $derived(subtext ?? dict.sections.github.calendarSubtext);
</script>

<section
  class="heatmap-section"
  aria-labelledby="heatmap-heading"
  data-testid="contribution-heatmap"
>
  <div class="section-header">
    <h2 id="heatmap-heading" class="section-title">{resolvedHeading}</h2>
    <span class="section-rule" aria-hidden="true"></span>
  </div>

  <p class="heatmap-sub">{resolvedSubtext}</p>

  {#if calendar.days.length === 0}
    <p class="empty-note">{dict.sections.github.calendarEmpty}</p>
  {:else}
    <div class="heatmap-box">
      <div class="heatmap-summary">
        <span>
          {calendar.startDate} .. {calendar.endDate} · {calendar.totalPublicEvents}
          {locale === 'tr' ? 'doğrulanmış kayıt' : 'verified records'} ({activeDays}
          {locale === 'tr' ? 'aktif gün' : 'active days'})
        </span>
        <div class="legend" aria-hidden="true">
          <span>{locale === 'tr' ? 'Az' : 'Less'}</span>
          <span class="cell cell--l0"></span>
          <span class="cell cell--l1"></span>
          <span class="cell cell--l2"></span>
          <span class="cell cell--l3"></span>
          <span class="cell cell--l4"></span>
          <span>{locale === 'tr' ? 'Çok' : 'More'}</span>
        </div>
      </div>

      <div
        class="heatmap-scroll"
        role="img"
        aria-label={`${resolvedHeading}: ${calendar.totalPublicEvents} records across ${activeDays} active days from ${calendar.startDate} to ${calendar.endDate}`}
      >
        <div class="heatmap-grid">
          {#each calendar.days as day (day.date)}
            <span class={['cell', `cell--l${day.level}`]} title={`${day.date}: ${day.count}`}
            ></span>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</section>

<style>
  .heatmap-section {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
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

  .heatmap-sub,
  .empty-note {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
    line-height: 1.5;
  }

  .heatmap-box {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .heatmap-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .legend {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    color: var(--text-muted);
  }

  .heatmap-scroll {
    overflow-x: auto;
    padding-bottom: 0.2rem;
  }

  .heatmap-grid {
    display: grid;
    grid-template-rows: repeat(7, 10px);
    grid-auto-flow: column;
    grid-auto-columns: 10px;
    gap: 3px;
    width: max-content;
  }

  .cell {
    width: 10px;
    height: 10px;
    display: inline-block;
    border: 1px solid var(--border-subtle);
  }

  .cell--l0 {
    background-color: var(--bg-panel);
  }

  .cell--l1 {
    background-color: color-mix(in srgb, var(--accent) 28%, var(--bg-panel));
    border-color: color-mix(in srgb, var(--accent) 40%, var(--border-subtle));
  }

  .cell--l2 {
    background-color: color-mix(in srgb, var(--accent) 52%, var(--bg-panel));
    border-color: color-mix(in srgb, var(--accent) 60%, var(--border-subtle));
  }

  .cell--l3 {
    background-color: color-mix(in srgb, var(--accent) 78%, var(--bg-panel));
    border-color: var(--accent);
  }

  .cell--l4 {
    background-color: var(--accent-strong);
    border-color: var(--accent-strong);
  }
</style>
