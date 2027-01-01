<script lang="ts">
  import { page } from '$app/state';
  import { PORTFOLIO_SECTIONS, resolveContributionStatus } from '#lib/content/sections.ts';
  import { GITHUB_SNAPSHOT, formatIsoDateShort } from '#lib/github/snapshot.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const githubHref = $derived(localizePath('/github/', locale));

  const contributionsWithStatus = $derived(
    PORTFOLIO_SECTIONS.openSourceContributions.map((contrib) => ({
      contrib,
      status: resolveContributionStatus(contrib, GITHUB_SNAPSHOT)
    }))
  );
</script>

<article class="view-pane" aria-labelledby="oss-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.openSource.paneTitle}</span>
    <a href={githubHref} class="header-link">{dict.nav.github} -&gt;</a>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <h1 id="oss-heading" class="page-heading">{dict.sections.openSource.heading}</h1>
    <p class="intro">{dict.sections.openSource.intro}</p>

    <div class="notice-box" data-testid="oss-status-notice">
      <p class="notice-text">{dict.sections.openSource.separateNote}</p>
      <p class="muted-text">
        {dict.sections.openSource.snapshotNote}
        ({dict.sections.github.lastSyncLabel}: {formatIsoDateShort(
          GITHUB_SNAPSHOT.lastSuccessfulSyncAt
        )})
      </p>
    </div>

    <section class="section" aria-labelledby="dreamshift-heading">
      <div class="section-header">
        <h2 id="dreamshift-heading" class="section-title">Dreamshift (dreamshiftdev/dreamshift)</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>

      <ul class="contrib-list" data-testid="oss-contrib-list">
        {#each contributionsWithStatus as { contrib, status } (contrib.id)}
          <li class="contrib-card" data-testid={`oss-pr-${contrib.prNumber}`}>
            <div class="card-top">
              <h3 class="card-title">{contrib.title[locale]}</h3>
              <div class="badges">
                <span class={['status-badge', `status-badge--${status.state}`]}>
                  [{dict.sections.openSource.statusLabels[status.state]}]
                </span>
                {#if status.isStale && status.state !== 'unknown'}
                  <span class="status-badge status-badge--stale">
                    [{dict.sections.openSource.staleBadge}]
                  </span>
                {/if}
              </div>
            </div>

            <p class="card-desc">{contrib.summary[locale]}</p>

            <div class="card-footer">
              <a
                href={contrib.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="pr-link"
                aria-label={`${dict.sections.openSource.viewPrLabel} #${contrib.prNumber}`}
              >
                {contrib.repoFullName}#{contrib.prNumber} -&gt;
              </a>
              {#if status.prUpdatedAt}
                <span class="muted-text">{formatIsoDateShort(status.prUpdatedAt)}</span>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>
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
    gap: 0.5rem;
  }

  .pane-title {
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-secondary);
  }

  .header-link {
    font-size: var(--text-xs);
    color: var(--accent-strong);
  }

  .pane-body {
    flex: 1;
    overflow-y: auto;
    padding: 1.15rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 1.05rem;
  }

  .page-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .intro {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    max-width: 68ch;
    line-height: 1.6;
  }

  .notice-box {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.7rem 0.9rem;
    max-width: 68ch;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .notice-text {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .muted-text {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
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

  .contrib-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .contrib-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .card-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .card-title {
    margin: 0;
    font-size: var(--text-base);
    font-weight: 600;
    color: var(--text-primary);
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .status-badge {
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .status-badge--merged {
    color: var(--status-ok);
  }

  .status-badge--open,
  .status-badge--stale,
  .status-badge--unknown {
    color: var(--status-warn);
  }

  .status-badge--closed {
    color: var(--text-muted);
  }

  .card-desc {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.58;
  }

  .card-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding-top: 0.15rem;
  }

  .pr-link {
    font-size: var(--text-xs);
    color: var(--accent-strong);
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }
  }
</style>
