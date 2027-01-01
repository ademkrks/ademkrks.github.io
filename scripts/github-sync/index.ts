import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OctokitClient, type GitHubTransport } from './client.ts';
import { fetchPublicGitHubData, type FetchSyncOutput } from './fetchers.ts';
import { computeContentHash } from './normalize.ts';
import {
  assertSnapshotPrivacy,
  createEmptySyncState,
  validatePublicSyncState,
  type GitHubSyncState
} from './privacy-guard.ts';
import { fetchAuthorizedPrivateActivity, type FetchPrivateSyncOutput } from './private-fetchers.ts';
import {
  DEFAULT_PRIVATE_PUBLICATION_POLICY,
  type PrivatePublicationPolicy
} from './private-policy.ts';
import { reconcileSnapshot } from './reconcile.ts';
import {
  GitHubSnapshotSchema,
  createEmptySnapshot,
  type GitHubSnapshot
} from '../../src/lib/github/schema.ts';

function parseArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1] as string;
  }
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function loadPreviousSnapshot(path: string, username: string): GitHubSnapshot {
  if (!existsSync(path)) return createEmptySnapshot(username);
  try {
    const raw: unknown = JSON.parse(readFileSync(path, 'utf-8'));
    const parsed = GitHubSnapshotSchema.safeParse(raw);
    return parsed.success ? parsed.data : createEmptySnapshot(username);
  } catch {
    return createEmptySnapshot(username);
  }
}

function loadPreviousState(path: string): GitHubSyncState {
  if (!existsSync(path)) return createEmptySyncState();
  try {
    const raw: unknown = JSON.parse(readFileSync(path, 'utf-8'));
    return validatePublicSyncState(raw);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'invalid sync-state.json';
    console.warn(
      `[github-sync] Ignoring invalid previous sync-state.json (${message}); starting with empty cache state.`
    );
    return createEmptySyncState();
  }
}

function writeGitHubOutputs(outputs: Record<string, string>): void {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!outputFile) return;
  const lines = Object.entries(outputs).map(([k, v]) => `${k}=${v}`);
  appendFileSync(outputFile, `${lines.join('\n')}\n`, 'utf-8');
}

export interface RunDualPipelineOptions {
  username: string;
  publicTransport: GitHubTransport;
  /**
   * Isolated private transport backed strictly by PRIVATE_REPO_READ_TOKEN (or null when unconfigured).
   * Never shared with fetchPublicGitHubData.
   */
  privateTransport: GitHubTransport | null;
  previousState: GitHubSyncState;
  previousSnapshot: GitHubSnapshot;
  privatePolicy?: PrivatePublicationPolicy;
  nowIso?: string;
  maxPagesPerEndpoint?: number;
  maxBranchesPerRepo?: number;
  maxPrCommitsToFetch?: number;
  maxPrivatePagesPerBranch?: number;
  maxPrivateBranchesPerRepo?: number;
  maxPrivateBranchListPagesPerRun?: number;
  privateBranchPerPage?: number;
}

export interface RunDualPipelineOutput {
  publicSync: FetchSyncOutput;
  privateSync: FetchPrivateSyncOutput;
  snapshot: GitHubSnapshot;
  nextState: GitHubSyncState;
}

/**
 * Orchestrates strictly isolated public and selective private synchronization pipelines.
 * - Public synchronization uses ONLY publicTransport.
 * - Private synchronization uses ONLY privateTransport.
 * - Independent public and private project histories are preserved intact; cross-scope
 *   deduplication occurs exclusively inside combined projections using collision-resistant
 *   commitFingerprint identities.
 */
export async function runDualGitHubSync(
  options: RunDualPipelineOptions
): Promise<RunDualPipelineOutput> {
  const nowIso = options.nowIso ?? new Date().toISOString();

  // 1. Public synchronization (strictly isolated public credentials)
  const publicSync = await fetchPublicGitHubData({
    username: options.username,
    transport: options.publicTransport,
    previousState: options.previousState,
    previousSnapshot: options.previousSnapshot,
    nowIso,
    maxPagesPerEndpoint: options.maxPagesPerEndpoint,
    maxBranchesPerRepo: options.maxBranchesPerRepo,
    maxPrCommitsToFetch: options.maxPrCommitsToFetch
  });

  // 2. Selective private synchronization (strictly isolated private credentials; never disrupts public sync)
  const privateSync = await fetchAuthorizedPrivateActivity({
    username: options.username,
    privateTransport: options.privateTransport,
    previousPrivateActivity: options.previousSnapshot.privateActivity,
    previousCheckpoints: options.previousState.privateCheckpoints,
    previousDiscovery: options.previousState.privateDiscovery,
    policy: options.privatePolicy ?? DEFAULT_PRIVATE_PUBLICATION_POLICY,
    nowIso,
    maxPagesPerBranch: options.maxPrivatePagesPerBranch,
    maxBranchesPerRepo: options.maxPrivateBranchesPerRepo,
    maxBranchListPagesPerRun: options.maxPrivateBranchListPagesPerRun,
    branchPerPage: options.privateBranchPerPage
  });

  // Preserve independent public and private histories intact (combined views deduplicate via commitFingerprint)
  const mergedWithoutHash = {
    ...publicSync.snapshot,
    privateActivity: privateSync.privateActivity
  };

  const contentHash = computeContentHash(mergedWithoutHash);
  const validatedSnapshot = GitHubSnapshotSchema.parse({
    ...mergedWithoutHash,
    contentHash
  });
  assertSnapshotPrivacy(validatedSnapshot);

  const nextState = validatePublicSyncState({
    ...publicSync.nextState,
    privateCheckpoints: privateSync.nextCheckpoints,
    privateDiscovery: privateSync.nextDiscovery
  });

  return {
    publicSync,
    privateSync,
    snapshot: validatedSnapshot,
    nextState
  };
}

async function main(): Promise<void> {
  const username = parseArg('--user', process.env.GITHUB_SYNC_USER ?? 'ademkrks');
  const snapshotPath = resolve(parseArg('--out', 'src/lib/github/snapshot.json'));
  const statePath = resolve(parseArg('--state', '.github-sync-state.json'));
  const forceDeploy = hasFlag('--force-deploy');
  const writeStateFile = hasFlag('--write-state');
  const nowIso = new Date().toISOString();

  const previousSnapshot = loadPreviousSnapshot(snapshotPath, username);
  const previousState = loadPreviousState(statePath);

  // Strict credential isolation:
  // - Public pipeline uses ONLY GITHUB_TOKEN (never PRIVATE_REPO_READ_TOKEN)
  // - Private pipeline uses ONLY PRIVATE_REPO_READ_TOKEN with redirects forbidden
  const publicClient = new OctokitClient({
    token: process.env.GITHUB_TOKEN || undefined
  });

  const privateToken = (process.env.PRIVATE_REPO_READ_TOKEN ?? '').trim();
  const privateClient = privateToken
    ? new OctokitClient({
        token: privateToken,
        userAgent: 'ademkrks-dev-private-sync/1.0',
        forbidRedirects: true
      })
    : null;

  try {
    const dual = await runDualGitHubSync({
      username,
      publicTransport: publicClient,
      privateTransport: privateClient,
      previousState,
      previousSnapshot,
      nowIso
    });

    const result = reconcileSnapshot(previousSnapshot, dual.snapshot, {
      nowIso,
      forceDeploy,
      lastPublishedContentHash: previousState.lastPublishedContentHash,
      lastPublishedAt: previousState.lastPublishedAt ?? previousSnapshot.lastPublishedAt,
      unverifiedVisibilityRepos: dual.publicSync.unverifiedVisibilityRepos
    });

    const privateCheckpointsChanged =
      JSON.stringify(dual.nextState.privateCheckpoints) !==
      JSON.stringify(previousState.privateCheckpoints);
    const privateDiscoveryChanged =
      JSON.stringify(dual.nextState.privateDiscovery) !==
      JSON.stringify(previousState.privateDiscovery);
    const shouldCommitSnapshot =
      result.shouldCommitSnapshot || privateCheckpointsChanged || privateDiscoveryChanged;

    if (result.ok && (result.changed || shouldCommitSnapshot || !existsSync(snapshotPath))) {
      mkdirSync(dirname(snapshotPath), { recursive: true });
      writeFileSync(snapshotPath, `${JSON.stringify(result.snapshot, null, 2)}\n`, 'utf-8');
    }

    if (result.ok && writeStateFile) {
      const validatedState = validatePublicSyncState(dual.nextState);
      mkdirSync(dirname(statePath), { recursive: true });
      writeFileSync(statePath, `${JSON.stringify(validatedState, null, 2)}\n`, 'utf-8');
    }

    writeGitHubOutputs({
      sync_ok: String(result.ok),
      changed: String(result.changed),
      has_unpublished_change: String(result.hasUnpublishedChange),
      heartbeat_publish_due: String(result.heartbeatPublishDue),
      should_deploy: String(result.shouldDeploy),
      should_commit_snapshot: String(shouldCommitSnapshot),
      content_hash: result.snapshot.contentHash,
      sync_status: result.snapshot.syncStatus,
      private_sync_status: result.snapshot.privateActivity.status
    });

    console.log(
      JSON.stringify({
        ok: result.ok,
        changed: result.changed,
        hasUnpublishedChange: result.hasUnpublishedChange,
        heartbeatPublishDue: result.heartbeatPublishDue,
        shouldDeploy: result.shouldDeploy,
        shouldCommitSnapshot: result.shouldCommitSnapshot,
        syncStatus: result.snapshot.syncStatus,
        privateSyncStatus: result.snapshot.privateActivity.status,
        ownedRepos: result.snapshot.stats.ownedPublicRepos,
        externalRepos: result.snapshot.stats.externalPublicRepos,
        commits: result.snapshot.stats.trackedCommits,
        privateCommits: result.snapshot.privateActivity.stats.totalCommits,
        mergedPrs: result.snapshot.stats.mergedPullRequests,
        openPrs: result.snapshot.stats.openPullRequests,
        issues: result.snapshot.stats.totalIssues,
        releases: result.snapshot.stats.totalReleases,
        inaccessiblePurged: dual.publicSync.inaccessibleRepos.length,
        unverifiedVisibility: dual.publicSync.unverifiedVisibilityRepos.length,
        reason: result.reason
      })
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected sync failure';
    // Never overwrite last-known-good snapshot on failure
    writeGitHubOutputs({
      sync_ok: 'false',
      changed: 'false',
      has_unpublished_change: 'false',
      heartbeat_publish_due: 'false',
      should_deploy: 'false',
      should_commit_snapshot: 'false',
      content_hash: previousSnapshot.contentHash,
      sync_status: previousSnapshot.syncStatus,
      private_sync_status: previousSnapshot.privateActivity.status
    });
    console.error(`[github-sync] Failed without modifying last-known-good snapshot: ${message}`);
    process.exitCode = 1;
  }
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  await main();
}
