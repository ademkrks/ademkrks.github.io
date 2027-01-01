import { z } from 'zod';
import {
  AUTHORIZED_PRIVATE_PROJECT_SLUGS,
  type GitHubSnapshot
} from '../../src/lib/github/schema.ts';

/**
 * Internal resumable per-branch checkpoint persisted ONLY in sync-state.json
 * (never imported by src/ or copied into public build artifacts). Uses strictly opaque
 * branch and commit IDs (`br_<16hex>`, `priv_<16hex>`), timestamps, booleans, and page numbers.
 */
export const PrivateBranchCheckpointSchema = z
  .object({
    branchId: z.string().regex(/^br_[0-9a-f]{16}$/),
    backfillComplete: z.boolean(),
    oldestCommitAt: z.string().nullable(),
    latestCommitAt: z.string().nullable(),
    reconciledHeadCommitId: z
      .string()
      .regex(/^priv_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    lastIncrementalTruncated: z.boolean().default(false),
    needsHeadVerification: z.boolean().default(false),
    recoveryLowerBoundAt: z.string().nullable().default(null),
    recoveryUpperBoundAt: z.string().nullable().default(null),
    recoveryNextPage: z.number().int().min(1).nullable().default(null),
    recoveryCandidateLatestAt: z.string().nullable().default(null),
    recoveryCandidateHeadId: z
      .string()
      .regex(/^priv_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    /** Opaque tip commit ID (`priv_<16hex>`) anchoring immutable DAG continuity across recovery runs. */
    recoveryAnchorTipId: z
      .string()
      .regex(/^priv_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    /** Opaque SHA-256 prefix (`pgh_<16hex>`) over ordered opaque commit IDs of the last completed page for witness-overlap verification. */
    recoveryBoundaryPageHash: z
      .string()
      .regex(/^pgh_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    /** Opaque ID (`priv_<16hex>`) of the final commit on the last completed page to catch right-shifts. */
    recoveryBoundaryTailId: z
      .string()
      .regex(/^priv_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    /** Opaque tip commit ID (`priv_<16hex>`) observed when this branch was last fully reconciled (enables O(1) unchanged-tip detection without storing raw SHAs). */
    lastObservedTipId: z
      .string()
      .regex(/^priv_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    /** Whether pagination immutability/continuity was verified across every resumed boundary of this recovery sweep. */
    recoveryBoundaryVerified: z.boolean().default(true)
  })
  .strict();

export type PrivateBranchCheckpoint = z.infer<typeof PrivateBranchCheckpointSchema>;

export const PrivateSyncCheckpointsSchema = z
  .object({
    fip: z.array(PrivateBranchCheckpointSchema).default([]),
    ciphergroup: z.array(PrivateBranchCheckpointSchema).default([]),
    milevora: z.array(PrivateBranchCheckpointSchema).default([])
  })
  .strict();

export type PrivateSyncCheckpoints = z.infer<typeof PrivateSyncCheckpointsSchema>;

export function createEmptyPrivateSyncCheckpoints(): PrivateSyncCheckpoints {
  return {
    fip: [],
    ciphergroup: [],
    milevora: []
  };
}

/**
 * Privacy-safe opaque resumable branch-discovery state persisted ONLY in sync-state.json.
 * Stores strictly opaque hashes (`br_<16hex>`, `bpg_<16hex>`, `bset_<16hex>`), page numbers,
 * and booleans — NEVER raw private branch names, raw URLs, or full 40-char commit SHAs.
 */
export const PrivateProjectDiscoveryStateSchema = z
  .object({
    nextBranchListPage: z.number().int().min(1).nullable().default(null),
    branchListBoundaryPageHash: z
      .string()
      .regex(/^bpg_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    branchListBoundaryTailId: z
      .string()
      .regex(/^br_[0-9a-f]{16}$/)
      .nullable()
      .default(null),
    branchListBoundaryVerified: z.boolean().default(true),
    sweepObservedBranchIds: z.array(z.string().regex(/^br_[0-9a-f]{16}$/)).default([]),
    cycleScannedBranchIds: z.array(z.string().regex(/^br_[0-9a-f]{16}$/)).default([]),
    branchListCompleteForCycle: z.boolean().default(false),
    lastCompletedBranchSetHash: z
      .string()
      .regex(/^bset_[0-9a-f]{16}$/)
      .nullable()
      .default(null)
  })
  .strict();

export type PrivateProjectDiscoveryState = z.infer<typeof PrivateProjectDiscoveryStateSchema>;

export function createEmptyPrivateProjectDiscoveryState(): PrivateProjectDiscoveryState {
  return {
    nextBranchListPage: null,
    branchListBoundaryPageHash: null,
    branchListBoundaryTailId: null,
    branchListBoundaryVerified: true,
    sweepObservedBranchIds: [],
    cycleScannedBranchIds: [],
    branchListCompleteForCycle: false,
    lastCompletedBranchSetHash: null
  };
}

export const PrivateSyncDiscoverySchema = z
  .object({
    fip: PrivateProjectDiscoveryStateSchema.default(() =>
      createEmptyPrivateProjectDiscoveryState()
    ),
    ciphergroup: PrivateProjectDiscoveryStateSchema.default(() =>
      createEmptyPrivateProjectDiscoveryState()
    ),
    milevora: PrivateProjectDiscoveryStateSchema.default(() =>
      createEmptyPrivateProjectDiscoveryState()
    )
  })
  .strict();

export type PrivateSyncDiscovery = z.infer<typeof PrivateSyncDiscoverySchema>;

export function createEmptyPrivateSyncDiscovery(): PrivateSyncDiscovery {
  return {
    fip: createEmptyPrivateProjectDiscoveryState(),
    ciphergroup: createEmptyPrivateProjectDiscoveryState(),
    milevora: createEmptyPrivateProjectDiscoveryState()
  };
}

const ALLOWED_ETAG_ENDPOINT_REGEX =
  /^\/(users\/[A-Za-z0-9_.-]+(?:\/repos\?[^#\r\n]+|\/events\/public\?[^#\r\n]+)?|repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/(?:languages|branches|commits|releases|pulls\/\d+\/commits)(?:\?[^#\r\n]+)?)?|search\/issues\?[^#\r\n]+)$/;

const HTTP_ETAG_VALUE_REGEX = /^(?:W\/)?"[^"\r\n]{1,128}"$/;
const REPO_FULL_NAME_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const AUTHORIZED_PRIVATE_REPO_NAMES = new Set([
  'fip',
  'financial-intelligence-platform',
  'ciphergroup',
  'milevora'
]);

function isAuthorizedPrivateRepoFullName(fullName: string): boolean {
  const parts = fullName.toLowerCase().split('/');
  return (
    parts.length === 2 &&
    parts[0] === 'ademkrks' &&
    AUTHORIZED_PRIVATE_REPO_NAMES.has(parts[1] ?? '')
  );
}

function referencesAuthorizedPrivateRepoPath(endpoint: string): boolean {
  const match = endpoint.match(/^\/repos\/([^/?#]+)\/([^/?#]+)/i);
  if (!match) return false;
  return isAuthorizedPrivateRepoFullName(`${match[1]}/${match[2]}`);
}

export const SafeEtagKeySchema = z
  .string()
  .min(1)
  .max(300)
  .regex(ALLOWED_ETAG_ENDPOINT_REGEX, 'ETag key must be an allowlisted public GitHub API path')
  .refine(
    (key) => !referencesAuthorizedPrivateRepoPath(key),
    'Private repository path cannot appear in public sync state'
  );

export const SafeEtagValueSchema = z
  .string()
  .regex(HTTP_ETAG_VALUE_REGEX, 'ETag value must match standard HTTP ETag format');

export const SafeRepoFullNameSchema = z
  .string()
  .regex(REPO_FULL_NAME_REGEX, 'Repository name must match owner/repo format')
  .refine(
    (name) => !isAuthorizedPrivateRepoFullName(name),
    'Private repository cannot appear in public sync state'
  );

/**
 * Public-safe HTTP cache and deployment tracking metadata stored on data/github-snapshot.
 * Strictly excludes raw API responses, tokens, secrets, emails, and private repo metadata.
 * `privateCheckpoints` stores strictly opaque per-branch recovery cursors (`br_<16hex>`,
 * `priv_<16hex>`, timestamps, page numbers) and is never bundled into public build artifacts.
 */
export const GitHubSyncStateSchema = z.object({
  schemaVersion: z.literal(1),
  etags: z.record(SafeEtagKeySchema, SafeEtagValueSchema),
  multiPageEndpoints: z.array(SafeEtagKeySchema).default([]),
  knownExternalRepos: z.array(SafeRepoFullNameSchema),
  lastHeartbeatAt: z.string().nullable(),
  lastPublishedContentHash: z.string().nullable().default(null),
  lastPublishedAt: z.string().nullable().default(null),
  privateCheckpoints: PrivateSyncCheckpointsSchema.default(() =>
    createEmptyPrivateSyncCheckpoints()
  ),
  privateDiscovery: PrivateSyncDiscoverySchema.default(() => createEmptyPrivateSyncDiscovery())
});

export type GitHubSyncState = z.infer<typeof GitHubSyncStateSchema>;

export function createEmptySyncState(): GitHubSyncState {
  return {
    schemaVersion: 1,
    etags: {},
    multiPageEndpoints: [],
    knownExternalRepos: [],
    lastHeartbeatAt: null,
    lastPublishedContentHash: null,
    lastPublishedAt: null,
    privateCheckpoints: createEmptyPrivateSyncCheckpoints(),
    privateDiscovery: createEmptyPrivateSyncDiscovery()
  };
}

const SENSITIVE_EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const SENSITIVE_TOKEN_REGEX =
  /\b(ghp_|gho_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]+\b|Bearer\s+\S+/i;
const FULL_SHA_40_REGEX = /\b[0-9a-f]{40}\b/i;
const PRIVATE_FORBIDDEN_URL_REGEX = /https?:\/\/|api\.github\.com|github\.com\/ademkrks\//i;
const PRIVATE_OWNER_REPO_SLUG_REGEX = /\bademkrks\/[A-Za-z0-9_.-]+\b/i;

/**
 * Sync-time privacy verifier (never bundled into frontend assets).
 * Relies on strict structural allowlisting rather than blacklisting private repo names.
 */
export function assertSnapshotPrivacy(snapshot: GitHubSnapshot): void {
  const serialized = JSON.stringify(snapshot);
  if (SENSITIVE_EMAIL_REGEX.test(serialized)) {
    throw new Error('Privacy violation: email address detected in normalized public snapshot.');
  }
  if (SENSITIVE_TOKEN_REGEX.test(serialized)) {
    throw new Error('Security violation: token or credential pattern detected in snapshot.');
  }

  for (const repo of snapshot.repositories) {
    if (repo.isOwned && isAuthorizedPrivateRepoFullName(repo.fullName)) {
      throw new Error(
        `Privacy violation: private repository "${repo.fullName}" must never appear in public repositories list.`
      );
    }
  }

  // Strict allowlist verification on selective privateActivity section
  const allowedSlugs = new Set<string>(AUTHORIZED_PRIVATE_PROJECT_SLUGS);
  for (const proj of snapshot.privateActivity.projects) {
    if (!allowedSlugs.has(proj.projectSlug)) {
      throw new Error(`Privacy violation: unauthorized private project "${proj.projectSlug}".`);
    }
  }
  for (const commit of snapshot.privateActivity.commits) {
    if (!allowedSlugs.has(commit.projectSlug)) {
      throw new Error(
        `Privacy violation: unauthorized private commit project "${commit.projectSlug}".`
      );
    }
  }

  const privateSerialized = JSON.stringify(snapshot.privateActivity);
  if (FULL_SHA_40_REGEX.test(privateSerialized)) {
    throw new Error('Privacy violation: full 40-character commit SHA detected in privateActivity.');
  }
  if (PRIVATE_FORBIDDEN_URL_REGEX.test(privateSerialized)) {
    throw new Error('Privacy violation: private URL or API endpoint detected in privateActivity.');
  }
  if (PRIVATE_OWNER_REPO_SLUG_REGEX.test(privateSerialized)) {
    throw new Error(
      'Privacy violation: raw private owner/repo slug detected in privateActivity output.'
    );
  }
}

/**
 * Independently validates public sync-state.json schema and privacy boundaries.
 */
export function validatePublicSyncState(raw: unknown): GitHubSyncState {
  const parsed = GitHubSyncStateSchema.parse(raw);
  const serialized = JSON.stringify(parsed);
  if (SENSITIVE_EMAIL_REGEX.test(serialized)) {
    throw new Error('Privacy violation: email address detected in public sync-state.');
  }
  if (SENSITIVE_TOKEN_REGEX.test(serialized)) {
    throw new Error(
      'Security violation: token or credential pattern detected in public sync-state.'
    );
  }
  const privateStateSerialized = JSON.stringify({
    privateCheckpoints: parsed.privateCheckpoints,
    privateDiscovery: parsed.privateDiscovery
  });
  if (
    FULL_SHA_40_REGEX.test(privateStateSerialized) ||
    PRIVATE_FORBIDDEN_URL_REGEX.test(privateStateSerialized) ||
    PRIVATE_OWNER_REPO_SLUG_REGEX.test(privateStateSerialized)
  ) {
    throw new Error(
      'Privacy violation: raw private identifier or URL detected in privateCheckpoints or privateDiscovery.'
    );
  }
  return parsed;
}
