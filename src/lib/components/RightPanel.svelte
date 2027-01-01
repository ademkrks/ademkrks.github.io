<script lang="ts">
  import { page } from '$app/state';
  import {
    GITHUB_SNAPSHOT,
    formatIsoDateShort,
    getSnapshotFreshness
  } from '#lib/github/snapshot.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';
  import { preferences } from '#lib/stores/preferences.svelte.ts';

  interface Props {
    collapsible?: boolean;
  }

  let { collapsible = true }: Props = $props();
  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const githubHref = $derived(localizePath('/github/', locale));

  const snapshot = GITHUB_SNAPSHOT;
  const freshness = getSnapshotFreshness(snapshot);

  const recentPrs = snapshot.pullRequests.filter((p) => p.isOwnContribution).slice(0, 4);
  const recentCommits = snapshot.commits.filter((c) => c.isOwnContribution).slice(0, 3);
  const ownedRepos = snapshot.repositories.filter((r) => r.isOwned && !r.isFork).slice(0, 6);
  const privateActivity = snapshot.privateActivity;
</script>

<aside class="right-panel" aria-label={dict.rightPanel.activityHeading} data-testid="right-panel">
  <section class="panel-block">
    <div class="block-header">
      <h2 class="block-title">{dict.rightPanel.activityHeading}</h2>
      {#if collapsible}
        <button
          type="button"
          class="collapse-btn"
          aria-label={dict.rightPanel.collapseLabel}
          title={dict.rightPanel.collapseLabel}
          onclick={() => preferences.setRightPanelOpen(false)}
          data-testid="right-panel-collapse"
        >
          [×]
        </button>
      {/if}
    </div>

    <div class="block-body">
      <p class="sync-status">
        <span class="sync-label">{dict.rightPanel.syncStatusLabel}</span>
        <span class={['sync-value', `sync-value--${freshness}`]}>
          {dict.sections.github.freshnessLabels[freshness]}
        </span>
      </p>

      {#if snapshot.lastSuccessfulSyncAt}
        <p class="sync-time">
          {dict.sections.github.lastSyncLabel}: {formatIsoDateShort(snapshot.lastSuccessfulSyncAt)}
        </p>
      {/if}

      {#if recentPrs.length > 0}
        <ul class="mini-list" data-testid="right-panel-prs">
          {#each recentPrs as pr (pr.nodeId)}
            <li class="mini-item">
              <span class="chevron" aria-hidden="true">&gt;</span>
              <a href={pr.htmlUrl} target="_blank" rel="noopener noreferrer" class="mini-link">
                {pr.repoFullName.split('/')[1] ?? pr.repoFullName} #{pr.number} —
                {pr.state === 'merged' ? 'Merged' : pr.state === 'open' ? 'PR' : 'Closed'}
              </a>
            </li>
          {/each}
        </ul>
      {:else if recentCommits.length > 0}
        <ul class="mini-list">
          {#each recentCommits as c (`${c.repoFullName}:${c.sha}`)}
            <li class="mini-item">
              <span class="chevron" aria-hidden="true">&gt;</span>
              <a href={c.htmlUrl} target="_blank" rel="noopener noreferrer" class="mini-link">
                {c.shortSha} · {c.messageHeadline}
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted-note">{dict.rightPanel.activityEmpty}</p>
      {/if}
    </div>
  </section>

  <section class="panel-block">
    <div class="block-header">
      <h2 class="block-title">{dict.rightPanel.reposHeading}</h2>
    </div>

    <div class="block-body">
      {#if ownedRepos.length > 0}
        <ul class="mini-list" data-testid="right-panel-repos">
          {#each ownedRepos as repo (repo.fullName)}
            <li class="mini-item">
              <span class="chevron" aria-hidden="true">&gt;</span>
              <a href={repo.htmlUrl} target="_blank" rel="noopener noreferrer" class="mini-link">
                {repo.name}
                {#if repo.primaryLanguage}
                  <span class="mini-lang">({repo.primaryLanguage})</span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted-note">{dict.rightPanel.reposEmpty}</p>
      {/if}

      <p class="panel-link">
        <a href={githubHref}>-&gt; {dict.rightPanel.openGithubPage}</a>
      </p>
    </div>
  </section>

  <section class="panel-block" data-testid="right-panel-private">
    <div class="block-header">
      <h2 class="block-title">{dict.rightPanel.privateHeading}</h2>
    </div>

    <div class="block-body">
      {#if privateActivity.stats.totalCommits > 0}
        <ul class="mini-list">
          {#each privateActivity.projects as proj (proj.projectSlug)}
            <li class="mini-item">
              <span class="chevron" aria-hidden="true">&gt;</span>
              <a href={`${githubHref}#private`} class="mini-link">
                {proj.displayName}
                <span class="mini-lang">({proj.commitCount})</span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted-note">{dict.rightPanel.privateUnconfigured}</p>
        <p class="panel-link">
          <a href={`${githubHref}#private`}>-&gt; {dict.sections.github.modes.private}</a>
        </p>
      {/if}
    </div>
  </section>
</aside>

<style>
  .right-panel {
    display: flex;
    flex-direction: column;
    gap: var(--pane-gap);
    background-color: var(--bg-panel-surface);
    border: 1px solid var(--border-primary);
    padding: 0.75rem 0.85rem;
    min-height: 0;
    overflow-y: auto;
  }

  .panel-block {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .panel-block + .panel-block {
    padding-top: 0.75rem;
    border-top: 1px solid var(--border-subtle);
  }

  .block-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding-bottom: 0.45rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .block-title {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    color: var(--text-primary);
  }

  .collapse-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-muted);
    font-size: var(--text-xs);
    padding: 0.1rem 0.25rem;
    cursor: pointer;
  }

  .collapse-btn:hover {
    color: var(--text-primary);
    border-color: var(--border-subtle);
    background-color: var(--bg-hover);
  }

  .block-body {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .sync-status {
    margin: 0;
    font-size: var(--text-xs);
    line-height: 1.45;
  }

  .sync-label {
    color: var(--text-muted);
  }

  .sync-value--fresh {
    color: var(--status-ok);
  }

  .sync-value--partial,
  .sync-value--stale,
  .sync-value--awaiting_first_sync {
    color: var(--status-warn);
  }

  .sync-value--degraded {
    color: var(--status-err);
  }

  .sync-time {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .mini-list {
    list-style: none;
    margin: 0.15rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .mini-item {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: var(--text-xs);
    line-height: 1.4;
  }

  .chevron {
    color: var(--accent);
    flex-shrink: 0;
  }

  .mini-link {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.25rem;
    min-height: 24px;
    padding: 0.15rem 0;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .mini-lang {
    color: var(--text-muted);
  }

  .muted-note {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .panel-link {
    margin: 0.25rem 0 0;
    font-size: var(--text-xs);
  }

  .panel-link a {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
  }
</style>
