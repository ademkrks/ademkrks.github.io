<script lang="ts">
  import { page } from '$app/state';
  import ContributionHeatmap from '#lib/components/ContributionHeatmap.svelte';
  import { PORTFOLIO_SECTIONS } from '#lib/content/sections.ts';
  import {
    buildCombinedActivityFeed,
    buildCombinedCalendar,
    buildUnifiedCommits,
    getDeduplicatedPrivateCommits,
    isPrivateProjectSynced,
    isPrivateSyncAvailable,
    type ActivityViewMode
  } from '#lib/github/combined.ts';
  import {
    AUTHORIZED_PRIVATE_PROJECT_SLUGS,
    type AuthorizedPrivateProjectSlug
  } from '#lib/github/schema.ts';
  import {
    GITHUB_SNAPSHOT,
    formatIsoDateShort,
    formatIsoDateTimeUtc,
    getSnapshotFreshness
  } from '#lib/github/snapshot.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';

  type GitHubTab = 'activity' | 'repos' | 'prs' | 'commits' | 'issues' | 'releases';

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const snapshot = GITHUB_SNAPSHOT;
  const freshness = getSnapshotFreshness(snapshot);
  const privateActivity = snapshot.privateActivity;

  let activeMode = $state<ActivityViewMode>('public');
  let activeTab = $state<GitHubTab>('activity');
  let selectedPrivateProject = $state<AuthorizedPrivateProjectSlug | 'all'>('all');

  const TABS: GitHubTab[] = ['activity', 'repos', 'prs', 'commits', 'issues', 'releases'];
  const MODES: ActivityViewMode[] = ['public', 'private', 'combined'];

  // Sync mode/project filter from URL hash on client (static prerender safe; never reads url.searchParams)
  $effect(() => {
    if (typeof window === 'undefined') return;
    const rawHash = (page.url.hash || window.location.hash || '').replace(/^#/, '');
    if (!rawHash) return;
    if (rawHash === 'public' || rawHash === 'private' || rawHash === 'combined') {
      activeMode = rawHash;
      return;
    }
    const params = new URLSearchParams(rawHash);
    const modeParam = params.get('mode');
    if (modeParam === 'public' || modeParam === 'private' || modeParam === 'combined') {
      activeMode = modeParam;
    }
    const projectParam = params.get('project');
    if (
      projectParam &&
      (AUTHORIZED_PRIVATE_PROJECT_SLUGS as readonly string[]).includes(projectParam)
    ) {
      selectedPrivateProject = projectParam as AuthorizedPrivateProjectSlug;
      activeMode = 'private';
    }
  });

  const filteredPrivateCommits = $derived(
    selectedPrivateProject === 'all'
      ? privateActivity.commits
      : privateActivity.commits.filter((c) => c.projectSlug === selectedPrivateProject)
  );

  const combinedCalendar = $derived(buildCombinedCalendar(snapshot));
  const combinedActivity = $derived(buildCombinedActivityFeed(snapshot));
  const combinedCommits = $derived(buildUnifiedCommits(snapshot, { mode: 'combined' }));
  const deduplicatedPrivateCount = $derived(getDeduplicatedPrivateCommits(snapshot).length);
  const privateSynced = $derived(isPrivateSyncAvailable(snapshot));
  const privateProjectsView = $derived(
    privateActivity.projects.map((proj) => ({
      proj,
      synced: isPrivateProjectSynced(proj, snapshot)
    }))
  );
</script>

<article class="view-pane" aria-labelledby="github-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.sections.github.paneTitle}</span>
    <a
      href={PORTFOLIO_SECTIONS.contact.githubUrl}
      target="_blank"
      rel="noopener noreferrer"
      class="header-link"
    >
      @ademkrks -&gt;
    </a>
  </header>

  <div class="pane-body">
    <h1 id="github-heading" class="page-heading">
      {dict.sections.github.modeHeadings[activeMode]}
    </h1>

    <div
      class="mode-bar"
      role="tablist"
      aria-label={locale === 'tr' ? 'GitHub görünüm modu' : 'GitHub activity mode'}
      data-testid="github-mode-bar"
    >
      {#each MODES as mode (mode)}
        <button
          type="button"
          id={mode}
          role="tab"
          class={['mode-btn', activeMode === mode && 'mode-btn--active']}
          aria-selected={activeMode === mode}
          onclick={() => (activeMode = mode)}
          data-testid={`github-mode-${mode}`}
        >
          {dict.sections.github.modes[mode]}
        </button>
      {/each}
    </div>

    <section
      class="status-box"
      aria-label="Synchronization metadata"
      data-testid="github-sync-meta"
    >
      <div class="status-top">
        <span class="label">{dict.sections.github.syncStatusLabel}</span>
        <span class={['freshness-badge', `freshness-badge--${freshness}`]}>
          [{dict.sections.github.freshnessLabels[freshness]}]
        </span>
      </div>

      <div class="status-top" data-testid="private-sync-status-line">
        <span class="label">{dict.sections.github.privateStatusLabel}</span>
        <span class={['private-badge-status', `private-badge-status--${privateActivity.status}`]}>
          [{dict.sections.github.privateStatusLabels[privateActivity.status]}]
        </span>
      </div>

      <dl class="timestamps">
        <div class="ts-item">
          <dt>{dict.sections.github.lastSyncLabel}</dt>
          <dd>{formatIsoDateTimeUtc(snapshot.lastSuccessfulSyncAt)}</dd>
        </div>
        <div class="ts-item">
          <dt>{dict.sections.github.lastChangeLabel}</dt>
          <dd>{formatIsoDateTimeUtc(snapshot.lastContentChangeAt)}</dd>
        </div>
        <div class="ts-item">
          <dt>{dict.sections.github.lastPublishedLabel}</dt>
          <dd>{formatIsoDateTimeUtc(snapshot.lastPublishedAt)}</dd>
        </div>
      </dl>

      <p class="muted-text">{dict.sections.github.scheduleNote}</p>
    </section>

    {#if activeMode === 'public'}
      <section class="stats-section" aria-labelledby="stats-heading">
        <div class="section-header">
          <h2 id="stats-heading" class="section-title">{dict.sections.github.statsHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>

        <div class="stats-grid">
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.ownedPublicRepos}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Public Repo' : 'Owned Repos'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.externalPublicRepos}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Dış Repo' : 'External Repos'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.trackedCommits}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Commit' : 'Commits'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.mergedPullRequests}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Merged PR' : 'Merged PRs'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.openPullRequests}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Açık PR' : 'Open PRs'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.totalReleases}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Release' : 'Releases'}</span>
          </div>
        </div>

        {#if snapshot.stats.topLanguages.length > 0}
          <p class="lang-line">
            {snapshot.stats.topLanguages.map((l) => `${l.name} ${l.percentage}%`).join(' · ')}
          </p>
        {/if}
      </section>

      <ContributionHeatmap calendar={snapshot.calendar} />

      <section class="records-section" aria-label="Public GitHub records">
        <div class="tab-bar" role="tablist" aria-label="GitHub categories">
          {#each TABS as tab (tab)}
            <button
              type="button"
              role="tab"
              class={['tab-btn', activeTab === tab && 'tab-btn--active']}
              aria-selected={activeTab === tab}
              onclick={() => (activeTab = tab)}
              data-testid={`github-tab-${tab}`}
            >
              {dict.sections.github.tabs[tab]}
            </button>
          {/each}
        </div>

        <div class="tab-panel" role="tabpanel" data-testid="github-tab-panel">
          {#if activeTab === 'activity'}
            {#if snapshot.activity.length === 0}
              <p class="muted-text">{dict.sections.github.emptyTab}</p>
            {:else}
              <ul class="record-list">
                {#each snapshot.activity.slice(0, 20) as item (item.id)}
                  <li class="record-row">
                    <span class="record-tag">[{item.type}]</span>
                    <a
                      href={item.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="record-link"
                    >
                      {item.repoFullName}
                      {item.ref} — {item.title}
                    </a>
                    <span class="record-date">{formatIsoDateShort(item.occurredAt)}</span>
                  </li>
                {/each}
              </ul>
            {/if}
          {:else if activeTab === 'repos'}
            {#if snapshot.repositories.length === 0}
              <p class="muted-text">{dict.sections.github.emptyTab}</p>
            {:else}
              <ul class="record-list">
                {#each snapshot.repositories as repo (repo.fullName)}
                  <li class="repo-card">
                    <div class="repo-top">
                      <a
                        href={repo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="repo-name"
                      >
                        {repo.fullName}
                      </a>
                      <span class="repo-badges">
                        [{repo.isOwned
                          ? dict.sections.github.ownedTag
                          : dict.sections.github.externalTag}]
                        {#if repo.primaryLanguage}
                          · {repo.primaryLanguage}{/if}
                        · ★{repo.stargazersCount} ⑂{repo.forksCount}
                      </span>
                    </div>
                    {#if repo.description}
                      <p class="repo-desc">{repo.description}</p>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          {:else if activeTab === 'prs'}
            {#if snapshot.pullRequests.length === 0}
              <p class="muted-text">{dict.sections.github.emptyTab}</p>
            {:else}
              <ul class="record-list">
                {#each snapshot.pullRequests as pr (pr.nodeId)}
                  <li class="record-row">
                    <span class={['pr-badge', `pr-badge--${pr.state}`]}>
                      [{pr.state.toUpperCase()}]
                    </span>
                    <a
                      href={pr.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="record-link"
                    >
                      {pr.repoFullName}#{pr.number} — {pr.title}
                    </a>
                    <span class="record-date">
                      {formatIsoDateShort(pr.mergedAt ?? pr.updatedAt)}
                    </span>
                  </li>
                {/each}
              </ul>
            {/if}
          {:else if activeTab === 'commits'}
            {#if snapshot.commits.length === 0}
              <p class="muted-text">{dict.sections.github.emptyTab}</p>
            {:else}
              <ul class="record-list">
                {#each snapshot.commits.slice(0, 30) as c (`${c.repoFullName}:${c.sha}`)}
                  <li class="record-row">
                    <code class="sha">{c.shortSha}</code>
                    <a
                      href={c.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="record-link"
                    >
                      {c.repoFullName} ({c.branch}) — {c.messageHeadline}
                    </a>
                    <span class="record-date">{formatIsoDateShort(c.authoredAt)}</span>
                  </li>
                {/each}
              </ul>
            {/if}
          {:else if activeTab === 'issues'}
            {#if snapshot.issues.length === 0}
              <p class="muted-text">{dict.sections.github.emptyTab}</p>
            {:else}
              <ul class="record-list">
                {#each snapshot.issues as issue (issue.nodeId)}
                  <li class="record-row">
                    <span class="record-tag">[{issue.state.toUpperCase()}]</span>
                    <a
                      href={issue.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="record-link"
                    >
                      {issue.repoFullName}#{issue.number} — {issue.title}
                    </a>
                    <span class="record-date">{formatIsoDateShort(issue.updatedAt)}</span>
                  </li>
                {/each}
              </ul>
            {/if}
          {:else if snapshot.releases.length === 0}
            <p class="muted-text">{dict.sections.github.emptyTab}</p>
          {:else}
            <ul class="record-list">
              {#each snapshot.releases as rel (rel.id)}
                <li class="record-row">
                  <span class="record-tag">[{rel.tagName}]</span>
                  <a
                    href={rel.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="record-link"
                  >
                    {rel.repoFullName} — {rel.name}
                  </a>
                  <span class="record-date">{formatIsoDateShort(rel.publishedAt)}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </section>

      <section class="coverage-section" aria-labelledby="coverage-heading">
        <div class="section-header">
          <h2 id="coverage-heading" class="section-title">
            {dict.sections.github.coverageHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ul class="limitations-list">
          {#each snapshot.coverage.limitations as note (note)}
            <li>{note}</li>
          {/each}
        </ul>
      </section>
    {:else if activeMode === 'private'}
      <section
        class="private-section"
        aria-labelledby="private-projects-heading"
        data-testid="github-private-panel"
      >
        <p class="scope-notice">{dict.sections.github.privateScopeBanner}</p>

        <div class="section-header">
          <h2 id="private-projects-heading" class="section-title">
            {dict.sections.github.privateProjectsHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>

        <div class="project-filter-bar" role="group" aria-label="Filter private project">
          <button
            type="button"
            class={['tab-btn', selectedPrivateProject === 'all' && 'tab-btn--active']}
            aria-pressed={selectedPrivateProject === 'all'}
            onclick={() => (selectedPrivateProject = 'all')}
            data-testid="private-filter-all"
          >
            {dict.sections.github.allPrivateProjects}
          </button>
          {#each privateActivity.projects as proj (proj.projectSlug)}
            <button
              type="button"
              class={['tab-btn', selectedPrivateProject === proj.projectSlug && 'tab-btn--active']}
              aria-pressed={selectedPrivateProject === proj.projectSlug}
              onclick={() => (selectedPrivateProject = proj.projectSlug)}
              data-testid={`private-filter-${proj.projectSlug}`}
            >
              {proj.displayName} ({isPrivateProjectSynced(proj, snapshot) ? proj.commitCount : '—'})
            </button>
          {/each}
        </div>

        <div class="private-projects-grid">
          {#each privateProjectsView as item (item.proj.projectSlug)}
            <div class="repo-card">
              <div class="repo-top">
                <span class="private-proj-title">{item.proj.displayName}</span>
                <span class="repo-badges">
                  [{dict.sections.github.privateBadge}] ·
                  {#if item.synced}
                    {item.proj.commitCount} {dict.sections.github.privateCommitsLabel}
                  {:else}
                    — ({dict.sections.github.privateNotSyncedLabel})
                  {/if}
                </span>
              </div>
              <p class="repo-desc">
                {#if item.synced}
                  {locale === 'tr' ? 'Son commit:' : 'Latest commit:'}
                  {formatIsoDateShort(item.proj.latestCommitAt)} ·
                  {locale === 'tr' ? 'Onaylı başlık:' : 'Approved headlines:'}
                  {item.proj.approvedHeadlinesCount} ·
                  {locale === 'tr' ? 'Gizlenen:' : 'Withheld:'}
                  {item.proj.withheldHeadlinesCount}
                {:else}
                  {dict.sections.github.privateNotSyncedLabel} ·
                  {locale === 'tr' ? 'Commit sayısı:' : 'Commit count:'} —
                {/if}
              </p>
            </div>
          {/each}
        </div>

        <ContributionHeatmap
          calendar={privateActivity.calendar}
          heading={dict.sections.github.privateCalendarHeading}
          subtext={dict.sections.github.privateCalendarSubtext}
        />

        {#if filteredPrivateCommits.length === 0}
          <p class="muted-text" data-testid="private-empty-state">
            {!privateSynced
              ? dict.sections.github.privateUnconfiguredEmpty
              : dict.sections.github.privateEmptyAfterSync}
          </p>
        {:else}
          <ul class="record-list" data-testid="private-commits-list">
            {#each filteredPrivateCommits.slice(0, 30) as c (c.id)}
              <li class="record-row">
                <code class="sha">{c.shortSha}</code>
                <span class="private-record-text">
                  <span class="scope-pill scope-pill--private">
                    [{dict.sections.github.privateBadge} · {c.projectDisplayName}]
                  </span>
                  {#if c.headlineStatus === 'approved' && c.headline}
                    {c.headline}
                  {:else}
                    <span class="withheld-tag">{dict.sections.github.privateWithheldBadge}</span>
                    {dict.sections.github.privateWithheldFallback}
                  {/if}
                </span>
                <span class="record-date">{formatIsoDateShort(c.authoredAt)}</span>
              </li>
            {/each}
          </ul>
        {/if}

        <section class="coverage-section" aria-labelledby="private-coverage-heading">
          <div class="section-header">
            <h2 id="private-coverage-heading" class="section-title">
              {dict.sections.github.coverageHeading}
            </h2>
            <span class="section-rule" aria-hidden="true"></span>
          </div>
          <ul class="limitations-list">
            {#each privateActivity.coverage.limitations as note (note)}
              <li>{note}</li>
            {/each}
          </ul>
        </section>
      </section>
    {:else}
      <section
        class="combined-section"
        aria-labelledby="combined-heading"
        data-testid="github-combined-panel"
      >
        <p class="scope-notice">{dict.sections.github.combinedNotice}</p>

        <div class="section-header">
          <h2 id="combined-heading" class="section-title">
            {dict.sections.github.combinedSummaryHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>

        <div class="stats-grid">
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.trackedCommits}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Public Commit' : 'Public Commits'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val" data-testid="combined-private-count">
              {privateSynced ? deduplicatedPrivateCount : '—'}
            </span>
            <span class="stat-lbl">
              {locale === 'tr' ? 'Özel Proje Commit' : 'Private Project Commits'}
            </span>
          </div>
          <div class="stat-cell">
            <span class="stat-val" data-testid="combined-unique-count">
              {privateSynced ? combinedCommits.length : `${snapshot.stats.trackedCommits}*`}
            </span>
            <span class="stat-lbl">
              {privateSynced
                ? locale === 'tr'
                  ? 'Birleşik Tekil Commit'
                  : 'Combined Unique'
                : locale === 'tr'
                  ? 'Public (Özel bekliyor)'
                  : 'Public (Private pending)'}
            </span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.mergedPullRequests}</span>
            <span class="stat-lbl">
              {locale === 'tr' ? 'Public Merged PR' : 'Public Merged PRs'}
            </span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{snapshot.stats.ownedPublicRepos}</span>
            <span class="stat-lbl">{locale === 'tr' ? 'Public Repo' : 'Public Repos'}</span>
          </div>
          <div class="stat-cell">
            <span class="stat-val">{privateActivity.stats.authorizedProjects}</span>
            <span class="stat-lbl">
              {locale === 'tr' ? 'İzinli Özel Proje' : 'Authorized Private'}
            </span>
          </div>
        </div>

        <ContributionHeatmap
          calendar={combinedCalendar}
          heading={dict.sections.github.combinedCalendarHeading}
          subtext={dict.sections.github.combinedCalendarSubtext}
        />

        {#if combinedActivity.length === 0}
          <p class="muted-text">{dict.sections.github.emptyTab}</p>
        {:else}
          <ul class="record-list" data-testid="combined-activity-list">
            {#each combinedActivity.slice(0, 25) as item (item.id)}
              <li class="record-row">
                <span
                  class={[
                    'scope-pill',
                    item.scope === 'private' ? 'scope-pill--private' : 'scope-pill--public'
                  ]}
                >
                  [{item.scope === 'private'
                    ? dict.sections.github.privateBadge
                    : dict.sections.github.publicBadge}]
                </span>
                {#if item.htmlUrl}
                  <a
                    href={item.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="record-link"
                  >
                    {item.sourceLabel}
                    {item.ref} — {item.title}
                  </a>
                {:else}
                  <span class="private-record-text">
                    {item.sourceLabel} ({item.ref}) —
                    {#if item.headlineStatus === 'approved' && item.title}
                      {item.title}
                    {:else}
                      <span class="withheld-tag">{dict.sections.github.privateWithheldBadge}</span>
                      {dict.sections.github.privateWithheldFallback}
                    {/if}
                  </span>
                {/if}
                <span class="record-date">{formatIsoDateShort(item.occurredAt)}</span>
              </li>
            {/each}
          </ul>
        {/if}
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
    gap: 1.15rem;
  }

  .page-heading {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .mode-bar,
  .project-filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .mode-btn {
    background: var(--bg-panel-elevated);
    border: 1px solid var(--border-primary);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 600;
    padding: 0.38rem 0.7rem;
    min-height: 32px;
    cursor: pointer;
  }

  .mode-btn:hover {
    color: var(--text-primary);
    background-color: var(--bg-hover);
  }

  .mode-btn--active {
    background-color: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
  }

  .status-box {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.85rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .status-top {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.45rem;
    font-size: var(--text-xs);
  }

  .label {
    color: var(--text-muted);
  }

  .freshness-badge,
  .private-badge-status {
    font-weight: 600;
  }

  .freshness-badge--fresh,
  .private-badge-status--ok {
    color: var(--status-ok);
  }

  .freshness-badge--partial,
  .freshness-badge--stale,
  .freshness-badge--awaiting_first_sync,
  .private-badge-status--partial,
  .private-badge-status--unconfigured,
  .private-badge-status--unavailable {
    color: var(--status-warn);
  }

  .freshness-badge--degraded,
  .private-badge-status--failed {
    color: var(--status-err);
  }

  .timestamps {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.65rem;
    font-size: var(--text-xs);
  }

  .ts-item {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  dt {
    color: var(--text-muted);
  }

  dd {
    margin: 0;
    color: var(--text-primary);
  }

  .scope-notice {
    margin: 0;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    font-size: var(--text-xs);
    color: var(--text-secondary);
    line-height: 1.5;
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

  .stats-section,
  .records-section,
  .coverage-section,
  .private-section,
  .combined-section {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .private-projects-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .private-proj-title {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 0.45rem;
  }

  .stat-cell {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.5rem 0.6rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .stat-val {
    font-size: var(--text-lg);
    font-weight: 700;
    color: var(--text-primary);
  }

  .stat-lbl {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .lang-line {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .tab-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    border-bottom: 1px solid var(--border-subtle);
    padding-bottom: 0.45rem;
  }

  .tab-btn {
    background: transparent;
    border: 1px solid var(--border-subtle);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    padding: 0.3rem 0.55rem;
    min-height: 30px;
    cursor: pointer;
  }

  .tab-btn:hover {
    color: var(--text-primary);
    background-color: var(--bg-hover);
  }

  .tab-btn--active {
    background-color: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
    font-weight: 600;
  }

  .record-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .record-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 0.55rem;
    font-size: var(--text-xs);
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
  }

  .record-tag,
  .sha {
    color: var(--accent);
    white-space: nowrap;
  }

  .scope-pill {
    font-weight: 600;
    white-space: nowrap;
    margin-right: 0.35rem;
  }

  .scope-pill--public {
    color: var(--status-ok);
  }

  .scope-pill--private {
    color: var(--status-warn);
  }

  .private-record-text {
    color: var(--text-primary);
    overflow-wrap: anywhere;
    line-height: 1.45;
  }

  .withheld-tag {
    color: var(--text-muted);
    font-weight: 600;
    margin-right: 0.3rem;
  }

  .pr-badge {
    font-weight: 600;
    white-space: nowrap;
  }

  .pr-badge--merged {
    color: var(--status-ok);
  }

  .pr-badge--open {
    color: var(--accent-strong);
  }

  .pr-badge--closed {
    color: var(--text-muted);
  }

  .record-link {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }

  .record-date {
    color: var(--text-muted);
    white-space: nowrap;
  }

  .repo-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.65rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .repo-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .repo-name {
    display: inline-flex;
    align-items: center;
    min-height: 24px;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--accent-strong);
  }

  .repo-badges {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .repo-desc {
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

  .limitations-list {
    margin: 0;
    padding-left: 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: var(--text-xs);
    color: var(--text-muted);
    line-height: 1.5;
  }

  @media (max-width: 900px) {
    .stats-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .private-projects-grid {
      grid-template-columns: 1fr;
    }

    .timestamps {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .record-row {
      grid-template-columns: 1fr;
      gap: 0.2rem;
    }
  }
</style>
