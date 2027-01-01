import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertSnapshotPrivacy,
  validatePublicSyncState,
  type GitHubSyncState
} from './privacy-guard.ts';
import { GitHubSnapshotSchema, type GitHubSnapshot } from '../../src/lib/github/schema.ts';

export const DEFAULT_SNAPSHOT_BRANCH = 'data/github-snapshot';
export const BOT_GIT_NAME = 'github-actions[bot]';
export const BOT_GIT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';

interface GitRunResult {
  status: number;
  stdout: string;
  stderr: string;
}

function runGit(args: string[], cwd: string): GitRunResult {
  const res = spawnSync('git', args, {
    cwd,
    encoding: 'utf-8',
    windowsHide: true
  });
  if (res.error) {
    throw res.error;
  }
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? ''
  };
}

function runGitChecked(args: string[], cwd: string, context: string): string {
  const res = runGit(args, cwd);
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout).trim();
    throw new Error(`${context} (git ${args.join(' ')}): ${detail || `exit ${res.status}`}`);
  }
  return res.stdout;
}

/**
 * Checks whether the target branch exists on the remote without swallowing Git/network errors.
 */
export function remoteBranchExists(
  repoDir: string,
  remote = 'origin',
  branch = DEFAULT_SNAPSHOT_BRANCH
): boolean {
  const out = runGitChecked(
    ['ls-remote', '--heads', remote, `refs/heads/${branch}`],
    repoDir,
    'Failed to inspect remote snapshot branch'
  );
  return out.trim().length > 0;
}

/**
 * Fetches the remote snapshot branch using an explicit destination refspec so
 * refs/remotes/<remote>/<branch> is reliably updated even under single-branch checkouts.
 */
export function fetchSnapshotBranch(
  repoDir: string,
  remote = 'origin',
  branch = DEFAULT_SNAPSHOT_BRANCH
): string {
  const trackingRef = `refs/remotes/${remote}/${branch}`;
  runGitChecked(
    ['fetch', '--depth=1', remote, `+refs/heads/${branch}:${trackingRef}`],
    repoDir,
    `Failed to fetch snapshot branch ${branch}`
  );
  return trackingRef;
}

export interface RestoreBranchOptions {
  repoDir: string;
  snapshotPath: string;
  statePath?: string;
  remote?: string;
  branch?: string;
  requireState?: boolean;
}

export interface RestoreBranchResult {
  branchExisted: boolean;
  restoredSnapshot: boolean;
  restoredState: boolean;
  snapshot?: GitHubSnapshot;
  state?: GitHubSyncState;
}

/**
 * Restores and strictly validates public-snapshot.json (and optionally sync-state.json)
 * from the remote snapshot branch. Never suppresses restore failures when the branch exists.
 */
export function restoreSnapshotFromBranch(options: RestoreBranchOptions): RestoreBranchResult {
  const {
    repoDir,
    snapshotPath,
    statePath,
    remote = 'origin',
    branch = DEFAULT_SNAPSHOT_BRANCH,
    requireState = false
  } = options;

  if (!remoteBranchExists(repoDir, remote, branch)) {
    return {
      branchExisted: false,
      restoredSnapshot: false,
      restoredState: false
    };
  }

  const trackingRef = fetchSnapshotBranch(repoDir, remote, branch);

  const rawSnapshotText = runGitChecked(
    ['show', `${trackingRef}:public-snapshot.json`],
    repoDir,
    'Snapshot branch exists but public-snapshot.json could not be read'
  );

  const parsedSnapshot = GitHubSnapshotSchema.parse(JSON.parse(rawSnapshotText));
  assertSnapshotPrivacy(parsedSnapshot);

  mkdirSync(dirname(snapshotPath), { recursive: true });
  writeFileSync(snapshotPath, `${JSON.stringify(parsedSnapshot, null, 2)}\n`, 'utf-8');

  let restoredState = false;
  let validatedState: GitHubSyncState | undefined;

  if (statePath) {
    const stateRead = runGit(['show', `${trackingRef}:sync-state.json`], repoDir);
    if (stateRead.status !== 0) {
      if (requireState) {
        throw new Error(
          `Snapshot branch exists but sync-state.json could not be read: ${stateRead.stderr.trim()}`
        );
      }
    } else {
      validatedState = validatePublicSyncState(JSON.parse(stateRead.stdout));
      mkdirSync(dirname(statePath), { recursive: true });
      writeFileSync(statePath, `${JSON.stringify(validatedState, null, 2)}\n`, 'utf-8');
      restoredState = true;
    }
  }

  return {
    branchExisted: true,
    restoredSnapshot: true,
    restoredState,
    snapshot: parsedSnapshot,
    state: validatedState
  };
}

export interface PersistBranchOptions {
  repoDir: string;
  snapshotPath: string;
  statePath: string;
  commitMessage: string;
  remote?: string;
  branch?: string;
}

export interface PersistBranchResult {
  createdBranch: boolean;
  committed: boolean;
  pushed: boolean;
  commitSha: string | null;
}

/**
 * Persists validated public-snapshot.json and sync-state.json to the remote snapshot branch
 * using an isolated temporary git worktree so modified tracked files in the main working tree
 * (such as src/lib/github/snapshot.json) never cause checkout conflicts.
 */
export function persistSnapshotToBranch(options: PersistBranchOptions): PersistBranchResult {
  const {
    repoDir,
    snapshotPath,
    statePath,
    commitMessage,
    remote = 'origin',
    branch = DEFAULT_SNAPSHOT_BRANCH
  } = options;

  const validatedSnapshot = GitHubSnapshotSchema.parse(
    JSON.parse(readFileSync(snapshotPath, 'utf-8'))
  );
  assertSnapshotPrivacy(validatedSnapshot);

  const validatedState = validatePublicSyncState(JSON.parse(readFileSync(statePath, 'utf-8')));

  const branchExists = remoteBranchExists(repoDir, remote, branch);
  const worktreeBase = mkdtempSync(join(tmpdir(), 'ademkrks-snapshot-wt-'));
  const worktreeDir = join(worktreeBase, 'wt');

  try {
    if (branchExists) {
      const trackingRef = fetchSnapshotBranch(repoDir, remote, branch);
      runGitChecked(
        ['worktree', 'add', '--detach', worktreeDir, trackingRef],
        repoDir,
        'Failed to create isolated worktree from snapshot branch'
      );
    } else {
      const orphanBranchName = `snapshot-orphan-${Date.now()}-${process.pid}`;
      runGitChecked(
        ['worktree', 'add', '--detach', '--no-checkout', worktreeDir, 'HEAD'],
        repoDir,
        'Failed to create isolated worktree for initial orphan snapshot branch'
      );
      runGitChecked(
        ['checkout', '--orphan', orphanBranchName],
        worktreeDir,
        'Failed to initialize orphan branch in isolated worktree'
      );
      runGit(['rm', '-rf', '--ignore-unmatch', '.'], worktreeDir);
    }

    writeFileSync(
      join(worktreeDir, 'public-snapshot.json'),
      `${JSON.stringify(validatedSnapshot, null, 2)}\n`,
      'utf-8'
    );
    writeFileSync(
      join(worktreeDir, 'sync-state.json'),
      `${JSON.stringify(validatedState, null, 2)}\n`,
      'utf-8'
    );

    runGitChecked(
      ['add', 'public-snapshot.json', 'sync-state.json'],
      worktreeDir,
      'Failed to stage snapshot files in isolated worktree'
    );

    const statusOut = runGitChecked(
      ['status', '--porcelain'],
      worktreeDir,
      'Failed to inspect isolated worktree staging status'
    );

    if (branchExists && statusOut.trim().length === 0) {
      return {
        createdBranch: false,
        committed: false,
        pushed: false,
        commitSha: null
      };
    }

    runGitChecked(
      [
        '-c',
        `user.name=${BOT_GIT_NAME}`,
        '-c',
        `user.email=${BOT_GIT_EMAIL}`,
        'commit',
        '-m',
        commitMessage
      ],
      worktreeDir,
      'Failed to commit snapshot update as bot identity'
    );

    const commitSha = runGitChecked(
      ['rev-parse', 'HEAD'],
      worktreeDir,
      'Failed to read committed snapshot SHA'
    ).trim();

    runGitChecked(
      ['push', remote, `HEAD:refs/heads/${branch}`],
      worktreeDir,
      `Failed to push snapshot branch ${branch}`
    );

    return {
      createdBranch: !branchExists,
      committed: true,
      pushed: true,
      commitSha
    };
  } finally {
    runGit(['worktree', 'remove', '--force', worktreeDir], repoDir);
    rmSync(worktreeBase, { recursive: true, force: true });
    runGit(['worktree', 'prune'], repoDir);
  }
}

export interface MarkPublishedOptions {
  repoDir: string;
  publishedHash?: string;
  nowIso?: string;
  remote?: string;
  branch?: string;
}

export interface MarkPublishedResult {
  publishedAt: string;
  publishedContentHash: string;
  persist: PersistBranchResult;
}

/**
 * Records a confirmed successful GitHub Pages deployment on data/github-snapshot.
 * Must ONLY be called after actions/deploy-pages succeeds.
 */
export function markSnapshotPublished(options: MarkPublishedOptions): MarkPublishedResult {
  const {
    repoDir,
    publishedHash,
    nowIso = new Date().toISOString(),
    remote = 'origin',
    branch = DEFAULT_SNAPSHOT_BRANCH
  } = options;

  const tempDir = mkdtempSync(join(tmpdir(), 'ademkrks-mark-pub-'));
  const snapshotPath = join(tempDir, 'public-snapshot.json');
  const statePath = join(tempDir, 'sync-state.json');

  try {
    const restored = restoreSnapshotFromBranch({
      repoDir,
      snapshotPath,
      statePath,
      remote,
      branch,
      requireState: true
    });

    if (!restored.branchExisted || !restored.snapshot || !restored.state) {
      throw new Error(
        `Cannot record published state: snapshot branch "${branch}" does not exist or is missing required files.`
      );
    }

    const effectiveHash = publishedHash || restored.snapshot.contentHash;
    const updatedSnapshot: GitHubSnapshot = {
      ...restored.snapshot,
      lastPublishedAt: nowIso
    };
    const updatedState: GitHubSyncState = validatePublicSyncState({
      ...restored.state,
      lastPublishedContentHash: effectiveHash,
      lastPublishedAt: nowIso
    });

    assertSnapshotPrivacy(updatedSnapshot);

    writeFileSync(snapshotPath, `${JSON.stringify(updatedSnapshot, null, 2)}\n`, 'utf-8');
    writeFileSync(statePath, `${JSON.stringify(updatedState, null, 2)}\n`, 'utf-8');

    const persist = persistSnapshotToBranch({
      repoDir,
      snapshotPath,
      statePath,
      commitMessage: `chore(github-sync): record confirmed Pages deploy (${effectiveHash})`,
      remote,
      branch
    });

    return {
      publishedAt: nowIso,
      publishedContentHash: effectiveHash,
      persist
    };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function parseArg(name: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function runCli(): void {
  const subcommand = process.argv[2];
  const repoDir = resolve(parseArg('--repo-dir', process.cwd()) ?? process.cwd());
  const remote = parseArg('--remote', 'origin') ?? 'origin';
  const branch = parseArg('--branch', DEFAULT_SNAPSHOT_BRANCH) ?? DEFAULT_SNAPSHOT_BRANCH;

  if (subcommand === 'restore') {
    const snapshotPath = resolve(parseArg('--snapshot', 'src/lib/github/snapshot.json')!);
    const stateArg = parseArg('--state');
    const statePath = stateArg ? resolve(stateArg) : undefined;
    const requireState = hasFlag('--require-state');
    const result = restoreSnapshotFromBranch({
      repoDir,
      snapshotPath,
      statePath,
      remote,
      branch,
      requireState
    });
    console.log(
      JSON.stringify({
        command: 'restore',
        branchExisted: result.branchExisted,
        restoredSnapshot: result.restoredSnapshot,
        restoredState: result.restoredState
      })
    );
    return;
  }

  if (subcommand === 'persist') {
    const snapshotPath = resolve(parseArg('--snapshot', 'src/lib/github/snapshot.json')!);
    const statePath = resolve(parseArg('--state', '.github-sync-state.json')!);
    const message =
      parseArg('--message', 'chore(github-sync): update verified public snapshot') ??
      'chore(github-sync): update verified public snapshot';
    const result = persistSnapshotToBranch({
      repoDir,
      snapshotPath,
      statePath,
      commitMessage: message,
      remote,
      branch
    });
    console.log(JSON.stringify({ command: 'persist', ...result }));
    return;
  }

  if (subcommand === 'mark-published') {
    const publishedHash = parseArg('--published-hash');
    const nowIso = parseArg('--now');
    const result = markSnapshotPublished({
      repoDir,
      publishedHash,
      nowIso,
      remote,
      branch
    });
    console.log(JSON.stringify({ command: 'mark-published', ...result }));
    return;
  }

  throw new Error(
    'Usage: node scripts/github-sync/snapshot-branch.ts <restore|persist|mark-published> [options]'
  );
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  try {
    runCli();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[snapshot-branch] ${message}`);
    process.exitCode = 1;
  }
}
