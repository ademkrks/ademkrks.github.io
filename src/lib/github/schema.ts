import { z } from 'zod';
import { SafeExternalUrlSchema } from '#lib/validation/url.ts';

export const AUTHORIZED_PRIVATE_PROJECT_SLUGS = ['fip', 'ciphergroup', 'milevora'] as const;
export type AuthorizedPrivateProjectSlug = (typeof AUTHORIZED_PRIVATE_PROJECT_SLUGS)[number];

export const AuthorizedPrivateProjectSlugSchema = z.enum(AUTHORIZED_PRIVATE_PROJECT_SLUGS);

export const GitHubProfileSchema = z.object({
  login: z.string().min(1),
  name: z.string().nullable(),
  htmlUrl: SafeExternalUrlSchema,
  publicReposCount: z.number().int().min(0),
  followersCount: z.number().int().min(0),
  createdAt: z.string().nullable()
});

export const GitHubRepoSchema = z.object({
  id: z.number().int().positive(),
  nodeId: z.string().min(1),
  fullName: z.string().min(1),
  name: z.string().min(1),
  owner: z.string().min(1),
  isOwned: z.boolean(),
  isFork: z.boolean(),
  description: z.string().nullable(),
  htmlUrl: SafeExternalUrlSchema,
  homepage: SafeExternalUrlSchema.nullable(),
  defaultBranch: z.string().min(1),
  primaryLanguage: z.string().nullable(),
  languages: z.record(z.string(), z.number().int().min(0)),
  stargazersCount: z.number().int().min(0),
  forksCount: z.number().int().min(0),
  pushedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  trackedBranches: z.array(z.string())
});

export const GitHubCommitSchema = z.object({
  sha: z.string().min(7),
  shortSha: z.string().min(7).max(12),
  commitFingerprint: z
    .string()
    .regex(/^fp_[0-9a-f]{24}$/)
    .optional(),
  repoFullName: z.string().min(1),
  isExternalRepo: z.boolean(),
  branch: z.string().min(1),
  messageHeadline: z.string().min(1).max(200),
  authoredAt: z.string().min(1),
  authorLogin: z.string().nullable(),
  isOwnContribution: z.boolean(),
  htmlUrl: SafeExternalUrlSchema,
  prNumber: z.number().int().positive().optional()
});

export const GitHubPullRequestSchema = z.object({
  nodeId: z.string().min(1),
  number: z.number().int().positive(),
  repoFullName: z.string().min(1),
  isExternalRepo: z.boolean(),
  title: z.string().min(1).max(300),
  state: z.enum(['open', 'closed', 'merged']),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  mergedAt: z.string().nullable(),
  htmlUrl: SafeExternalUrlSchema,
  authorLogin: z.string().min(1),
  isOwnContribution: z.boolean(),
  commitsCount: z.number().int().min(0).optional()
});

export const GitHubIssueSchema = z.object({
  nodeId: z.string().min(1),
  number: z.number().int().positive(),
  repoFullName: z.string().min(1),
  isExternalRepo: z.boolean(),
  title: z.string().min(1).max(300),
  state: z.enum(['open', 'closed']),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  htmlUrl: SafeExternalUrlSchema,
  authorLogin: z.string().min(1),
  isOwnContribution: z.boolean()
});

export const GitHubReleaseSchema = z.object({
  id: z.number().int().positive(),
  repoFullName: z.string().min(1),
  tagName: z.string().min(1),
  name: z.string().min(1),
  publishedAt: z.string().min(1),
  htmlUrl: SafeExternalUrlSchema,
  isPrerelease: z.boolean()
});

export const GitHubActivityItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['commit', 'pr_merged', 'pr_opened', 'issue', 'release']),
  repoFullName: z.string().min(1),
  isExternalRepo: z.boolean(),
  title: z.string().min(1).max(300),
  occurredAt: z.string().min(1),
  htmlUrl: SafeExternalUrlSchema,
  ref: z.string().min(1)
});

export const CalendarDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  count: z.number().int().min(0),
  level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
});

export const GitHubCalendarSchema = z.object({
  source: z.enum([
    'verified_public_records',
    'verified_private_records',
    'verified_combined_records'
  ]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalPublicEvents: z.number().int().min(0),
  days: z.array(CalendarDaySchema)
});

export const GitHubStatsSchema = z.object({
  ownedPublicRepos: z.number().int().min(0),
  externalPublicRepos: z.number().int().min(0),
  totalStars: z.number().int().min(0),
  totalForks: z.number().int().min(0),
  trackedCommits: z.number().int().min(0),
  mergedPullRequests: z.number().int().min(0),
  openPullRequests: z.number().int().min(0),
  totalIssues: z.number().int().min(0),
  totalReleases: z.number().int().min(0),
  topLanguages: z.array(
    z.object({
      name: z.string().min(1),
      bytes: z.number().int().min(0),
      percentage: z.number().min(0).max(100)
    })
  )
});

export const GitHubCoverageSchema = z.object({
  ownedReposScanned: z.number().int().min(0),
  externalReposScanned: z.number().int().min(0),
  branchesScanned: z.number().int().min(0),
  truncatedBySearchLimit: z.boolean(),
  truncatedByRateLimit: z.boolean(),
  failedEndpoints: z.array(z.string()),
  limitations: z.array(z.string())
});

export const GitHubSyncStatusSchema = z.enum(['ok', 'partial', 'degraded', 'awaiting_first_sync']);

export const PrivateSyncStatusSchema = z.enum([
  'ok',
  'partial',
  'unconfigured',
  'unavailable',
  'failed'
]);
export type PrivateSyncStatus = z.infer<typeof PrivateSyncStatusSchema>;

/**
 * Strictly allowlisted private commit publication record.
 * Uses an opaque deduplication ID and short 7-char SHA; never stores full SHA,
 * branch names, file paths, repository URLs, diffs, or unapproved messages.
 */
export const PrivateCommitSchema = z
  .object({
    id: z.string().regex(/^priv_[0-9a-f]{16}$/),
    commitFingerprint: z.string().regex(/^fp_[0-9a-f]{24}$/),
    projectSlug: AuthorizedPrivateProjectSlugSchema,
    projectDisplayName: z.enum([
      'Financial Intelligence Platform (FIP)',
      'CipherGroup',
      'Milevora'
    ]),
    shortSha: z.string().regex(/^[0-9a-f]{7}$/),
    authoredAt: z.string().min(1),
    headline: z.string().min(1).max(120).nullable(),
    headlineStatus: z.enum(['approved', 'withheld'])
  })
  .strict();

export const PrivateBranchCoverageSchema = z
  .object({
    branchId: z.string().regex(/^br_[0-9a-f]{16}$/),
    backfillComplete: z.boolean(),
    oldestCommitAt: z.string().nullable(),
    latestCommitAt: z.string().nullable(),
    lastIncrementalTruncated: z.boolean().default(false)
  })
  .strict();

export type PrivateBranchCoverage = z.infer<typeof PrivateBranchCoverageSchema>;

export const PrivateProjectSummarySchema = z
  .object({
    projectSlug: AuthorizedPrivateProjectSlugSchema,
    displayName: z.enum(['Financial Intelligence Platform (FIP)', 'CipherGroup', 'Milevora']),
    visibility: z.literal('private'),
    commitCount: z.number().int().min(0),
    approvedHeadlinesCount: z.number().int().min(0),
    withheldHeadlinesCount: z.number().int().min(0),
    latestCommitAt: z.string().nullable(),
    oldestCommitAt: z.string().nullable().default(null),
    backfillComplete: z.boolean().default(false),
    branchesListComplete: z.boolean().default(false),
    branchCoverage: z.array(PrivateBranchCoverageSchema).default([]),
    syncStatus: PrivateSyncStatusSchema
  })
  .strict();

export const PrivateActivityCoverageSchema = z
  .object({
    authorizedProjectsCount: z.number().int().min(0).max(3),
    syncedProjectsCount: z.number().int().min(0).max(3),
    branchesScannedCount: z.number().int().min(0),
    truncatedByRateLimit: z.boolean(),
    incompleteBackfillProjects: z.array(AuthorizedPrivateProjectSlugSchema).default([]),
    failedProjectSlugs: z.array(AuthorizedPrivateProjectSlugSchema),
    limitations: z.array(z.string())
  })
  .strict();

export const PrivateActivityStatsSchema = z
  .object({
    authorizedProjects: z.number().int().min(0).max(3),
    totalCommits: z.number().int().min(0),
    approvedHeadlines: z.number().int().min(0),
    withheldHeadlines: z.number().int().min(0)
  })
  .strict();

export const PrivateActivitySnapshotSchema = z
  .object({
    status: PrivateSyncStatusSchema,
    lastSuccessfulSyncAt: z.string().nullable(),
    projects: z.array(PrivateProjectSummarySchema).max(3),
    commits: z.array(PrivateCommitSchema),
    calendar: GitHubCalendarSchema,
    coverage: PrivateActivityCoverageSchema,
    stats: PrivateActivityStatsSchema
  })
  .strict();

export type PrivateCommit = z.infer<typeof PrivateCommitSchema>;
export type PrivateProjectSummary = z.infer<typeof PrivateProjectSummarySchema>;
export type PrivateActivitySnapshot = z.infer<typeof PrivateActivitySnapshotSchema>;

export function createEmptyPrivateActivity(
  status: PrivateSyncStatus = 'unconfigured',
  nowIso: string = new Date().toISOString()
): PrivateActivitySnapshot {
  const today = nowIso.slice(0, 10);
  const limitations = [
    'Authorized strictly for Financial Intelligence Platform (FIP), CipherGroup, and Milevora using an isolated read-only credential.',
    'Publishes only verified owner commit timestamps, short SHAs, project counts, and explicitly approved headlines (unapproved headlines remain withheld).',
    'Source code, file paths, diffs, branch names, full commit SHAs, private URLs, and raw API responses are never published.'
  ];
  if (status === 'unconfigured') {
    limitations.push(
      'Private project synchronization is not yet enabled; public GitHub synchronization operates independently.'
    );
  }
  return {
    status,
    lastSuccessfulSyncAt: null,
    projects: [
      {
        projectSlug: 'fip',
        displayName: 'Financial Intelligence Platform (FIP)',
        visibility: 'private',
        commitCount: 0,
        approvedHeadlinesCount: 0,
        withheldHeadlinesCount: 0,
        latestCommitAt: null,
        oldestCommitAt: null,
        backfillComplete: false,
        branchesListComplete: false,
        branchCoverage: [],
        syncStatus: status
      },
      {
        projectSlug: 'ciphergroup',
        displayName: 'CipherGroup',
        visibility: 'private',
        commitCount: 0,
        approvedHeadlinesCount: 0,
        withheldHeadlinesCount: 0,
        latestCommitAt: null,
        oldestCommitAt: null,
        backfillComplete: false,
        branchesListComplete: false,
        branchCoverage: [],
        syncStatus: status
      },
      {
        projectSlug: 'milevora',
        displayName: 'Milevora',
        visibility: 'private',
        commitCount: 0,
        approvedHeadlinesCount: 0,
        withheldHeadlinesCount: 0,
        latestCommitAt: null,
        oldestCommitAt: null,
        backfillComplete: false,
        branchesListComplete: false,
        branchCoverage: [],
        syncStatus: status
      }
    ],
    commits: [],
    calendar: {
      source: 'verified_private_records',
      startDate: today,
      endDate: today,
      totalPublicEvents: 0,
      days: []
    },
    coverage: {
      authorizedProjectsCount: 3,
      syncedProjectsCount: 0,
      branchesScannedCount: 0,
      truncatedByRateLimit: false,
      incompleteBackfillProjects: ['fip', 'ciphergroup', 'milevora'],
      failedProjectSlugs: [],
      limitations
    },
    stats: {
      authorizedProjects: 3,
      totalCommits: 0,
      approvedHeadlines: 0,
      withheldHeadlines: 0
    }
  };
}

export const GitHubSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  username: z.string().min(1),
  syncStatus: GitHubSyncStatusSchema,
  contentHash: z.string().min(1),
  lastSuccessfulSyncAt: z.string().nullable(),
  lastContentChangeAt: z.string().nullable(),
  lastPublishedAt: z.string().nullable(),
  profile: GitHubProfileSchema.nullable(),
  coverage: GitHubCoverageSchema,
  repositories: z.array(GitHubRepoSchema),
  commits: z.array(GitHubCommitSchema),
  pullRequests: z.array(GitHubPullRequestSchema),
  issues: z.array(GitHubIssueSchema),
  releases: z.array(GitHubReleaseSchema),
  activity: z.array(GitHubActivityItemSchema),
  calendar: GitHubCalendarSchema,
  stats: GitHubStatsSchema,
  privateActivity: PrivateActivitySnapshotSchema.default(() =>
    createEmptyPrivateActivity('unconfigured')
  )
});

export type GitHubRepo = z.infer<typeof GitHubRepoSchema>;
export type GitHubCommit = z.infer<typeof GitHubCommitSchema>;
export type GitHubPullRequest = z.infer<typeof GitHubPullRequestSchema>;
export type GitHubIssue = z.infer<typeof GitHubIssueSchema>;
export type GitHubRelease = z.infer<typeof GitHubReleaseSchema>;
export type GitHubActivityItem = z.infer<typeof GitHubActivityItemSchema>;
export type GitHubCalendarDay = z.infer<typeof CalendarDaySchema>;
export type GitHubSnapshot = z.infer<typeof GitHubSnapshotSchema>;

export function createEmptySnapshot(username = 'ademkrks'): GitHubSnapshot {
  const today = new Date().toISOString().slice(0, 10);
  return {
    schemaVersion: 1,
    username,
    syncStatus: 'awaiting_first_sync',
    contentHash: 'empty',
    lastSuccessfulSyncAt: null,
    lastContentChangeAt: null,
    lastPublishedAt: null,
    profile: null,
    coverage: {
      ownedReposScanned: 0,
      externalReposScanned: 0,
      branchesScanned: 0,
      truncatedBySearchLimit: false,
      truncatedByRateLimit: false,
      failedEndpoints: [],
      limitations: [
        'Covers verified public repositories, public pull requests, issues, releases, and tracked public branches only.',
        'Does not claim complete lifetime GitHub history or include private repository activity.'
      ]
    },
    repositories: [],
    commits: [],
    pullRequests: [],
    issues: [],
    releases: [],
    activity: [],
    calendar: {
      source: 'verified_public_records',
      startDate: today,
      endDate: today,
      totalPublicEvents: 0,
      days: []
    },
    stats: {
      ownedPublicRepos: 0,
      externalPublicRepos: 0,
      totalStars: 0,
      totalForks: 0,
      trackedCommits: 0,
      mergedPullRequests: 0,
      openPullRequests: 0,
      totalIssues: 0,
      totalReleases: 0,
      topLanguages: []
    },
    privateActivity: createEmptyPrivateActivity('unconfigured')
  };
}

export type SnapshotFreshness = 'fresh' | 'partial' | 'stale' | 'degraded' | 'awaiting_first_sync';

const STALE_THRESHOLD_MS = 36 * 60 * 60 * 1000; // 36 hours since lastSuccessfulSyncAt

/**
 * Computes UI freshness using lastSuccessfulSyncAt (not lastContentChangeAt)
 * so successful unchanged sync checks are never falsely marked stale.
 */
export function computeSnapshotFreshness(
  snapshot: GitHubSnapshot,
  nowMs: number = Date.now()
): SnapshotFreshness {
  if (snapshot.syncStatus === 'awaiting_first_sync' || !snapshot.lastSuccessfulSyncAt) {
    return 'awaiting_first_sync';
  }
  if (snapshot.syncStatus === 'degraded') {
    return 'degraded';
  }

  const parsedSyncTime = Date.parse(snapshot.lastSuccessfulSyncAt);
  if (!Number.isFinite(parsedSyncTime) || nowMs - parsedSyncTime > STALE_THRESHOLD_MS) {
    return 'stale';
  }

  if (snapshot.syncStatus === 'partial') {
    return 'partial';
  }

  return 'fresh';
}
