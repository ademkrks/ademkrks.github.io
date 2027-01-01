import { createHash } from 'node:crypto';
import { z } from 'zod';
import { GitHubApiError, type GitHubTransport } from './client.ts';
import {
  DEFAULT_PRIVATE_PUBLICATION_POLICY,
  OPAQUE_PRIVATE_COMMIT_ID_REGEX,
  computeCommitFingerprint,
  computeOpaqueBranchId,
  computeOpaquePrivateCommitId,
  containsHardSensitiveContent,
  evaluatePrivateCommitHeadline,
  extractAuthorizedPrivateNextPage,
  getEnabledPrivateRepos,
  isCommitExcludedByPolicy,
  resolveAuthorizedPrivateRepo,
  validatePrivateApiEndpoint,
  type AuthorizedPrivateRepoSpec,
  type PrivateEndpointKind,
  type PrivatePublicationPolicy
} from './private-policy.ts';
import {
  PrivateSyncCheckpointsSchema,
  PrivateSyncDiscoverySchema,
  createEmptyPrivateProjectDiscoveryState,
  createEmptyPrivateSyncCheckpoints,
  createEmptyPrivateSyncDiscovery,
  type PrivateBranchCheckpoint,
  type PrivateProjectDiscoveryState,
  type PrivateSyncCheckpoints,
  type PrivateSyncDiscovery
} from './privacy-guard.ts';
import {
  PrivateActivitySnapshotSchema,
  createEmptyPrivateActivity,
  type AuthorizedPrivateProjectSlug,
  type GitHubCalendarDay,
  type GitHubSnapshot,
  type PrivateActivitySnapshot,
  type PrivateBranchCoverage,
  type PrivateCommit,
  type PrivateProjectSummary,
  type PrivateSyncStatus
} from '../../src/lib/github/schema.ts';

const PrivateApiRepoCheckSchema = z.object({
  full_name: z.string(),
  private: z.boolean(),
  default_branch: z.string().optional()
});

const PrivateApiBranchSchema = z.object({
  name: z.string().min(1),
  commit: z
    .object({
      sha: z.string().regex(/^[0-9a-f]{40}$/i)
    })
    .optional()
});

const PrivateApiCommitSchema = z.object({
  sha: z.string().regex(/^[0-9a-f]{40}$/i),
  commit: z.object({
    message: z.string(),
    author: z
      .object({
        date: z.string().optional()
      })
      .nullable()
      .optional(),
    committer: z
      .object({
        date: z.string().optional()
      })
      .nullable()
      .optional()
  }),
  author: z
    .object({
      login: z.string()
    })
    .nullable()
    .optional()
});

export interface FetchPrivateSyncOptions {
  username: string;
  /**
   * Dedicated private transport initialized exclusively with PRIVATE_REPO_READ_TOKEN.
   * Must be null/undefined when private credentials are not configured.
   */
  privateTransport: GitHubTransport | null;
  previousPrivateActivity?: PrivateActivitySnapshot;
  /**
   * Internal opaque per-branch recovery checkpoints persisted in sync-state.json
   * (never copied into public build artifacts).
   */
  previousCheckpoints?: PrivateSyncCheckpoints;
  /**
   * Internal opaque resumable branch-discovery cursors persisted in sync-state.json
   * (never copied into public build artifacts).
   */
  previousDiscovery?: PrivateSyncDiscovery;
  policy?: PrivatePublicationPolicy;
  nowIso?: string;
  perPage?: number;
  branchPerPage?: number;
  maxPagesPerBranch?: number;
  maxBranchesPerRepo?: number;
  maxBranchListPagesPerRun?: number;
  incrementalOverlapMs?: number;
  /**
   * Optional explicit target repo override used in security tests to verify
   * fail-closed allowlist enforcement against unauthorized repositories.
   */
  requestedRepoFullNames?: readonly string[];
}

export interface FetchPrivateSyncOutput {
  privateActivity: PrivateActivitySnapshot;
  nextCheckpoints: PrivateSyncCheckpoints;
  nextDiscovery: PrivateSyncDiscovery;
  rejectedUnauthorizedRepos: string[];
  rejectedPaginationLinksCount: number;
  hadTransientError: boolean;
}

export function buildVerifiedPrivateCalendar(
  commits: readonly PrivateCommit[],
  nowIso: string
): GitHubSnapshot['calendar'] {
  const endDateObj = new Date(`${nowIso.slice(0, 10)}T00:00:00.000Z`);
  const startDateObj = new Date(endDateObj);
  startDateObj.setUTCDate(startDateObj.getUTCDate() - 364);

  const startDate = startDateObj.toISOString().slice(0, 10);
  const endDate = endDateObj.toISOString().slice(0, 10);

  const counts = new Map<string, number>();
  for (const commit of commits) {
    const day = commit.authoredAt.slice(0, 10);
    if (day >= startDate && day <= endDate) {
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
  }

  const maxCount = Math.max(0, ...counts.values());
  const days: GitHubCalendarDay[] = [];
  let totalEvents = 0;

  const cursor = new Date(startDateObj);
  while (cursor <= endDateObj) {
    const date = cursor.toISOString().slice(0, 10);
    const count = counts.get(date) ?? 0;
    totalEvents += count;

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
    source: 'verified_private_records',
    startDate,
    endDate,
    totalPublicEvents: totalEvents,
    days
  };
}

/**
 * Re-evaluates EVERY retained private commit against the current publication policy.
 * - Drops commits from removed projects or newly excluded opaque IDs.
 * - Immediately revokes previously approved headlines whose opaque ID is no longer in
 *   policy.approvedHeadlineIds, when publishApprovedHeadlines is false, or if sensitive
 *   content is detected — even when private credentials are absent or sync fails!
 */
export function reconcileAllowedCommits(
  previous: PrivateActivitySnapshot | undefined,
  policy: PrivatePublicationPolicy
): PrivateCommit[] {
  if (!previous) return [];
  const enabledSlugs = new Set(policy.authorizedProjects);
  const validApprovedOpaqueIds = new Set(
    policy.approvedHeadlineIds
      .map((id) => id.trim().toLowerCase())
      .filter((id) => OPAQUE_PRIVATE_COMMIT_ID_REGEX.test(id))
  );

  const reconciled: PrivateCommit[] = [];
  for (const commit of previous.commits) {
    if (!enabledSlugs.has(commit.projectSlug)) continue;
    if (isCommitExcludedByPolicy(commit.id, policy)) continue;

    if (!policy.publishApprovedHeadlines) {
      reconciled.push({ ...commit, headline: null, headlineStatus: 'withheld' });
      continue;
    }

    const stillExplicitlyApproved =
      commit.headline !== null &&
      validApprovedOpaqueIds.has(commit.id.toLowerCase()) &&
      !containsHardSensitiveContent(commit.headline);

    if (stillExplicitlyApproved) {
      reconciled.push({
        ...commit,
        headline: commit.headline,
        headlineStatus: 'approved'
      });
    } else {
      reconciled.push({
        ...commit,
        headline: null,
        headlineStatus: 'withheld'
      });
    }
  }
  return reconciled;
}

/**
 * Deduplicates private commits strictly by opaque commit ID (`priv_<16hex>`).
 * Fail-closed precedence: if a newer or policy-reconciled record is `withheld`,
 * it overrides any previously `approved` copy so revoked approvals can never resurface.
 */
export function deduplicatePrivateCommits(commits: readonly PrivateCommit[]): PrivateCommit[] {
  const byId = new Map<string, PrivateCommit>();
  for (const commit of commits) {
    const existing = byId.get(commit.id);
    if (!existing) {
      byId.set(commit.id, commit);
    } else if (commit.headlineStatus === 'withheld') {
      byId.set(commit.id, { ...existing, headline: null, headlineStatus: 'withheld' });
    } else if (
      existing.headlineStatus === 'withheld' &&
      commit.headlineStatus === 'approved' &&
      commit.headline !== null
    ) {
      byId.set(commit.id, commit);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => b.authoredAt.localeCompare(a.authoredAt) || a.id.localeCompare(b.id)
  );
}

interface ProjectSyncOutcome {
  syncStatus: PrivateSyncStatus;
  backfillComplete: boolean;
  branchesListComplete: boolean;
  branchCoverage: PrivateBranchCoverage[];
}

function minIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a <= b ? a : b;
}

function maxIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function checkpointToPublicCoverage(cp: PrivateBranchCheckpoint): PrivateBranchCoverage {
  return {
    branchId: cp.branchId,
    backfillComplete: cp.backfillComplete,
    oldestCommitAt: cp.oldestCommitAt,
    latestCommitAt: cp.latestCommitAt,
    lastIncrementalTruncated: cp.lastIncrementalTruncated
  };
}

function computeBoundaryPageHash(opaqueCommitIds: readonly string[]): string {
  const digest = createHash('sha256')
    .update(`ademkrks:boundary-page:v1:${opaqueCommitIds.join(',')}`, 'utf-8')
    .digest('hex')
    .slice(0, 16);
  return `pgh_${digest}`;
}

function computeBranchPageHash(opaqueBranchIds: readonly string[]): string {
  const digest = createHash('sha256')
    .update(`ademkrks:branch-page:v1:${opaqueBranchIds.join(',')}`, 'utf-8')
    .digest('hex')
    .slice(0, 16);
  return `bpg_${digest}`;
}

function computeBranchSetHash(sortedOpaqueBranchIds: readonly string[]): string {
  const digest = createHash('sha256')
    .update(`ademkrks:branch-set:v1:${sortedOpaqueBranchIds.join(',')}`, 'utf-8')
    .digest('hex')
    .slice(0, 16);
  return `bset_${digest}`;
}

function emptyBranchCheckpoint(branchId: string): PrivateBranchCheckpoint {
  return {
    branchId,
    backfillComplete: false,
    oldestCommitAt: null,
    latestCommitAt: null,
    reconciledHeadCommitId: null,
    lastIncrementalTruncated: false,
    needsHeadVerification: false,
    recoveryLowerBoundAt: null,
    recoveryUpperBoundAt: null,
    recoveryNextPage: null,
    recoveryCandidateLatestAt: null,
    recoveryCandidateHeadId: null,
    recoveryAnchorTipId: null,
    recoveryBoundaryPageHash: null,
    recoveryBoundaryTailId: null,
    lastObservedTipId: null,
    recoveryBoundaryVerified: true
  };
}

function fallbackCheckpointFromCoverage(cov: PrivateBranchCoverage): PrivateBranchCheckpoint {
  return {
    ...emptyBranchCheckpoint(cov.branchId),
    backfillComplete: cov.backfillComplete,
    oldestCommitAt: cov.oldestCommitAt,
    latestCommitAt: cov.latestCommitAt,
    lastIncrementalTruncated: cov.lastIncrementalTruncated
  };
}

function cloneCheckpointsForAllowedProjects(
  previousCheckpoints: PrivateSyncCheckpoints | undefined,
  policy: PrivatePublicationPolicy
): PrivateSyncCheckpoints {
  const base = createEmptyPrivateSyncCheckpoints();
  const enabled = new Set(policy.authorizedProjects);
  if (!previousCheckpoints) return base;
  for (const slug of ['fip', 'ciphergroup', 'milevora'] as const) {
    if (enabled.has(slug)) {
      base[slug] = [...(previousCheckpoints[slug] ?? [])].sort((a, b) =>
        a.branchId.localeCompare(b.branchId)
      );
    }
  }
  return PrivateSyncCheckpointsSchema.parse(base);
}

function cloneDiscoveryForAllowedProjects(
  previousDiscovery: PrivateSyncDiscovery | undefined,
  policy: PrivatePublicationPolicy
): PrivateSyncDiscovery {
  const base = createEmptyPrivateSyncDiscovery();
  const enabled = new Set(policy.authorizedProjects);
  if (!previousDiscovery) return base;
  for (const slug of ['fip', 'ciphergroup', 'milevora'] as const) {
    if (enabled.has(slug) && previousDiscovery[slug]) {
      base[slug] = {
        ...createEmptyPrivateProjectDiscoveryState(),
        ...previousDiscovery[slug],
        sweepObservedBranchIds: [...(previousDiscovery[slug].sweepObservedBranchIds ?? [])],
        cycleScannedBranchIds: [...(previousDiscovery[slug].cycleScannedBranchIds ?? [])]
      };
    }
  }
  return PrivateSyncDiscoverySchema.parse(base);
}

function buildPrivateActivityOutput(params: {
  status: PrivateSyncStatus;
  lastSuccessfulSyncAt: string | null;
  enabledSpecs: readonly AuthorizedPrivateRepoSpec[];
  projectOutcomes: Map<AuthorizedPrivateProjectSlug, ProjectSyncOutcome>;
  commits: readonly PrivateCommit[];
  branchesScannedCount: number;
  syncedProjectsCount: number;
  truncatedByRateLimit: boolean;
  failedProjectSlugs: readonly AuthorizedPrivateProjectSlug[];
  nowIso: string;
  maxPagesPerBranch: number;
  maxBranchesPerRepo: number;
  maxBranchListPagesPerRun: number;
  extraLimitations?: readonly string[];
}): PrivateActivitySnapshot {
  const dedupedCommits = deduplicatePrivateCommits(params.commits);
  const calendar = buildVerifiedPrivateCalendar(dedupedCommits, params.nowIso);

  const incompleteBackfillProjects: AuthorizedPrivateProjectSlug[] = [];

  const projects: PrivateProjectSummary[] = params.enabledSpecs.map((spec) => {
    const projectCommits = dedupedCommits.filter((c) => c.projectSlug === spec.projectSlug);
    const approvedCount = projectCommits.filter((c) => c.headlineStatus === 'approved').length;
    const withheldCount = projectCommits.length - approvedCount;
    const outcome = params.projectOutcomes.get(spec.projectSlug) ?? {
      syncStatus: params.status,
      backfillComplete: false,
      branchesListComplete: false,
      branchCoverage: []
    };

    if (!outcome.backfillComplete || !outcome.branchesListComplete) {
      incompleteBackfillProjects.push(spec.projectSlug);
    }

    return {
      projectSlug: spec.projectSlug,
      displayName: spec.displayName,
      visibility: 'private',
      commitCount: projectCommits.length,
      approvedHeadlinesCount: approvedCount,
      withheldHeadlinesCount: withheldCount,
      latestCommitAt: projectCommits[0]?.authoredAt ?? null,
      oldestCommitAt: projectCommits[projectCommits.length - 1]?.authoredAt ?? null,
      backfillComplete: outcome.backfillComplete,
      branchesListComplete: outcome.branchesListComplete,
      branchCoverage: [...outcome.branchCoverage].sort((a, b) =>
        a.branchId.localeCompare(b.branchId)
      ),
      syncStatus: outcome.syncStatus
    };
  });

  const approvedHeadlines = dedupedCommits.filter((c) => c.headlineStatus === 'approved').length;
  const withheldHeadlines = dedupedCommits.length - approvedHeadlines;

  const limitations: string[] = [
    `Authorized strictly for ${params.enabledSpecs.map((s) => s.displayName).join(', ') || 'none'} using an isolated read-only credential.`,
    'Collects only commits with verified GitHub user attribution (@ademkrks); unidentified commits are never attributed to the owner.',
    'Publishes strictly allowlisted metadata (approved display name, timestamps, short SHAs, counts, and explicitly approved headlines). Unapproved headlines remain withheld.',
    `Bounded per-run limits: up to ${params.maxBranchListPagesPerRun} branch-list pages, up to ${params.maxBranchesPerRepo} active branch scans per project, and up to ${params.maxPagesPerBranch} commit pages per branch per pass; discovery and backfill resume across runs using strictly opaque identifiers without exposing branch names.`
  ];
  if (incompleteBackfillProjects.length > 0) {
    limitations.push(
      `Historical backfill or branch coverage is currently incomplete for: ${incompleteBackfillProjects.join(', ')}. Subsequent sync runs will continue bounded per-branch backfill before marking complete.`
    );
  }
  if (params.truncatedByRateLimit) {
    limitations.push(
      'Private synchronization encountered GitHub API rate limits and preserved previously verified historical records.'
    );
  }
  if (params.extraLimitations) {
    limitations.push(...params.extraLimitations);
  }

  return PrivateActivitySnapshotSchema.parse({
    status: params.status,
    lastSuccessfulSyncAt: params.lastSuccessfulSyncAt,
    projects,
    commits: dedupedCommits,
    calendar,
    coverage: {
      authorizedProjectsCount: params.enabledSpecs.length,
      syncedProjectsCount: params.syncedProjectsCount,
      branchesScannedCount: params.branchesScannedCount,
      truncatedByRateLimit: params.truncatedByRateLimit,
      incompleteBackfillProjects: Array.from(new Set(incompleteBackfillProjects)).sort(),
      failedProjectSlugs: Array.from(new Set(params.failedProjectSlugs)).sort(),
      limitations
    },
    stats: {
      authorizedProjects: params.enabledSpecs.length,
      totalCommits: dedupedCommits.length,
      approvedHeadlines,
      withheldHeadlines
    }
  });
}

/**
 * Synchronizes strictly allowlisted private repositories using an isolated private transport.
 * - Validates EVERY outgoing request and pagination link (strict path validation + encoded query support
 *   for slash-separated branch names like `feature/example`).
 * - Enforces fail-closed explicit opaque-ID headline approval and immediate revocation.
 * - Tracks independent opaque per-branch coverage (`br_<16hex>`) so branches with distinct date
 *   ranges, newly discovered branches, and capped incremental syncs never skip commits or falsely
 *   report complete coverage.
 */
export async function fetchAuthorizedPrivateActivity(
  options: FetchPrivateSyncOptions
): Promise<FetchPrivateSyncOutput> {
  const {
    username,
    privateTransport,
    previousPrivateActivity,
    previousCheckpoints,
    previousDiscovery,
    policy = DEFAULT_PRIVATE_PUBLICATION_POLICY,
    nowIso = new Date().toISOString(),
    perPage: rawPerPage = 100,
    branchPerPage: rawBranchPerPage = 100,
    maxPagesPerBranch = 5,
    maxBranchesPerRepo = 8,
    maxBranchListPagesPerRun = 5,
    incrementalOverlapMs = 24 * 60 * 60 * 1000,
    requestedRepoFullNames
  } = options;

  const perPage = Math.max(1, Math.min(100, Math.floor(rawPerPage)));
  const branchPerPage = Math.max(1, Math.min(100, Math.floor(rawBranchPerPage)));
  const safeSinceIso = (iso: string): string =>
    new Date(Date.parse(iso) - Math.max(0, incrementalOverlapMs)).toISOString();

  const rejectedUnauthorizedRepos: string[] = [];
  let rejectedPaginationLinksCount = 0;

  let targetSpecs: AuthorizedPrivateRepoSpec[];
  if (requestedRepoFullNames) {
    const allowed: AuthorizedPrivateRepoSpec[] = [];
    for (const candidate of requestedRepoFullNames) {
      const resolved = resolveAuthorizedPrivateRepo(candidate, policy);
      if (!resolved) {
        rejectedUnauthorizedRepos.push(candidate);
      } else if (!allowed.some((s) => s.projectSlug === resolved.projectSlug)) {
        allowed.push(resolved);
      }
    }
    targetSpecs = allowed;
  } else {
    targetSpecs = getEnabledPrivateRepos(policy);
  }

  // Always re-evaluate ALL retained commits against current policy (revocations, exclusions, allowlist)
  // BEFORE checking transport availability so revocations take effect even when credentials are missing!
  const retainedCommits = reconcileAllowedCommits(previousPrivateActivity, policy);
  const prevSummaryBySlug = new Map<AuthorizedPrivateProjectSlug, PrivateProjectSummary>(
    (previousPrivateActivity?.projects ?? []).map((p) => [p.projectSlug, p])
  );
  const nextCheckpoints = cloneCheckpointsForAllowedProjects(previousCheckpoints, policy);
  const nextDiscovery = cloneDiscoveryForAllowedProjects(previousDiscovery, policy);

  if (targetSpecs.length === 0) {
    return {
      privateActivity: buildPrivateActivityOutput({
        status: privateTransport ? 'ok' : 'unconfigured',
        lastSuccessfulSyncAt: privateTransport
          ? nowIso
          : (previousPrivateActivity?.lastSuccessfulSyncAt ?? null),
        enabledSpecs: [],
        projectOutcomes: new Map(),
        commits: [],
        branchesScannedCount: 0,
        syncedProjectsCount: 0,
        truncatedByRateLimit: false,
        failedProjectSlugs: [],
        nowIso,
        maxPagesPerBranch,
        maxBranchesPerRepo,
        maxBranchListPagesPerRun,
        extraLimitations: [
          'No private repositories are currently enabled in the publication allowlist.'
        ]
      }),
      nextCheckpoints: createEmptyPrivateSyncCheckpoints(),
      nextDiscovery: createEmptyPrivateSyncDiscovery(),
      rejectedUnauthorizedRepos,
      rejectedPaginationLinksCount,
      hadTransientError: false
    };
  }

  if (!privateTransport) {
    const hasRetainedHistory =
      retainedCommits.length > 0 ||
      Boolean(previousPrivateActivity && previousPrivateActivity.lastSuccessfulSyncAt !== null);

    if (!hasRetainedHistory && targetSpecs.length === 3) {
      return {
        privateActivity: createEmptyPrivateActivity('unconfigured', nowIso),
        nextCheckpoints,
        nextDiscovery,
        rejectedUnauthorizedRepos,
        rejectedPaginationLinksCount,
        hadTransientError: false
      };
    }

    const unconfiguredOutcomes = new Map<AuthorizedPrivateProjectSlug, ProjectSyncOutcome>(
      targetSpecs.map((spec) => {
        const prev = prevSummaryBySlug.get(spec.projectSlug);
        return [
          spec.projectSlug,
          {
            syncStatus: 'unconfigured',
            backfillComplete: prev?.backfillComplete ?? false,
            branchesListComplete: prev?.branchesListComplete ?? false,
            branchCoverage: prev?.branchCoverage ?? []
          }
        ];
      })
    );

    return {
      privateActivity: buildPrivateActivityOutput({
        status: 'unconfigured',
        lastSuccessfulSyncAt: previousPrivateActivity?.lastSuccessfulSyncAt ?? null,
        enabledSpecs: targetSpecs,
        projectOutcomes: unconfiguredOutcomes,
        commits: retainedCommits,
        branchesScannedCount: 0,
        syncedProjectsCount: 0,
        truncatedByRateLimit: false,
        failedProjectSlugs: [],
        nowIso,
        maxPagesPerBranch,
        maxBranchesPerRepo,
        maxBranchListPagesPerRun,
        extraLimitations: [
          'Private project synchronization is not yet enabled; policy revocations were applied and previously verified metadata was preserved.'
        ]
      }),
      nextCheckpoints,
      nextDiscovery,
      rejectedUnauthorizedRepos,
      rejectedPaginationLinksCount,
      hadTransientError: false
    };
  }

  const allCommits: PrivateCommit[] = [...retainedCommits];
  const projectOutcomes = new Map<AuthorizedPrivateProjectSlug, ProjectSyncOutcome>();
  const failedProjectSlugs: AuthorizedPrivateProjectSlug[] = [];
  let branchesScannedCount = 0;
  let syncedProjectsCount = 0;
  let truncatedByRateLimit = false;
  let hadTransientError = false;
  let authFailedCount = 0;

  async function requestValidatedPrivate<T>(
    rawEndpoint: string,
    spec: AuthorizedPrivateRepoSpec,
    kind: PrivateEndpointKind
  ) {
    const validatedEndpoint = validatePrivateApiEndpoint(
      rawEndpoint,
      spec,
      kind,
      kind === 'commits' ? username : undefined
    );
    return privateTransport!.request<T>(validatedEndpoint);
  }

  for (const spec of targetSpecs) {
    const prevSummary = prevSummaryBySlug.get(spec.projectSlug);
    const prevCheckpointMap = new Map<string, PrivateBranchCheckpoint>();

    // Seed from public branchCoverage first, then overlay richer internal checkpoints when available
    for (const cov of prevSummary?.branchCoverage ?? []) {
      prevCheckpointMap.set(cov.branchId, fallbackCheckpointFromCoverage(cov));
    }
    for (const cp of nextCheckpoints[spec.projectSlug] ?? []) {
      prevCheckpointMap.set(cp.branchId, { ...cp });
    }

    if (truncatedByRateLimit) {
      projectOutcomes.set(spec.projectSlug, {
        syncStatus: 'partial',
        backfillComplete: prevSummary?.backfillComplete ?? false,
        branchesListComplete: prevSummary?.branchesListComplete ?? false,
        branchCoverage: prevSummary?.branchCoverage ?? []
      });
      failedProjectSlugs.push(spec.projectSlug);
      continue;
    }

    // Step 1: Verify exact authorized repo exists and is accessible
    let defaultBranch: string;
    try {
      const repoRes = await requestValidatedPrivate<unknown>(
        `/repos/${spec.owner}/${spec.repo}`,
        spec,
        'repo'
      );
      const parsedRepo = PrivateApiRepoCheckSchema.safeParse(repoRes.data);
      if (
        !parsedRepo.success ||
        parsedRepo.data.full_name.toLowerCase() !== spec.fullName.toLowerCase()
      ) {
        hadTransientError = true;
        projectOutcomes.set(spec.projectSlug, {
          syncStatus: 'failed',
          backfillComplete: prevSummary?.backfillComplete ?? false,
          branchesListComplete: prevSummary?.branchesListComplete ?? false,
          branchCoverage: prevSummary?.branchCoverage ?? []
        });
        failedProjectSlugs.push(spec.projectSlug);
        continue;
      }
      defaultBranch = parsedRepo.data.default_branch ?? 'main';
      if (typeof repoRes.rateLimitRemaining === 'number' && repoRes.rateLimitRemaining <= 2) {
        truncatedByRateLimit = true;
      }
    } catch (err: unknown) {
      if (err instanceof GitHubApiError) {
        if (err.isRateLimited) {
          truncatedByRateLimit = true;
          hadTransientError = true;
          projectOutcomes.set(spec.projectSlug, {
            syncStatus: 'partial',
            backfillComplete: prevSummary?.backfillComplete ?? false,
            branchesListComplete: prevSummary?.branchesListComplete ?? false,
            branchCoverage: prevSummary?.branchCoverage ?? []
          });
          failedProjectSlugs.push(spec.projectSlug);
          continue;
        }
        if (err.status === 401 || err.status === 403 || err.status === 404) {
          authFailedCount += 1;
          hadTransientError = true;
          projectOutcomes.set(spec.projectSlug, {
            syncStatus: 'unavailable',
            backfillComplete: prevSummary?.backfillComplete ?? false,
            branchesListComplete: prevSummary?.branchesListComplete ?? false,
            branchCoverage: prevSummary?.branchCoverage ?? []
          });
          failedProjectSlugs.push(spec.projectSlug);
          continue;
        }
      }
      hadTransientError = true;
      projectOutcomes.set(spec.projectSlug, {
        syncStatus: 'failed',
        backfillComplete: prevSummary?.backfillComplete ?? false,
        branchesListComplete: prevSummary?.branchesListComplete ?? false,
        branchCoverage: prevSummary?.branchCoverage ?? []
      });
      failedProjectSlugs.push(spec.projectSlug);
      continue;
    }

    // Step 2: Resumable, bounded multi-page branch discovery in memory only
    // (raw branch names and 40-char tip SHAs are NEVER persisted or published)
    interface DiscoveredBranch {
      name: string;
      branchId: string;
      tipSha: string | null;
      tipId: string | null;
    }

    const prevDiscovery: PrivateProjectDiscoveryState =
      nextDiscovery[spec.projectSlug] ?? createEmptyPrivateProjectDiscoveryState();
    const defaultBranchId = computeOpaqueBranchId(spec.projectSlug, defaultBranch);

    const discoveredById = new Map<string, DiscoveredBranch>();
    const resumingBranchList =
      prevDiscovery.nextBranchListPage !== null && prevDiscovery.nextBranchListPage > 1;
    const sweepObserved = new Set<string>(
      resumingBranchList ? prevDiscovery.sweepObservedBranchIds : []
    );
    const cycleScannedSet = new Set<string>(prevDiscovery.cycleScannedBranchIds);

    let branchListSweepFinished = false;
    let branchListDrifted = false;
    let branchListHadError = false;
    let branchListBoundaryVerified = resumingBranchList
      ? prevDiscovery.branchListBoundaryVerified
      : true;
    let nextBranchListPageCursor: number | null = prevDiscovery.nextBranchListPage;
    let lastBranchPageHash: string | null = prevDiscovery.branchListBoundaryPageHash;
    let lastBranchPageTailId: string | null = prevDiscovery.branchListBoundaryTailId;
    let completedBranchSetHash: string | null = prevDiscovery.lastCompletedBranchSetHash;

    if (!truncatedByRateLimit) {
      const startBranchPage = prevDiscovery.nextBranchListPage ?? 1;
      const useBranchWitnessOverlap =
        resumingBranchList &&
        prevDiscovery.branchListBoundaryPageHash !== null &&
        maxBranchListPagesPerRun >= 2;
      const effectiveBranchStartPage = useBranchWitnessOverlap
        ? startBranchPage - 1
        : startBranchPage;
      const canVerifyBranchBoundaryThisRun = !resumingBranchList || useBranchWitnessOverlap;

      let currentBranchPage = effectiveBranchStartPage;
      let nextBranchEndpoint: string | null =
        effectiveBranchStartPage > 1
          ? `/repos/${spec.owner}/${spec.repo}/branches?per_page=${branchPerPage}&page=${effectiveBranchStartPage}`
          : `/repos/${spec.owner}/${spec.repo}/branches?per_page=${branchPerPage}`;
      let branchPagesCompleted = 0;

      while (nextBranchEndpoint && branchPagesCompleted < maxBranchListPagesPerRun) {
        try {
          const branchRes = await requestValidatedPrivate<unknown>(
            nextBranchEndpoint,
            spec,
            'branches'
          );
          if (
            typeof branchRes.rateLimitRemaining === 'number' &&
            branchRes.rateLimitRemaining <= 2
          ) {
            truncatedByRateLimit = true;
          }

          const parsedBranches = z.array(PrivateApiBranchSchema).safeParse(branchRes.data);
          if (!parsedBranches.success) {
            hadTransientError = true;
            branchListHadError = true;
            nextBranchListPageCursor = currentBranchPage;
            break;
          }

          branchPagesCompleted += 1;
          const pageBranchIds: string[] = [];

          for (const b of parsedBranches.data) {
            const bId = computeOpaqueBranchId(spec.projectSlug, b.name);
            const tipSha = b.commit?.sha ? b.commit.sha.toLowerCase() : null;
            const tipId = tipSha ? computeOpaquePrivateCommitId(spec.projectSlug, tipSha) : null;
            pageBranchIds.push(bId);
            sweepObserved.add(bId);
            discoveredById.set(bId, { name: b.name, branchId: bId, tipSha, tipId });
          }

          const currentPageHash =
            pageBranchIds.length > 0 ? computeBranchPageHash(pageBranchIds) : null;
          const currentPageTail =
            pageBranchIds.length > 0 ? (pageBranchIds[pageBranchIds.length - 1] ?? null) : null;

          // Verify branch-list pagination stability when resuming from page > 1
          if (branchPagesCompleted === 1 && resumingBranchList) {
            if (useBranchWitnessOverlap) {
              if (currentPageHash !== prevDiscovery.branchListBoundaryPageHash) {
                branchListDrifted = true;
              }
            } else if (
              prevDiscovery.branchListBoundaryTailId &&
              pageBranchIds.includes(prevDiscovery.branchListBoundaryTailId)
            ) {
              branchListDrifted = true;
            }
          }

          if (branchListDrifted) {
            // Branch list shifted mid-sweep (branch created/deleted/renamed):
            // keep branches seen on this page, restart branch listing cleanly at page 1 next run
            nextBranchListPageCursor = 1;
            lastBranchPageHash = null;
            lastBranchPageTailId = null;
            branchListBoundaryVerified = true;
            break;
          }

          lastBranchPageHash = currentPageHash;
          lastBranchPageTailId = currentPageTail;
          branchListBoundaryVerified = branchListBoundaryVerified && canVerifyBranchBoundaryThisRun;

          const nextBranchLink = extractAuthorizedPrivateNextPage(
            branchRes.linkHeader,
            spec,
            'branches'
          );
          if (nextBranchLink.status === 'invalid') {
            rejectedPaginationLinksCount += 1;
            hadTransientError = true;
            branchListHadError = true;
            nextBranchListPageCursor = currentBranchPage + 1;
            break;
          }

          if (nextBranchLink.status === 'none') {
            if (branchListBoundaryVerified) {
              branchListSweepFinished = true;
              nextBranchListPageCursor = null;
              lastBranchPageHash = null;
              lastBranchPageTailId = null;
              completedBranchSetHash = computeBranchSetHash(Array.from(sweepObserved).sort());
            } else {
              // Single-page branch budget without witness overlap cannot guarantee drift-free pagination;
              // keep partial status and restart cleanly on next run
              nextBranchListPageCursor = 1;
              lastBranchPageHash = null;
              lastBranchPageTailId = null;
              branchListBoundaryVerified = true;
            }
            nextBranchEndpoint = null;
            break;
          }

          const parsedNextBranchUrl = new URL(nextBranchLink.endpoint, 'https://api.github.com');
          const explicitBranchPage = Number.parseInt(
            parsedNextBranchUrl.searchParams.get('page') ?? '',
            10
          );
          const resolvedNextBranchPage =
            Number.isFinite(explicitBranchPage) && explicitBranchPage > currentBranchPage
              ? explicitBranchPage
              : currentBranchPage + 1;

          nextBranchListPageCursor = resolvedNextBranchPage;

          if (truncatedByRateLimit) {
            break;
          }

          currentBranchPage = resolvedNextBranchPage;
          nextBranchEndpoint = nextBranchLink.endpoint;
        } catch (err: unknown) {
          if (err instanceof GitHubApiError && err.isRateLimited) {
            truncatedByRateLimit = true;
          }
          hadTransientError = true;
          branchListHadError = true;
          nextBranchListPageCursor = currentBranchPage;
          break;
        }
      }
    }

    // Always ensure default branch is available in-memory if branch listing failed on page 1
    if (discoveredById.size === 0) {
      discoveredById.set(defaultBranchId, {
        name: defaultBranch,
        branchId: defaultBranchId,
        tipSha: null,
        tipId: null
      });
    }

    // Step 3: Independent, resumable per-branch reconciliation using opaque IDs (`br_<16hex>`)
    // with starvation-free bounded scheduling, branch deletion/rename reconciliation,
    // immutable tip anchoring, force-push detection, and witness-overlap boundary verification
    const nextCheckpointMap = new Map<string, PrivateBranchCheckpoint>(prevCheckpointMap);

    // Reconcile branch deletions & renames ONLY after a full, drift-free `/branches` sweep completes!
    // Existing verified commits in `allCommits` are NEVER deleted when a branch is deleted or renamed.
    if (branchListSweepFinished && !branchListHadError && !branchListDrifted) {
      for (const existingBranchId of Array.from(nextCheckpointMap.keys())) {
        if (!sweepObserved.has(existingBranchId)) {
          nextCheckpointMap.delete(existingBranchId);
          cycleScannedSet.delete(existingBranchId);
        }
      }
    }

    let projectHadPartialOrError =
      !branchListSweepFinished || branchListHadError || branchListDrifted;
    let allDiscoveredBranchesComplete = true;

    interface CommitPassOptions {
      since: string | null;
      until: string | null;
      startPage: number;
      stopAtCommitId: string | null;
      pageBudget: number;
      expectedWitnessPageHash?: string | null;
      previousBoundaryTailId?: string | null;
    }

    interface CommitPassResult {
      completedInterval: boolean;
      hadError: boolean;
      pagesCompleted: number;
      hasNextPage: boolean;
      reachedStopCommit: boolean;
      boundaryDrifted: boolean;
      nextPage: number | null;
      oldestObserved: string | null;
      newestObserved: string | null;
      firstCommitId: string | null;
      lastPageHash: string | null;
      lastPageTailId: string | null;
    }

    const scanCommitPass = async (
      commitRef: string,
      passOptions: CommitPassOptions
    ): Promise<CommitPassResult> => {
      const queryParts = [
        `sha=${encodeURIComponent(commitRef)}`,
        `author=${encodeURIComponent(username)}`,
        `per_page=${perPage}`
      ];
      if (passOptions.until) {
        queryParts.push(`until=${encodeURIComponent(passOptions.until)}`);
      }
      if (passOptions.since) {
        queryParts.push(`since=${encodeURIComponent(passOptions.since)}`);
      }
      if (passOptions.startPage > 1) {
        queryParts.push(`page=${passOptions.startPage}`);
      }

      let nextEndpoint: string | null =
        `/repos/${spec.owner}/${spec.repo}/commits?${queryParts.join('&')}`;
      let currentPage = passOptions.startPage;
      let pagesCompleted = 0;
      let oldestObserved: string | null = null;
      let newestObserved: string | null = null;
      let firstCommitId: string | null = null;
      let lastPageHash: string | null = null;
      let lastPageTailId: string | null = null;
      let reachedStopCommit = false;
      let boundaryDrifted = false;

      while (nextEndpoint && pagesCompleted < passOptions.pageBudget) {
        try {
          const commitsRes = await requestValidatedPrivate<unknown>(nextEndpoint, spec, 'commits');
          if (
            typeof commitsRes.rateLimitRemaining === 'number' &&
            commitsRes.rateLimitRemaining <= 2
          ) {
            truncatedByRateLimit = true;
          }

          const parsedCommits = z.array(PrivateApiCommitSchema).safeParse(commitsRes.data);
          if (!parsedCommits.success) {
            hadTransientError = true;
            return {
              completedInterval: false,
              hadError: true,
              pagesCompleted,
              hasNextPage: true,
              reachedStopCommit,
              boundaryDrifted,
              nextPage: currentPage,
              oldestObserved,
              newestObserved,
              firstCommitId,
              lastPageHash,
              lastPageTailId
            };
          }

          pagesCompleted += 1;
          const pageOpaqueIds: string[] = [];

          for (const rawCommit of parsedCommits.data) {
            const fullSha = rawCommit.sha.toLowerCase();
            const opaqueId = computeOpaquePrivateCommitId(spec.projectSlug, fullSha);
            pageOpaqueIds.push(opaqueId);

            if (firstCommitId === null && pagesCompleted === 1) {
              firstCommitId = opaqueId;
            }
            if (passOptions.stopAtCommitId && opaqueId === passOptions.stopAtCommitId) {
              reachedStopCommit = true;
            }

            const authoredAt = rawCommit.commit.author?.date ?? rawCommit.commit.committer?.date;
            if (!authoredAt) continue;

            // Track observed timestamps on this branch regardless of attribution for accurate cursoring
            oldestObserved = minIso(oldestObserved, authoredAt);
            newestObserved = maxIso(newestObserved, authoredAt);

            // Strict verified attribution: NEVER assume unidentified commits belong to owner
            const verifiedLogin = rawCommit.author?.login;
            if (!verifiedLogin || verifiedLogin.toLowerCase() !== username.toLowerCase()) {
              continue;
            }

            if (isCommitExcludedByPolicy(opaqueId, policy)) {
              continue;
            }

            const evaluated = evaluatePrivateCommitHeadline(
              rawCommit.commit.message,
              opaqueId,
              policy
            );

            allCommits.push({
              id: opaqueId,
              commitFingerprint: computeCommitFingerprint(fullSha),
              projectSlug: spec.projectSlug,
              projectDisplayName: spec.displayName,
              shortSha: fullSha.slice(0, 7),
              authoredAt,
              headline: evaluated.headline,
              headlineStatus: evaluated.headlineStatus
            });
          }

          const currentPageHash =
            pageOpaqueIds.length > 0 ? computeBoundaryPageHash(pageOpaqueIds) : null;
          const currentPageTail =
            pageOpaqueIds.length > 0 ? (pageOpaqueIds[pageOpaqueIds.length - 1] ?? null) : null;

          // Verify cross-run boundary stability on the first page of a resumed recovery pass
          if (pagesCompleted === 1) {
            if (passOptions.expectedWitnessPageHash) {
              if (currentPageHash !== passOptions.expectedWitnessPageHash) {
                boundaryDrifted = true;
              }
            } else if (
              passOptions.previousBoundaryTailId &&
              pageOpaqueIds.includes(passOptions.previousBoundaryTailId)
            ) {
              // Previous page's tail shifted right into the next page -> boundary mutation detected!
              boundaryDrifted = true;
            }
          }

          lastPageHash = currentPageHash;
          lastPageTailId = currentPageTail;

          if (reachedStopCommit) {
            return {
              completedInterval: true,
              hadError: false,
              pagesCompleted,
              hasNextPage: false,
              reachedStopCommit: true,
              boundaryDrifted,
              nextPage: null,
              oldestObserved,
              newestObserved,
              firstCommitId,
              lastPageHash,
              lastPageTailId
            };
          }

          const nextPageRes = extractAuthorizedPrivateNextPage(
            commitsRes.linkHeader,
            spec,
            'commits',
            username
          );
          if (nextPageRes.status === 'invalid') {
            rejectedPaginationLinksCount += 1;
            hadTransientError = true;
            return {
              completedInterval: false,
              hadError: true,
              pagesCompleted,
              hasNextPage: true,
              reachedStopCommit: false,
              boundaryDrifted,
              nextPage: currentPage + 1,
              oldestObserved,
              newestObserved,
              firstCommitId,
              lastPageHash,
              lastPageTailId
            };
          }
          if (nextPageRes.status === 'none') {
            return {
              completedInterval: true,
              hadError: false,
              pagesCompleted,
              hasNextPage: false,
              reachedStopCommit: false,
              boundaryDrifted,
              nextPage: null,
              oldestObserved,
              newestObserved,
              firstCommitId,
              lastPageHash,
              lastPageTailId
            };
          }

          const parsedNextUrl = new URL(nextPageRes.endpoint, 'https://api.github.com');
          const explicitPage = Number.parseInt(parsedNextUrl.searchParams.get('page') ?? '', 10);
          const resolvedNextPage =
            Number.isFinite(explicitPage) && explicitPage > currentPage
              ? explicitPage
              : currentPage + 1;

          if (truncatedByRateLimit) {
            return {
              completedInterval: false,
              hadError: true,
              pagesCompleted,
              hasNextPage: true,
              reachedStopCommit: false,
              boundaryDrifted,
              nextPage: resolvedNextPage,
              oldestObserved,
              newestObserved,
              firstCommitId,
              lastPageHash,
              lastPageTailId
            };
          }

          currentPage = resolvedNextPage;
          nextEndpoint = nextPageRes.endpoint;
        } catch (err: unknown) {
          if (err instanceof GitHubApiError && err.isRateLimited) {
            truncatedByRateLimit = true;
          }
          hadTransientError = true;
          return {
            completedInterval: false,
            hadError: true,
            pagesCompleted,
            hasNextPage: true,
            reachedStopCommit,
            boundaryDrifted,
            nextPage: currentPage,
            oldestObserved,
            newestObserved,
            firstCommitId,
            lastPageHash,
            lastPageTailId
          };
        }
      }

      return {
        completedInterval: false,
        hadError: false,
        pagesCompleted,
        hasNextPage: true,
        reachedStopCommit: false,
        boundaryDrifted,
        nextPage: currentPage,
        oldestObserved,
        newestObserved,
        firstCommitId,
        lastPageHash,
        lastPageTailId
      };
    };

    // Classify discovered branches into O(1) verified unchanged-tip fast-path vs active scan queue
    // so branches beyond `maxBranchesPerRepo` are never starved across successive runs.
    const activeBranchesQueue: Array<{ branch: DiscoveredBranch; priority: number }> = [];

    for (const branchInfo of discoveredById.values()) {
      const prev = nextCheckpointMap.get(branchInfo.branchId);
      const isFullyReconciled =
        prev !== undefined &&
        prev.backfillComplete &&
        !prev.lastIncrementalTruncated &&
        !prev.needsHeadVerification &&
        prev.recoveryNextPage === null &&
        prev.recoveryBoundaryVerified;
      const tipUnchanged =
        branchInfo.tipId !== null &&
        prev?.lastObservedTipId !== null &&
        prev?.lastObservedTipId !== undefined &&
        branchInfo.tipId === prev.lastObservedTipId;
      const canFastPathUnchanged =
        isFullyReconciled &&
        tipUnchanged &&
        (cycleScannedSet.has(branchInfo.branchId) ||
          prevDiscovery.lastCompletedBranchSetHash !== null);

      if (canFastPathUnchanged) {
        cycleScannedSet.add(branchInfo.branchId);
        continue;
      }

      // Priority:
      // 0 = active in-progress commit recovery (finish started recovery first)
      // 1 = unvisited/incomplete branch in current cycle (eliminates starvation of branches > maxBranchesPerRepo)
      // 2 = default branch
      // 3 = already-backfilled branch whose tip changed or lacks tip SHA
      let priority = 3;
      if (prev && prev.recoveryNextPage !== null) {
        priority = 0;
      } else if (!prev || !prev.backfillComplete || !cycleScannedSet.has(branchInfo.branchId)) {
        priority = 1;
      } else if (branchInfo.branchId === defaultBranchId) {
        priority = 2;
      }
      activeBranchesQueue.push({ branch: branchInfo, priority });
    }

    activeBranchesQueue.sort(
      (a, b) => a.priority - b.priority || a.branch.branchId.localeCompare(b.branch.branchId)
    );

    const branchesToScanThisRun = activeBranchesQueue
      .slice(0, maxBranchesPerRepo)
      .map((item) => item.branch);
    const deferredBranches = activeBranchesQueue
      .slice(maxBranchesPerRepo)
      .map((item) => item.branch);

    for (const deferred of deferredBranches) {
      if (!nextCheckpointMap.has(deferred.branchId)) {
        nextCheckpointMap.set(deferred.branchId, emptyBranchCheckpoint(deferred.branchId));
      }
      projectHadPartialOrError = true;
      allDiscoveredBranchesComplete = false;
    }

    for (const branchInfo of branchesToScanThisRun) {
      const branch = branchInfo.name;
      const branchId = branchInfo.branchId;
      const prev = nextCheckpointMap.get(branchId);
      const branchTipSha = branchInfo.tipSha;
      const currentTipId = branchInfo.tipId;
      // Pin in-memory API traversal to immutable branch tip SHA when available (never persisted!)
      const commitQueryRef = branchTipSha ?? branch;

      if (truncatedByRateLimit) {
        projectHadPartialOrError = true;
        allDiscoveredBranchesComplete = false;
        nextCheckpointMap.set(branchId, prev ?? emptyBranchCheckpoint(branchId));
        break;
      }

      branchesScannedCount += 1;

      const hasActiveRecovery =
        prev !== undefined &&
        prev.recoveryNextPage !== null &&
        (prev.recoveryUpperBoundAt !== null || prev.recoveryNextPage === 1);

      const canRunIncrementalOrHeadVerify =
        !hasActiveRecovery &&
        prev !== undefined &&
        (prev.backfillComplete || prev.needsHeadVerification) &&
        !prev.lastIncrementalTruncated &&
        prev.latestCommitAt !== null &&
        Number.isFinite(Date.parse(prev.latestCommitAt));

      if (hasActiveRecovery && prev && prev.recoveryNextPage !== null) {
        // MODE 1: Resumable recovery sweep with immutable tip anchoring & witness-overlap boundary check
        const tipChangedMidRecovery =
          currentTipId !== null &&
          prev.recoveryAnchorTipId !== null &&
          currentTipId !== prev.recoveryAnchorTipId;

        if (tipChangedMidRecovery) {
          // Branch history mutated mid-recovery (concurrent push, merge import, or force-push)!
          // Do NOT trust offset `prev.recoveryNextPage` on the mutated DAG; restart a clean sweep
          // from page 1 pinned to the new immutable tip SHA while preserving the safe lower watermark!
          const restartPass = await scanCommitPass(commitQueryRef, {
            since: prev.recoveryLowerBoundAt,
            until: null,
            startPage: 1,
            stopAtCommitId: prev.reconciledHeadCommitId,
            pageBudget: maxPagesPerBranch
          });

          if (restartPass.hadError && restartPass.pagesCompleted === 0) {
            projectHadPartialOrError = true;
            allDiscoveredBranchesComplete = false;
            nextCheckpointMap.set(branchId, {
              ...prev,
              backfillComplete: false,
              recoveryNextPage: 1,
              recoveryUpperBoundAt: null,
              recoveryAnchorTipId: currentTipId,
              recoveryBoundaryPageHash: null,
              recoveryBoundaryTailId: null,
              recoveryBoundaryVerified: true
            });
          } else if (restartPass.completedInterval) {
            const promotedLatest = maxIso(prev.latestCommitAt, restartPass.newestObserved);
            nextCheckpointMap.set(branchId, {
              ...emptyBranchCheckpoint(branchId),
              backfillComplete: true,
              oldestCommitAt: minIso(prev.oldestCommitAt, restartPass.oldestObserved),
              latestCommitAt: promotedLatest,
              reconciledHeadCommitId:
                restartPass.firstCommitId ?? currentTipId ?? prev.reconciledHeadCommitId,
              lastObservedTipId: currentTipId
            });
            cycleScannedSet.add(branchId);
          } else {
            projectHadPartialOrError = true;
            allDiscoveredBranchesComplete = false;
            nextCheckpointMap.set(branchId, {
              ...prev,
              backfillComplete: false,
              oldestCommitAt: minIso(prev.oldestCommitAt, restartPass.oldestObserved),
              latestCommitAt: prev.latestCommitAt,
              reconciledHeadCommitId: prev.reconciledHeadCommitId,
              needsHeadVerification: true,
              recoveryUpperBoundAt: restartPass.newestObserved ?? nowIso,
              recoveryNextPage: restartPass.nextPage ?? 2,
              recoveryCandidateLatestAt: restartPass.newestObserved,
              recoveryCandidateHeadId: restartPass.firstCommitId ?? currentTipId,
              recoveryAnchorTipId: currentTipId ?? restartPass.firstCommitId,
              recoveryBoundaryPageHash: restartPass.lastPageHash,
              recoveryBoundaryTailId: restartPass.lastPageTailId,
              recoveryBoundaryVerified: true
            });
          }
          continue;
        }

        const isCleanRestartAtPage1 = prev.recoveryNextPage === 1;
        const useWitnessOverlap =
          !isCleanRestartAtPage1 &&
          prev.recoveryNextPage > 1 &&
          prev.recoveryBoundaryPageHash !== null &&
          maxPagesPerBranch >= 2;
        const tipImmutabilityVerified =
          currentTipId !== null &&
          prev.recoveryAnchorTipId !== null &&
          currentTipId === prev.recoveryAnchorTipId;
        const canVerifyBoundaryThisRun =
          isCleanRestartAtPage1 || useWitnessOverlap || tipImmutabilityVerified;

        const effectiveStartPage = useWitnessOverlap
          ? prev.recoveryNextPage - 1
          : prev.recoveryNextPage;

        const recPass = await scanCommitPass(commitQueryRef, {
          since: prev.recoveryLowerBoundAt,
          until: isCleanRestartAtPage1 ? null : prev.recoveryUpperBoundAt,
          startPage: effectiveStartPage,
          stopAtCommitId: prev.reconciledHeadCommitId,
          pageBudget: maxPagesPerBranch,
          expectedWitnessPageHash: useWitnessOverlap ? prev.recoveryBoundaryPageHash : null,
          previousBoundaryTailId:
            !isCleanRestartAtPage1 && !useWitnessOverlap ? prev.recoveryBoundaryTailId : null
        });

        if (recPass.hadError && recPass.pagesCompleted === 0) {
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, { ...prev, backfillComplete: false });
        } else if (recPass.boundaryDrifted) {
          // Boundary witness mismatch or right-shift detected (e.g., same-timestamp insertion mid-history)!
          // All records seen on this run (including newly inserted items) are retained, watermark stays
          // locked, and recovery restarts cleanly from page 1 on the next run instead of skipping items!
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, {
            ...prev,
            backfillComplete: false,
            oldestCommitAt: minIso(prev.oldestCommitAt, recPass.oldestObserved),
            latestCommitAt: prev.latestCommitAt,
            reconciledHeadCommitId: prev.reconciledHeadCommitId,
            needsHeadVerification: true,
            recoveryUpperBoundAt: null,
            recoveryNextPage: 1,
            recoveryCandidateLatestAt: null,
            recoveryCandidateHeadId: null,
            recoveryAnchorTipId: currentTipId ?? prev.recoveryAnchorTipId,
            recoveryBoundaryPageHash: null,
            recoveryBoundaryTailId: null,
            recoveryBoundaryVerified: true
          });
        } else if (recPass.completedInterval) {
          const allBoundariesVerified = prev.recoveryBoundaryVerified && canVerifyBoundaryThisRun;
          const promotedLatest = maxIso(
            prev.latestCommitAt,
            maxIso(
              isCleanRestartAtPage1 ? null : prev.recoveryCandidateLatestAt,
              recPass.newestObserved
            )
          );
          const promotedOldest = minIso(prev.oldestCommitAt, recPass.oldestObserved);
          const promotedHeadId =
            (isCleanRestartAtPage1 ? recPass.firstCommitId : prev.recoveryCandidateHeadId) ??
            currentTipId ??
            prev.reconciledHeadCommitId;

          if (!allBoundariesVerified) {
            // Immutable pagination could NOT be ensured (e.g., single-page cap without immutable branch tip SHA):
            // Explicitly retain partial coverage instead of making an unsupported completeness guarantee!
            projectHadPartialOrError = true;
            allDiscoveredBranchesComplete = false;
            nextCheckpointMap.set(branchId, {
              ...emptyBranchCheckpoint(branchId),
              backfillComplete: false,
              oldestCommitAt: promotedOldest,
              latestCommitAt: prev.latestCommitAt,
              reconciledHeadCommitId: prev.reconciledHeadCommitId,
              lastIncrementalTruncated: prev.lastIncrementalTruncated,
              needsHeadVerification: true,
              recoveryBoundaryVerified: false
            });
          } else {
            const remainingBudget = Math.max(0, maxPagesPerBranch - recPass.pagesCompleted);

            if (remainingBudget > 0 && !truncatedByRateLimit && promotedLatest) {
              const verifySince = safeSinceIso(promotedLatest);
              const headVerify = await scanCommitPass(commitQueryRef, {
                since: verifySince,
                until: null,
                startPage: 1,
                stopAtCommitId: promotedHeadId,
                pageBudget: remainingBudget
              });

              if (headVerify.completedInterval) {
                nextCheckpointMap.set(branchId, {
                  ...emptyBranchCheckpoint(branchId),
                  backfillComplete: true,
                  oldestCommitAt: minIso(promotedOldest, headVerify.oldestObserved),
                  latestCommitAt: maxIso(promotedLatest, headVerify.newestObserved),
                  reconciledHeadCommitId: headVerify.firstCommitId ?? promotedHeadId,
                  lastObservedTipId: currentTipId
                });
                cycleScannedSet.add(branchId);
              } else if (headVerify.pagesCompleted > 0 && headVerify.nextPage !== null) {
                projectHadPartialOrError = true;
                allDiscoveredBranchesComplete = false;
                nextCheckpointMap.set(branchId, {
                  ...emptyBranchCheckpoint(branchId),
                  backfillComplete: false,
                  oldestCommitAt: minIso(promotedOldest, headVerify.oldestObserved),
                  latestCommitAt: promotedLatest,
                  reconciledHeadCommitId: promotedHeadId,
                  lastIncrementalTruncated: true,
                  needsHeadVerification: true,
                  recoveryLowerBoundAt: verifySince,
                  recoveryUpperBoundAt: headVerify.newestObserved ?? nowIso,
                  recoveryNextPage: headVerify.nextPage,
                  recoveryCandidateLatestAt: headVerify.newestObserved,
                  recoveryCandidateHeadId: headVerify.firstCommitId,
                  recoveryAnchorTipId: currentTipId ?? headVerify.firstCommitId,
                  recoveryBoundaryPageHash: headVerify.lastPageHash,
                  recoveryBoundaryTailId: headVerify.lastPageTailId,
                  recoveryBoundaryVerified: true
                });
              } else {
                projectHadPartialOrError = true;
                allDiscoveredBranchesComplete = false;
                nextCheckpointMap.set(branchId, {
                  ...emptyBranchCheckpoint(branchId),
                  backfillComplete: false,
                  oldestCommitAt: promotedOldest,
                  latestCommitAt: promotedLatest,
                  reconciledHeadCommitId: promotedHeadId,
                  needsHeadVerification: true
                });
              }
            } else {
              // Anchored recovery interval exhausted cleanly with verified boundaries; require 1 clean
              // post-recovery head-verification pass on the next run before reporting complete coverage.
              projectHadPartialOrError = true;
              allDiscoveredBranchesComplete = false;
              nextCheckpointMap.set(branchId, {
                ...emptyBranchCheckpoint(branchId),
                backfillComplete: false,
                oldestCommitAt: promotedOldest,
                latestCommitAt: promotedLatest,
                reconciledHeadCommitId: promotedHeadId,
                needsHeadVerification: true
              });
            }
          }
        } else {
          // Still more pages left in recovery interval (or transient error after >=1 page):
          // NEVER advance latestCommitAt or reconciledHeadCommitId; persist boundary witness & nextPage!
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          const nextUpper = isCleanRestartAtPage1
            ? (recPass.newestObserved ?? nowIso)
            : prev.recoveryUpperBoundAt;
          const nextCandidateHead = isCleanRestartAtPage1
            ? (recPass.firstCommitId ?? currentTipId)
            : prev.recoveryCandidateHeadId;
          nextCheckpointMap.set(branchId, {
            branchId,
            backfillComplete: false,
            oldestCommitAt: minIso(prev.oldestCommitAt, recPass.oldestObserved),
            latestCommitAt: prev.latestCommitAt,
            reconciledHeadCommitId: prev.reconciledHeadCommitId,
            lastIncrementalTruncated: prev.lastIncrementalTruncated,
            needsHeadVerification: true,
            recoveryLowerBoundAt: prev.recoveryLowerBoundAt,
            recoveryUpperBoundAt: nextUpper,
            recoveryNextPage: recPass.nextPage ?? prev.recoveryNextPage,
            recoveryCandidateLatestAt: maxIso(
              isCleanRestartAtPage1 ? null : prev.recoveryCandidateLatestAt,
              recPass.newestObserved
            ),
            recoveryCandidateHeadId: nextCandidateHead,
            recoveryAnchorTipId: currentTipId ?? prev.recoveryAnchorTipId ?? nextCandidateHead,
            recoveryBoundaryPageHash: recPass.lastPageHash ?? prev.recoveryBoundaryPageHash,
            recoveryBoundaryTailId: recPass.lastPageTailId ?? prev.recoveryBoundaryTailId,
            lastObservedTipId: prev.lastObservedTipId,
            recoveryBoundaryVerified: prev.recoveryBoundaryVerified && canVerifyBoundaryThisRun
          });
        }
      } else if (canRunIncrementalOrHeadVerify && prev && prev.latestCommitAt) {
        // MODE 2: Incremental sync or post-recovery head verification (with force-push rewrite detection)
        const sinceIso = safeSinceIso(prev.latestCommitAt);
        const incPass = await scanCommitPass(commitQueryRef, {
          since: sinceIso,
          until: null,
          startPage: 1,
          stopAtCommitId: prev.reconciledHeadCommitId,
          pageBudget: maxPagesPerBranch
        });

        const forcePushDetected =
          incPass.completedInterval &&
          !incPass.reachedStopCommit &&
          incPass.pagesCompleted > 0 &&
          currentTipId !== null &&
          prev.lastObservedTipId !== null &&
          currentTipId !== prev.lastObservedTipId &&
          prev.reconciledHeadCommitId !== null;

        if (incPass.hadError && incPass.pagesCompleted === 0) {
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, { ...prev, backfillComplete: false });
        } else if (forcePushDetected) {
          // Force-push / history rewrite detected: branch tip changed and previously reconciled head
          // is no longer reachable in the incremental overlap window! Run bounded full-history backfill
          // pinned to the new tip SHA (or schedule clean full-history recovery on next run).
          const remainingBudget = Math.max(0, maxPagesPerBranch - incPass.pagesCompleted);
          if (remainingBudget > 0 && !truncatedByRateLimit) {
            const rewritePass = await scanCommitPass(commitQueryRef, {
              since: null,
              until: null,
              startPage: 1,
              stopAtCommitId: null,
              pageBudget: remainingBudget
            });
            if (rewritePass.completedInterval) {
              nextCheckpointMap.set(branchId, {
                ...emptyBranchCheckpoint(branchId),
                backfillComplete: true,
                oldestCommitAt: minIso(prev.oldestCommitAt, rewritePass.oldestObserved),
                latestCommitAt: maxIso(prev.latestCommitAt, rewritePass.newestObserved),
                reconciledHeadCommitId:
                  rewritePass.firstCommitId ?? currentTipId ?? prev.reconciledHeadCommitId,
                lastObservedTipId: currentTipId
              });
              cycleScannedSet.add(branchId);
            } else {
              projectHadPartialOrError = true;
              allDiscoveredBranchesComplete = false;
              nextCheckpointMap.set(branchId, {
                ...emptyBranchCheckpoint(branchId),
                backfillComplete: false,
                oldestCommitAt: minIso(prev.oldestCommitAt, rewritePass.oldestObserved),
                latestCommitAt: prev.latestCommitAt,
                reconciledHeadCommitId: null,
                needsHeadVerification: true,
                recoveryLowerBoundAt: null,
                recoveryUpperBoundAt: rewritePass.newestObserved ?? nowIso,
                recoveryNextPage: rewritePass.nextPage ?? 2,
                recoveryCandidateLatestAt: rewritePass.newestObserved,
                recoveryCandidateHeadId: rewritePass.firstCommitId ?? currentTipId,
                recoveryAnchorTipId: currentTipId ?? rewritePass.firstCommitId,
                recoveryBoundaryPageHash: rewritePass.lastPageHash,
                recoveryBoundaryTailId: rewritePass.lastPageTailId,
                lastObservedTipId: prev.lastObservedTipId,
                recoveryBoundaryVerified: true
              });
            }
          } else {
            projectHadPartialOrError = true;
            allDiscoveredBranchesComplete = false;
            nextCheckpointMap.set(branchId, {
              ...emptyBranchCheckpoint(branchId),
              backfillComplete: false,
              oldestCommitAt: prev.oldestCommitAt,
              latestCommitAt: prev.latestCommitAt,
              reconciledHeadCommitId: null,
              needsHeadVerification: true,
              recoveryLowerBoundAt: null,
              recoveryUpperBoundAt: null,
              recoveryNextPage: 1,
              recoveryAnchorTipId: currentTipId,
              lastObservedTipId: prev.lastObservedTipId,
              recoveryBoundaryVerified: true
            });
          }
        } else if (incPass.completedInterval) {
          nextCheckpointMap.set(branchId, {
            ...emptyBranchCheckpoint(branchId),
            backfillComplete: true,
            oldestCommitAt: minIso(prev.oldestCommitAt, incPass.oldestObserved),
            latestCommitAt: maxIso(prev.latestCommitAt, incPass.newestObserved),
            reconciledHeadCommitId: incPass.firstCommitId ?? prev.reconciledHeadCommitId,
            lastObservedTipId: currentTipId
          });
          cycleScannedSet.add(branchId);
        } else {
          // Truncated incremental pass: NEVER advance latestCommitAt or reconciledHeadCommitId!
          // Anchor immutable tip ID + witness boundary hash + fixed window `(sinceIso, newestObserved]`!
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, {
            branchId,
            backfillComplete: false,
            oldestCommitAt: minIso(prev.oldestCommitAt, incPass.oldestObserved),
            latestCommitAt: prev.latestCommitAt,
            reconciledHeadCommitId: prev.reconciledHeadCommitId,
            lastIncrementalTruncated: true,
            needsHeadVerification: true,
            recoveryLowerBoundAt: sinceIso,
            recoveryUpperBoundAt: incPass.newestObserved ?? nowIso,
            recoveryNextPage: incPass.nextPage ?? 2,
            recoveryCandidateLatestAt: incPass.newestObserved,
            recoveryCandidateHeadId: incPass.firstCommitId,
            recoveryAnchorTipId: currentTipId ?? incPass.firstCommitId,
            recoveryBoundaryPageHash: incPass.lastPageHash,
            recoveryBoundaryTailId: incPass.lastPageTailId,
            lastObservedTipId: prev.lastObservedTipId,
            recoveryBoundaryVerified: true
          });
        }
      } else {
        // MODE 3: Initial full historical backfill (new branch or legacy incomplete branch without cursor)
        const initPass = await scanCommitPass(commitQueryRef, {
          since: null,
          until: null,
          startPage: 1,
          stopAtCommitId: null,
          pageBudget: maxPagesPerBranch
        });

        if (initPass.hadError && initPass.pagesCompleted === 0) {
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, prev ?? emptyBranchCheckpoint(branchId));
        } else if (initPass.completedInterval) {
          nextCheckpointMap.set(branchId, {
            ...emptyBranchCheckpoint(branchId),
            backfillComplete: true,
            oldestCommitAt: minIso(prev?.oldestCommitAt ?? null, initPass.oldestObserved),
            latestCommitAt: maxIso(prev?.latestCommitAt ?? null, initPass.newestObserved),
            reconciledHeadCommitId:
              initPass.firstCommitId ?? currentTipId ?? prev?.reconciledHeadCommitId ?? null,
            lastObservedTipId: currentTipId
          });
          cycleScannedSet.add(branchId);
        } else {
          // Initial backfill truncated by page cap: anchor full-history recovery (`recoveryLowerBoundAt: null`)
          // with immutable tip ID & boundary witness hash without advancing authoritative latestCommitAt!
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, {
            branchId,
            backfillComplete: false,
            oldestCommitAt: minIso(prev?.oldestCommitAt ?? null, initPass.oldestObserved),
            latestCommitAt: prev?.latestCommitAt ?? null,
            reconciledHeadCommitId: prev?.reconciledHeadCommitId ?? null,
            lastIncrementalTruncated: false,
            needsHeadVerification: true,
            recoveryLowerBoundAt: null,
            recoveryUpperBoundAt: initPass.newestObserved ?? nowIso,
            recoveryNextPage: initPass.nextPage ?? 2,
            recoveryCandidateLatestAt: initPass.newestObserved,
            recoveryCandidateHeadId: initPass.firstCommitId,
            recoveryAnchorTipId: currentTipId ?? initPass.firstCommitId,
            recoveryBoundaryPageHash: initPass.lastPageHash,
            recoveryBoundaryTailId: initPass.lastPageTailId,
            lastObservedTipId: prev?.lastObservedTipId ?? null,
            recoveryBoundaryVerified: true
          });
        }
      }
    }

    const sortedCheckpoints = Array.from(nextCheckpointMap.values()).sort((a, b) =>
      a.branchId.localeCompare(b.branchId)
    );
    nextCheckpoints[spec.projectSlug] = sortedCheckpoints;

    const branchCoverage = sortedCheckpoints.map(checkpointToPublicCoverage);
    const allCheckpointsComplete =
      sortedCheckpoints.length > 0 &&
      sortedCheckpoints.every(
        (b) =>
          b.backfillComplete &&
          !b.lastIncrementalTruncated &&
          !b.needsHeadVerification &&
          b.recoveryBoundaryVerified &&
          b.recoveryNextPage === null
      );

    // branchesListComplete is true ONLY when the full `/branches` pagination sweep finished
    // drift-free AND zero discovered branches were deferred/left unvisited in this cycle!
    const branchesListComplete =
      branchListSweepFinished &&
      !branchListHadError &&
      !branchListDrifted &&
      deferredBranches.length === 0;

    const backfillComplete =
      branchesListComplete &&
      !projectHadPartialOrError &&
      allDiscoveredBranchesComplete &&
      allCheckpointsComplete;

    // Persist privacy-safe opaque discovery checkpoint for next run
    if (backfillComplete) {
      nextDiscovery[spec.projectSlug] = {
        nextBranchListPage: null,
        branchListBoundaryPageHash: null,
        branchListBoundaryTailId: null,
        branchListBoundaryVerified: true,
        sweepObservedBranchIds: [],
        cycleScannedBranchIds: [],
        branchListCompleteForCycle: true,
        lastCompletedBranchSetHash: completedBranchSetHash
      };
    } else {
      nextDiscovery[spec.projectSlug] = {
        nextBranchListPage: nextBranchListPageCursor,
        branchListBoundaryPageHash: lastBranchPageHash,
        branchListBoundaryTailId: lastBranchPageTailId,
        branchListBoundaryVerified: branchListBoundaryVerified,
        sweepObservedBranchIds:
          nextBranchListPageCursor !== null && nextBranchListPageCursor > 1
            ? Array.from(sweepObserved).sort()
            : [],
        cycleScannedBranchIds: Array.from(cycleScannedSet).sort(),
        branchListCompleteForCycle: false,
        lastCompletedBranchSetHash: prevDiscovery.lastCompletedBranchSetHash
      };
    }

    if (projectHadPartialOrError || !backfillComplete) {
      projectOutcomes.set(spec.projectSlug, {
        syncStatus: 'partial',
        backfillComplete,
        branchesListComplete,
        branchCoverage
      });
      failedProjectSlugs.push(spec.projectSlug);
    } else {
      projectOutcomes.set(spec.projectSlug, {
        syncStatus: 'ok',
        backfillComplete: true,
        branchesListComplete: true,
        branchCoverage
      });
      syncedProjectsCount += 1;
    }
  }

  let overallStatus: PrivateSyncStatus;
  let lastSuccessfulSyncAt = previousPrivateActivity?.lastSuccessfulSyncAt ?? null;
  const extraLimitations: string[] = [];

  if (syncedProjectsCount === targetSpecs.length && !hadTransientError && !truncatedByRateLimit) {
    overallStatus = 'ok';
    lastSuccessfulSyncAt = nowIso;
  } else if (syncedProjectsCount > 0 || failedProjectSlugs.length < targetSpecs.length) {
    overallStatus = 'partial';
    lastSuccessfulSyncAt = nowIso;
  } else if (authFailedCount === targetSpecs.length) {
    overallStatus = 'unavailable';
    extraLimitations.push(
      'Private project synchronization is currently unavailable (credentials missing access, expired, or revoked); previously verified metadata is preserved.'
    );
  } else if (Array.from(projectOutcomes.values()).some((o) => o.syncStatus === 'partial')) {
    overallStatus = 'partial';
    lastSuccessfulSyncAt = nowIso;
  } else {
    overallStatus = 'failed';
    extraLimitations.push(
      'Private project synchronization encountered an error; previously verified metadata is preserved.'
    );
  }

  const privateActivity = buildPrivateActivityOutput({
    status: overallStatus,
    lastSuccessfulSyncAt,
    enabledSpecs: targetSpecs,
    projectOutcomes,
    commits: allCommits,
    branchesScannedCount,
    syncedProjectsCount,
    truncatedByRateLimit,
    failedProjectSlugs,
    nowIso,
    maxPagesPerBranch,
    maxBranchesPerRepo,
    maxBranchListPagesPerRun,
    extraLimitations
  });

  return {
    privateActivity,
    nextCheckpoints: PrivateSyncCheckpointsSchema.parse(nextCheckpoints),
    nextDiscovery: PrivateSyncDiscoverySchema.parse(nextDiscovery),
    rejectedUnauthorizedRepos,
    rejectedPaginationLinksCount,
    hadTransientError
  };
}
