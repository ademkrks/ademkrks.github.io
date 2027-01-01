<script lang="ts">
  import { page } from '$app/state';
  import SafeMarkdown from '#lib/components/SafeMarkdown.svelte';
  import type { Project } from '#lib/content/projects.ts';
  import ArchitectureDiagram from '#lib/diagrams/ArchitectureDiagram.svelte';
  import { isPrivateProjectSynced } from '#lib/github/combined.ts';
  import { AUTHORIZED_PRIVATE_PROJECT_SLUGS } from '#lib/github/schema.ts';
  import { GITHUB_SNAPSHOT, formatIsoDateShort } from '#lib/github/snapshot.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale, localizePath } from '#lib/i18n/locale.ts';

  interface Props {
    project: Project;
    overviewHtml: string;
  }

  let { project, overviewHtml }: Props = $props();

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));
  const projectsHref = $derived(localizePath('/projects/', locale));
  const githubHref = $derived(localizePath('/github/', locale));

  const publicRepoFullName = $derived.by(() => {
    if (!project.publicRepoUrl) return null;
    const match = project.publicRepoUrl.match(/^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\/|$)/i);
    return match?.[1]?.toLowerCase() ?? null;
  });

  const matchingPublicCommits = $derived.by(() => {
    if (!publicRepoFullName) return [];
    return GITHUB_SNAPSHOT.commits
      .filter((c) => c.repoFullName.toLowerCase() === publicRepoFullName && c.isOwnContribution)
      .slice(0, 6);
  });

  const matchingPrivateSummary = $derived.by(() => {
    if (!(AUTHORIZED_PRIVATE_PROJECT_SLUGS as readonly string[]).includes(project.slug)) {
      return null;
    }
    return (
      GITHUB_SNAPSHOT.privateActivity.projects.find((p) => p.projectSlug === project.slug) ?? null
    );
  });

  const privateProjectSynced = $derived(
    matchingPrivateSummary ? isPrivateProjectSynced(matchingPrivateSummary, GITHUB_SNAPSHOT) : false
  );
</script>

<article class="view-pane" aria-labelledby="project-detail-heading">
  <header class="pane-header">
    <span class="pane-title">{dict.projects.inspectorPrefix} {project.slug}</span>
    <a href={projectsHref} class="back-link">&lt;- {dict.projects.backToProjects}</a>
  </header>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="pane-body" tabindex="0">
    <div class="hero">
      <div class="hero-top">
        <h1 id="project-detail-heading" class="project-title">{project.name}</h1>
        {#if project.featured}
          <span class="featured-tag">[{dict.projects.featuredBadge}]</span>
        {/if}
      </div>

      <p class="project-meta">{project.classification[locale]}</p>

      <p class="project-short">{project.shortDescription[locale]}</p>
    </div>

    {#if project.problemStatement}
      <section class="section" aria-labelledby="problem-heading">
        <div class="section-header">
          <h2 id="problem-heading" class="section-title">
            {dict.projects.problemStatementHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <p class="body-text">{project.problemStatement[locale]}</p>
      </section>
    {/if}

    <section class="section" aria-labelledby="overview-heading">
      <div class="section-header">
        <h2 id="overview-heading" class="section-title">{dict.projects.overviewHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>
      <SafeMarkdown sanitizedHtml={overviewHtml} />
    </section>

    <section class="section" aria-labelledby="purpose-heading">
      <div class="section-header">
        <h2 id="purpose-heading" class="section-title">{dict.projects.purposeHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>
      <p class="body-text">{project.purpose[locale]}</p>
    </section>

    <section class="section" aria-labelledby="stack-heading">
      <div class="section-header">
        <h2 id="stack-heading" class="section-title">{dict.projects.stackHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>
      {#if project.techStack.length > 0}
        <p class="stack-line">{project.techStack.join(' · ')}</p>
      {:else}
        <p class="muted-text">{dict.projects.pendingEmptyState}</p>
      {/if}
    </section>

    {#if project.architecture}
      <section id="architecture" class="section" aria-labelledby="architecture-heading">
        <div class="section-header">
          <h2 id="architecture-heading" class="section-title">
            {dict.projects.architectureHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ArchitectureDiagram diagram={project.architecture} />
      </section>
    {/if}

    {#if project.roadmapPhases.length > 0}
      <section class="section" aria-labelledby="roadmap-heading" data-testid="project-roadmap">
        <div class="section-header">
          <h2 id="roadmap-heading" class="section-title">{dict.projects.roadmapHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <div class="roadmap-grid">
          {#each project.roadmapPhases as phase (phase.phase)}
            <div class={['roadmap-card', `roadmap-card--${phase.status}`]}>
              <div class="roadmap-top">
                <strong class="item-title">{phase.phase} — {phase.title[locale]}</strong>
                <span class={['phase-badge', `phase-badge--${phase.status}`]}>
                  [{dict.projects.roadmapStatus[phase.status]}]
                </span>
              </div>
              <ul class="plain-list">
                {#each phase.items as item (item.en)}
                  <li>{item[locale]}</li>
                {/each}
              </ul>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if project.technicalDecisions.length > 0}
      <section class="section" aria-labelledby="decisions-heading">
        <div class="section-header">
          <h2 id="decisions-heading" class="section-title">{dict.projects.decisionsHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ul class="detail-list">
          {#each project.technicalDecisions as dec (dec.title.en)}
            <li>
              <strong class="item-title">{dec.title[locale]}</strong>
              <p class="item-desc">{dec.rationale[locale]}</p>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <div class="features-grid">
      <section class="section" aria-labelledby="implemented-heading">
        <div class="section-header">
          <h2 id="implemented-heading" class="section-title">{dict.projects.implementedHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        {#if project.implementedFeatures.length > 0}
          <ul class="plain-list">
            {#each project.implementedFeatures as feat (feat.en)}
              <li>{feat[locale]}</li>
            {/each}
          </ul>
        {:else}
          <p class="muted-text">{dict.projects.noImplementedYet}</p>
        {/if}
      </section>

      <section class="section" aria-labelledby="planned-heading">
        <div class="section-header">
          <h2 id="planned-heading" class="section-title">{dict.projects.plannedHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        {#if project.plannedFeatures.length > 0}
          <ul class="plain-list">
            {#each project.plannedFeatures as feat (feat.en)}
              <li>{feat[locale]}</li>
            {/each}
          </ul>
        {:else}
          <p class="muted-text">{dict.projects.noPlannedYet}</p>
        {/if}
      </section>
    </div>

    {#if project.challengesAndLimitations.length > 0}
      <section class="section" aria-labelledby="challenges-heading">
        <div class="section-header">
          <h2 id="challenges-heading" class="section-title">{dict.projects.challengesHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ul class="plain-list">
          {#each project.challengesAndLimitations as item (item.en)}
            <li>{item[locale]}</li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if matchingPublicCommits.length > 0 || matchingPrivateSummary}
      <section class="section" aria-labelledby="activity-heading" data-testid="project-activity">
        <div class="section-header">
          <h2 id="activity-heading" class="section-title">{dict.projects.activityHeading}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        {#if matchingPublicCommits.length > 0}
          <ul class="activity-list">
            {#each matchingPublicCommits as c (`${c.repoFullName}:${c.sha}`)}
              <li class="activity-row">
                <code class="sha">{c.shortSha}</code>
                <a href={c.htmlUrl} target="_blank" rel="noopener noreferrer" class="activity-link">
                  {c.messageHeadline}
                </a>
                <span class="muted-text">{formatIsoDateShort(c.authoredAt)}</span>
              </li>
            {/each}
          </ul>
        {:else if matchingPrivateSummary}
          <p class="body-text">
            {#if privateProjectSynced}
              {matchingPrivateSummary.commitCount}
              {dict.sections.github.privateCommitsLabel}
              ({locale === 'tr' ? 'son commit' : 'latest'}: {formatIsoDateShort(
                matchingPrivateSummary.latestCommitAt
              )}) —
              <a href={`${githubHref}#private`}>
                {dict.sections.github.modes.private} -&gt;
              </a>
            {:else}
              {dict.sections.github.privateNotSyncedLabel} —
              <a href={`${githubHref}#private`}>
                {dict.sections.github.modes.private} -&gt;
              </a>
            {/if}
          </p>
        {/if}
      </section>
    {/if}

    {#if project.verifiedResults.length > 0}
      <section class="section" aria-labelledby="results-heading">
        <div class="section-header">
          <h2 id="results-heading" class="section-title">
            {dict.projects.verifiedResultsHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <ul class="plain-list">
          {#each project.verifiedResults as res (res.en)}
            <li>{res[locale]}</li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if project.images.length > 0}
      <section class="section" aria-labelledby="screenshots-heading">
        <div class="section-header">
          <h2 id="screenshots-heading" class="section-title">
            {dict.projects.screenshotsHeading}
          </h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <div class="screenshots-grid">
          {#each project.images as img (img.src)}
            <figure class="screenshot-card">
              <img src={img.src} alt={img.alt[locale]} loading="lazy" class="screenshot-img" />
              {#if img.caption}
                <figcaption class="screenshot-caption">{img.caption[locale]}</figcaption>
              {/if}
            </figure>
          {/each}
        </div>
      </section>
    {/if}

    <section class="section" aria-labelledby="links-heading">
      <div class="section-header">
        <h2 id="links-heading" class="section-title">{dict.projects.linksHeading}</h2>
        <span class="section-rule" aria-hidden="true"></span>
      </div>
      <dl class="links-dl">
        <div class="links-row">
          <dt>{dict.projects.publicRepoLabel}</dt>
          <dd>
            {#if project.publicRepoUrl}
              <a href={project.publicRepoUrl} target="_blank" rel="noopener noreferrer">
                {project.name} ({project.publicRepoUrl})
              </a>
            {:else if project.visibility === 'private'}
              <span class="muted-text">{dict.projects.privateRepoNotice}</span>
            {:else}
              <span class="muted-text">{dict.projects.notLinkedYet}</span>
            {/if}
          </dd>
        </div>
        <div class="links-row">
          <dt>{dict.projects.demoLabel}</dt>
          <dd>
            {#if project.demoUrl}
              <a href={project.demoUrl} target="_blank" rel="noopener noreferrer">
                {project.name} Demo ({project.demoUrl})
              </a>
            {:else}
              <span class="muted-text">{dict.projects.notLinkedYet}</span>
            {/if}
          </dd>
        </div>
      </dl>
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

  .hero {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .hero-top {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .project-title {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--text-primary);
  }

  .featured-tag {
    font-size: var(--text-xs);
    color: var(--accent-strong);
    font-weight: 600;
  }

  .project-meta {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .project-short,
  .body-text {
    margin: 0.3rem 0 0;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.65;
    max-width: 68ch;
  }

  .section {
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

  .stack-line {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--text-primary);
  }

  .muted-text {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .detail-list,
  .plain-list {
    margin: 0;
    padding-left: 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    font-size: var(--text-sm);
    color: var(--text-secondary);
    line-height: 1.55;
  }

  .item-title {
    color: var(--text-primary);
    font-size: var(--text-sm);
  }

  .item-desc {
    margin: 0.2rem 0 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .roadmap-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .roadmap-card {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.75rem 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .roadmap-card--completed {
    border-color: var(--status-ok);
  }

  .roadmap-card--next {
    border-color: var(--accent);
  }

  .roadmap-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .phase-badge {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-muted);
  }

  .phase-badge--completed {
    color: var(--status-ok);
  }

  .phase-badge--next,
  .phase-badge--in_progress {
    color: var(--accent-strong);
  }

  .activity-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .activity-row {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.5rem;
    font-size: var(--text-xs);
  }

  .sha {
    color: var(--accent-strong);
    font-family: inherit;
  }

  .activity-link {
    color: var(--text-primary);
    flex: 1;
    min-width: 180px;
  }

  .features-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .screenshots-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 0.75rem;
  }

  .screenshot-card {
    margin: 0;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.45rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .screenshot-img {
    width: 100%;
    height: auto;
    display: block;
  }

  .screenshot-caption {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .links-dl {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .links-row {
    display: grid;
    grid-template-columns: 165px 1fr;
    gap: 0.5rem;
    font-size: var(--text-sm);
  }

  dt {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  @media (max-width: 720px) {
    .pane-body {
      padding: 0.9rem 0.85rem;
    }

    .features-grid,
    .roadmap-grid,
    .links-row {
      grid-template-columns: 1fr;
    }
  }
</style>
