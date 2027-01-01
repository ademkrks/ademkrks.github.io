import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOT_GIT_EMAIL,
  BOT_GIT_NAME,
  DEFAULT_SNAPSHOT_BRANCH,
  markSnapshotPublished,
  persistSnapshotToBranch,
  restoreSnapshotFromBranch
} from '../../scripts/github-sync/snapshot-branch.ts';
import {
  createEmptySyncState,
  type GitHubSyncState
} from '../../scripts/github-sync/privacy-guard.ts';
import { createEmptySnapshot, type GitHubSnapshot } from '#lib/github/schema.ts';

function git(args: string[], cwd: string): string {
  const res = spawnSync('git', args, { cwd, encoding: 'utf-8', windowsHide: true });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${res.stderr || res.stdout}`);
  }
  return res.stdout.trim();
}

function makeSampleSnapshot(hash: string, syncAt: string): GitHubSnapshot {
  return {
    ...createEmptySnapshot('ademkrks'),
    syncStatus: 'ok',
    contentHash: hash,
    lastSuccessfulSyncAt: syncAt,
    lastContentChangeAt: syncAt,
    lastPublishedAt: null,
    profile: {
      login: 'ademkrks',
      name: 'Ali Adem Karakaş',
      htmlUrl: 'https://github.com/ademkrks',
      publicReposCount: 9,
      followersCount: 6,
      createdAt: '2025-04-13T18:02:36Z'
    }
  };
}

describe('Phase 3 snapshot branch workflow (disposable local Git repo)', () => {
  it('handles initial orphan branch creation, dirty tracked snapshot.json, single-branch explicit refspec fetch, updates, mark-published, and loud failure on missing files', () => {
    const sandbox = mkdtempSync(join(tmpdir(), 'ademkrks-snapshot-branch-test-'));

    try {
      const bareRemote = join(sandbox, 'remote.git');
      const seedRepo = join(sandbox, 'seed');
      const cloneA = join(sandbox, 'clone-a');
      const cloneB = join(sandbox, 'clone-b');

      mkdirSync(bareRemote);
      mkdirSync(seedRepo);

      // 1. Initialize bare remote + seed main branch with tracked src/lib/github/snapshot.json
      git(['init', '--bare'], bareRemote);
      git(['init', '-b', 'main'], seedRepo);
      git(['config', 'user.name', 'Test Maintainer'], seedRepo);
      git(['config', 'user.email', 'maintainer@example.com'], seedRepo);

      mkdirSync(join(seedRepo, 'src', 'lib', 'github'), { recursive: true });
      writeFileSync(
        join(seedRepo, 'src', 'lib', 'github', 'snapshot.json'),
        `${JSON.stringify(createEmptySnapshot('ademkrks'), null, 2)}\n`,
        'utf-8'
      );
      git(['add', '.'], seedRepo);
      git(['commit', '-m', 'init: tracked empty snapshot'], seedRepo);
      git(['remote', 'add', 'origin', bareRemote], seedRepo);
      git(['push', '-u', 'origin', 'main'], seedRepo);

      // 2. Single-branch clone (mirrors actions/checkout default refspec!)
      git(
        ['clone', '--single-branch', '--branch', 'main', '--depth', '1', bareRemote, cloneA],
        sandbox
      );

      const snapshotPathA = join(cloneA, 'src', 'lib', 'github', 'snapshot.json');
      const statePathA = join(cloneA, '.github-sync-state.json');

      // 2a. Restore before data/github-snapshot exists -> clean no-op
      const initialRestore = restoreSnapshotFromBranch({
        repoDir: cloneA,
        snapshotPath: snapshotPathA,
        statePath: statePathA,
        requireState: true
      });
      expect(initialRestore.branchExisted).toBe(false);
      expect(initialRestore.restoredSnapshot).toBe(false);

      // 2b. Modify tracked src/lib/github/snapshot.json in main working tree (dirty tree!)
      const snapV1 = makeSampleSnapshot('hash-v1', '2026-12-29T10:00:00.000Z');
      const stateV1: GitHubSyncState = {
        ...createEmptySyncState(),
        etags: { '/users/ademkrks': '"etag-v1"' },
        knownExternalRepos: ['dreamshiftdev/dreamshift'],
        lastHeartbeatAt: '2026-12-29T10:00:00.000Z'
      };
      writeFileSync(snapshotPathA, `${JSON.stringify(snapV1, null, 2)}\n`, 'utf-8');
      writeFileSync(statePathA, `${JSON.stringify(stateV1, null, 2)}\n`, 'utf-8');

      // Persist MUST succeed cleanly via isolated worktree despite dirty tracked snapshot.json!
      const persistV1 = persistSnapshotToBranch({
        repoDir: cloneA,
        snapshotPath: snapshotPathA,
        statePath: statePathA,
        commitMessage: 'chore(github-sync): initial verified snapshot (hash-v1)'
      });
      expect(persistV1.createdBranch).toBe(true);
      expect(persistV1.committed).toBe(true);
      expect(persistV1.pushed).toBe(true);
      expect(persistV1.commitSha).toBeTruthy();

      // Main working tree stays on main branch cleanly
      expect(git(['rev-parse', '--abbrev-ref', 'HEAD'], cloneA)).toBe('main');

      // Verify bot author identity on remote data/github-snapshot commit
      const authorLine = git(
        ['log', '-1', '--format=%an <%ae>', `refs/heads/${DEFAULT_SNAPSHOT_BRANCH}`],
        bareRemote
      );
      expect(authorLine).toBe(`${BOT_GIT_NAME} <${BOT_GIT_EMAIL}>`);

      // 3. Fresh single-branch clone (cloneB) restores from remote via explicit fetch refspec
      git(
        ['clone', '--single-branch', '--branch', 'main', '--depth', '1', bareRemote, cloneB],
        sandbox
      );
      const snapshotPathB = join(cloneB, 'src', 'lib', 'github', 'snapshot.json');
      const statePathB = join(cloneB, '.github-sync-state.json');

      const restoredB = restoreSnapshotFromBranch({
        repoDir: cloneB,
        snapshotPath: snapshotPathB,
        statePath: statePathB,
        requireState: true
      });
      expect(restoredB.branchExisted).toBe(true);
      expect(restoredB.restoredSnapshot).toBe(true);
      expect(restoredB.restoredState).toBe(true);
      expect(restoredB.snapshot?.contentHash).toBe('hash-v1');
      expect(restoredB.state?.etags['/users/ademkrks']).toBe('"etag-v1"');

      // 4. Subsequent update on existing snapshot branch (with dirty tracked snapshot.json in cloneB)
      const snapV2 = makeSampleSnapshot('hash-v2', '2026-12-29T10:15:00.000Z');
      const stateV2: GitHubSyncState = {
        ...stateV1,
        etags: { '/users/ademkrks': '"etag-v2"' },
        lastHeartbeatAt: '2026-12-29T10:15:00.000Z'
      };
      writeFileSync(snapshotPathB, `${JSON.stringify(snapV2, null, 2)}\n`, 'utf-8');
      writeFileSync(statePathB, `${JSON.stringify(stateV2, null, 2)}\n`, 'utf-8');

      const persistV2 = persistSnapshotToBranch({
        repoDir: cloneB,
        snapshotPath: snapshotPathB,
        statePath: statePathB,
        commitMessage: 'chore(github-sync): update verified snapshot (hash-v2)'
      });
      expect(persistV2.createdBranch).toBe(false);
      expect(persistV2.committed).toBe(true);
      expect(persistV2.pushed).toBe(true);

      // 5. Post-deploy markSnapshotPublished records lastPublishedAt & lastPublishedContentHash
      const markRes = markSnapshotPublished({
        repoDir: cloneB,
        publishedHash: 'hash-v2',
        nowIso: '2026-12-29T10:18:00.000Z'
      });
      expect(markRes.publishedContentHash).toBe('hash-v2');
      expect(markRes.publishedAt).toBe('2026-12-29T10:18:00.000Z');
      expect(markRes.persist.pushed).toBe(true);

      // Verify cloneA restores the confirmed published metadata
      const restoredAfterPublish = restoreSnapshotFromBranch({
        repoDir: cloneA,
        snapshotPath: snapshotPathA,
        statePath: statePathA,
        requireState: true
      });
      expect(restoredAfterPublish.snapshot?.contentHash).toBe('hash-v2');
      expect(restoredAfterPublish.snapshot?.lastPublishedAt).toBe('2026-12-29T10:18:00.000Z');
      expect(restoredAfterPublish.state?.lastPublishedContentHash).toBe('hash-v2');
      expect(restoredAfterPublish.state?.lastPublishedAt).toBe('2026-12-29T10:18:00.000Z');

      // 6. Verify restore fails LOUDLY (never masked with || true) if snapshot branch is corrupt/missing files
      const corruptRepo = join(sandbox, 'corrupt');
      git(['clone', '--branch', DEFAULT_SNAPSHOT_BRANCH, bareRemote, corruptRepo], sandbox);
      git(['config', 'user.name', 'Test'], corruptRepo);
      git(['config', 'user.email', 'test@example.com'], corruptRepo);
      git(['rm', 'public-snapshot.json'], corruptRepo);
      git(['commit', '-m', 'break snapshot branch'], corruptRepo);
      git(['push', 'origin', DEFAULT_SNAPSHOT_BRANCH], corruptRepo);

      expect(() =>
        restoreSnapshotFromBranch({
          repoDir: cloneA,
          snapshotPath: snapshotPathA,
          statePath: statePathA,
          requireState: true
        })
      ).toThrow(/public-snapshot\.json could not be read/);

      // Ensure disk snapshotPathA was not overwritten by the failed restore
      const intact = JSON.parse(readFileSync(snapshotPathA, 'utf-8')) as GitHubSnapshot;
      expect(intact.contentHash).toBe('hash-v2');
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  }, 30_000);
});
