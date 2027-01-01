import { assertSnapshotPrivacy } from './privacy-guard.ts';
import { GitHubSnapshotSchema, type GitHubSnapshot } from '../../src/lib/github/schema.ts';

export interface ReconcileOptions {
  nowIso: string;
  lastPublishedContentHash?: string | null;
  lastPublishedAt?: string | null;
  heartbeatPublishIntervalMs?: number;
  forceDeploy?: boolean;
  unverifiedVisibilityRepos?: string[];
}

export interface ReconcileResult {
  ok: boolean;
  changed: boolean;
  hasUnpublishedChange: boolean;
  heartbeatPublishDue: boolean;
  shouldDeploy: boolean;
  shouldCommitSnapshot: boolean;
  snapshot: GitHubSnapshot;
  reason: string;
}

/**
 * Bounded heartbeat publication interval (24 hours, strictly under the 36-hour UI stale threshold).
 * Ensures a long-running healthy site with unchanged GitHub data refreshes its static
 * lastSuccessfulSyncAt at most once per day instead of every 15 minutes or becoming stale forever.
 */
export const DEFAULT_HEARTBEAT_PUBLISH_INTERVAL_MS = 24 * 60 * 60 * 1000;

function isHeartbeatDue(
  lastPublishedAt: string | null | undefined,
  nowIso: string,
  intervalMs: number
): boolean {
  if (!lastPublishedAt) return true;
  const prevMs = Date.parse(lastPublishedAt);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(prevMs) || !Number.isFinite(nowMs)) return true;
  return nowMs - prevMs >= intervalMs;
}

/**
 * Reconciles a freshly fetched snapshot against the last-known-good snapshot.
 * - Preserves last-known-good snapshot completely on fatal failure or schema/privacy error.
 * - NEVER advances lastPublishedAt before GitHub Pages deployment actually succeeds.
 * - Retries unpublished changes when lastPublishedContentHash !== snapshot.contentHash
 *   (e.g., after a failed deployment even when fetched content did not change again).
 * - Triggers bounded daily heartbeat publication when healthy unchanged syncs exceed 24h.
 */
export function reconcileSnapshot(
  previous: GitHubSnapshot,
  candidate: GitHubSnapshot | null,
  options: ReconcileOptions
): ReconcileResult {
  const heartbeatIntervalMs =
    options.heartbeatPublishIntervalMs ?? DEFAULT_HEARTBEAT_PUBLISH_INTERVAL_MS;
  const lastPublishedAt = options.lastPublishedAt ?? previous.lastPublishedAt;
  const lastPublishedContentHash = options.lastPublishedContentHash ?? null;

  if (!candidate) {
    return {
      ok: false,
      changed: false,
      hasUnpublishedChange: false,
      heartbeatPublishDue: false,
      shouldDeploy: false,
      shouldCommitSnapshot: false,
      snapshot: previous,
      reason: 'Sync failed; preserved last-known-good snapshot.'
    };
  }

  let validated: GitHubSnapshot;
  try {
    validated = GitHubSnapshotSchema.parse(candidate);
    assertSnapshotPrivacy(validated);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Schema or privacy validation failed.';
    return {
      ok: false,
      changed: false,
      hasUnpublishedChange: false,
      heartbeatPublishDue: false,
      shouldDeploy: false,
      shouldCommitSnapshot: false,
      snapshot: previous,
      reason: `Rejected invalid snapshot (${message}); preserved last-known-good snapshot.`
    };
  }

  const unverifiedRepos = options.unverifiedVisibilityRepos ?? [];
  if (unverifiedRepos.length > 0) {
    return {
      ok: false,
      changed: false,
      hasUnpublishedChange: false,
      heartbeatPublishDue: false,
      shouldDeploy: false,
      shouldCommitSnapshot: false,
      snapshot: previous,
      reason: `Current public visibility could not be verified for ${unverifiedRepos.length} repository scope(s) (${unverifiedRepos.join(', ')}); preserved last-known-good snapshot without publishing unverified records.`
    };
  }

  const isFirstRealSync = previous.syncStatus === 'awaiting_first_sync';
  const changed = isFirstRealSync || validated.contentHash !== previous.contentHash;
  const hasUnpublishedChange =
    lastPublishedContentHash === null || validated.contentHash !== lastPublishedContentHash;

  if (!changed) {
    const heartbeatPublishDue = isHeartbeatDue(
      lastPublishedAt,
      options.nowIso,
      heartbeatIntervalMs
    );
    const shouldDeploy =
      Boolean(options.forceDeploy) || hasUnpublishedChange || heartbeatPublishDue;

    const refreshed: GitHubSnapshot = {
      ...previous,
      syncStatus: validated.syncStatus,
      coverage: validated.coverage,
      calendar: validated.calendar,
      lastSuccessfulSyncAt: options.nowIso,
      lastContentChangeAt: previous.lastContentChangeAt,
      lastPublishedAt
    };

    let reason = 'No meaningful content change; skipping commit and deployment.';
    if (hasUnpublishedChange) {
      reason =
        'Content unchanged since last sync, but differs from last successfully published hash; retrying deployment.';
    } else if (heartbeatPublishDue) {
      reason =
        'No content change; bounded 24h static heartbeat due to refresh published lastSuccessfulSyncAt.';
    } else if (options.forceDeploy) {
      reason = 'Forced deployment requested.';
    }

    return {
      ok: true,
      changed: false,
      hasUnpublishedChange,
      heartbeatPublishDue,
      shouldDeploy,
      shouldCommitSnapshot: shouldDeploy,
      snapshot: refreshed,
      reason
    };
  }

  const updated: GitHubSnapshot = {
    ...validated,
    lastSuccessfulSyncAt: options.nowIso,
    lastContentChangeAt: options.nowIso,
    lastPublishedAt
  };

  return {
    ok: true,
    changed: true,
    hasUnpublishedChange: true,
    heartbeatPublishDue: false,
    shouldDeploy: true,
    shouldCommitSnapshot: true,
    snapshot: updated,
    reason: 'Meaningful public GitHub data change detected; snapshot updated and deploy queued.'
  };
}

/**
 * Purges any repositories confirmed private or inaccessible (and all linked records)
 * from an existing snapshot.
 */
export function purgeInaccessibleRepositories(
  snapshot: GitHubSnapshot,
  inaccessibleFullNames: Iterable<string>
): GitHubSnapshot {
  const blocked = new Set(Array.from(inaccessibleFullNames, (n) => n.toLowerCase()));
  if (blocked.size === 0) return snapshot;

  return {
    ...snapshot,
    repositories: snapshot.repositories.filter((r) => !blocked.has(r.fullName.toLowerCase())),
    commits: snapshot.commits.filter((c) => !blocked.has(c.repoFullName.toLowerCase())),
    pullRequests: snapshot.pullRequests.filter((p) => !blocked.has(p.repoFullName.toLowerCase())),
    issues: snapshot.issues.filter((i) => !blocked.has(i.repoFullName.toLowerCase())),
    releases: snapshot.releases.filter((r) => !blocked.has(r.repoFullName.toLowerCase())),
    activity: snapshot.activity.filter((a) => !blocked.has(a.repoFullName.toLowerCase()))
  };
}
