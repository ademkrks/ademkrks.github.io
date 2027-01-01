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
  createEmptyPrivateSyncCheckpoints,
  type PrivateBranchCheckpoint,
  type PrivateSyncCheckpoints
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
  policy?: PrivatePublicationPolicy;
  nowIso?: string;
  perPage?: number;
  maxPagesPerBranch?: number;
  maxBranchesPerRepo?: number;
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
    `Bounded per-run limits: up to ${params.maxBranchesPerRepo} branches per authorized project and up to ${params.maxPagesPerBranch} commit pages per branch per pass; each branch tracks independent opaque backfill coverage without exposing branch names.`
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
    policy = DEFAULT_PRIVATE_PUBLICATION_POLICY,
    nowIso = new Date().toISOString(),
    perPage: rawPerPage = 100,
    maxPagesPerBranch = 5,
    maxBranchesPerRepo = 8,
    incrementalOverlapMs = 24 * 60 * 60 * 1000,
    requestedRepoFullNames
  } = options;

  const perPage = Math.max(1, Math.min(100, Math.floor(rawPerPage)));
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
        extraLimitations: [
          'No private repositories are currently enabled in the publication allowlist.'
        ]
      }),
      nextCheckpoints: createEmptyPrivateSyncCheckpoints(),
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
        extraLimitations: [
          'Private project synchronization is not yet enabled; policy revocations were applied and previously verified metadata was preserved.'
        ]
      }),
      nextCheckpoints,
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

    // Step 2: List branches in memory only (branch names and raw tip SHAs are NEVER persisted or published)
    const branchNames = new Set<string>([defaultBranch]);
    const branchTipShaByName = new Map<string, string>();
    let branchesListComplete = false;

    if (!truncatedByRateLimit) {
      try {
        const branchRes = await requestValidatedPrivate<unknown>(
          `/repos/${spec.owner}/${spec.repo}/branches?per_page=100`,
          spec,
          'branches'
        );
        const parsedBranches = z.array(PrivateApiBranchSchema).safeParse(branchRes.data);
        if (parsedBranches.success) {
          const nextBranchLink = extractAuthorizedPrivateNextPage(
            branchRes.linkHeader,
            spec,
            'branches'
          );
          if (nextBranchLink.status === 'invalid') {
            rejectedPaginationLinksCount += 1;
            branchesListComplete = false;
            hadTransientError = true;
          } else {
            for (const b of parsedBranches.data.slice(0, maxBranchesPerRepo)) {
              branchNames.add(b.name);
              if (b.commit?.sha) {
                branchTipShaByName.set(b.name, b.commit.sha.toLowerCase());
              }
            }
            const exceededBranchCap =
              parsedBranches.data.length > maxBranchesPerRepo || nextBranchLink.status === 'valid';
            branchesListComplete = !exceededBranchCap;
          }
        } else {
          hadTransientError = true;
          branchesListComplete = false;
        }
        if (typeof branchRes.rateLimitRemaining === 'number' && branchRes.rateLimitRemaining <= 2) {
          truncatedByRateLimit = true;
        }
      } catch (err: unknown) {
        if (err instanceof GitHubApiError && err.isRateLimited) {
          truncatedByRateLimit = true;
        }
        hadTransientError = true;
        branchesListComplete = false;
      }
    }

    // Step 3: Independent, resumable per-branch reconciliation using opaque IDs (`br_<16hex>`)
    // with immutable tip anchoring + witness-overlap boundary continuity verification
    const nextCheckpointMap = new Map<string, PrivateBranchCheckpoint>(prevCheckpointMap);
    let projectHadPartialOrError = !branchesListComplete;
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

    for (const branch of Array.from(branchNames).slice(0, maxBranchesPerRepo)) {
      const branchId = computeOpaqueBranchId(spec.projectSlug, branch);
      const prev = prevCheckpointMap.get(branchId);
      const branchTipSha = branchTipShaByName.get(branch) ?? null;
      const currentTipId = branchTipSha
        ? computeOpaquePrivateCommitId(spec.projectSlug, branchTipSha)
        : null;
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
                restartPass.firstCommitId ?? currentTipId ?? prev.reconciledHeadCommitId
            });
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
                  reconciledHeadCommitId: headVerify.firstCommitId ?? promotedHeadId
                });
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
            recoveryBoundaryVerified: prev.recoveryBoundaryVerified && canVerifyBoundaryThisRun
          });
        }
      } else if (canRunIncrementalOrHeadVerify && prev && prev.latestCommitAt) {
        // MODE 2: Incremental sync or post-recovery head verification
        const sinceIso = safeSinceIso(prev.latestCommitAt);
        const incPass = await scanCommitPass(commitQueryRef, {
          since: sinceIso,
          until: null,
          startPage: 1,
          stopAtCommitId: prev.reconciledHeadCommitId,
          pageBudget: maxPagesPerBranch
        });

        if (incPass.hadError && incPass.pagesCompleted === 0) {
          projectHadPartialOrError = true;
          allDiscoveredBranchesComplete = false;
          nextCheckpointMap.set(branchId, { ...prev, backfillComplete: false });
        } else if (incPass.completedInterval) {
          nextCheckpointMap.set(branchId, {
            ...emptyBranchCheckpoint(branchId),
            backfillComplete: true,
            oldestCommitAt: minIso(prev.oldestCommitAt, incPass.oldestObserved),
            latestCommitAt: maxIso(prev.latestCommitAt, incPass.newestObserved),
            reconciledHeadCommitId: incPass.firstCommitId ?? prev.reconciledHeadCommitId
          });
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
              initPass.firstCommitId ?? currentTipId ?? prev?.reconciledHeadCommitId ?? null
          });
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
    const backfillComplete =
      branchesListComplete &&
      !projectHadPartialOrError &&
      allDiscoveredBranchesComplete &&
      sortedCheckpoints.length > 0 &&
      sortedCheckpoints.every(
        (b) =>
          b.backfillComplete &&
          !b.lastIncrementalTruncated &&
          !b.needsHeadVerification &&
          b.recoveryBoundaryVerified &&
          b.recoveryNextPage === null
      );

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
    extraLimitations
  });

  return {
    privateActivity,
    nextCheckpoints: PrivateSyncCheckpointsSchema.parse(nextCheckpoints),
    rejectedUnauthorizedRepos,
    rejectedPaginationLinksCount,
    hadTransientError
  };
}
