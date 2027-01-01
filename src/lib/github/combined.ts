import type {
  AuthorizedPrivateProjectSlug,
  GitHubCalendarDay,
  GitHubSnapshot,
  PrivateCommit,
  PrivateProjectSummary
} from '#lib/github/schema.ts';

export type ActivityViewMode = 'public' | 'private' | 'combined';

export interface UnifiedCommitItem {
  id: string;
  scope: 'public' | 'private';
  shortSha: string;
  authoredAt: string;
  sourceLabel: string;
  projectSlug?: AuthorizedPrivateProjectSlug;
  branch?: string;
  headline: string | null;
  headlineStatus: 'approved' | 'withheld';
  htmlUrl: string | null;
  isExternalRepo: boolean;
}

export interface UnifiedActivityItem {
  id: string;
  scope: 'public' | 'private';
  type: 'commit' | 'pr_merged' | 'pr_opened' | 'issue' | 'release' | 'private_commit';
  sourceLabel: string;
  projectSlug?: AuthorizedPrivateProjectSlug;
  ref: string;
  title: string | null;
  headlineStatus: 'approved' | 'withheld';
  occurredAt: string;
  htmlUrl: string | null;
}

/**
 * Returns true only when private activity has been synchronized at least once
 * (distinguishes unknown/not-yet-synchronized stats from a verified count of 0).
 */
export function isPrivateSyncAvailable(snapshot: GitHubSnapshot): boolean {
  const priv = snapshot.privateActivity;
  return (
    priv.lastSuccessfulSyncAt !== null ||
    priv.status === 'ok' ||
    priv.status === 'partial' ||
    priv.commits.length > 0
  );
}

export function isPrivateProjectSynced(
  project: PrivateProjectSummary,
  snapshot: GitHubSnapshot
): boolean {
  return (
    project.syncStatus === 'ok' ||
    project.syncStatus === 'partial' ||
    project.commitCount > 0 ||
    snapshot.privateActivity.lastSuccessfulSyncAt !== null
  );
}

/**
 * Cross-scope combined deduplication using collision-resistant opaque commitFingerprint
 * (derived from full commit SHA without publishing full private SHAs).
 * - Preserves independent public and private project histories untouched.
 * - Never collapses distinct commits that merely share a 7-char shortSha or timestamp!
 */
export function getDeduplicatedPrivateCommits(
  snapshot: GitHubSnapshot,
  projectFilter?: AuthorizedPrivateProjectSlug
): PrivateCommit[] {
  const publicFingerprints = new Set<string>();
  for (const c of snapshot.commits) {
    if (c.isOwnContribution && c.commitFingerprint) {
      publicFingerprints.add(c.commitFingerprint.toLowerCase());
    }
  }

  const seenPrivateFingerprints = new Set<string>();
  const seenPrivateIds = new Set<string>();
  const result: PrivateCommit[] = [];

  for (const pc of snapshot.privateActivity.commits) {
    if (projectFilter && pc.projectSlug !== projectFilter) continue;
    if (seenPrivateIds.has(pc.id)) continue;
    seenPrivateIds.add(pc.id);

    const fp = pc.commitFingerprint.toLowerCase();
    if (publicFingerprints.has(fp) || seenPrivateFingerprints.has(fp)) continue;
    seenPrivateFingerprints.add(fp);
    result.push(pc);
  }

  return result.sort(
    (a, b) => b.authoredAt.localeCompare(a.authoredAt) || a.id.localeCompare(b.id)
  );
}

/**
 * Builds a unified commit list for Public, Selected Private, or Combined mode.
 * Public and Selected Private modes preserve their independent histories verbatim;
 * Combined mode deduplicates identical full-SHA commits via collision-resistant commitFingerprint.
 */
export function buildUnifiedCommits(
  snapshot: GitHubSnapshot,
  options: { mode: ActivityViewMode; project?: AuthorizedPrivateProjectSlug }
): UnifiedCommitItem[] {
  const items: UnifiedCommitItem[] = [];

  if (options.mode === 'public' || options.mode === 'combined') {
    for (const c of snapshot.commits) {
      if (!c.isOwnContribution) continue;
      items.push({
        id: `pub:${c.repoFullName}:${c.sha}`,
        scope: 'public',
        shortSha: c.shortSha,
        authoredAt: c.authoredAt,
        sourceLabel: c.repoFullName,
        branch: c.branch,
        headline: c.messageHeadline,
        headlineStatus: 'approved',
        htmlUrl: c.htmlUrl,
        isExternalRepo: c.isExternalRepo
      });
    }
  }

  if (options.mode === 'private' || options.mode === 'combined') {
    const privateList =
      options.mode === 'combined'
        ? getDeduplicatedPrivateCommits(snapshot, options.project)
        : snapshot.privateActivity.commits.filter(
            (c) => !options.project || c.projectSlug === options.project
          );

    for (const pc of privateList) {
      items.push({
        id: pc.id,
        scope: 'private',
        shortSha: pc.shortSha,
        authoredAt: pc.authoredAt,
        sourceLabel: pc.projectDisplayName,
        projectSlug: pc.projectSlug,
        headline: pc.headline,
        headlineStatus: pc.headlineStatus,
        htmlUrl: null,
        isExternalRepo: false
      });
    }
  }

  return items.sort((a, b) => b.authoredAt.localeCompare(a.authoredAt) || a.id.localeCompare(b.id));
}

/**
 * Builds a unified, deduplicated activity timeline for Combined Activity mode.
 */
export function buildCombinedActivityFeed(snapshot: GitHubSnapshot): UnifiedActivityItem[] {
  const items: UnifiedActivityItem[] = snapshot.activity.map((a) => ({
    id: `pub:${a.id}`,
    scope: 'public',
    type: a.type,
    sourceLabel: a.repoFullName,
    ref: a.ref,
    title: a.title,
    headlineStatus: 'approved',
    occurredAt: a.occurredAt,
    htmlUrl: a.htmlUrl
  }));

  for (const pc of getDeduplicatedPrivateCommits(snapshot)) {
    items.push({
      id: `priv:${pc.id}`,
      scope: 'private',
      type: 'private_commit',
      sourceLabel: pc.projectDisplayName,
      projectSlug: pc.projectSlug,
      ref: pc.shortSha,
      title: pc.headline,
      headlineStatus: pc.headlineStatus,
      occurredAt: pc.authoredAt,
      htmlUrl: null
    });
  }

  return items.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id));
}

/**
 * Builds a deduplicated 52-week combined calendar from verified public records
 * plus deduplicated authorized private project commits.
 */
export function buildCombinedCalendar(snapshot: GitHubSnapshot): GitHubSnapshot['calendar'] {
  const baseDays = snapshot.calendar.days;
  if (baseDays.length === 0) {
    return {
      ...snapshot.privateActivity.calendar,
      source: 'verified_combined_records'
    };
  }

  const startDate = snapshot.calendar.startDate;
  const endDate = snapshot.calendar.endDate;
  const counts = new Map<string, number>();

  for (const day of baseDays) {
    counts.set(day.date, day.count);
  }

  for (const pc of getDeduplicatedPrivateCommits(snapshot)) {
    const day = pc.authoredAt.slice(0, 10);
    if (day >= startDate && day <= endDate) {
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
  }

  const maxCount = Math.max(0, ...counts.values());
  let totalEvents = 0;
  const days: GitHubCalendarDay[] = baseDays.map((base) => {
    const count = counts.get(base.date) ?? 0;
    totalEvents += count;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count > 0 && maxCount > 0) {
      const ratio = count / maxCount;
      if (ratio <= 0.25) level = 1;
      else if (ratio <= 0.5) level = 2;
      else if (ratio <= 0.75) level = 3;
      else level = 4;
    }
    return { date: base.date, count, level };
  });

  return {
    source: 'verified_combined_records',
    startDate,
    endDate,
    totalPublicEvents: totalEvents,
    days
  };
}
