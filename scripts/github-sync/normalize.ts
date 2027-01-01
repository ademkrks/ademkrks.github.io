import { createHash } from 'node:crypto';
import { assertSnapshotPrivacy } from './privacy-guard.ts';
import { computeCommitFingerprint } from './private-policy.ts';
import {
  GitHubSnapshotSchema,
  createEmptyPrivateActivity,
  type GitHubActivityItem,
  type GitHubCalendarDay,
  type GitHubCommit,
  type GitHubIssue,
  type GitHubPullRequest,
  type GitHubRelease,
  type GitHubRepo,
  type GitHubSnapshot,
  type PrivateActivitySnapshot
} from '../../src/lib/github/schema.ts';
import { sanitizeExternalUrl } from '../../src/lib/validation/url.ts';

export interface TrackingLimitsDisclosure {
  maxPagesPerEndpoint: number;
  maxBranchesPerRepo: number;
  maxPrCommitsToFetch: number;
}

export interface RawFetchedData {
  username: string;
  profile: {
    login: string;
    name: string | null;
    html_url: string;
    public_repos: number;
    followers: number;
    created_at?: string | null;
  } | null;
  repositories: GitHubRepo[];
  commits: GitHubCommit[];
  pullRequests: GitHubPullRequest[];
  issues: GitHubIssue[];
  releases: GitHubRelease[];
  branchesScanned: number;
  truncatedBySearchLimit: boolean;
  truncatedByRateLimit: boolean;
  failedEndpoints: string[];
  trackingLimits?: TrackingLimitsDisclosure;
  privateActivity?: PrivateActivitySnapshot;
  nowIso: string;
}

const EMAIL_IN_TEXT_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export function sanitizeHeadline(raw: string): string {
  const firstLine = (raw.split(/\r?\n/)[0] ?? '').trim();
  const redacted = firstLine.replace(EMAIL_IN_TEXT_REGEX, '[redacted-email]');
  return (redacted || '(no message)').slice(0, 180);
}

export function sanitizeDescription(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(EMAIL_IN_TEXT_REGEX, '[redacted-email]');
  return trimmed ? trimmed.slice(0, 400) : null;
}

export function deduplicateRepositories(repos: GitHubRepo[]): GitHubRepo[] {
  const byFullName = new Map<string, GitHubRepo>();
  for (const repo of repos) {
    const key = repo.fullName.toLowerCase();
    const existing = byFullName.get(key);
    if (!existing) {
      byFullName.set(key, {
        ...repo,
        description: sanitizeDescription(repo.description),
        homepage: sanitizeExternalUrl(repo.homepage),
        trackedBranches: Array.from(new Set(repo.trackedBranches)).sort()
      });
    } else {
      byFullName.set(key, {
        ...existing,
        ...repo,
        isOwned: existing.isOwned || repo.isOwned,
        languages: Object.keys(repo.languages).length > 0 ? repo.languages : existing.languages,
        trackedBranches: Array.from(
          new Set([...existing.trackedBranches, ...repo.trackedBranches])
        ).sort()
      });
    }
  }

  return Array.from(byFullName.values()).sort((a, b) => {
    if (a.isOwned !== b.isOwned) return a.isOwned ? -1 : 1;
    const aTime = a.pushedAt ?? a.updatedAt ?? '';
    const bTime = b.pushedAt ?? b.updatedAt ?? '';
    return bTime.localeCompare(aTime) || a.fullName.localeCompare(b.fullName);
  });
}

/**
 * Retains full verified commit archive (UI components apply their own display limits).
 */
export function deduplicateCommits(commits: GitHubCommit[]): GitHubCommit[] {
  const byKey = new Map<string, GitHubCommit>();
  for (const commit of commits) {
    const key = `${commit.repoFullName.toLowerCase()}#${commit.sha.toLowerCase()}`;
    const existing = byKey.get(key);
    const cleaned: GitHubCommit = {
      sha: commit.sha,
      shortSha: commit.sha.slice(0, 7),
      commitFingerprint: commit.commitFingerprint ?? computeCommitFingerprint(commit.sha),
      repoFullName: commit.repoFullName,
      isExternalRepo: commit.isExternalRepo,
      branch: commit.branch,
      messageHeadline: sanitizeHeadline(commit.messageHeadline),
      authoredAt: commit.authoredAt,
      authorLogin: commit.authorLogin,
      isOwnContribution: commit.isOwnContribution,
      htmlUrl: commit.htmlUrl,
      ...(commit.prNumber !== undefined ? { prNumber: commit.prNumber } : {})
    };
    if (!existing) {
      byKey.set(key, cleaned);
    } else if (cleaned.prNumber && !existing.prNumber) {
      byKey.set(key, { ...existing, prNumber: cleaned.prNumber });
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => b.authoredAt.localeCompare(a.authoredAt) || a.sha.localeCompare(b.sha)
  );
}

/**
 * Retains full verified PR archive (UI components apply their own display limits).
 */
export function deduplicatePullRequests(prs: GitHubPullRequest[]): GitHubPullRequest[] {
  const byNodeId = new Map<string, GitHubPullRequest>();
  for (const pr of prs) {
    const existing = byNodeId.get(pr.nodeId);
    const cleaned: GitHubPullRequest = {
      ...pr,
      title: sanitizeHeadline(pr.title)
    };
    if (!existing || cleaned.updatedAt >= existing.updatedAt) {
      byNodeId.set(pr.nodeId, {
        ...existing,
        ...cleaned,
        commitsCount: cleaned.commitsCount ?? existing?.commitsCount
      });
    }
  }

  return Array.from(byNodeId.values()).sort((a, b) => {
    const aDate = a.mergedAt ?? a.updatedAt;
    const bDate = b.mergedAt ?? b.updatedAt;
    return bDate.localeCompare(aDate) || b.number - a.number;
  });
}

/**
 * Retains full verified issue archive.
 */
export function deduplicateIssues(issues: GitHubIssue[]): GitHubIssue[] {
  const byNodeId = new Map<string, GitHubIssue>();
  for (const issue of issues) {
    const existing = byNodeId.get(issue.nodeId);
    const cleaned: GitHubIssue = {
      ...issue,
      title: sanitizeHeadline(issue.title)
    };
    if (!existing || cleaned.updatedAt >= existing.updatedAt) {
      byNodeId.set(issue.nodeId, cleaned);
    }
  }

  return Array.from(byNodeId.values()).sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number - a.number
  );
}

/**
 * Retains full verified release archive.
 */
export function deduplicateReleases(releases: GitHubRelease[]): GitHubRelease[] {
  const byId = new Map<number, GitHubRelease>();
  for (const rel of releases) {
    byId.set(rel.id, {
      ...rel,
      name: sanitizeHeadline(rel.name)
    });
  }
  return Array.from(byId.values()).sort(
    (a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id - a.id
  );
}

export function buildVerifiedPublicCalendar(
  commits: GitHubCommit[],
  prs: GitHubPullRequest[],
  issues: GitHubIssue[],
  releases: GitHubRelease[],
  nowIso: string
): GitHubSnapshot['calendar'] {
  const endDateObj = new Date(nowIso.slice(0, 10) + 'T00:00:00.000Z');
  const startDateObj = new Date(endDateObj);
  startDateObj.setUTCDate(startDateObj.getUTCDate() - 364);

  const startDate = startDateObj.toISOString().slice(0, 10);
  const endDate = endDateObj.toISOString().slice(0, 10);

  const counts = new Map<string, number>();
  const bump = (iso: string | null | undefined): void => {
    if (!iso) return;
    const day = iso.slice(0, 10);
    if (day >= startDate && day <= endDate) {
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
  };

  for (const c of commits) {
    if (c.isOwnContribution) bump(c.authoredAt);
  }
  for (const pr of prs) {
    if (pr.isOwnContribution) bump(pr.mergedAt ?? pr.createdAt);
  }
  for (const issue of issues) {
    if (issue.isOwnContribution) bump(issue.createdAt);
  }
  for (const rel of releases) {
    bump(rel.publishedAt);
  }

  const maxCount = Math.max(0, ...counts.values());
  const days: GitHubCalendarDay[] = [];
  let totalPublicEvents = 0;

  const cursor = new Date(startDateObj);
  while (cursor <= endDateObj) {
    const date = cursor.toISOString().slice(0, 10);
    const count = counts.get(date) ?? 0;
    totalPublicEvents += count;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count > 0 && maxCount > 0) {
      const ratio = count / maxCount;
      if (ratio <= 0.25) level = 1;
      else if (ratio <= 0.5) level = 2;
      else if (ratio <= 0.75) level = 3;
      else level = 4;
    }

    days.push({ date, count, level });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return {
    source: 'verified_public_records',
    startDate,
    endDate,
    totalPublicEvents,
    days
  };
}

export function buildActivityTimeline(
  commits: GitHubCommit[],
  prs: GitHubPullRequest[],
  issues: GitHubIssue[],
  releases: GitHubRelease[]
): GitHubActivityItem[] {
  const items: GitHubActivityItem[] = [];

  for (const pr of prs) {
    if (!pr.isOwnContribution) continue;
    items.push({
      id: `pr:${pr.nodeId}`,
      type: pr.state === 'merged' ? 'pr_merged' : 'pr_opened',
      repoFullName: pr.repoFullName,
      isExternalRepo: pr.isExternalRepo,
      title: pr.title,
      occurredAt: pr.mergedAt ?? pr.updatedAt,
      htmlUrl: pr.htmlUrl,
      ref: `#${pr.number}`
    });
  }

  for (const commit of commits) {
    if (!commit.isOwnContribution) continue;
    items.push({
      id: `commit:${commit.repoFullName}:${commit.sha}`,
      type: 'commit',
      repoFullName: commit.repoFullName,
      isExternalRepo: commit.isExternalRepo,
      title: commit.messageHeadline,
      occurredAt: commit.authoredAt,
      htmlUrl: commit.htmlUrl,
      ref: commit.shortSha
    });
  }

  for (const issue of issues) {
    if (!issue.isOwnContribution) continue;
    items.push({
      id: `issue:${issue.nodeId}`,
      type: 'issue',
      repoFullName: issue.repoFullName,
      isExternalRepo: issue.isExternalRepo,
      title: issue.title,
      occurredAt: issue.updatedAt,
      htmlUrl: issue.htmlUrl,
      ref: `#${issue.number}`
    });
  }

  for (const release of releases) {
    items.push({
      id: `release:${release.id}`,
      type: 'release',
      repoFullName: release.repoFullName,
      isExternalRepo: false,
      title: release.name,
      occurredAt: release.publishedAt,
      htmlUrl: release.htmlUrl,
      ref: release.tagName
    });
  }

  return items.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id));
}

export function computeTopLanguages(repos: GitHubRepo[]): GitHubSnapshot['stats']['topLanguages'] {
  const totals = new Map<string, number>();
  for (const repo of repos) {
    if (!repo.isOwned || repo.isFork) continue;
    for (const [lang, bytes] of Object.entries(repo.languages)) {
      if (bytes > 0) {
        totals.set(lang, (totals.get(lang) ?? 0) + bytes);
      }
    }
  }
  const grandTotal = Array.from(totals.values()).reduce((sum, n) => sum + n, 0);
  if (grandTotal === 0) return [];

  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([name, bytes]) => ({
      name,
      bytes,
      percentage: Math.round((bytes / grandTotal) * 1000) / 10
    }));
}

/**
 * Deterministic hash over verified public content (excludes timestamps and rolling calendar window date
 * shifts when underlying records and stats are identical).
 */
export function computeContentHash(
  payload: Omit<
    GitHubSnapshot,
    'contentHash' | 'lastSuccessfulSyncAt' | 'lastContentChangeAt' | 'lastPublishedAt'
  >
): string {
  const hashBasis = {
    schemaVersion: payload.schemaVersion,
    username: payload.username,
    profile: payload.profile,
    repositories: payload.repositories,
    commits: payload.commits,
    pullRequests: payload.pullRequests,
    issues: payload.issues,
    releases: payload.releases,
    activity: payload.activity,
    stats: payload.stats,
    privateActivity: {
      status: payload.privateActivity.status,
      projects: payload.privateActivity.projects,
      commits: payload.privateActivity.commits,
      stats: payload.privateActivity.stats
    }
  };
  return createHash('sha256').update(JSON.stringify(hashBasis), 'utf-8').digest('hex').slice(0, 24);
}

export function buildNormalizedSnapshot(raw: RawFetchedData): GitHubSnapshot {
  const repositories = deduplicateRepositories(raw.repositories);
  const validRepoSet = new Set(repositories.map((r) => r.fullName.toLowerCase()));

  // Retain only records whose repository has verified public visibility
  const commits = deduplicateCommits(
    raw.commits.filter((c) => validRepoSet.has(c.repoFullName.toLowerCase()))
  );
  const pullRequests = deduplicatePullRequests(
    raw.pullRequests.filter((p) => validRepoSet.has(p.repoFullName.toLowerCase()))
  );
  const issues = deduplicateIssues(
    raw.issues.filter((i) => validRepoSet.has(i.repoFullName.toLowerCase()))
  );
  const releases = deduplicateReleases(
    raw.releases.filter((r) => validRepoSet.has(r.repoFullName.toLowerCase()))
  );

  const activity = buildActivityTimeline(commits, pullRequests, issues, releases);
  const calendar = buildVerifiedPublicCalendar(commits, pullRequests, issues, releases, raw.nowIso);

  const ownedRepos = repositories.filter((r) => r.isOwned);
  const externalRepos = repositories.filter((r) => !r.isOwned);

  const stats: GitHubSnapshot['stats'] = {
    ownedPublicRepos: ownedRepos.length,
    externalPublicRepos: externalRepos.length,
    totalStars: ownedRepos.reduce((sum, r) => sum + r.stargazersCount, 0),
    totalForks: ownedRepos.reduce((sum, r) => sum + r.forksCount, 0),
    trackedCommits: commits.filter((c) => c.isOwnContribution).length,
    mergedPullRequests: pullRequests.filter((p) => p.isOwnContribution && p.state === 'merged')
      .length,
    openPullRequests: pullRequests.filter((p) => p.isOwnContribution && p.state === 'open').length,
    totalIssues: issues.filter((i) => i.isOwnContribution).length,
    totalReleases: releases.length,
    topLanguages: computeTopLanguages(repositories)
  };

  const limits = raw.trackingLimits ?? {
    maxPagesPerEndpoint: 5,
    maxBranchesPerRepo: 4,
    maxPrCommitsToFetch: 15
  };

  const limitations = [
    'Includes verified public repositories, public pull requests, issues, releases, and tracked public branches only.',
    'Contribution heatmap is computed strictly from verified public records (excludes GitHub anonymized private totals).',
    `Sync bounds: up to ${limits.maxPagesPerEndpoint} pages per endpoint, up to ${limits.maxBranchesPerRepo} public branches per owned repo, up to ${limits.maxPrCommitsToFetch} PR commit listings per sync, and GitHub Search API 1,000-item cap.`,
    'Because of API pagination, search caps, and branch lifecycles, complete lifetime GitHub history cannot be guaranteed.'
  ];
  if (raw.truncatedBySearchLimit) {
    limitations.push(
      'GitHub Search API 1,000-item result limit was reached for one or more queries.'
    );
  }
  if (raw.truncatedByRateLimit) {
    limitations.push('One or more secondary endpoints were skipped due to GitHub API rate limits.');
  }

  const syncStatus: GitHubSnapshot['syncStatus'] =
    raw.failedEndpoints.length > 0 || raw.truncatedByRateLimit ? 'partial' : 'ok';

  const privateActivity =
    raw.privateActivity ?? createEmptyPrivateActivity('unconfigured', raw.nowIso);

  const corePayload = {
    schemaVersion: 1 as const,
    username: raw.username,
    syncStatus,
    profile: raw.profile
      ? {
          login: raw.profile.login,
          name: raw.profile.name,
          htmlUrl: raw.profile.html_url,
          publicReposCount: raw.profile.public_repos,
          followersCount: raw.profile.followers,
          createdAt: raw.profile.created_at ?? null
        }
      : null,
    coverage: {
      ownedReposScanned: ownedRepos.length,
      externalReposScanned: externalRepos.length,
      branchesScanned: raw.branchesScanned,
      truncatedBySearchLimit: raw.truncatedBySearchLimit,
      truncatedByRateLimit: raw.truncatedByRateLimit,
      failedEndpoints: Array.from(new Set(raw.failedEndpoints)).sort(),
      limitations
    },
    repositories,
    commits,
    pullRequests,
    issues,
    releases,
    activity,
    calendar,
    stats,
    privateActivity
  };

  const contentHash = computeContentHash(corePayload);

  const snapshot: GitHubSnapshot = {
    ...corePayload,
    contentHash,
    lastSuccessfulSyncAt: raw.nowIso,
    lastContentChangeAt: raw.nowIso,
    lastPublishedAt: null
  };

  const validated = GitHubSnapshotSchema.parse(snapshot);
  assertSnapshotPrivacy(validated);
  return validated;
}
