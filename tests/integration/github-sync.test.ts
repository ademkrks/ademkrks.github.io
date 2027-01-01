import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GitHubApiError,
  type GitHubTransport,
  type HttpResult
} from '../../scripts/github-sync/client.ts';
import { fetchPublicGitHubData } from '../../scripts/github-sync/fetchers.ts';
import {
  buildNormalizedSnapshot,
  computeContentHash,
  deduplicateCommits,
  sanitizeHeadline
} from '../../scripts/github-sync/normalize.ts';
import {
  DEFAULT_HEARTBEAT_PUBLISH_INTERVAL_MS,
  reconcileSnapshot
} from '../../scripts/github-sync/reconcile.ts';
import {
  assertSnapshotPrivacy,
  createEmptySyncState,
  validatePublicSyncState
} from '../../scripts/github-sync/privacy-guard.ts';
import {
  AUTHORIZED_PRIVATE_PROJECT_SLUGS,
  GitHubSnapshotSchema,
  computeSnapshotFreshness,
  createEmptySnapshot,
  type GitHubCommit,
  type GitHubSnapshot,
  type PrivateActivitySnapshot
} from '#lib/github/schema.ts';

type RouteHandler = (etag?: string) => HttpResult<unknown> | Promise<HttpResult<unknown>>;

function createMockTransport(routes: Map<string, RouteHandler>): GitHubTransport {
  return {
    async request<T>(endpoint: string, options?: { etag?: string }): Promise<HttpResult<T>> {
      const handler = routes.get(endpoint);
      if (!handler) {
        throw new GitHubApiError(`Not found: ${endpoint}`, 404);
      }
      return (await handler(options?.etag)) as HttpResult<T>;
    }
  };
}

function ok<T>(data: T, extra: Partial<HttpResult<T>> = {}): HttpResult<T> {
  return {
    status: 200,
    data,
    notModified: false,
    rateLimitRemaining: 950,
    ...extra
  };
}

function notModified(etag?: string): HttpResult<null> {
  return {
    status: 304,
    data: null,
    etag,
    notModified: true,
    rateLimitRemaining: 950
  };
}

const PR_QUERY = encodeURIComponent('author:ademkrks is:public type:pr');
const ISSUE_QUERY = encodeURIComponent('author:ademkrks is:public type:issue');

function buildBaselineRoutes(
  overrides: Record<string, RouteHandler> = {}
): Map<string, RouteHandler> {
  const routes = new Map<string, RouteHandler>([
    [
      '/users/ademkrks',
      (etag) =>
        etag === '"etag-profile"'
          ? notModified(etag)
          : ok(
              {
                login: 'ademkrks',
                name: 'Ali Adem Karakaş',
                html_url: 'https://github.com/ademkrks',
                email: 'private-personal@example.com',
                public_repos: 2,
                followers: 6,
                created_at: '2025-04-13T18:02:36Z'
              },
              { etag: '"etag-profile"' }
            )
    ],
    [
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100',
      (etag) =>
        etag === '"etag-owned"'
          ? notModified(etag)
          : ok(
              [
                {
                  id: 10,
                  node_id: 'R_10',
                  full_name: 'ademkrks/movie-shelf',
                  name: 'movie-shelf',
                  owner: { login: 'ademkrks' },
                  private: false,
                  fork: false,
                  description: 'Movie library app',
                  html_url: 'https://github.com/ademkrks/movie-shelf',
                  default_branch: 'main',
                  language: 'TypeScript',
                  stargazers_count: 3,
                  forks_count: 1,
                  pushed_at: '2026-12-20T10:00:00Z',
                  updated_at: '2026-12-20T10:00:00Z'
                },
                {
                  // Private FIP repo MUST always be excluded
                  id: 99,
                  node_id: 'R_99',
                  full_name: 'ademkrks/fip',
                  name: 'fip',
                  owner: { login: 'ademkrks' },
                  private: true,
                  fork: false,
                  description: 'Secret private research',
                  html_url: 'https://github.com/ademkrks/fip',
                  default_branch: 'main'
                }
              ],
              {
                etag: '"etag-owned"',
                linkHeader:
                  '<https://api.github.com/users/ademkrks/repos?type=owner&sort=pushed&per_page=100&page=2>; rel="next"'
              }
            )
    ],
    [
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100&page=2',
      () =>
        ok([
          {
            id: 11,
            node_id: 'R_11',
            full_name: 'ademkrks/fingpt-micro',
            name: 'fingpt-micro',
            owner: { login: 'ademkrks' },
            private: false,
            fork: false,
            description: null,
            html_url: 'https://github.com/ademkrks/fingpt-micro',
            default_branch: 'main',
            language: 'Python',
            stargazers_count: 1,
            forks_count: 0,
            pushed_at: '2026-12-26T10:00:00Z',
            updated_at: '2026-12-26T10:00:00Z'
          }
        ])
    ],
    [
      '/repos/ademkrks/movie-shelf/languages',
      (etag) =>
        etag === '"etag-ms-lang"'
          ? notModified(etag)
          : ok({ TypeScript: 8000, CSS: 2000 }, { etag: '"etag-ms-lang"' })
    ],
    [
      '/repos/ademkrks/movie-shelf/branches?per_page=30',
      (etag) =>
        etag === '"etag-ms-branches"'
          ? notModified(etag)
          : ok([{ name: 'main' }, { name: 'develop' }], { etag: '"etag-ms-branches"' })
    ],
    [
      '/repos/ademkrks/movie-shelf/commits?sha=main&author=ademkrks&per_page=100',
      (etag) =>
        etag === '"etag-ms-main-commits"'
          ? notModified(etag)
          : ok(
              [
                {
                  sha: '1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa11',
                  html_url:
                    'https://github.com/ademkrks/movie-shelf/commit/1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa11',
                  commit: {
                    message: 'feat: initial commit\nSigned-off-by: user@example.com',
                    author: { date: '2026-12-20T09:00:00Z' }
                  },
                  author: { login: 'ademkrks' }
                }
              ],
              { etag: '"etag-ms-main-commits"' }
            )
    ],
    [
      '/repos/ademkrks/movie-shelf/commits?sha=develop&author=ademkrks&per_page=100',
      (etag) =>
        etag === '"etag-ms-dev-commits"'
          ? notModified(etag)
          : ok(
              [
                {
                  sha: '1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa11',
                  html_url:
                    'https://github.com/ademkrks/movie-shelf/commit/1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa11',
                  commit: {
                    message: 'feat: initial commit',
                    author: { date: '2026-12-20T09:00:00Z' }
                  },
                  author: { login: 'ademkrks' }
                }
              ],
              { etag: '"etag-ms-dev-commits"' }
            )
    ],
    [
      '/repos/ademkrks/movie-shelf/releases?per_page=30',
      (etag) =>
        etag === '"etag-ms-releases"'
          ? notModified(etag)
          : ok(
              [
                {
                  id: 500,
                  tag_name: 'v1.0.0',
                  name: 'v1.0.0 Release',
                  published_at: '2026-12-21T10:00:00Z',
                  html_url: 'https://github.com/ademkrks/movie-shelf/releases/tag/v1.0.0',
                  prerelease: false,
                  draft: false
                }
              ],
              { etag: '"etag-ms-releases"' }
            )
    ],
    [
      '/repos/ademkrks/fingpt-micro/languages',
      (etag) =>
        etag === '"etag-fg-lang"'
          ? notModified(etag)
          : ok({ Python: 5000 }, { etag: '"etag-fg-lang"' })
    ],
    [
      '/repos/ademkrks/fingpt-micro/branches?per_page=30',
      (etag) =>
        etag === '"etag-fg-branches"'
          ? notModified(etag)
          : ok([{ name: 'main' }], { etag: '"etag-fg-branches"' })
    ],
    [
      '/repos/ademkrks/fingpt-micro/commits?sha=main&author=ademkrks&per_page=100',
      (etag) =>
        etag === '"etag-fg-commits"' ? notModified(etag) : ok([], { etag: '"etag-fg-commits"' })
    ],
    [
      '/repos/ademkrks/fingpt-micro/releases?per_page=30',
      (etag) =>
        etag === '"etag-fg-releases"' ? notModified(etag) : ok([], { etag: '"etag-fg-releases"' })
    ],
    [
      `/search/issues?q=${PR_QUERY}&sort=updated&order=desc&per_page=100&page=1`,
      (etag) =>
        etag === '"etag-prs"'
          ? notModified(etag)
          : ok(
              {
                total_count: 1,
                items: [
                  {
                    node_id: 'PR_8031',
                    number: 8031,
                    title: 'Inbox search: keep literal "me" in search highlights',
                    state: 'closed',
                    created_at: '2026-12-25T10:00:00Z',
                    updated_at: '2026-12-26T10:00:00Z',
                    html_url: 'https://github.com/dreamshiftdev/dreamshift/pull/8031',
                    repository_url: 'https://api.github.com/repos/dreamshiftdev/dreamshift',
                    user: { login: 'ademkrks' },
                    pull_request: { merged_at: '2026-12-26T10:00:00Z' }
                  }
                ]
              },
              { etag: '"etag-prs"' }
            )
    ],
    [
      `/search/issues?q=${ISSUE_QUERY}&sort=updated&order=desc&per_page=100&page=1`,
      (etag) =>
        etag === '"etag-issues"'
          ? notModified(etag)
          : ok(
              {
                total_count: 1,
                items: [
                  {
                    node_id: 'ISS_101',
                    number: 101,
                    title: 'Track archive retention behavior',
                    state: 'open',
                    created_at: '2026-12-24T10:00:00Z',
                    updated_at: '2026-12-24T10:00:00Z',
                    html_url: 'https://github.com/ademkrks/movie-shelf/issues/101',
                    repository_url: 'https://api.github.com/repos/ademkrks/movie-shelf',
                    user: { login: 'ademkrks' }
                  }
                ]
              },
              { etag: '"etag-issues"' }
            )
    ],
    [
      '/users/ademkrks/events/public?per_page=100',
      (etag) => (etag === '"etag-events"' ? notModified(etag) : ok([], { etag: '"etag-events"' }))
    ],
    [
      '/repos/dreamshiftdev/dreamshift',
      (etag) =>
        etag === '"etag-ds-repo"'
          ? notModified(etag)
          : ok(
              {
                id: 777,
                node_id: 'R_777',
                full_name: 'dreamshiftdev/dreamshift',
                name: 'dreamshift',
                owner: { login: 'dreamshiftdev' },
                private: false,
                fork: false,
                description: 'Background AI agents',
                html_url: 'https://github.com/dreamshiftdev/dreamshift',
                default_branch: 'main',
                language: 'TypeScript',
                stargazers_count: 120,
                forks_count: 25
              },
              { etag: '"etag-ds-repo"' }
            )
    ],
    [
      '/repos/dreamshiftdev/dreamshift/pulls/8031/commits?per_page=100',
      (etag) =>
        etag === '"etag-ds-pr-commits"'
          ? notModified(etag)
          : ok(
              [
                {
                  sha: '2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb22',
                  html_url:
                    'https://github.com/dreamshiftdev/dreamshift/commit/2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb22',
                  commit: {
                    message: 'fix(search): preserve literal me',
                    author: { date: '2026-12-25T12:00:00Z' }
                  },
                  author: { login: 'ademkrks' }
                }
              ],
              { etag: '"etag-ds-pr-commits"' }
            )
    ]
  ]);

  for (const [k, v] of Object.entries(overrides)) {
    routes.set(k, v);
  }
  return routes;
}

describe('Phase 3 sequential GitHub synchronization pipeline', () => {
  it('1 & 2. runs initial sync and preserves 100% of records on identical second sync returning 304 Not Modified', async () => {
    const routes = buildBaselineRoutes();
    const transport = createMockTransport(routes);

    // Sync 1: initial sync from empty snapshot
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport,
      previousState: createEmptySyncState(),
      previousSnapshot: createEmptySnapshot('ademkrks'),
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    expect(sync1.snapshot.syncStatus).toBe('ok');
    expect(sync1.snapshot.stats.ownedPublicRepos).toBe(2);
    expect(sync1.snapshot.stats.externalPublicRepos).toBe(1);
    expect(sync1.snapshot.stats.trackedCommits).toBe(2);
    expect(sync1.snapshot.stats.mergedPullRequests).toBe(1);
    expect(sync1.snapshot.stats.totalIssues).toBe(1);
    expect(sync1.snapshot.stats.totalReleases).toBe(1);
    expect(sync1.snapshot.repositories.some((r) => r.name === 'fip')).toBe(false);
    expect(sync1.unverifiedVisibilityRepos).toEqual([]);
    expect(() => assertSnapshotPrivacy(sync1.snapshot)).not.toThrow();
    expect(() => validatePublicSyncState(sync1.nextState)).not.toThrow();

    const rec1 = reconcileSnapshot(createEmptySnapshot('ademkrks'), sync1.snapshot, {
      nowIso: '2026-12-29T10:00:00.000Z',
      lastPublishedContentHash: null,
      lastPublishedAt: null,
      unverifiedVisibilityRepos: sync1.unverifiedVisibilityRepos
    });
    expect(rec1.ok).toBe(true);
    expect(rec1.changed).toBe(true);
    expect(rec1.shouldDeploy).toBe(true);
    // lastPublishedAt MUST remain null until Pages deployment actually succeeds!
    expect(rec1.snapshot.lastPublishedAt).toBeNull();

    // Simulate confirmed Pages deployment recording published hash & timestamp
    const publishedHash = rec1.snapshot.contentHash;
    const publishedAt = '2026-12-29T10:03:00.000Z';
    const publishedSnapshot: GitHubSnapshot = { ...rec1.snapshot, lastPublishedAt: publishedAt };
    const publishedState = validatePublicSyncState({
      ...sync1.nextState,
      lastPublishedContentHash: publishedHash,
      lastPublishedAt: publishedAt
    });

    // Sync 2: EVERY endpoint returns 304 Not Modified via cached ETags
    const sync2 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport,
      previousState: publishedState,
      previousSnapshot: publishedSnapshot,
      nowIso: '2026-12-29T10:15:00.000Z'
    });

    expect(sync2.snapshot.syncStatus).toBe('ok');
    expect(sync2.snapshot.stats.ownedPublicRepos).toBe(2);
    expect(sync2.snapshot.stats.externalPublicRepos).toBe(1);
    expect(sync2.snapshot.stats.trackedCommits).toBe(2);
    expect(sync2.snapshot.stats.mergedPullRequests).toBe(1);
    expect(sync2.snapshot.stats.totalIssues).toBe(1);
    expect(sync2.snapshot.stats.totalReleases).toBe(1);
    expect(sync2.snapshot.contentHash).toBe(publishedSnapshot.contentHash);

    const rec2 = reconcileSnapshot(publishedSnapshot, sync2.snapshot, {
      nowIso: '2026-12-29T10:15:00.000Z',
      lastPublishedContentHash: publishedState.lastPublishedContentHash,
      lastPublishedAt: publishedState.lastPublishedAt,
      unverifiedVisibilityRepos: sync2.unverifiedVisibilityRepos
    });
    expect(rec2.ok).toBe(true);
    expect(rec2.changed).toBe(false);
    expect(rec2.hasUnpublishedChange).toBe(false);
    expect(rec2.heartbeatPublishDue).toBe(false);
    expect(rec2.shouldDeploy).toBe(false);
    expect(rec2.shouldCommitSnapshot).toBe(false);
  });

  it('2b. preserves ALL deterministic rich-snapshot counts (9 owned, 10 external, 161 commits, 4 merged PRs, 1 open PR, 2 issues, 1 release) under full 304 Not Modified simulation', async () => {
    const ownedRepos = Array.from({ length: 9 }, (_, i) => ({
      id: 1000 + i,
      nodeId: `R_OWN_${i}`,
      fullName: `ademkrks/repo-${i + 1}`,
      name: `repo-${i + 1}`,
      owner: 'ademkrks',
      isOwned: true,
      isFork: false,
      description: `Owned public repository #${i + 1}`,
      htmlUrl: `https://github.com/ademkrks/repo-${i + 1}`,
      homepage: null,
      defaultBranch: 'main',
      primaryLanguage: i % 2 === 0 ? 'TypeScript' : 'Python',
      languages: i % 2 === 0 ? { TypeScript: 12000 } : { Python: 8000 },
      stargazersCount: i === 0 ? 2 : 0,
      forksCount: 0,
      pushedAt: '2026-12-30T10:00:00Z',
      updatedAt: '2026-12-30T10:00:00Z',
      trackedBranches: ['main']
    }));

    const externalRepos = Array.from({ length: 10 }, (_, i) => ({
      id: 2000 + i,
      nodeId: `R_EXT_${i}`,
      fullName: i === 0 ? 'dreamshiftdev/dreamshift' : `oss-org-${i}/project-${i}`,
      name: i === 0 ? 'dreamshift' : `project-${i}`,
      owner: i === 0 ? 'dreamshiftdev' : `oss-org-${i}`,
      isOwned: false,
      isFork: false,
      description: `External public repository #${i + 1}`,
      htmlUrl:
        i === 0
          ? 'https://github.com/dreamshiftdev/dreamshift'
          : `https://github.com/oss-org-${i}/project-${i}`,
      homepage: null,
      defaultBranch: 'main',
      primaryLanguage: 'TypeScript',
      languages: {},
      stargazersCount: 10 + i,
      forksCount: 2,
      pushedAt: '2026-12-29T10:00:00Z',
      updatedAt: '2026-12-29T10:00:00Z',
      trackedBranches: ['main']
    }));

    const fixtureCommits: GitHubCommit[] = Array.from({ length: 161 }, (_, i) => {
      const hex = (i + 1).toString(16).padStart(7, '0');
      const sha = `${hex}aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`;
      const repo = ownedRepos[i % ownedRepos.length]!;
      return {
        sha,
        shortSha: sha.slice(0, 7),
        repoFullName: repo.fullName,
        isExternalRepo: false,
        branch: 'main',
        messageHeadline: `feat: deterministic commit #${i + 1}`,
        authoredAt: `2026-12-${String((i % 28) + 1).padStart(2, '0')}T10:00:00Z`,
        authorLogin: 'ademkrks',
        isOwnContribution: true,
        htmlUrl: `${repo.htmlUrl}/commit/${sha}`
      };
    });

    const fixturePrs = [
      ...Array.from({ length: 4 }, (_, i) => ({
        nodeId: `PR_MERGED_${i + 1}`,
        number: 8000 + i,
        repoFullName: 'dreamshiftdev/dreamshift',
        isExternalRepo: true,
        title: `Merged PR #${i + 1}`,
        state: 'merged' as const,
        createdAt: '2026-12-20T10:00:00Z',
        updatedAt: '2026-12-25T10:00:00Z',
        mergedAt: '2026-12-25T10:00:00Z',
        htmlUrl: `https://github.com/dreamshiftdev/dreamshift/pull/${8000 + i}`,
        authorLogin: 'ademkrks',
        isOwnContribution: true
      })),
      {
        nodeId: 'PR_OPEN_1',
        number: 8109,
        repoFullName: 'dreamshiftdev/dreamshift',
        isExternalRepo: true,
        title: 'Open PR #8109',
        state: 'open' as const,
        createdAt: '2026-12-26T10:00:00Z',
        updatedAt: '2026-12-28T10:00:00Z',
        mergedAt: null,
        htmlUrl: 'https://github.com/dreamshiftdev/dreamshift/pull/8109',
        authorLogin: 'ademkrks',
        isOwnContribution: true
      }
    ];

    const fixtureIssues = [
      {
        nodeId: 'ISS_FIX_1',
        number: 1,
        repoFullName: 'ademkrks/repo-1',
        isExternalRepo: false,
        title: 'Deterministic issue #1',
        state: 'open' as const,
        createdAt: '2026-12-21T10:00:00Z',
        updatedAt: '2026-12-21T10:00:00Z',
        htmlUrl: 'https://github.com/ademkrks/repo-1/issues/1',
        authorLogin: 'ademkrks',
        isOwnContribution: true
      },
      {
        nodeId: 'ISS_FIX_2',
        number: 2,
        repoFullName: 'ademkrks/repo-2',
        isExternalRepo: false,
        title: 'Deterministic issue #2',
        state: 'closed' as const,
        createdAt: '2026-12-22T10:00:00Z',
        updatedAt: '2026-12-23T10:00:00Z',
        htmlUrl: 'https://github.com/ademkrks/repo-2/issues/2',
        authorLogin: 'ademkrks',
        isOwnContribution: true
      }
    ];

    const fixtureReleases = [
      {
        id: 9001,
        repoFullName: 'ademkrks/repo-1',
        tagName: 'v1.0.0',
        name: 'Initial release',
        publishedAt: '2026-12-24T10:00:00Z',
        htmlUrl: 'https://github.com/ademkrks/repo-1/releases/tag/v1.0.0',
        isPrerelease: false
      }
    ];

    const deterministicFixture = buildNormalizedSnapshot({
      username: 'ademkrks',
      profile: {
        login: 'ademkrks',
        name: 'Ali Adem Karakaş',
        html_url: 'https://github.com/ademkrks',
        public_repos: 9,
        followers: 6,
        created_at: '2025-04-13T18:02:36Z'
      },
      repositories: [...ownedRepos, ...externalRepos],
      commits: fixtureCommits,
      pullRequests: fixturePrs,
      issues: fixtureIssues,
      releases: fixtureReleases,
      branchesScanned: 9,
      truncatedBySearchLimit: false,
      truncatedByRateLimit: false,
      failedEndpoints: [],
      nowIso: '2026-12-30T23:20:00.000Z'
    });
    expect(deterministicFixture.contentHash).toBe(computeContentHash(deterministicFixture));
    expect(() => assertSnapshotPrivacy(deterministicFixture)).not.toThrow();

    const all304Transport: GitHubTransport = {
      async request<T>(_endpoint: string, options?: { etag?: string }): Promise<HttpResult<T>> {
        return notModified(options?.etag ?? '"etag-cached"') as HttpResult<T>;
      }
    };

    const cachedState = validatePublicSyncState({
      schemaVersion: 1,
      etags: {
        '/users/ademkrks': '"etag-cached"',
        '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100': '"etag-cached"'
      },
      multiPageEndpoints: [],
      knownExternalRepos: deterministicFixture.repositories
        .filter((r) => !r.isOwned)
        .map((r) => r.fullName),
      lastHeartbeatAt: deterministicFixture.lastSuccessfulSyncAt,
      lastPublishedContentHash: deterministicFixture.contentHash,
      lastPublishedAt: '2026-12-30T23:25:00.000Z'
    });

    const sync304 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: all304Transport,
      previousState: cachedState,
      previousSnapshot: deterministicFixture,
      nowIso: '2026-12-30T23:35:00.000Z'
    });

    expect(sync304.snapshot.syncStatus).toBe('ok');
    expect(sync304.snapshot.stats.ownedPublicRepos).toBe(9);
    expect(sync304.snapshot.stats.externalPublicRepos).toBe(10);
    expect(sync304.snapshot.stats.trackedCommits).toBe(161);
    expect(sync304.snapshot.stats.mergedPullRequests).toBe(4);
    expect(sync304.snapshot.stats.openPullRequests).toBe(1);
    expect(sync304.snapshot.stats.totalIssues).toBe(2);
    expect(sync304.snapshot.stats.totalReleases).toBe(1);
    expect(sync304.snapshot.contentHash).toBe(deterministicFixture.contentHash);

    const rec = reconcileSnapshot(deterministicFixture, sync304.snapshot, {
      nowIso: '2026-12-30T23:35:00.000Z',
      lastPublishedContentHash: deterministicFixture.contentHash,
      lastPublishedAt: '2026-12-30T23:25:00.000Z',
      unverifiedVisibilityRepos: sync304.unverifiedVisibilityRepos
    });
    expect(rec.ok).toBe(true);
    expect(rec.changed).toBe(false);
    expect(rec.shouldDeploy).toBe(false);
    expect(rec.shouldCommitSnapshot).toBe(false);
  });

  it('2c. handles already-published snapshots with configured partial/ok private activity across 304 syncs and private activation transitions', async () => {
    const routes = buildBaselineRoutes();
    const transport = createMockTransport(routes);

    // Seed an already-published public snapshot (lastPublishedAt !== null)
    const initialPublic = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport,
      previousState: createEmptySyncState(),
      previousSnapshot: createEmptySnapshot('ademkrks'),
      nowIso: '2027-01-01T13:03:00.000Z'
    });
    const initialPublishedAt = '2027-01-01T13:04:26.571Z';
    const publishedPublicSnapshot: GitHubSnapshot = {
      ...initialPublic.snapshot,
      lastPublishedAt: initialPublishedAt
    };

    // Build deterministic configured private activity (matching partial multi-project production shape:
    // FIP ok with 41 commits, CipherGroup partial due to branch cap with 0 commits, Milevora ok with 15 commits)
    const privateCommits = [
      ...Array.from({ length: 41 }, (_, i) => {
        const hex = (i + 1).toString(16).padStart(16, '0');
        return {
          id: `priv_${hex}`,
          commitFingerprint: `fp_${hex.padEnd(24, 'a')}`,
          projectSlug: 'fip' as const,
          projectDisplayName: 'Financial Intelligence Platform (FIP)' as const,
          shortSha: hex.slice(-7),
          authoredAt: `2026-12-${String((i % 28) + 1).padStart(2, '0')}T12:00:00Z`,
          headline: null,
          headlineStatus: 'withheld' as const
        };
      }),
      ...Array.from({ length: 15 }, (_, i) => {
        const hex = (1000 + i).toString(16).padStart(16, '0');
        return {
          id: `priv_${hex}`,
          commitFingerprint: `fp_${hex.padEnd(24, 'b')}`,
          projectSlug: 'milevora' as const,
          projectDisplayName: 'Milevora' as const,
          shortSha: hex.slice(-7),
          authoredAt: `2026-10-${String((i % 28) + 1).padStart(2, '0')}T12:00:00Z`,
          headline: null,
          headlineStatus: 'withheld' as const
        };
      })
    ];

    const configuredPrivateActivity: PrivateActivitySnapshot = {
      ...publishedPublicSnapshot.privateActivity,
      status: 'partial',
      lastSuccessfulSyncAt: '2027-01-01T14:02:06.627Z',
      projects: [
        {
          projectSlug: 'fip',
          displayName: 'Financial Intelligence Platform (FIP)',
          visibility: 'private',
          commitCount: 41,
          approvedHeadlinesCount: 0,
          withheldHeadlinesCount: 41,
          latestCommitAt: '2026-12-28T12:00:00Z',
          oldestCommitAt: '2026-12-01T12:00:00Z',
          backfillComplete: true,
          branchesListComplete: true,
          branchCoverage: [
            {
              branchId: 'br_0000000000000001',
              backfillComplete: true,
              oldestCommitAt: '2026-12-01T12:00:00Z',
              latestCommitAt: '2026-12-28T12:00:00Z',
              lastIncrementalTruncated: false
            }
          ],
          syncStatus: 'ok'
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
          branchCoverage: [
            {
              branchId: 'br_0000000000000002',
              backfillComplete: true,
              oldestCommitAt: null,
              latestCommitAt: null,
              lastIncrementalTruncated: false
            }
          ],
          syncStatus: 'partial'
        },
        {
          projectSlug: 'milevora',
          displayName: 'Milevora',
          visibility: 'private',
          commitCount: 15,
          approvedHeadlinesCount: 0,
          withheldHeadlinesCount: 15,
          latestCommitAt: '2026-10-15T12:00:00Z',
          oldestCommitAt: '2026-10-01T12:00:00Z',
          backfillComplete: true,
          branchesListComplete: true,
          branchCoverage: [
            {
              branchId: 'br_0000000000000003',
              backfillComplete: true,
              oldestCommitAt: '2026-10-01T12:00:00Z',
              latestCommitAt: '2026-10-15T12:00:00Z',
              lastIncrementalTruncated: false
            }
          ],
          syncStatus: 'ok'
        }
      ],
      commits: privateCommits,
      coverage: {
        authorizedProjectsCount: 3,
        syncedProjectsCount: 2,
        branchesScannedCount: 10,
        truncatedByRateLimit: false,
        incompleteBackfillProjects: ['ciphergroup'],
        failedProjectSlugs: ['ciphergroup'],
        limitations: ['Bounded per-run limits applied; CipherGroup branch list exceeded cap.']
      },
      stats: {
        authorizedProjects: 3,
        totalCommits: 56,
        approvedHeadlines: 0,
        withheldHeadlines: 56
      }
    };

    // Transition: public endpoints return 304 while private sync activates with 56 commits
    const pub304 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport,
      previousState: validatePublicSyncState({
        ...initialPublic.nextState,
        lastPublishedContentHash: publishedPublicSnapshot.contentHash,
        lastPublishedAt: initialPublishedAt
      }),
      previousSnapshot: publishedPublicSnapshot,
      nowIso: '2027-01-01T14:02:06.627Z'
    });

    const candidateWithPrivateDraft: GitHubSnapshot = {
      ...pub304.snapshot,
      privateActivity: configuredPrivateActivity
    };
    const candidateWithPrivate = GitHubSnapshotSchema.parse({
      ...candidateWithPrivateDraft,
      contentHash: computeContentHash(candidateWithPrivateDraft)
    });
    expect(() => assertSnapshotPrivacy(candidateWithPrivate)).not.toThrow();
    expect(candidateWithPrivate.contentHash).not.toBe(publishedPublicSnapshot.contentHash);

    const recActivated = reconcileSnapshot(publishedPublicSnapshot, candidateWithPrivate, {
      nowIso: '2027-01-01T14:02:06.627Z',
      lastPublishedContentHash: publishedPublicSnapshot.contentHash,
      lastPublishedAt: initialPublishedAt,
      unverifiedVisibilityRepos: pub304.unverifiedVisibilityRepos
    });
    expect(recActivated.ok).toBe(true);
    expect(recActivated.changed).toBe(true);
    expect(recActivated.hasUnpublishedChange).toBe(true);
    expect(recActivated.shouldDeploy).toBe(true);
    expect(recActivated.shouldCommitSnapshot).toBe(true);
    // Prior lastPublishedAt is preserved until Pages deployment actually confirms
    expect(recActivated.snapshot.lastPublishedAt).toBe(initialPublishedAt);
    expect(recActivated.snapshot.privateActivity.status).toBe('partial');
    expect(recActivated.snapshot.privateActivity.stats.totalCommits).toBe(56);

    // Subsequent unchanged 304 run AFTER the private snapshot has been published -> skip deploy
    const secondPublishedAt = '2027-01-01T14:05:00.000Z';
    const publishedWithPrivate: GitHubSnapshot = {
      ...recActivated.snapshot,
      lastPublishedAt: secondPublishedAt
    };
    const pub304Again = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport,
      previousState: validatePublicSyncState({
        ...pub304.nextState,
        lastPublishedContentHash: publishedWithPrivate.contentHash,
        lastPublishedAt: secondPublishedAt
      }),
      previousSnapshot: publishedWithPrivate,
      nowIso: '2027-01-01T14:20:00.000Z'
    });
    const unchangedCandidateDraft: GitHubSnapshot = {
      ...pub304Again.snapshot,
      privateActivity: configuredPrivateActivity
    };
    const unchangedCandidate = GitHubSnapshotSchema.parse({
      ...unchangedCandidateDraft,
      contentHash: computeContentHash(unchangedCandidateDraft)
    });
    const recUnchanged = reconcileSnapshot(publishedWithPrivate, unchangedCandidate, {
      nowIso: '2027-01-01T14:20:00.000Z',
      lastPublishedContentHash: publishedWithPrivate.contentHash,
      lastPublishedAt: secondPublishedAt,
      unverifiedVisibilityRepos: pub304Again.unverifiedVisibilityRepos
    });
    expect(recUnchanged.ok).toBe(true);
    expect(recUnchanged.changed).toBe(false);
    expect(recUnchanged.shouldDeploy).toBe(false);
    expect(recUnchanged.shouldCommitSnapshot).toBe(false);
    expect(recUnchanged.snapshot.lastPublishedAt).toBe(secondPublishedAt);
    expect(recUnchanged.snapshot.privateActivity.stats.totalCommits).toBe(56);
  });

  it('2d. enforces structural, hash, allowlist, and privacy invariants on the active workspace snapshot.json without assuming unconfigured or unpublished state', () => {
    const activePath = resolve('src/lib/github/snapshot.json');
    const active = GitHubSnapshotSchema.parse(JSON.parse(readFileSync(activePath, 'utf-8')));

    expect(active.contentHash).toBe(computeContentHash(active));
    expect(() => assertSnapshotPrivacy(active)).not.toThrow();

    const allowedSlugs = new Set<string>(AUTHORIZED_PRIVATE_PROJECT_SLUGS);
    for (const proj of active.privateActivity.projects) {
      expect(allowedSlugs.has(proj.projectSlug)).toBe(true);
      expect(proj.visibility).toBe('private');
    }
    for (const commit of active.privateActivity.commits) {
      expect(allowedSlugs.has(commit.projectSlug)).toBe(true);
      expect(commit.id).toMatch(/^priv_[0-9a-f]{16}$/);
      expect(commit.shortSha).toMatch(/^[0-9a-f]{7}$/i);
      if (commit.headlineStatus === 'withheld') {
        expect(commit.headline).toBeNull();
      } else {
        expect(commit.headline).not.toBeNull();
      }
    }
  });

  it('3. incrementally adds new commit and new external PR while retaining >250 verified historical commits without archive truncation', async () => {
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    // Seed 260 verified historical commits on movie-shelf to verify archive retention > 250
    const historicalCommits: GitHubCommit[] = Array.from({ length: 260 }, (_, idx) => {
      const hex = idx.toString(16).padStart(7, '0');
      const sha = `${hex}ccccccccccccccccccccccccccccccccc`;
      return {
        sha,
        shortSha: sha.slice(0, 7),
        repoFullName: 'ademkrks/movie-shelf',
        isExternalRepo: false,
        branch: 'main',
        messageHeadline: `chore: historical commit #${idx + 1}`,
        authoredAt: `2026-06-${String((idx % 28) + 1).padStart(2, '0')}T10:00:00Z`,
        authorLogin: 'ademkrks',
        isOwnContribution: true,
        htmlUrl: `https://github.com/ademkrks/movie-shelf/commit/${sha}`
      };
    });
    const prevWithArchive: GitHubSnapshot = {
      ...sync1.snapshot,
      commits: [...sync1.snapshot.commits, ...historicalCommits]
    };

    const nextRoutes = buildBaselineRoutes({
      '/repos/ademkrks/movie-shelf/commits?sha=main&author=ademkrks&per_page=100': () =>
        ok(
          [
            {
              sha: '3333333ddddddddddddddddddddddddddddddd33',
              html_url:
                'https://github.com/ademkrks/movie-shelf/commit/3333333ddddddddddddddddddddddddddddddd33',
              commit: {
                message: 'feat: add incremental sync regression coverage',
                author: { date: '2026-12-29T11:00:00Z' }
              },
              author: { login: 'ademkrks' }
            }
          ],
          { etag: '"etag-ms-main-commits-v2"' }
        ),
      [`/search/issues?q=${PR_QUERY}&sort=updated&order=desc&per_page=100&page=1`]: () =>
        ok(
          {
            total_count: 2,
            items: [
              {
                node_id: 'PR_9001',
                number: 9001,
                title: 'External feature contribution',
                state: 'open',
                created_at: '2026-12-29T11:05:00Z',
                updated_at: '2026-12-29T11:05:00Z',
                html_url: 'https://github.com/otherorg/toolkit/pull/9001',
                repository_url: 'https://api.github.com/repos/otherorg/toolkit',
                user: { login: 'ademkrks' },
                pull_request: { merged_at: null }
              }
            ]
          },
          { etag: '"etag-prs-v2"' }
        ),
      '/repos/otherorg/toolkit': () =>
        ok(
          {
            id: 888,
            node_id: 'R_888',
            full_name: 'otherorg/toolkit',
            name: 'toolkit',
            owner: { login: 'otherorg' },
            private: false,
            fork: false,
            description: 'Open source CLI toolkit',
            html_url: 'https://github.com/otherorg/toolkit',
            default_branch: 'main',
            language: 'TypeScript',
            stargazers_count: 42,
            forks_count: 5
          },
          { etag: '"etag-toolkit"' }
        ),
      '/repos/otherorg/toolkit/pulls/9001/commits?per_page=100': () =>
        ok([
          {
            sha: '4444444eeeeeeeeeeeeeeeeeeeeeeeeeeeeeee44',
            html_url:
              'https://github.com/otherorg/toolkit/commit/4444444eeeeeeeeeeeeeeeeeeeeeeeeeeeeeee44',
            commit: {
              message: 'feat: implement new external command',
              author: { date: '2026-12-29T11:04:00Z' }
            },
            author: { login: 'ademkrks' }
          }
        ])
    });

    const sync2 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(nextRoutes),
      previousState: sync1.nextState,
      previousSnapshot: prevWithArchive,
      nowIso: '2026-12-29T11:15:00.000Z'
    });

    expect(sync2.snapshot.syncStatus).toBe('ok');
    // 2 baseline + 260 historical + 1 new owned commit + 1 new external PR commit = 264 commits (> 250 retained!)
    expect(sync2.snapshot.stats.trackedCommits).toBe(264);
    expect(sync2.snapshot.commits.length).toBe(264);
    expect(sync2.snapshot.stats.externalPublicRepos).toBe(2);
    expect(sync2.snapshot.stats.mergedPullRequests).toBe(1);
    expect(sync2.snapshot.stats.openPullRequests).toBe(1);
    expect(sync2.snapshot.coverage.limitations.some((l) => l.includes('Sync bounds:'))).toBe(true);
  });

  it('4. preserves verified history on partial pagination failure and blocks publishing when visibility pagination is incomplete', async () => {
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    // Case A: page 2 of commits fails with 500 -> preserves page 1 + prior verified commits, marks partial
    const commitPage2FailRoutes = buildBaselineRoutes({
      '/repos/ademkrks/movie-shelf/commits?sha=main&author=ademkrks&per_page=100': () =>
        ok(
          [
            {
              sha: '5555555fffffffffffffffffffffffffffffff55',
              html_url:
                'https://github.com/ademkrks/movie-shelf/commit/5555555fffffffffffffffffffffffffffffff55',
              commit: {
                message: 'feat: page 1 commit',
                author: { date: '2026-12-29T10:30:00Z' }
              },
              author: { login: 'ademkrks' }
            }
          ],
          {
            linkHeader:
              '<https://api.github.com/repos/ademkrks/movie-shelf/commits?sha=main&author=ademkrks&per_page=100&page=2>; rel="next"'
          }
        ),
      '/repos/ademkrks/movie-shelf/commits?sha=main&author=ademkrks&per_page=100&page=2': () => {
        throw new GitHubApiError('Upstream 502', 502);
      }
    });

    const partialCommitsSync = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(commitPage2FailRoutes),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      nowIso: '2026-12-29T10:45:00.000Z'
    });
    expect(partialCommitsSync.snapshot.syncStatus).toBe('partial');
    expect(partialCommitsSync.snapshot.stats.trackedCommits).toBe(3); // 2 prior + 1 from page 1
    expect(partialCommitsSync.snapshot.coverage.failedEndpoints.length).toBeGreaterThan(0);

    // Case B: page 2 of owned repos fails with 500 -> preserves both owned repos, blocks publishing unverified visibility
    const ownedPage2FailRoutes = buildBaselineRoutes({
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100': () =>
        ok(
          [
            {
              id: 10,
              node_id: 'R_10',
              full_name: 'ademkrks/movie-shelf',
              name: 'movie-shelf',
              owner: { login: 'ademkrks' },
              private: false,
              fork: false,
              description: 'Movie library app',
              html_url: 'https://github.com/ademkrks/movie-shelf',
              default_branch: 'main',
              language: 'TypeScript',
              stargazers_count: 3,
              forks_count: 1,
              pushed_at: '2026-12-20T10:00:00Z',
              updated_at: '2026-12-20T10:00:00Z'
            }
          ],
          {
            linkHeader:
              '<https://api.github.com/users/ademkrks/repos?type=owner&sort=pushed&per_page=100&page=2>; rel="next"'
          }
        ),
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100&page=2': () => {
        throw new GitHubApiError('Server Error', 500);
      }
    });

    const partialOwnedSync = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(ownedPage2FailRoutes),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      nowIso: '2026-12-29T10:50:00.000Z'
    });
    expect(partialOwnedSync.snapshot.stats.ownedPublicRepos).toBe(2);
    expect(partialOwnedSync.unverifiedVisibilityRepos).toContain('owned:*');

    const rec = reconcileSnapshot(sync1.snapshot, partialOwnedSync.snapshot, {
      nowIso: '2026-12-29T10:50:00.000Z',
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: '2026-12-29T10:05:00.000Z',
      unverifiedVisibilityRepos: partialOwnedSync.unverifiedVisibilityRepos
    });
    expect(rec.ok).toBe(false);
    expect(rec.shouldDeploy).toBe(false);
    expect(rec.snapshot).toBe(sync1.snapshot);
  });

  it('5. handles rate limiting after successful earlier requests without erasing history or publishing unverified visibility', async () => {
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    const rateLimitedRoutes = buildBaselineRoutes({
      // Profile & owned repos succeed, then PR search hits rate limit
      [`/search/issues?q=${PR_QUERY}&sort=updated&order=desc&per_page=100&page=1`]: () => {
        throw new GitHubApiError('API rate limit exceeded', 403, true);
      }
    });

    const rlSync = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(rateLimitedRoutes),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      nowIso: '2026-12-29T10:20:00.000Z'
    });

    expect(rlSync.snapshot.syncStatus).toBe('partial');
    expect(rlSync.snapshot.coverage.truncatedByRateLimit).toBe(true);
    // Preserves previously verified owned & external repos and commits without erasure
    expect(rlSync.snapshot.stats.ownedPublicRepos).toBe(2);
    expect(rlSync.snapshot.stats.externalPublicRepos).toBe(1);
    expect(rlSync.snapshot.stats.trackedCommits).toBe(2);
    // External repo could not be revalidated due to rate limit -> blocks publishing unverified visibility
    expect(rlSync.unverifiedVisibilityRepos).toContain('dreamshiftdev/dreamshift');

    const rec = reconcileSnapshot(sync1.snapshot, rlSync.snapshot, {
      nowIso: '2026-12-29T10:20:00.000Z',
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: '2026-12-29T10:05:00.000Z',
      unverifiedVisibilityRepos: rlSync.unverifiedVisibilityRepos
    });
    expect(rec.ok).toBe(false);
    expect(rec.shouldDeploy).toBe(false);
    expect(rec.snapshot).toBe(sync1.snapshot);
  });

  it('6. purges newly private owned & external repos, linked records, and cached ETags on confirmed visibility transitions', async () => {
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });
    expect(sync1.nextState.etags['/repos/ademkrks/movie-shelf/languages']).toBe('"etag-ms-lang"');
    expect(sync1.nextState.etags['/repos/dreamshiftdev/dreamshift']).toBe('"etag-ds-repo"');
    expect(
      sync1.nextState.etags['/repos/dreamshiftdev/dreamshift/pulls/8031/commits?per_page=100']
    ).toBe('"etag-ds-pr-commits"');

    // Owned repo `movie-shelf` is now private (absent from complete 200 list); external `dreamshift` returns 404
    const transitionRoutes = buildBaselineRoutes({
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100': () =>
        ok(
          [
            {
              id: 11,
              node_id: 'R_11',
              full_name: 'ademkrks/fingpt-micro',
              name: 'fingpt-micro',
              owner: { login: 'ademkrks' },
              private: false,
              fork: false,
              description: null,
              html_url: 'https://github.com/ademkrks/fingpt-micro',
              default_branch: 'main',
              language: 'Python',
              stargazers_count: 1,
              forks_count: 0,
              pushed_at: '2026-12-26T10:00:00Z',
              updated_at: '2026-12-26T10:00:00Z'
            }
          ],
          { etag: '"etag-owned-v2"' }
        ),
      '/repos/dreamshiftdev/dreamshift': () => {
        throw new GitHubApiError('Not Found', 404);
      }
    });

    const sync2 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(transitionRoutes),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      nowIso: '2026-12-29T10:30:00.000Z'
    });

    expect(sync2.inaccessibleRepos).toContain('ademkrks/movie-shelf');
    expect(sync2.inaccessibleRepos).toContain('dreamshiftdev/dreamshift');
    expect(sync2.unverifiedVisibilityRepos).toEqual([]);
    // Only fingpt-micro remains; all commits, PRs, issues, releases, and activity for private repos are purged
    expect(sync2.snapshot.repositories.map((r) => r.fullName)).toEqual(['ademkrks/fingpt-micro']);
    expect(sync2.snapshot.commits).toHaveLength(0);
    expect(sync2.snapshot.pullRequests).toHaveLength(0);
    expect(sync2.snapshot.issues).toHaveLength(0);
    expect(sync2.snapshot.releases).toHaveLength(0);
    expect(sync2.snapshot.activity).toHaveLength(0);
    // Cached ETags for purged repos MUST also be pruned from public sync-state.json!
    expect(
      Object.keys(sync2.nextState.etags).some((k) => k.toLowerCase().includes('movie-shelf'))
    ).toBe(false);
    expect(
      Object.keys(sync2.nextState.etags).some((k) => k.toLowerCase().includes('dreamshift'))
    ).toBe(false);
    expect(sync2.nextState.knownExternalRepos).toEqual([]);

    // Confirmed purge triggers immediate deploy so private records are removed from the published site
    const rec = reconcileSnapshot(sync1.snapshot, sync2.snapshot, {
      nowIso: '2026-12-29T10:30:00.000Z',
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: '2026-12-29T10:05:00.000Z',
      unverifiedVisibilityRepos: sync2.unverifiedVisibilityRepos
    });
    expect(rec.ok).toBe(true);
    expect(rec.changed).toBe(true);
    expect(rec.shouldDeploy).toBe(true);
  });

  it('7. rejects malformed responses and preserves last-known-good snapshot', async () => {
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    // Malformed page 1 owned repos response throws rather than publishing empty owned list
    const malformedOwnedRoutes = buildBaselineRoutes({
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100': () => ok({ broken: true })
    });

    await expect(
      fetchPublicGitHubData({
        username: 'ademkrks',
        transport: createMockTransport(malformedOwnedRoutes),
        previousState: sync1.nextState,
        previousSnapshot: sync1.snapshot,
        nowIso: '2026-12-29T10:15:00.000Z'
      })
    ).rejects.toThrow(/Failed to verify owned public repositories/);

    // Reconciling a failed sync (null) preserves previous snapshot completely
    const failedRec = reconcileSnapshot(sync1.snapshot, null, {
      nowIso: '2026-12-29T10:15:00.000Z',
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: '2026-12-29T10:05:00.000Z'
    });
    expect(failedRec.ok).toBe(false);
    expect(failedRec.snapshot).toBe(sync1.snapshot);
    expect(failedRec.shouldDeploy).toBe(false);
  });

  it('9 & 10. retries unpublished changes after failed deployment and triggers bounded 24h static heartbeat on long-term unchanged sync', async () => {
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    // Scenario 9: Previous sync updated snapshot to contentHash H2, but GitHub Pages deploy FAILED
    // so lastPublishedContentHash is still H1 ("old-published-hash")!
    const retryAfterDeployFail = reconcileSnapshot(sync1.snapshot, sync1.snapshot, {
      nowIso: '2026-12-29T10:15:00.000Z',
      lastPublishedContentHash: 'old-published-hash',
      lastPublishedAt: '2026-12-29T09:00:00.000Z'
    });
    expect(retryAfterDeployFail.ok).toBe(true);
    expect(retryAfterDeployFail.changed).toBe(false);
    expect(retryAfterDeployFail.hasUnpublishedChange).toBe(true);
    expect(retryAfterDeployFail.shouldDeploy).toBe(true);
    expect(retryAfterDeployFail.shouldCommitSnapshot).toBe(true);
    // lastPublishedAt is NOT mutated until deployment actually succeeds
    expect(retryAfterDeployFail.snapshot.lastPublishedAt).toBe('2026-12-29T09:00:00.000Z');

    // Scenario 10a: Deployment succeeded at 10:20; 6 hours later unchanged sync does NOT deploy
    const publishedAt = '2026-12-29T10:20:00.000Z';
    const unchangedWithin24h = reconcileSnapshot(sync1.snapshot, sync1.snapshot, {
      nowIso: '2026-12-29T16:20:00.000Z',
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: publishedAt
    });
    expect(unchangedWithin24h.changed).toBe(false);
    expect(unchangedWithin24h.hasUnpublishedChange).toBe(false);
    expect(unchangedWithin24h.heartbeatPublishDue).toBe(false);
    expect(unchangedWithin24h.shouldDeploy).toBe(false);
    expect(unchangedWithin24h.shouldCommitSnapshot).toBe(false);

    // Scenario 10b: 24h+ later, unchanged healthy sync triggers bounded static heartbeat publication
    // so the static site's lastSuccessfulSyncAt refreshes before the 36h UI stale threshold!
    const after24hIso = new Date(
      Date.parse(publishedAt) + DEFAULT_HEARTBEAT_PUBLISH_INTERVAL_MS + 60_000
    ).toISOString();
    const heartbeatSync = reconcileSnapshot(sync1.snapshot, sync1.snapshot, {
      nowIso: after24hIso,
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: publishedAt
    });
    expect(heartbeatSync.ok).toBe(true);
    expect(heartbeatSync.changed).toBe(false);
    expect(heartbeatSync.hasUnpublishedChange).toBe(false);
    expect(heartbeatSync.heartbeatPublishDue).toBe(true);
    expect(heartbeatSync.shouldDeploy).toBe(true);
    expect(heartbeatSync.shouldCommitSnapshot).toBe(true);
    expect(heartbeatSync.snapshot.lastSuccessfulSyncAt).toBe(after24hIso);
    expect(computeSnapshotFreshness(heartbeatSync.snapshot, Date.parse(after24hIso) + 60_000)).toBe(
      'fresh'
    );
  });

  it('11. enforces strict privacy and schema validation on BOTH snapshot and public sync-state.json', () => {
    expect(sanitizeHeadline('fix: contact dev@example.com for details')).not.toContain(
      'dev@example.com'
    );

    const leakyEmail = {
      ...createEmptySnapshot('ademkrks'),
      commits: [
        {
          sha: '1234567',
          shortSha: '1234567',
          repoFullName: 'ademkrks/movie-shelf',
          isExternalRepo: false,
          branch: 'main',
          messageHeadline: 'contact ali@example.com',
          authoredAt: '2026-12-29T00:00:00Z',
          authorLogin: 'ademkrks',
          isOwnContribution: true,
          htmlUrl: 'https://github.com/ademkrks/movie-shelf/commit/1234567'
        }
      ]
    };
    expect(() => assertSnapshotPrivacy(leakyEmail)).toThrow(/Privacy violation/);

    const leakyToken = {
      ...createEmptySnapshot('ademkrks'),
      commits: [
        {
          sha: '1234567',
          shortSha: '1234567',
          repoFullName: 'ademkrks/movie-shelf',
          isExternalRepo: false,
          branch: 'main',
          messageHeadline: 'leak ghp_1234567890abcdef',
          authoredAt: '2026-12-29T00:00:00Z',
          authorLogin: 'ademkrks',
          isOwnContribution: true,
          htmlUrl: 'https://github.com/ademkrks/movie-shelf/commit/1234567'
        }
      ]
    };
    expect(() => assertSnapshotPrivacy(leakyToken)).toThrow(/Security violation/);

    // Public sync-state.json independent validation:
    // 1. Rejects non-allowlisted / arbitrary ETag endpoint keys
    expect(() =>
      validatePublicSyncState({
        schemaVersion: 1,
        etags: { 'https://evil.example/raw?token=123': '"abc"' },
        knownExternalRepos: [],
        lastHeartbeatAt: null
      })
    ).toThrow();

    // 2. Rejects malformed ETag values (must be standard HTTP ETag)
    expect(() =>
      validatePublicSyncState({
        schemaVersion: 1,
        etags: { '/users/ademkrks': 'ghp_1234567890secret' },
        knownExternalRepos: [],
        lastHeartbeatAt: null
      })
    ).toThrow();

    // 3. Rejects private FIP repo references in etags or knownExternalRepos
    expect(() =>
      validatePublicSyncState({
        schemaVersion: 1,
        etags: { '/repos/ademkrks/fip/commits?sha=main': '"abc"' },
        knownExternalRepos: [],
        lastHeartbeatAt: null
      })
    ).toThrow();

    expect(() =>
      validatePublicSyncState({
        schemaVersion: 1,
        etags: {},
        knownExternalRepos: ['ademkrks/financial-intelligence-platform'],
        lastHeartbeatAt: null
      })
    ).toThrow();

    // 4. Accepts valid public sync-state
    const validState = validatePublicSyncState({
      schemaVersion: 1,
      etags: {
        '/users/ademkrks': 'W/"abcdef0123456789"',
        '/repos/dreamshiftdev/dreamshift': '"etag-123"'
      },
      knownExternalRepos: ['dreamshiftdev/dreamshift'],
      lastHeartbeatAt: '2026-12-29T10:00:00.000Z',
      lastPublishedContentHash: 'a7c4f4bb7b4d164f8d53d2c9',
      lastPublishedAt: '2026-12-29T10:05:00.000Z'
    });
    expect(validState.lastPublishedContentHash).toBe('a7c4f4bb7b4d164f8d53d2c9');

    // Deduplication preserves PR number metadata across branch & PR commit listings
    const deduped = deduplicateCommits([
      {
        sha: 'abcdef12345',
        shortSha: 'abcdef1',
        repoFullName: 'ademkrks/movie-shelf',
        isExternalRepo: false,
        branch: 'main',
        messageHeadline: 'first',
        authoredAt: '2026-12-29T00:00:00Z',
        authorLogin: 'ademkrks',
        isOwnContribution: true,
        htmlUrl: 'https://github.com/ademkrks/movie-shelf/commit/abcdef12345'
      },
      {
        sha: 'abcdef12345',
        shortSha: 'abcdef1',
        repoFullName: 'ademkrks/movie-shelf',
        isExternalRepo: false,
        branch: 'pr#1',
        messageHeadline: 'first',
        authoredAt: '2026-12-29T00:00:00Z',
        authorLogin: 'ademkrks',
        isOwnContribution: true,
        htmlUrl: 'https://github.com/ademkrks/movie-shelf/commit/abcdef12345',
        prNumber: 1
      }
    ]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.prNumber).toBe(1);
  });

  it('12. carry-forward regressions: workflow sync_ok gate, incomplete owned pagination != deletion, multi-page ETag safety, and new PR commit priority', async () => {
    // A. Workflow build_and_deploy MUST require sync_ok == 'true' even on main-branch push
    const workflowYaml = readFileSync(resolve('.github/workflows/sync-and-deploy.yml'), 'utf-8');
    expect(workflowYaml).toContain(
      "if: needs.sync.outputs.sync_ok == 'true' && (needs.sync.outputs.should_deploy == 'true' || github.event_name == 'push')"
    );
    expect(workflowYaml).toContain(
      'PRIVATE_REPO_READ_TOKEN: ${{ secrets.PRIVATE_REPO_READ_TOKEN }}'
    );

    // B. Multi-page endpoint does NOT retain page-1 ETag, so page-2 changes are NEVER concealed by a page-1 304!
    const sync1 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: createEmptySyncState(),
      nowIso: '2026-12-29T10:00:00.000Z'
    });
    const ownedEp = '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100';
    expect(sync1.nextState.multiPageEndpoints).toContain(ownedEp);
    expect(sync1.nextState.etags[ownedEp]).toBeUndefined();

    let seenPage1Etag: string | undefined = 'sentinel';
    const page2UpdatedRoutes = buildBaselineRoutes({
      [ownedEp]: (etag) => {
        seenPage1Etag = etag;
        return ok(
          [
            {
              id: 10,
              node_id: 'R_10',
              full_name: 'ademkrks/movie-shelf',
              name: 'movie-shelf',
              owner: { login: 'ademkrks' },
              private: false,
              fork: false,
              description: 'Movie library app',
              html_url: 'https://github.com/ademkrks/movie-shelf',
              default_branch: 'main',
              language: 'TypeScript',
              stargazers_count: 3,
              forks_count: 1,
              pushed_at: '2026-12-20T10:00:00Z',
              updated_at: '2026-12-20T10:00:00Z'
            }
          ],
          {
            etag: '"etag-owned"',
            linkHeader:
              '<https://api.github.com/users/ademkrks/repos?type=owner&sort=pushed&per_page=100&page=2>; rel="next"'
          }
        );
      },
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100&page=2': () =>
        ok([
          {
            id: 11,
            node_id: 'R_11',
            full_name: 'ademkrks/fingpt-micro',
            name: 'fingpt-micro',
            owner: { login: 'ademkrks' },
            private: false,
            fork: false,
            description: 'Updated description on page 2',
            html_url: 'https://github.com/ademkrks/fingpt-micro',
            default_branch: 'main',
            language: 'Python',
            stargazers_count: 9,
            forks_count: 2,
            pushed_at: '2026-12-29T10:10:00Z',
            updated_at: '2026-12-29T10:10:00Z'
          }
        ])
    });

    const sync2 = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(page2UpdatedRoutes),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      nowIso: '2026-12-29T10:15:00.000Z'
    });
    expect(seenPage1Etag).toBeUndefined();
    const updatedPage2Repo = sync2.snapshot.repositories.find(
      (r) => r.fullName === 'ademkrks/fingpt-micro'
    );
    expect(updatedPage2Repo?.stargazersCount).toBe(9);
    expect(updatedPage2Repo?.description).toBe('Updated description on page 2');

    // C. Incomplete owned-repo pagination (maxPagesPerEndpoint = 1 while Link: rel="next" exists)
    //    MUST NOT mark page-2 owned repo (fingpt-micro) as deleted!
    const truncatedOwnedSync = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(buildBaselineRoutes()),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      maxPagesPerEndpoint: 1,
      nowIso: '2026-12-29T10:20:00.000Z'
    });
    expect(truncatedOwnedSync.inaccessibleRepos).toEqual([]);
    expect(truncatedOwnedSync.snapshot.stats.ownedPublicRepos).toBe(2);
    expect(truncatedOwnedSync.unverifiedVisibilityRepos).toContain('owned:* (pagination_limit)');

    const truncatedRec = reconcileSnapshot(sync1.snapshot, truncatedOwnedSync.snapshot, {
      nowIso: '2026-12-29T10:20:00.000Z',
      lastPublishedContentHash: sync1.snapshot.contentHash,
      lastPublishedAt: '2026-12-29T10:05:00.000Z',
      unverifiedVisibilityRepos: truncatedOwnedSync.unverifiedVisibilityRepos
    });
    expect(truncatedRec.ok).toBe(false);
    expect(truncatedRec.shouldDeploy).toBe(false);

    // D. New / recently updated PRs MUST be prioritized ahead of older historical PRs when maxPrCommitsToFetch is tight
    const fetchedPrCommitEndpoints: string[] = [];
    const prPriorityRoutes = buildBaselineRoutes({
      [`/search/issues?q=${PR_QUERY}&sort=updated&order=desc&per_page=100&page=1`]: () =>
        ok({
          total_count: 2,
          items: [
            {
              node_id: 'PR_9999',
              number: 9999,
              title: 'Brand new PR should not be starved by older historical PRs',
              state: 'open',
              created_at: '2026-12-29T10:25:00Z',
              updated_at: '2026-12-29T10:25:00Z',
              html_url: 'https://github.com/dreamshiftdev/dreamshift/pull/9999',
              repository_url: 'https://api.github.com/repos/dreamshiftdev/dreamshift',
              user: { login: 'ademkrks' },
              pull_request: { merged_at: null }
            }
          ]
        }),
      '/repos/dreamshiftdev/dreamshift/pulls/8031/commits?per_page=100': () => {
        fetchedPrCommitEndpoints.push('8031');
        return ok([]);
      },
      '/repos/dreamshiftdev/dreamshift/pulls/9999/commits?per_page=100': () => {
        fetchedPrCommitEndpoints.push('9999');
        return ok([
          {
            sha: '8888888fffffffffffffffffffffffffffffff88',
            html_url:
              'https://github.com/dreamshiftdev/dreamshift/commit/8888888fffffffffffffffffffffffffffffff88',
            commit: {
              message: 'feat: prioritized new PR commit',
              author: { date: '2026-12-29T10:24:00Z' }
            },
            author: { login: 'ademkrks' }
          }
        ]);
      }
    });

    const prPrioritySync = await fetchPublicGitHubData({
      username: 'ademkrks',
      transport: createMockTransport(prPriorityRoutes),
      previousState: sync1.nextState,
      previousSnapshot: sync1.snapshot,
      maxPrCommitsToFetch: 1,
      nowIso: '2026-12-29T10:30:00.000Z'
    });
    expect(fetchedPrCommitEndpoints).toEqual(['9999']);
    expect(
      prPrioritySync.snapshot.commits.some(
        (c) => c.sha === '8888888fffffffffffffffffffffffffffffff88'
      )
    ).toBe(true);
  });
});
