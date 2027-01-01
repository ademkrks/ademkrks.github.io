import { describe, expect, it } from 'vitest';
import {
  GitHubApiError,
  type GitHubTransport,
  type HttpResult
} from '../../scripts/github-sync/client.ts';
import { runDualGitHubSync } from '../../scripts/github-sync/index.ts';
import {
  assertSnapshotPrivacy,
  createEmptySyncState,
  validatePublicSyncState
} from '../../scripts/github-sync/privacy-guard.ts';
import {
  deduplicatePrivateCommits,
  fetchAuthorizedPrivateActivity,
  reconcileAllowedCommits
} from '../../scripts/github-sync/private-fetchers.ts';
import {
  AUTHORIZED_PRIVATE_REPOS,
  DEFAULT_PRIVATE_PUBLICATION_POLICY,
  computeCommitFingerprint,
  computeOpaquePrivateCommitId,
  evaluatePrivateCommitHeadline,
  resolveAuthorizedPrivateRepo,
  validatePrivateApiEndpoint,
  type PrivatePublicationPolicy
} from '../../scripts/github-sync/private-policy.ts';
import {
  buildCombinedActivityFeed,
  buildCombinedCalendar,
  buildUnifiedCommits
} from '#lib/github/combined.ts';
import { createEmptySnapshot } from '#lib/github/schema.ts';

type RouteHandler = (endpoint: string) => HttpResult<unknown>;

function createTrackedTransport(routes: Map<string, RouteHandler>): {
  transport: GitHubTransport;
  requestedEndpoints: string[];
} {
  const requestedEndpoints: string[] = [];
  const transport: GitHubTransport = {
    async request<T>(endpoint: string): Promise<HttpResult<T>> {
      requestedEndpoints.push(endpoint);
      const handler = routes.get(endpoint);
      if (!handler) {
        throw new GitHubApiError(`Not found: ${endpoint}`, 404);
      }
      return handler(endpoint) as HttpResult<T>;
    }
  };
  return { transport, requestedEndpoints };
}

function ok<T>(data: T, extra: Partial<HttpResult<T>> = {}): HttpResult<T> {
  return {
    status: 200,
    data,
    notModified: false,
    rateLimitRemaining: 900,
    ...extra
  };
}

// Synthetic 40-char commit SHAs for isolated fixtures
const FIP_SHA_1 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1';
const FIP_SHA_2 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2';
const FIP_SHA_3 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa3';
const FIP_SHA_4 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa4';
const CIPHER_SHA_1 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb1';
const MILEVORA_SHA_1 = 'ccccccccccccccccccccccccccccccccccccccc1';

// Distinct 40-char SHAs intentionally sharing the exact same 7-char prefix `deadbee`!
const COLLIDING_PUBLIC_SHA = 'deadbee000000000000000000000000000000001';
const COLLIDING_PRIVATE_SHA = 'deadbee000000000000000000000000000000002';

function buildSyntheticPrivateRoutes(
  overrides: Record<string, RouteHandler> = {}
): Map<string, RouteHandler> {
  const fipMainCommits = '/repos/ademkrks/FIP/commits?sha=main&author=ademkrks&per_page=100';
  const fipDevCommits =
    '/repos/ademkrks/FIP/commits?sha=research-internal&author=ademkrks&per_page=100';
  const cipherMainCommits =
    '/repos/ademkrks/ciphergroup/commits?sha=main&author=ademkrks&per_page=100';
  const milevoraMainCommits =
    '/repos/ademkrks/Milevora/commits?sha=main&author=ademkrks&per_page=100';

  const routes = new Map<string, RouteHandler>([
    [
      '/repos/ademkrks/FIP',
      () => ok({ full_name: 'ademkrks/FIP', private: true, default_branch: 'main' })
    ],
    [
      '/repos/ademkrks/FIP/branches?per_page=100',
      () => ok([{ name: 'main' }, { name: 'research-internal' }])
    ],
    [
      fipMainCommits,
      () =>
        ok([
          {
            // Clean Conventional Commit headline — MUST STILL BE WITHHELD unless explicitly approved by opaque ID!
            sha: FIP_SHA_1,
            commit: {
              message:
                'feat(pipeline): add deterministic schema validation checks\n\nDetailed internal body never published',
              author: { date: '2026-12-28T10:00:00Z' }
            },
            author: { login: 'ademkrks' }
          },
          {
            // Confidential Conventional Commit mentioning customer/account/financial data — MUST BE WITHHELD!
            sha: FIP_SHA_2,
            commit: {
              message: 'feat(billing): onboard Enterprise Client Delta acct-99812 margin target',
              author: { date: '2026-12-27T10:00:00Z' }
            },
            author: { login: 'ademkrks' }
          },
          {
            // Hard-sensitive headline with path & confidential research term — NEVER publishable even if approved!
            sha: FIP_SHA_3,
            commit: {
              message: 'feat(ml): tune sharpe backtest holdout in src/models/alpha.py',
              author: { date: '2026-12-26T10:00:00Z' }
            },
            author: { login: 'ademkrks' }
          },
          {
            // Unidentified author (author: null) -> MUST NOT be attributed to ademkrks!
            sha: FIP_SHA_4,
            commit: {
              message: 'feat: unidentified commit should not be attributed',
              author: { date: '2026-12-25T10:00:00Z' }
            },
            author: null
          }
        ])
    ],
    [
      fipDevCommits,
      () =>
        ok([
          // Cross-branch duplicate of FIP_SHA_1 -> MUST deduplicate via opaque ID
          {
            sha: FIP_SHA_1,
            commit: {
              message: 'feat(pipeline): add deterministic schema validation checks',
              author: { date: '2026-12-28T10:00:00Z' }
            },
            author: { login: 'ademkrks' }
          }
        ])
    ],
    [
      '/repos/ademkrks/ciphergroup',
      () => ok({ full_name: 'ademkrks/ciphergroup', private: true, default_branch: 'main' })
    ],
    ['/repos/ademkrks/ciphergroup/branches?per_page=100', () => ok([{ name: 'main' }])],
    [
      cipherMainCommits,
      () =>
        ok([
          {
            sha: CIPHER_SHA_1,
            commit: {
              message: 'fix(auth): harden session expiry validation checks',
              author: { date: '2026-12-24T09:00:00Z' }
            },
            author: { login: 'ademkrks' }
          }
        ])
    ],
    [
      '/repos/ademkrks/Milevora',
      () => ok({ full_name: 'ademkrks/Milevora', private: true, default_branch: 'main' })
    ],
    ['/repos/ademkrks/Milevora/branches?per_page=100', () => ok([{ name: 'main' }])],
    [
      milevoraMainCommits,
      () =>
        ok([
          {
            sha: MILEVORA_SHA_1,
            commit: {
              message: 'feat(routing): improve trip planning state transitions',
              author: { date: '2026-12-23T14:00:00Z' }
            },
            author: { login: 'ademkrks' }
          }
        ])
    ]
  ]);

  for (const [k, v] of Object.entries(overrides)) {
    routes.set(k, v);
  }
  return routes;
}

function buildMinimalPublicRoutes(
  extraCommits: Array<{ sha: string; message: string; date: string }> = []
): Map<string, RouteHandler> {
  const prQuery = encodeURIComponent('author:ademkrks is:public type:pr');
  const issueQuery = encodeURIComponent('author:ademkrks is:public type:issue');
  return new Map<string, RouteHandler>([
    [
      '/users/ademkrks',
      () =>
        ok({
          login: 'ademkrks',
          name: 'Ali Adem Karakaş',
          html_url: 'https://github.com/ademkrks',
          public_repos: 1,
          followers: 6,
          created_at: '2025-04-13T18:02:36Z'
        })
    ],
    [
      '/users/ademkrks/repos?type=owner&sort=pushed&per_page=100',
      () =>
        ok([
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
            pushed_at: '2026-12-28T10:00:00Z',
            updated_at: '2026-12-28T10:00:00Z'
          }
        ])
    ],
    ['/repos/ademkrks/movie-shelf/languages', () => ok({ TypeScript: 9000 })],
    ['/repos/ademkrks/movie-shelf/branches?per_page=30', () => ok([{ name: 'main' }])],
    [
      '/repos/ademkrks/movie-shelf/commits?sha=main&author=ademkrks&per_page=100',
      () =>
        ok([
          {
            sha: '9999999aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1',
            html_url:
              'https://github.com/ademkrks/movie-shelf/commit/9999999aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1',
            commit: {
              message: 'feat: public movie-shelf commit',
              author: { date: '2026-12-28T08:00:00Z' }
            },
            author: { login: 'ademkrks' }
          },
          ...extraCommits.map((c) => ({
            sha: c.sha,
            html_url: `https://github.com/ademkrks/movie-shelf/commit/${c.sha}`,
            commit: {
              message: c.message,
              author: { date: c.date }
            },
            author: { login: 'ademkrks' }
          }))
        ])
    ],
    ['/repos/ademkrks/movie-shelf/releases?per_page=30', () => ok([])],
    [
      `/search/issues?q=${prQuery}&sort=updated&order=desc&per_page=100&page=1`,
      () => ok({ total_count: 0, items: [] })
    ],
    [
      `/search/issues?q=${issueQuery}&sort=updated&order=desc&per_page=100&page=1`,
      () => ok({ total_count: 0, items: [] })
    ],
    ['/users/ademkrks/events/public?per_page=100', () => ok([])]
  ]);
}

describe('Phase 3.1 & 3.2 hardened selective private repository integration', () => {
  it('1. enforces strict 3-repo allowlist with synthetic negative repos and validates every outgoing private request', async () => {
    expect(AUTHORIZED_PRIVATE_REPOS.map((r) => r.fullName)).toEqual([
      'ademkrks/FIP',
      'ademkrks/ciphergroup',
      'ademkrks/Milevora'
    ]);

    const syntheticUnauthorized = [
      'ademkrks/synthetic-private-alpha',
      'ademkrks/synthetic-archive-repo',
      'ademkrks/unlisted-internal-tool',
      'otherorg/private-sandbox',
      'constructor',
      '__proto__'
    ];
    for (const candidate of syntheticUnauthorized) {
      expect(resolveAuthorizedPrivateRepo(candidate)).toBeNull();
    }

    const fipSpec = AUTHORIZED_PRIVATE_REPOS[0]!;
    // Outgoing request validator rejects unexpected repo paths, off-host URLs, HTTP, traversal, and extra query params
    expect(() =>
      validatePrivateApiEndpoint('/repos/ademkrks/synthetic-private-alpha', fipSpec, 'repo')
    ).toThrow();
    expect(() =>
      validatePrivateApiEndpoint('http://api.github.com/repos/ademkrks/FIP', fipSpec, 'repo')
    ).toThrow();
    expect(() =>
      validatePrivateApiEndpoint('https://evil.example/repos/ademkrks/FIP', fipSpec, 'repo')
    ).toThrow();
    expect(() =>
      validatePrivateApiEndpoint('/repos/ademkrks/FIP/../synthetic-private-alpha', fipSpec, 'repo')
    ).toThrow();
    expect(() =>
      validatePrivateApiEndpoint(
        '/repos/ademkrks/FIP/commits?sha=main&author=otheruser&per_page=100',
        fipSpec,
        'commits',
        'ademkrks'
      )
    ).toThrow();
    expect(() =>
      validatePrivateApiEndpoint(
        '/repos/ademkrks/FIP/commits?sha=main&author=ademkrks&unexpected=1',
        fipSpec,
        'commits',
        'ademkrks'
      )
    ).toThrow();

    const { transport, requestedEndpoints } = createTrackedTransport(buildSyntheticPrivateRoutes());
    const result = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      requestedRepoFullNames: ['ademkrks/FIP', ...syntheticUnauthorized],
      nowIso: '2026-12-29T12:00:00.000Z'
    });

    expect(result.rejectedUnauthorizedRepos).toEqual(syntheticUnauthorized);
    expect(requestedEndpoints.some((ep) => ep.includes('/user/repos'))).toBe(false);
    expect(requestedEndpoints.some((ep) => ep.includes('synthetic'))).toBe(false);
  });

  it('2 & 3. enforces strictly fail-closed headline policy: Conventional Commits withheld by default, explicit opaque-ID approval only, 7-char SHA rejected, hard-sensitive always blocked', async () => {
    const fipId1 = computeOpaquePrivateCommitId('fip', FIP_SHA_1);
    const fipId2 = computeOpaquePrivateCommitId('fip', FIP_SHA_2);
    const fipId3 = computeOpaquePrivateCommitId('fip', FIP_SHA_3);

    // 1) Synthetic confidential Conventional Commit headline MUST be withheld by default!
    expect(
      evaluatePrivateCommitHeadline(
        'feat(billing): onboard Enterprise Client Delta acct-99812 margin target',
        fipId2,
        DEFAULT_PRIVATE_PUBLICATION_POLICY
      )
    ).toEqual({
      headline: null,
      headlineStatus: 'withheld',
      reason: 'sensitive'
    });

    // Even a completely clean Conventional Commit headline WITHOUT sensitive keywords is WITHHELD unless explicitly approved!
    expect(
      evaluatePrivateCommitHeadline(
        'feat(pipeline): add deterministic schema validation checks',
        fipId1,
        DEFAULT_PRIVATE_PUBLICATION_POLICY
      )
    ).toEqual({
      headline: null,
      headlineStatus: 'withheld',
      reason: 'unapproved'
    });

    // 2) 7-character short SHA prefix is NEVER accepted as an approval identifier!
    const shortShaAttemptPolicy: PrivatePublicationPolicy = {
      ...DEFAULT_PRIVATE_PUBLICATION_POLICY,
      approvedHeadlineIds: [FIP_SHA_1.slice(0, 7)]
    };
    expect(
      evaluatePrivateCommitHeadline(
        'feat(pipeline): add deterministic schema validation checks',
        fipId1,
        shortShaAttemptPolicy
      ).headlineStatus
    ).toBe('withheld');

    // 3) Explicitly approved safe headline via opaque commit ID succeeds!
    const explicitPolicy: PrivatePublicationPolicy = {
      ...DEFAULT_PRIVATE_PUBLICATION_POLICY,
      approvedHeadlineIds: [fipId1, fipId2, fipId3]
    };
    expect(
      evaluatePrivateCommitHeadline(
        'feat(pipeline): add deterministic schema validation checks\n\nSecret internal notes',
        fipId1,
        explicitPolicy
      )
    ).toEqual({
      headline: 'feat(pipeline): add deterministic schema validation checks',
      headlineStatus: 'approved',
      reason: 'approved_explicit'
    });

    // 4) Hard-sensitive headlines remain WITHHELD despite explicit opaque-ID approval!
    expect(
      evaluatePrivateCommitHeadline(
        'feat(billing): onboard Enterprise Client Delta acct-99812 margin target',
        fipId2,
        explicitPolicy
      )
    ).toEqual({
      headline: null,
      headlineStatus: 'withheld',
      reason: 'sensitive'
    });
    expect(
      evaluatePrivateCommitHeadline(
        'feat(ml): tune sharpe backtest holdout in src/models/alpha.py',
        fipId3,
        explicitPolicy
      )
    ).toEqual({
      headline: null,
      headlineStatus: 'withheld',
      reason: 'sensitive'
    });

    // End-to-end sync verification with default policy: ALL 5 verified commits are withheld by default!
    const { transport } = createTrackedTransport(buildSyntheticPrivateRoutes());
    const defaultRun = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      nowIso: '2026-12-29T12:00:00.000Z'
    });
    expect(defaultRun.privateActivity.status).toBe('ok');
    expect(defaultRun.privateActivity.stats.totalCommits).toBe(5);
    expect(defaultRun.privateActivity.stats.approvedHeadlines).toBe(0);
    expect(defaultRun.privateActivity.stats.withheldHeadlines).toBe(5);
    const serialized = JSON.stringify(defaultRun.privateActivity);
    expect(serialized).not.toContain('Enterprise Client Delta');
    expect(serialized).not.toContain('acct-99812');
    expect(serialized).not.toContain('alpha.py');
    expect(serialized).not.toContain('research-internal');
    expect(serialized).not.toContain(FIP_SHA_1);
  });

  it('4 & 5. revokes previously approved historical headlines immediately — including when private credentials are missing or sync fails', async () => {
    const fipId1 = computeOpaquePrivateCommitId('fip', FIP_SHA_1);
    const cipherId1 = computeOpaquePrivateCommitId('ciphergroup', CIPHER_SHA_1);
    const { transport } = createTrackedTransport(buildSyntheticPrivateRoutes());

    // Sync 1: explicitly approve fipId1 and cipherId1
    const approvedPolicy: PrivatePublicationPolicy = {
      ...DEFAULT_PRIVATE_PUBLICATION_POLICY,
      approvedHeadlineIds: [fipId1, cipherId1]
    };
    const sync1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      policy: approvedPolicy,
      nowIso: '2026-12-29T10:00:00.000Z'
    });
    expect(sync1.privateActivity.stats.approvedHeadlines).toBe(2);
    expect(sync1.privateActivity.commits.find((c) => c.id === fipId1)?.headline).toContain(
      'deterministic schema validation'
    );

    // Direct deduplicatePrivateCommits check: newly withheld MUST override previously approved!
    const approvedCopy = sync1.privateActivity.commits.find((c) => c.id === fipId1)!;
    const withheldCopy = { ...approvedCopy, headline: null, headlineStatus: 'withheld' as const };
    expect(deduplicatePrivateCommits([approvedCopy, withheldCopy])[0]).toEqual(withheldCopy);

    // Sync 2 (live): revoke fipId1 approval -> fipId1 MUST become withheld immediately while cipherId1 stays approved
    const revokedPolicy: PrivatePublicationPolicy = {
      ...DEFAULT_PRIVATE_PUBLICATION_POLICY,
      approvedHeadlineIds: [cipherId1]
    };
    const sync2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      previousPrivateActivity: sync1.privateActivity,
      policy: revokedPolicy,
      nowIso: '2026-12-29T11:00:00.000Z'
    });
    expect(sync2.privateActivity.commits.find((c) => c.id === fipId1)?.headline).toBeNull();
    expect(sync2.privateActivity.commits.find((c) => c.id === fipId1)?.headlineStatus).toBe(
      'withheld'
    );
    expect(sync2.privateActivity.commits.find((c) => c.id === cipherId1)?.headlineStatus).toBe(
      'approved'
    );
    expect(JSON.stringify(sync2.privateActivity)).not.toContain('deterministic schema validation');

    // Sync 3 (MISSING private credentials — privateTransport: null!):
    // Revoke cipherId1, exclude FIP_SHA_2, and remove Milevora from allowlist -> ALL MUST take effect immediately!
    const fipId2 = computeOpaquePrivateCommitId('fip', FIP_SHA_2);
    const offlineRevocationPolicy: PrivatePublicationPolicy = {
      authorizedProjects: ['fip', 'ciphergroup'],
      publishApprovedHeadlines: true,
      excludedCommitRefs: [fipId2],
      approvedHeadlineIds: []
    };
    const sync3Offline = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: null,
      previousPrivateActivity: sync2.privateActivity,
      policy: offlineRevocationPolicy,
      nowIso: '2026-12-29T12:00:00.000Z'
    });

    expect(sync3Offline.privateActivity.status).toBe('unconfigured');
    expect(sync3Offline.privateActivity.stats.approvedHeadlines).toBe(0);
    expect(
      sync3Offline.privateActivity.commits.find((c) => c.id === cipherId1)?.headline
    ).toBeNull();
    expect(sync3Offline.privateActivity.commits.some((c) => c.id === fipId2)).toBe(false);
    expect(sync3Offline.privateActivity.commits.some((c) => c.projectSlug === 'milevora')).toBe(
      false
    );
    expect(sync3Offline.privateActivity.projects.map((p) => p.projectSlug)).toEqual([
      'fip',
      'ciphergroup'
    ]);

    // Sync 4 (EXPIRED token 401): reconcileAllowedCommits also applies publishApprovedHeadlines: false!
    const expiredTransport: GitHubTransport = {
      async request() {
        throw new GitHubApiError('Bad credentials', 401);
      }
    };
    const sync4Expired = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: expiredTransport,
      previousPrivateActivity: sync1.privateActivity,
      policy: { ...approvedPolicy, publishApprovedHeadlines: false },
      nowIso: '2026-12-29T13:00:00.000Z'
    });
    expect(sync4Expired.privateActivity.status).toBe('unavailable');
    expect(sync4Expired.privateActivity.stats.approvedHeadlines).toBe(0);
    expect(
      reconcileAllowedCommits(sync1.privateActivity, {
        ...approvedPolicy,
        approvedHeadlineIds: []
      }).every((c) => c.headline === null)
    ).toBe(true);
  });

  it('6. rejects malformed, off-host, and unauthorized-repo pagination links before issuing a request', async () => {
    const fipMainCommits = '/repos/ademkrks/FIP/commits?sha=main&author=ademkrks&per_page=100';
    const routes = buildSyntheticPrivateRoutes({
      [fipMainCommits]: () =>
        ok(
          [
            {
              sha: FIP_SHA_1,
              commit: {
                message: 'feat(pipeline): initial page commit',
                author: { date: '2026-12-28T10:00:00Z' }
              },
              author: { login: 'ademkrks' }
            }
          ],
          {
            // Malicious pagination link attempting to pivot to an unauthorized repo!
            linkHeader:
              '<https://api.github.com/repos/ademkrks/synthetic-private-alpha/commits?sha=main&author=ademkrks&per_page=100&page=2>; rel="next"'
          }
        ),
      '/repos/ademkrks/ciphergroup/branches?per_page=100': () =>
        ok([{ name: 'main' }], {
          // Off-host pagination link!
          linkHeader:
            '<https://evil.example/repos/ademkrks/ciphergroup/branches?page=2>; rel="next"'
        })
    });

    const { transport, requestedEndpoints } = createTrackedTransport(routes);
    const res = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      nowIso: '2026-12-29T12:00:00.000Z'
    });

    expect(res.rejectedPaginationLinksCount).toBe(2);
    expect(res.privateActivity.status).toBe('partial');
    expect(res.privateActivity.coverage.failedProjectSlugs).toContain('fip');
    expect(res.privateActivity.coverage.failedProjectSlugs).toContain('ciphergroup');
    // MUST NEVER have requested the unauthorized repo or off-host URL!
    expect(requestedEndpoints.some((ep) => ep.includes('synthetic-private-alpha'))).toBe(false);
    expect(requestedEndpoints.some((ep) => ep.includes('evil.example'))).toBe(false);
  });

  it('7 & 8. detects capped pagination & branch-list failure as partial, resumes historical backfill via until before switching to incremental since', async () => {
    const fipPage1Sha = '1111111111111111111111111111111111111111';
    const fipPage2Sha = '2222222222222222222222222222222222222222';
    const fipNewHeadSha = '3333333333333333333333333333333333333333';

    const fipHeadEp = `/repos/ademkrks/FIP/commits?sha=${fipPage1Sha}&author=ademkrks&per_page=100`;
    const fipPage2Url = `https://api.github.com/repos/ademkrks/FIP/commits?sha=${fipPage1Sha}&author=ademkrks&per_page=100&page=2`;
    const fipUntilPage2Ep = `/repos/ademkrks/FIP/commits?sha=${fipPage1Sha}&author=ademkrks&per_page=100&until=${encodeURIComponent('2026-12-20T10:00:00Z')}&page=2`;

    const backfillRoutes = buildSyntheticPrivateRoutes({
      '/repos/ademkrks/FIP/branches?per_page=100': () =>
        ok([{ name: 'main', commit: { sha: fipPage1Sha } }]),
      [fipHeadEp]: () =>
        ok(
          [
            {
              sha: fipPage1Sha,
              commit: { message: 'page 1 commit', author: { date: '2026-12-20T10:00:00Z' } },
              author: { login: 'ademkrks' }
            }
          ],
          { linkHeader: `<${fipPage2Url}>; rel="next"` }
        ),
      [fipUntilPage2Ep]: () =>
        ok([
          {
            sha: fipPage2Sha,
            commit: { message: 'older page 2 commit', author: { date: '2026-11-15T10:00:00Z' } },
            author: { login: 'ademkrks' }
          }
        ]),
      // Simulate branch-list failure on CipherGroup!
      '/repos/ademkrks/ciphergroup/branches?per_page=100': () => {
        throw new GitHubApiError('Upstream 500', 500);
      }
    });

    // Run 1: maxPagesPerBranch = 1 hits page cap on FIP (Link: rel="next" still present!)
    //        AND CipherGroup branch-list fails!
    const run1Tracker = createTrackedTransport(backfillRoutes);
    const run1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: run1Tracker.transport,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:00:00.000Z'
    });

    const fip1 = run1.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    const cipher1 = run1.privateActivity.projects.find((p) => p.projectSlug === 'ciphergroup')!;
    const milevora1 = run1.privateActivity.projects.find((p) => p.projectSlug === 'milevora')!;

    expect(run1.privateActivity.status).toBe('partial');
    // FIP hit pagination cap -> MUST report partial & backfillComplete: false!
    expect(fip1.syncStatus).toBe('partial');
    expect(fip1.backfillComplete).toBe(false);
    expect(fip1.commitCount).toBe(1);
    // CipherGroup branch-list failed -> MUST report partial & branchesListComplete: false, while keeping default-branch commit!
    expect(cipher1.syncStatus).toBe('partial');
    expect(cipher1.branchesListComplete).toBe(false);
    expect(cipher1.commitCount).toBe(1);
    expect(run1.privateActivity.coverage.incompleteBackfillProjects).toContain('fip');
    expect(run1.privateActivity.coverage.incompleteBackfillProjects).toContain('ciphergroup');
    // Milevora completed cleanly
    expect(milevora1.syncStatus).toBe('ok');
    expect(milevora1.backfillComplete).toBe(true);

    // Run 2: FIP resumes anchored backfill at page=2 WITHOUT `since=` (immutable tip SHA unchanged!)
    //        Also fix CipherGroup branches endpoint (its default branch already completed backfill on Run 1 so Run 2 uses `since=`).
    const cipherSinceEp = `/repos/ademkrks/ciphergroup/commits?sha=main&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-23T09:00:00.000Z')}`;
    backfillRoutes.set('/repos/ademkrks/ciphergroup/branches?per_page=100', () =>
      ok([{ name: 'main' }])
    );
    backfillRoutes.set(cipherSinceEp, () => ok([]));
    const milevoraSince = `/repos/ademkrks/Milevora/commits?sha=main&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-22T14:00:00.000Z')}`;
    backfillRoutes.set(milevoraSince, () => ok([]));

    const run2Tracker = createTrackedTransport(backfillRoutes);
    const run2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: run2Tracker.transport,
      previousPrivateActivity: run1.privateActivity,
      previousCheckpoints: run1.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:15:00.000Z'
    });

    // Verify FIP did NOT switch to `since=` prematurely, and DID resume anchored page=2!
    expect(
      run2Tracker.requestedEndpoints.some((e) => e.includes('/FIP/commits') && e.includes('since='))
    ).toBe(false);
    expect(run2Tracker.requestedEndpoints).toContain(fipUntilPage2Ep);
    // Verify Milevora (already backfillComplete: true) DID switch to incremental `since=`!
    expect(run2Tracker.requestedEndpoints).toContain(milevoraSince);

    const fip2 = run2.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fip2.commitCount).toBe(2); // Both page 1 and resumed page 2 retained!
    // Because maxPagesPerBranch=1 was spent on page 2, head verification runs on Run 3 before marking complete!
    expect(fip2.backfillComplete).toBe(false);

    // Run 3: Head verification + incremental sync picks up new head commit and marks FIP complete!
    const fipSinceEp = `/repos/ademkrks/FIP/commits?sha=${fipNewHeadSha}&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-19T10:00:00.000Z')}`;
    backfillRoutes.set('/repos/ademkrks/FIP/branches?per_page=100', () =>
      ok([{ name: 'main', commit: { sha: fipNewHeadSha } }])
    );
    backfillRoutes.set(fipSinceEp, () =>
      ok([
        {
          sha: fipNewHeadSha,
          commit: { message: 'new incremental commit', author: { date: '2026-12-29T10:20:00Z' } },
          author: { login: 'ademkrks' }
        },
        {
          sha: fipPage1Sha,
          commit: { message: 'page 1 commit', author: { date: '2026-12-20T10:00:00Z' } },
          author: { login: 'ademkrks' }
        }
      ])
    );

    const run3Tracker = createTrackedTransport(backfillRoutes);
    const run3 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: run3Tracker.transport,
      previousPrivateActivity: run2.privateActivity,
      previousCheckpoints: run2.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:30:00.000Z'
    });

    expect(run3Tracker.requestedEndpoints).toContain(fipSinceEp);
    const fip3 = run3.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fip3.backfillComplete).toBe(true);
    expect(fip3.syncStatus).toBe('ok');
    expect(run3.privateActivity.status).toBe('ok');
    expect(fip3.commitCount).toBe(3); // All 2 historical + 1 new incremental commit preserved!
  });

  it('9, 10 & 12. preserves independent histories, handles short-SHA collisions accurately, deduplicates identical full-SHA commits in combined views, and keeps public sync independent', async () => {
    const sharedDate = '2026-12-28T10:00:00Z';

    // Public repo has:
    // - default commit
    // - FIP_SHA_1 (EXACT same full 40-char SHA as FIP commit -> MUST deduplicate in combined mode ONLY!)
    // - COLLIDING_PUBLIC_SHA (`deadbee...0001` at sharedDate -> same 7-char shortSha & date as private `deadbee...0002`, DIFFERENT full SHA!)
    const pub = createTrackedTransport(
      buildMinimalPublicRoutes([
        { sha: FIP_SHA_1, message: 'public mirror commit', date: sharedDate },
        { sha: COLLIDING_PUBLIC_SHA, message: 'public colliding shortSha commit', date: sharedDate }
      ])
    );

    const fipMainCommits = '/repos/ademkrks/FIP/commits?sha=main&author=ademkrks&per_page=100';
    const privRoutes = buildSyntheticPrivateRoutes({
      '/repos/ademkrks/FIP/branches?per_page=100': () => ok([{ name: 'main' }]),
      [fipMainCommits]: () =>
        ok([
          {
            sha: FIP_SHA_1,
            commit: { message: 'same full SHA commit', author: { date: sharedDate } },
            author: { login: 'ademkrks' }
          },
          {
            sha: COLLIDING_PRIVATE_SHA,
            commit: {
              message: 'distinct commit sharing shortSha deadbee',
              author: { date: sharedDate }
            },
            author: { login: 'ademkrks' }
          }
        ])
    });
    const priv = createTrackedTransport(privRoutes);

    const dual = await runDualGitHubSync({
      username: 'ademkrks',
      publicTransport: pub.transport,
      privateTransport: priv.transport,
      previousState: createEmptySyncState(),
      previousSnapshot: createEmptySnapshot('ademkrks'),
      nowIso: '2026-12-29T12:00:00.000Z'
    });

    // Strict credential isolation verified
    expect(pub.requestedEndpoints.some((e) => /\/(FIP|ciphergroup|Milevora)\b/i.test(e))).toBe(
      false
    );
    expect(priv.requestedEndpoints.some((e) => e.includes('movie-shelf'))).toBe(false);
    expect(() => assertSnapshotPrivacy(dual.snapshot)).not.toThrow();
    expect(() => validatePublicSyncState(dual.nextState)).not.toThrow();

    // Independent project histories are NEVER mutated by cross-scope dedup!
    expect(dual.snapshot.stats.trackedCommits).toBe(3); // 3 public commits intact
    expect(dual.snapshot.privateActivity.stats.totalCommits).toBe(4); // 2 FIP + 1 CipherGroup + 1 Milevora intact!
    expect(
      dual.snapshot.privateActivity.projects.find((p) => p.projectSlug === 'fip')?.commitCount
    ).toBe(2);

    // Distinct commits sharing `deadbee` shortSha & exact same timestamp have DIFFERENT commitFingerprints!
    expect(computeCommitFingerprint(COLLIDING_PUBLIC_SHA)).not.toBe(
      computeCommitFingerprint(COLLIDING_PRIVATE_SHA)
    );

    // Combined mode deduplicates ONLY the true identical full-SHA commit (FIP_SHA_1),
    // keeping BOTH colliding `deadbee` commits (3 public + 4 private - 1 true duplicate = 6 unique combined)!
    const combinedCommits = buildUnifiedCommits(dual.snapshot, { mode: 'combined' });
    expect(combinedCommits).toHaveLength(6);
    const deadbeeCombined = combinedCommits.filter((c) => c.shortSha === 'deadbee');
    expect(deadbeeCombined).toHaveLength(2);
    expect(deadbeeCombined.map((c) => c.scope).sort()).toEqual(['private', 'public']);

    const combinedActivity = buildCombinedActivityFeed(dual.snapshot);
    expect(combinedActivity.filter((a) => a.scope === 'private')).toHaveLength(3);

    const combinedCalendar = buildCombinedCalendar(dual.snapshot);
    expect(combinedCalendar.source).toBe('verified_combined_records');
    expect(combinedCalendar.totalPublicEvents).toBe(dual.snapshot.calendar.totalPublicEvents + 3);

    // Public synchronization independence when private transport fails completely
    const failingPrivateTransport: GitHubTransport = {
      async request() {
        throw new GitHubApiError('Private API outage', 503);
      }
    };
    const independentRun = await runDualGitHubSync({
      username: 'ademkrks',
      publicTransport: pub.transport,
      privateTransport: failingPrivateTransport,
      previousState: dual.nextState,
      previousSnapshot: dual.snapshot,
      nowIso: '2026-12-29T12:15:00.000Z'
    });
    expect(independentRun.snapshot.syncStatus).toBe('ok');
    expect(independentRun.snapshot.stats.trackedCommits).toBe(3);
    expect(independentRun.snapshot.privateActivity.status).toBe('failed');
    expect(independentRun.snapshot.privateActivity.stats.totalCommits).toBe(4);
  });

  it('11. rejects privacy violations in privateActivity (full 40-char SHA, private URL, raw owner/repo slug)', () => {
    const base = createEmptySnapshot('ademkrks');

    const withFullSha = {
      ...base,
      privateActivity: {
        ...base.privateActivity,
        commits: [
          {
            id: 'priv_0123456789abcdef',
            commitFingerprint: computeCommitFingerprint(FIP_SHA_1),
            projectSlug: 'fip' as const,
            projectDisplayName: 'Financial Intelligence Platform (FIP)' as const,
            shortSha: '1234567',
            authoredAt: '2026-12-28T10:00:00Z',
            headline: `leaked ${FIP_SHA_1}`,
            headlineStatus: 'approved' as const
          }
        ]
      }
    };
    expect(() => assertSnapshotPrivacy(withFullSha)).toThrow(/40-character commit SHA/);

    const withPrivateUrl = {
      ...base,
      privateActivity: {
        ...base.privateActivity,
        commits: [
          {
            id: 'priv_0123456789abcdef',
            commitFingerprint: computeCommitFingerprint(FIP_SHA_1),
            projectSlug: 'fip' as const,
            projectDisplayName: 'Financial Intelligence Platform (FIP)' as const,
            shortSha: '1234567',
            authoredAt: '2026-12-28T10:00:00Z',
            headline: 'see https://github.com/ademkrks/FIP',
            headlineStatus: 'approved' as const
          }
        ]
      }
    };
    expect(() => assertSnapshotPrivacy(withPrivateUrl)).toThrow(/private URL/);

    expect(() =>
      validatePublicSyncState({
        schemaVersion: 1,
        etags: { '/repos/ademkrks/Milevora/commits?sha=main': '"etag-1"' },
        knownExternalRepos: [],
        lastHeartbeatAt: null
      })
    ).toThrow();
  });

  it('13. Phase 4 carry-forward: supports slash-separated branch names (feature/example), independent per-branch backfill cursors, newly discovered branches, capped incremental recovery, and branch-list limits', async () => {
    const fipSpec = AUTHORIZED_PRIVATE_REPOS[0]!;

    // A. Encoded slashes in `sha` query parameter MUST be accepted while encoded slashes in URL PATH remain rejected!
    expect(
      validatePrivateApiEndpoint(
        '/repos/ademkrks/FIP/commits?sha=feature%2Fexample&author=ademkrks&per_page=100',
        fipSpec,
        'commits',
        'ademkrks'
      )
    ).toBe('/repos/ademkrks/FIP/commits?sha=feature%2Fexample&author=ademkrks&per_page=100');

    expect(
      validatePrivateApiEndpoint(
        'https://api.github.com/repos/ademkrks/FIP/commits?sha=release%2Fv1.2&author=ademkrks&per_page=100&page=2',
        fipSpec,
        'commits',
        'ademkrks'
      )
    ).toBe('/repos/ademkrks/FIP/commits?sha=release%2Fv1.2&author=ademkrks&per_page=100&page=2');

    expect(() =>
      validatePrivateApiEndpoint(
        '/repos/ademkrks/FIP%2F..%2Fother/commits',
        fipSpec,
        'commits',
        'ademkrks'
      )
    ).toThrow();

    // B. Independent per-branch backfill cursors when two branches have completely different date ranges:
    //    - `main`: Dec 2026 (page 1) -> Nov 2026 (page 2)
    //    - `feature/example`: Feb 2025 (page 1) -> Jan 2025 (page 2)
    const mainP1 = 'aaaa000000000000000000000000000000000001';
    const mainP2 = 'aaaa000000000000000000000000000000000002';
    const featP1 = 'bbbb000000000000000000000000000000000001';
    const featP2 = 'bbbb000000000000000000000000000000000002';
    const newBranchSha = 'cccc000000000000000000000000000000000001';
    const incPage1Sha = 'dddd000000000000000000000000000000000001';
    const incPage2Sha = 'dddd000000000000000000000000000000000002';

    const mainHead = `/repos/ademkrks/FIP/commits?sha=${mainP1}&author=ademkrks&per_page=100`;
    const mainUntilPage2 = `/repos/ademkrks/FIP/commits?sha=${mainP1}&author=ademkrks&per_page=100&until=${encodeURIComponent('2026-12-10T10:00:00Z')}&page=2`;
    const featHead = `/repos/ademkrks/FIP/commits?sha=${featP1}&author=ademkrks&per_page=100`;
    const featUntilPage2 = `/repos/ademkrks/FIP/commits?sha=${featP1}&author=ademkrks&per_page=100&until=${encodeURIComponent('2025-02-10T10:00:00Z')}&page=2`;

    const multiBranchRoutes = buildSyntheticPrivateRoutes({
      '/repos/ademkrks/FIP/branches?per_page=100': () =>
        ok([
          { name: 'main', commit: { sha: mainP1 } },
          { name: 'feature/example', commit: { sha: featP1 } }
        ]),
      [mainHead]: () =>
        ok(
          [
            {
              sha: mainP1,
              commit: { message: 'main p1', author: { date: '2026-12-10T10:00:00Z' } },
              author: { login: 'ademkrks' }
            }
          ],
          {
            linkHeader: `<https://api.github.com/repos/ademkrks/FIP/commits?sha=${mainP1}&author=ademkrks&per_page=100&page=2>; rel="next"`
          }
        ),
      [mainUntilPage2]: () =>
        ok([
          {
            sha: mainP2,
            commit: { message: 'main p2', author: { date: '2026-11-10T10:00:00Z' } },
            author: { login: 'ademkrks' }
          }
        ]),
      [featHead]: () =>
        ok(
          [
            {
              sha: featP1,
              commit: { message: 'feat p1', author: { date: '2025-02-10T10:00:00Z' } },
              author: { login: 'ademkrks' }
            }
          ],
          {
            linkHeader: `<https://api.github.com/repos/ademkrks/FIP/commits?sha=${featP1}&author=ademkrks&per_page=100&page=2>; rel="next"`
          }
        ),
      [featUntilPage2]: () =>
        ok([
          {
            sha: featP2,
            commit: { message: 'feat p2', author: { date: '2025-01-10T10:00:00Z' } },
            author: { login: 'ademkrks' }
          }
        ])
    });

    // Run 1: capped at 1 page per branch -> BOTH branches stay partial with independent anchors!
    const r1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: createTrackedTransport(multiBranchRoutes).transport,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:00:00.000Z'
    });
    const fipR1 = r1.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipR1.syncStatus).toBe('partial');
    expect(fipR1.backfillComplete).toBe(false);
    expect(fipR1.branchCoverage).toHaveLength(2);
    expect(fipR1.commitCount).toBe(2);
    // Zero branch names or 40-char SHAs leaked in serialized privateActivity or checkpoints!
    expect(JSON.stringify(r1.privateActivity)).not.toContain('feature/example');
    expect(JSON.stringify(r1.nextCheckpoints)).not.toContain('feature/example');
    expect(JSON.stringify(r1.nextCheckpoints)).not.toContain(mainP1);

    // Satisfy incremental endpoints for ciphergroup & milevora on subsequent runs
    multiBranchRoutes.set(
      `/repos/ademkrks/ciphergroup/commits?sha=main&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-23T09:00:00.000Z')}`,
      () => ok([])
    );
    multiBranchRoutes.set(
      `/repos/ademkrks/Milevora/commits?sha=main&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-22T14:00:00.000Z')}`,
      () => ok([])
    );

    // Run 2: Each branch resumes ITS OWN anchored page=2 (`main` -> 2026-12-10, `feature/example` -> 2025-02-10)!
    //        Nothing on `main` (Nov 2026) is skipped even though `feature/example` is in 2025!
    const r2Tracker = createTrackedTransport(multiBranchRoutes);
    const r2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: r2Tracker.transport,
      previousPrivateActivity: r1.privateActivity,
      previousCheckpoints: r1.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:15:00.000Z'
    });
    expect(r2Tracker.requestedEndpoints).toContain(mainUntilPage2);
    expect(r2Tracker.requestedEndpoints).toContain(featUntilPage2);
    const fipR2 = r2.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipR2.commitCount).toBe(4); // mainP1 + mainP2 + featP1 + featP2 ALL captured!

    // Run 2b: Head verification completes both branches cleanly!
    const mainSince = `/repos/ademkrks/FIP/commits?sha=${mainP1}&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-09T10:00:00.000Z')}`;
    const featSince = `/repos/ademkrks/FIP/commits?sha=${featP1}&author=ademkrks&per_page=100&since=${encodeURIComponent('2025-02-09T10:00:00.000Z')}`;
    multiBranchRoutes.set(mainSince, () =>
      ok([
        {
          sha: mainP1,
          commit: { message: 'main p1', author: { date: '2026-12-10T10:00:00Z' } },
          author: { login: 'ademkrks' }
        }
      ])
    );
    multiBranchRoutes.set(featSince, () =>
      ok([
        {
          sha: featP1,
          commit: { message: 'feat p1', author: { date: '2025-02-10T10:00:00Z' } },
          author: { login: 'ademkrks' }
        }
      ])
    );
    const r2b = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: createTrackedTransport(multiBranchRoutes).transport,
      previousPrivateActivity: r2.privateActivity,
      previousCheckpoints: r2.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:20:00.000Z'
    });
    const fipR2b = r2b.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipR2b.syncStatus).toBe('ok');
    expect(fipR2b.backfillComplete).toBe(true);
    expect(fipR2b.commitCount).toBe(4);

    // C. Newly discovered branch + capped incremental sync on `main`:
    //    - `feature/new-module` is newly discovered -> MUST run full backfill (NO `since=`)!
    //    - `main` incremental `since=` hits page cap (returns incPage1Sha with rel="next") ->
    //      marks lastIncrementalTruncated: true, backfillComplete: false, project `partial`!
    const mainIncSince = `/repos/ademkrks/FIP/commits?sha=${incPage1Sha}&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-09T10:00:00.000Z')}`;
    const newBranchHead = `/repos/ademkrks/FIP/commits?sha=${newBranchSha}&author=ademkrks&per_page=100`;

    multiBranchRoutes.set('/repos/ademkrks/FIP/branches?per_page=100', () =>
      ok([
        { name: 'main', commit: { sha: incPage1Sha } },
        { name: 'feature/example', commit: { sha: featP1 } },
        { name: 'feature/new-module', commit: { sha: newBranchSha } }
      ])
    );
    multiBranchRoutes.set(mainIncSince, () =>
      ok(
        [
          {
            sha: incPage1Sha,
            commit: { message: 'inc page 1', author: { date: '2026-12-29T10:25:00Z' } },
            author: { login: 'ademkrks' }
          }
        ],
        {
          linkHeader: `<https://api.github.com/repos/ademkrks/FIP/commits?sha=${incPage1Sha}&author=ademkrks&per_page=100&page=2>; rel="next"`
        }
      )
    );
    multiBranchRoutes.set(newBranchHead, () =>
      ok([
        {
          sha: newBranchSha,
          commit: { message: 'new branch commit', author: { date: '2026-12-20T10:00:00Z' } },
          author: { login: 'ademkrks' }
        }
      ])
    );

    const r3Tracker = createTrackedTransport(multiBranchRoutes);
    const r3 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: r3Tracker.transport,
      previousPrivateActivity: r2b.privateActivity,
      previousCheckpoints: r2b.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:30:00.000Z'
    });
    expect(r3Tracker.requestedEndpoints).toContain(newBranchHead);
    expect(
      r3Tracker.requestedEndpoints.some((e) => e.includes(newBranchSha) && e.includes('since='))
    ).toBe(false);
    const fipR3 = r3.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipR3.syncStatus).toBe('partial'); // Because main incremental pass was truncated!
    expect(fipR3.backfillComplete).toBe(false);
    expect(fipR3.branchCoverage.some((b) => b.lastIncrementalTruncated)).toBe(true);
    expect(fipR3.commitCount).toBe(6); // 4 prior + newBranchSha + incPage1Sha

    // Run 4: Recovers missed commit (incPage2Sha) at anchored page=2 without advancing watermark prematurely!
    const mainRecoveryPage2Ep = `/repos/ademkrks/FIP/commits?sha=${incPage1Sha}&author=ademkrks&per_page=100&until=${encodeURIComponent('2026-12-29T10:25:00Z')}&since=${encodeURIComponent('2026-12-09T10:00:00.000Z')}&page=2`;
    const newBranchSince = `/repos/ademkrks/FIP/commits?sha=${newBranchSha}&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-19T10:00:00.000Z')}`;
    multiBranchRoutes.set(mainRecoveryPage2Ep, () =>
      ok([
        {
          sha: incPage2Sha,
          commit: {
            message: 'recovered missed incremental commit',
            author: { date: '2026-12-28T10:00:00Z' }
          },
          author: { login: 'ademkrks' }
        },
        {
          sha: mainP1,
          commit: { message: 'main p1', author: { date: '2026-12-10T10:00:00Z' } },
          author: { login: 'ademkrks' }
        }
      ])
    );
    multiBranchRoutes.set(newBranchSince, () => ok([]));

    const r4 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: createTrackedTransport(multiBranchRoutes).transport,
      previousPrivateActivity: r3.privateActivity,
      previousCheckpoints: r3.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:45:00.000Z'
    });
    const fipR4 = r4.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipR4.commitCount).toBe(7); // All 7 commits preserved including recovered incPage2Sha!

    // Run 4b: Head verification confirms no commits arrived mid-recovery and transitions to ok!
    const mainPostRecoverySince = `/repos/ademkrks/FIP/commits?sha=${incPage1Sha}&author=ademkrks&per_page=100&since=${encodeURIComponent('2026-12-28T10:25:00.000Z')}`;
    multiBranchRoutes.set(mainPostRecoverySince, () =>
      ok([
        {
          sha: incPage1Sha,
          commit: { message: 'inc page 1', author: { date: '2026-12-29T10:25:00Z' } },
          author: { login: 'ademkrks' }
        }
      ])
    );
    const r4b = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: createTrackedTransport(multiBranchRoutes).transport,
      previousPrivateActivity: r4.privateActivity,
      previousCheckpoints: r4.nextCheckpoints,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-29T10:50:00.000Z'
    });
    const fipR4b = r4b.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipR4b.syncStatus).toBe('ok');
    expect(fipR4b.backfillComplete).toBe(true);
    expect(fipR4b.commitCount).toBe(7);

    // D. Branch-list limit exceeded (3 branches returned while maxBranchesPerRepo = 2) -> MUST stay partial!
    const rBranchLimit = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: createTrackedTransport(multiBranchRoutes).transport,
      previousPrivateActivity: r4b.privateActivity,
      previousCheckpoints: r4b.nextCheckpoints,
      maxBranchesPerRepo: 2,
      nowIso: '2026-12-29T11:00:00.000Z'
    });
    const fipLimited = rBranchLimit.privateActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipLimited.branchesListComplete).toBe(false);
    expect(fipLimited.backfillComplete).toBe(false);
    expect(fipLimited.syncStatus).toBe('partial');
  });

  it('14. Phase 5 CRITICAL: deterministic synthetic paginated repo (6 commits, perPage=2, maxPagesPerBranch=1, 1 archived commit) recovers every commit without watermark corruption, duplicates, or omissions', async () => {
    interface SyntheticCommit {
      sha: string;
      date: string;
      message: string;
      authorLogin?: string | null;
    }

    function createPaginatedPrivateServer(
      repoBranches: Record<string, Record<string, SyntheticCommit[]>>,
      faultInjector?: (endpoint: string, callIndex: number) => void,
      options?: { omitBranchTipSha?: boolean }
    ): { transport: GitHubTransport; requestedEndpoints: string[] } {
      const requestedEndpoints: string[] = [];
      let callCount = 0;

      const transport: GitHubTransport = {
        async request<T>(endpoint: string): Promise<HttpResult<T>> {
          requestedEndpoints.push(endpoint);
          callCount += 1;
          faultInjector?.(endpoint, callCount);

          const url = new URL(endpoint, 'https://api.github.com');
          const repoMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)$/);
          if (repoMatch?.[1]) {
            const repoName = repoMatch[1];
            const branches = repoBranches[repoName];
            if (!branches) throw new GitHubApiError(`Not found: ${endpoint}`, 404);
            return ok({
              full_name: `ademkrks/${repoName}`,
              private: true,
              default_branch: 'main'
            }) as HttpResult<T>;
          }

          const branchesMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)\/branches$/);
          if (branchesMatch?.[1]) {
            const branches = repoBranches[branchesMatch[1]];
            if (!branches) throw new GitHubApiError(`Not found: ${endpoint}`, 404);
            return ok(
              Object.entries(branches).map(([name, commits]) =>
                !options?.omitBranchTipSha && commits[0]
                  ? { name, commit: { sha: commits[0].sha } }
                  : { name }
              )
            ) as HttpResult<T>;
          }

          const commitsMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)\/commits$/);
          if (commitsMatch?.[1]) {
            const repoName = commitsMatch[1];
            const sha = url.searchParams.get('sha') ?? 'main';
            const perPageParam = Number.parseInt(url.searchParams.get('per_page') ?? '100', 10);
            const pageParam = Number.parseInt(url.searchParams.get('page') ?? '1', 10);
            const sinceParam = url.searchParams.get('since');
            const untilParam = url.searchParams.get('until');

            const repoMap = repoBranches[repoName] ?? {};
            let allBranchCommits: SyntheticCommit[] = repoMap[sha] ?? [];
            if (allBranchCommits.length === 0 && /^[0-9a-f]{40}$/i.test(sha)) {
              for (const commits of Object.values(repoMap)) {
                const idx = commits.findIndex((c) => c.sha.toLowerCase() === sha.toLowerCase());
                if (idx !== -1) {
                  allBranchCommits = commits.slice(idx);
                  break;
                }
              }
            }
            const filtered = allBranchCommits.filter((c) => {
              const t = Date.parse(c.date);
              if (sinceParam && t < Date.parse(sinceParam)) return false;
              if (untilParam && t > Date.parse(untilParam)) return false;
              return true;
            });

            const startIdx = (pageParam - 1) * perPageParam;
            const pageSlice = filtered.slice(startIdx, startIdx + perPageParam);
            const hasMore = startIdx + perPageParam < filtered.length;

            let linkHeader: string | undefined;
            if (hasMore) {
              const nextUrl = new URL(url.toString());
              nextUrl.searchParams.set('page', String(pageParam + 1));
              linkHeader = `<${nextUrl.toString()}>; rel="next"`;
            }

            return ok(
              pageSlice.map((c) => ({
                sha: c.sha,
                commit: { message: c.message, author: { date: c.date } },
                author: c.authorLogin === null ? null : { login: c.authorLogin ?? 'ademkrks' }
              })),
              { linkHeader }
            ) as HttpResult<T>;
          }

          throw new GitHubApiError(`Unhandled endpoint: ${endpoint}`, 404);
        }
      };

      return { transport, requestedEndpoints };
    }

    const mkSha = (prefix: string, n: number) =>
      `${prefix}${String(n).padStart(40 - prefix.length, '0')}`;

    // A. Mandatory 6-commit recovery test (perPage=2, maxPagesPerBranch=1, 1 archived commit)
    const c1 = { sha: mkSha('f1', 1), date: '2026-12-01T10:00:00Z', message: 'commit 1' };
    const c2 = { sha: mkSha('f1', 2), date: '2026-12-03T10:00:00Z', message: 'commit 2' };
    const c3 = { sha: mkSha('f1', 3), date: '2026-12-05T10:00:00Z', message: 'commit 3' };
    const c4 = { sha: mkSha('f1', 4), date: '2026-12-07T10:00:00Z', message: 'commit 4' };
    const c5 = { sha: mkSha('f1', 5), date: '2026-12-09T10:00:00Z', message: 'commit 5' };
    const c6 = { sha: mkSha('f1', 6), date: '2026-12-11T10:00:00Z', message: 'commit 6' };

    const repoState: Record<string, Record<string, SyntheticCommit[]>> = {
      FIP: { main: [c1] },
      ciphergroup: { main: [] },
      Milevora: { main: [] }
    };
    const server = createPaginatedPrivateServer(repoState);

    // Seed archived checkpoint containing 1 commit (c1)
    const seed = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: server.transport,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-01T12:00:00.000Z'
    });
    expect(seed.privateActivity.status).toBe('ok');
    expect(seed.privateActivity.stats.totalCommits).toBe(1);

    // Now 5 more commits arrive (total 6 commits on FIP/main, newest -> oldest)
    repoState.FIP!.main = [c6, c5, c4, c3, c2, c1];

    let currentActivity = seed.privateActivity;
    // Persisted JSON checkpoint round-trip across every run!
    let currentCheckpoints = JSON.parse(JSON.stringify(seed.nextCheckpoints));
    const observedStatuses: string[] = [];

    for (let run = 1; run <= 6; run++) {
      const res = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: server.transport,
        previousPrivateActivity: currentActivity,
        previousCheckpoints: currentCheckpoints,
        perPage: 2,
        maxPagesPerBranch: 1,
        nowIso: `2026-12-12T10:${String(run * 5).padStart(2, '0')}:00.000Z`
      });
      // Validate persisted sync-state privacy on EVERY run
      validatePublicSyncState({
        ...createEmptySyncState(),
        privateCheckpoints: res.nextCheckpoints
      });
      currentActivity = res.privateActivity;
      currentCheckpoints = JSON.parse(JSON.stringify(res.nextCheckpoints));
      observedStatuses.push(currentActivity.status);

      const fipProj = currentActivity.projects.find((p) => p.projectSlug === 'fip')!;
      if (run < 4) {
        // Must remain accurately partial until full reconciliation finishes!
        expect(fipProj.syncStatus).toBe('partial');
        expect(fipProj.backfillComplete).toBe(false);
      }
      if (currentActivity.status === 'ok') break;
    }

    const fipFinal = currentActivity.projects.find((p) => p.projectSlug === 'fip')!;
    expect(observedStatuses.slice(0, -1).every((s) => s === 'partial')).toBe(true);
    expect(currentActivity.status).toBe('ok');
    expect(fipFinal.backfillComplete).toBe(true);
    expect(fipFinal.commitCount).toBe(6);
    // Exact 6 unique opaque commit IDs — zero omissions, zero duplicates!
    const expectedIds = [c1, c2, c3, c4, c5, c6]
      .map((c) => computeOpaquePrivateCommitId('fip', c.sha))
      .sort();
    expect(currentActivity.commits.map((c) => c.id).sort()).toEqual(expectedIds);

    // B. New commits arriving DURING incomplete recovery + IDENTICAL timestamps + overlapping boundaries
    //    + transient 503 failure mid-recovery + multiple branches including slash-separated branch names!
    const sameTs = '2026-12-15T10:00:00Z';
    const ts1 = { sha: mkSha('aa', 1), date: sameTs, message: 'same-ts 1' };
    const ts2 = { sha: mkSha('aa', 2), date: sameTs, message: 'same-ts 2' };
    const ts3 = { sha: mkSha('aa', 3), date: sameTs, message: 'same-ts 3' };
    const ts4 = { sha: mkSha('aa', 4), date: sameTs, message: 'same-ts 4' };
    const ts5 = { sha: mkSha('aa', 5), date: sameTs, message: 'same-ts 5' };
    const ts6 = { sha: mkSha('aa', 6), date: sameTs, message: 'same-ts 6' };
    const midRecoverySameTs = {
      sha: mkSha('aa', 7),
      date: sameTs,
      message: 'mid-recovery same-ts 7'
    };
    const midRecoveryNewer = {
      sha: mkSha('aa', 8),
      date: '2026-12-16T10:00:00Z',
      message: 'mid-recovery newer 8'
    };
    const slash1 = { sha: mkSha('bb', 1), date: '2026-12-14T08:00:00Z', message: 'slash branch 1' };
    const slash2 = { sha: mkSha('bb', 2), date: '2026-12-14T08:00:00Z', message: 'slash branch 2' };
    const slash3 = { sha: mkSha('bb', 3), date: '2026-12-14T08:00:00Z', message: 'slash branch 3' };

    const complexState: Record<string, Record<string, SyntheticCommit[]>> = {
      FIP: {
        main: [ts1],
        'feature/recovery-slash': [slash3, slash2, slash1]
      },
      ciphergroup: { main: [] },
      Milevora: { main: [] }
    };

    let shouldFailNextMainCommitPage = false;
    const complexServer = createPaginatedPrivateServer(complexState, (endpoint) => {
      if (
        shouldFailNextMainCommitPage &&
        endpoint.includes('/FIP/commits') &&
        (endpoint.includes('sha=main') || endpoint.includes('sha=aa'))
      ) {
        shouldFailNextMainCommitPage = false;
        throw new GitHubApiError('Transient 503 during recovery', 503);
      }
    });

    // Establish initial state on `main` (1 commit) while `feature/recovery-slash` starts backfilling
    const initComplex = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: complexServer.transport,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-15T09:00:00.000Z'
    });

    // Now push 5 identical-timestamp commits onto `main`
    complexState.FIP!.main = [ts6, ts5, ts4, ts3, ts2, ts1];

    let act = initComplex.privateActivity;
    let ckpt = JSON.parse(JSON.stringify(initComplex.nextCheckpoints));

    // Run 1: main incremental hits cap on identical timestamps; slash branch advances backfill
    const step1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: complexServer.transport,
      previousPrivateActivity: act,
      previousCheckpoints: ckpt,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-15T10:15:00.000Z'
    });
    expect(step1.privateActivity.status).toBe('partial');
    act = step1.privateActivity;
    ckpt = JSON.parse(JSON.stringify(step1.nextCheckpoints));

    // Inject transient 503 failure mid-recovery + push BOTH a same-timestamp commit (causes page overlap!)
    // AND a newer commit mid-recovery!
    shouldFailNextMainCommitPage = true;
    complexState.FIP!.main = [midRecoveryNewer, midRecoverySameTs, ts6, ts5, ts4, ts3, ts2, ts1];

    const failedStep = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: complexServer.transport,
      previousPrivateActivity: act,
      previousCheckpoints: ckpt,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-15T10:30:00.000Z'
    });
    // Last-known-good commits preserved and status remains partial!
    expect(failedStep.privateActivity.status).toBe('partial');
    expect(failedStep.privateActivity.stats.totalCommits).toBeGreaterThanOrEqual(
      act.stats.totalCommits
    );
    act = failedStep.privateActivity;
    ckpt = JSON.parse(JSON.stringify(failedStep.nextCheckpoints));

    // Continue successive capped runs until full reconciliation completes
    let completedRun = -1;
    for (let i = 1; i <= 10; i++) {
      const next = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: complexServer.transport,
        previousPrivateActivity: act,
        previousCheckpoints: ckpt,
        perPage: 2,
        maxPagesPerBranch: 1,
        nowIso: `2026-12-16T11:${String(i * 5).padStart(2, '0')}:00.000Z`
      });
      act = next.privateActivity;
      ckpt = JSON.parse(JSON.stringify(next.nextCheckpoints));
      expect(JSON.stringify(act)).not.toContain('feature/recovery-slash');
      expect(JSON.stringify(ckpt)).not.toContain('feature/recovery-slash');
      if (act.status === 'ok') {
        completedRun = i;
        break;
      }
    }

    expect(completedRun).toBeGreaterThan(0);
    const fipComplex = act.projects.find((p) => p.projectSlug === 'fip')!;
    expect(fipComplex.backfillComplete).toBe(true);
    // All 8 `main` commits (including 7 sharing identical timestamp + 1 newer mid-recovery)
    // + all 3 `feature/recovery-slash` commits = 11 unique commits! Zero omissions, zero duplicates!
    expect(fipComplex.commitCount).toBe(11);
    const allExpectedComplexIds = [
      ts1,
      ts2,
      ts3,
      ts4,
      ts5,
      ts6,
      midRecoverySameTs,
      midRecoveryNewer,
      slash1,
      slash2,
      slash3
    ]
      .map((c) => computeOpaquePrivateCommitId('fip', c.sha))
      .sort();
    expect(act.commits.map((c) => c.id).sort()).toEqual(allExpectedComplexIds);

    // C. Phase 5.1 CRITICAL REGRESSION: Same-timestamp mid-list insertion X between C and D
    //    (perPage=2, maxPagesPerBranch=2, initial A..G, Run 1 fetches A..D, X inserted between C & D
    //    WITHOUT changing tip A -> witness-overlap MUST detect boundary drift, capture X, and recover all 8!)
    const recA = { sha: mkSha('c0', 1), date: '2026-12-20T10:00:00Z', message: 'A' };
    const recB = { sha: mkSha('c0', 2), date: '2026-12-19T10:00:00Z', message: 'B' };
    const recC = { sha: mkSha('c0', 3), date: '2026-12-18T10:00:00Z', message: 'C' };
    const recD = { sha: mkSha('c0', 4), date: '2026-12-18T10:00:00Z', message: 'D' };
    const recE = { sha: mkSha('c0', 5), date: '2026-12-17T10:00:00Z', message: 'E' };
    const recF = { sha: mkSha('c0', 6), date: '2026-12-17T10:00:00Z', message: 'F' };
    const recG = { sha: mkSha('c0', 7), date: '2026-12-16T10:00:00Z', message: 'G' };
    const recX = { sha: mkSha('c0', 99), date: '2026-12-18T10:00:00Z', message: 'X same-ts' };

    const driftState: Record<string, Record<string, SyntheticCommit[]>> = {
      FIP: { main: [recA, recB, recC, recD, recE, recF, recG] },
      ciphergroup: { main: [] },
      Milevora: { main: [] }
    };
    const driftServer = createPaginatedPrivateServer(driftState);

    // Run 1: retrieves A, B (page 1) and C, D (page 2), hits pageBudget=2 -> partial!
    const d1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: driftServer.transport,
      perPage: 2,
      maxPagesPerBranch: 2,
      nowIso: '2026-12-21T10:00:00.000Z'
    });
    expect(d1.privateActivity.status).toBe('partial');
    expect(d1.privateActivity.commits.map((c) => c.id).sort()).toEqual(
      [recA, recB, recC, recD].map((c) => computeOpaquePrivateCommitId('fip', c.sha)).sort()
    );

    // Mutate anchored interval by inserting same-timestamp X between C and D while A stays tip!
    driftState.FIP!.main = [recA, recB, recC, recX, recD, recE, recF, recG];

    let dAct = d1.privateActivity;
    let dCkpt = JSON.parse(JSON.stringify(d1.nextCheckpoints));
    for (let step = 2; step <= 8; step++) {
      const res = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: driftServer.transport,
        previousPrivateActivity: dAct,
        previousCheckpoints: dCkpt,
        perPage: 2,
        maxPagesPerBranch: 2,
        nowIso: `2026-12-21T10:${String(step * 5).padStart(2, '0')}:00.000Z`
      });
      validatePublicSyncState({
        ...createEmptySyncState(),
        privateCheckpoints: res.nextCheckpoints
      });
      dAct = res.privateActivity;
      dCkpt = JSON.parse(JSON.stringify(res.nextCheckpoints));
      if (dAct.status === 'ok') break;
    }

    expect(dAct.status).toBe('ok');
    expect(dAct.projects.find((p) => p.projectSlug === 'fip')?.backfillComplete).toBe(true);
    // X MUST NOT be skipped! All 8 records (A, B, C, X, D, E, F, G) recovered with zero duplicates!
    expect(dAct.commits.map((c) => c.id).sort()).toEqual(
      [recA, recB, recC, recX, recD, recE, recF, recG]
        .map((c) => computeOpaquePrivateCommitId('fip', c.sha))
        .sort()
    );

    // D. Real Git merge import (`M` imports older `X` between C & D, changing branch tip SHA!)
    //    + branch history rewrite / force-push mid-recovery!
    const recM = { sha: mkSha('d0', 100), date: '2026-12-20T12:00:00Z', message: 'Merge M' };
    const mergeState: Record<string, Record<string, SyntheticCommit[]>> = {
      FIP: { main: [recA, recB, recC, recD, recE, recF, recG] },
      ciphergroup: { main: [] },
      Milevora: { main: [] }
    };
    const mergeServer = createPaginatedPrivateServer(mergeState);
    const m1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: mergeServer.transport,
      perPage: 2,
      maxPagesPerBranch: 2,
      nowIso: '2026-12-21T11:00:00.000Z'
    });
    expect(m1.privateActivity.status).toBe('partial');

    // Merge commit M lands on main importing older X between C & D (tip SHA changes from A -> M!)
    mergeState.FIP!.main = [recM, recA, recB, recC, recX, recD, recE, recF, recG];
    let mAct = m1.privateActivity;
    let mCkpt = JSON.parse(JSON.stringify(m1.nextCheckpoints));
    for (let step = 2; step <= 8; step++) {
      const res = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: mergeServer.transport,
        previousPrivateActivity: mAct,
        previousCheckpoints: mCkpt,
        perPage: 2,
        maxPagesPerBranch: 2,
        nowIso: `2026-12-21T11:${String(step * 5).padStart(2, '0')}:00.000Z`
      });
      mAct = res.privateActivity;
      mCkpt = JSON.parse(JSON.stringify(res.nextCheckpoints));
      if (mAct.status === 'ok') break;
    }
    expect(mAct.status).toBe('ok');
    expect(mAct.commits.map((c) => c.id).sort()).toEqual(
      [recM, recA, recB, recC, recX, recD, recE, recF, recG]
        .map((c) => computeOpaquePrivateCommitId('fip', c.sha))
        .sort()
    );

    // D2. Branch history rewrite / force-push mid-recovery (old tip A replaced by R2 -> R1 -> B -> C)
    const recR1 = { sha: mkSha('e0', 1), date: '2026-12-20T13:00:00Z', message: 'Rewritten R1' };
    const recR2 = { sha: mkSha('e0', 2), date: '2026-12-20T14:00:00Z', message: 'Rewritten R2' };
    const recR3 = { sha: mkSha('e0', 3), date: '2026-12-20T15:00:00Z', message: 'Concurrent R3' };
    const rewriteState: Record<string, Record<string, SyntheticCommit[]>> = {
      FIP: { main: [recA, recB, recC, recD, recE] },
      ciphergroup: { main: [] },
      Milevora: { main: [] }
    };
    const rewriteServer = createPaginatedPrivateServer(rewriteState);
    const rw1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: rewriteServer.transport,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-21T11:30:00.000Z'
    });
    expect(rw1.privateActivity.status).toBe('partial');

    // Force-push rewrites history dropping A and introducing R2, R1, then concurrent push adds R3
    rewriteState.FIP!.main = [recR2, recR1, recB, recC, recD, recE];
    const rw2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: rewriteServer.transport,
      previousPrivateActivity: rw1.privateActivity,
      previousCheckpoints: rw1.nextCheckpoints,
      perPage: 2,
      maxPagesPerBranch: 2,
      nowIso: '2026-12-21T11:35:00.000Z'
    });
    expect(rw2.privateActivity.status).toBe('partial');
    rewriteState.FIP!.main = [recR3, recR2, recR1, recB, recC, recD, recE];

    let rwAct = rw2.privateActivity;
    let rwCkpt = JSON.parse(JSON.stringify(rw2.nextCheckpoints));
    for (let step = 3; step <= 8; step++) {
      const res = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: rewriteServer.transport,
        previousPrivateActivity: rwAct,
        previousCheckpoints: rwCkpt,
        perPage: 2,
        maxPagesPerBranch: 2,
        nowIso: `2026-12-21T11:${String(35 + step * 2).padStart(2, '0')}:00.000Z`
      });
      rwAct = res.privateActivity;
      rwCkpt = JSON.parse(JSON.stringify(res.nextCheckpoints));
      if (rwAct.status === 'ok') break;
    }
    expect(rwAct.status).toBe('ok');
    for (const c of [recR3, recR2, recR1, recB, recC, recD, recE]) {
      expect(
        rwAct.commits.some((item) => item.id === computeOpaquePrivateCommitId('fip', c.sha))
      ).toBe(true);
    }

    // E. Fail-closed partial retention when immutable pagination CANNOT be verified
    //    (maxPagesPerBranch=1 AND `/branches` omits `commit.sha` -> MUST retain partial, NEVER falsely report ok!)
    const unverifiableState: Record<string, Record<string, SyntheticCommit[]>> = {
      FIP: { main: [recA, recB, recC, recD] },
      ciphergroup: { main: [] },
      Milevora: { main: [] }
    };
    const unverifiableServer = createPaginatedPrivateServer(unverifiableState, undefined, {
      omitBranchTipSha: true
    });
    const u1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: unverifiableServer.transport,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-21T12:00:00.000Z'
    });
    const u2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: unverifiableServer.transport,
      previousPrivateActivity: u1.privateActivity,
      previousCheckpoints: u1.nextCheckpoints,
      perPage: 2,
      maxPagesPerBranch: 1,
      nowIso: '2026-12-21T12:05:00.000Z'
    });
    // Records were fetched, but because neither immutable tip SHA nor witness overlap could be verified,
    // coverage MUST remain explicitly partial instead of making an unsupported completeness claim!
    expect(u2.privateActivity.status).toBe('partial');
    expect(u2.privateActivity.projects.find((p) => p.projectSlug === 'fip')?.backfillComplete).toBe(
      false
    );
  });

  it('15. Phase 5.3: >8 branches (CipherGroup 12-branch scenario) completes across bounded runs without starving branches #9-#12 and stays ok in steady state', async () => {
    interface MockBranchCommit {
      sha: string;
      date: string;
      message: string;
      authorLogin?: string | null;
    }

    const mkSha = (tag: string, n: number) =>
      `${tag}${n.toString(16).padStart(40 - tag.length, '0')}`;

    // Simulate CipherGroup with 12 branches: first 8 have only non-owner commits (0 @ademkrks commits,
    // matching real CipherGroup behavior), while branches 9..12 contain verified @ademkrks commits!
    const cipherBranches: Record<string, { tipSha: string; commits: MockBranchCommit[] }> = {};
    for (let i = 1; i <= 12; i++) {
      const name = i === 1 ? 'main' : `feature/branch-${String(i).padStart(2, '0')}`;
      const sha = mkSha('c5', i);
      const isOwnerBranch = i >= 9;
      cipherBranches[name] = {
        tipSha: sha,
        commits: isOwnerBranch
          ? [
              {
                sha,
                date: `2026-12-${String(i).padStart(2, '0')}T10:00:00Z`,
                message: `confidential work on ${name}`,
                authorLogin: 'ademkrks'
              }
            ]
          : [
              {
                sha,
                date: `2026-11-${String(i).padStart(2, '0')}T10:00:00Z`,
                message: 'unattributed commit',
                authorLogin: null
              }
            ]
      };
    }

    const fipSha = mkSha('f5', 1);
    const milevoraSha = mkSha('e5', 1);

    const repoData: Record<
      string,
      Record<string, { tipSha: string; commits: MockBranchCommit[] }>
    > = {
      FIP: {
        main: {
          tipSha: fipSha,
          commits: [
            {
              sha: fipSha,
              date: '2026-12-20T10:00:00Z',
              message: 'fip work',
              authorLogin: 'ademkrks'
            }
          ]
        }
      },
      ciphergroup: cipherBranches,
      Milevora: {
        main: {
          tipSha: milevoraSha,
          commits: [
            {
              sha: milevoraSha,
              date: '2026-12-19T10:00:00Z',
              message: 'milevora work',
              authorLogin: 'ademkrks'
            }
          ]
        }
      }
    };

    const createServer = () => {
      const requested: string[] = [];
      const transport: GitHubTransport = {
        async request<T>(endpoint: string): Promise<HttpResult<T>> {
          requested.push(endpoint);
          const url = new URL(endpoint, 'https://api.github.com');
          const repoMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)$/);
          if (repoMatch?.[1]) {
            return ok({
              full_name: `ademkrks/${repoMatch[1]}`,
              private: true,
              default_branch: 'main'
            }) as HttpResult<T>;
          }
          const brMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)\/branches$/);
          if (brMatch?.[1]) {
            const branches = repoData[brMatch[1]] ?? {};
            const entries = Object.entries(branches)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([name, info]) => ({ name, commit: { sha: info.tipSha } }));
            const perPage = Number.parseInt(url.searchParams.get('per_page') ?? '100', 10);
            const page = Number.parseInt(url.searchParams.get('page') ?? '1', 10);
            const start = (page - 1) * perPage;
            const slice = entries.slice(start, start + perPage);
            const hasMore = start + perPage < entries.length;
            const nextUrl = new URL(url.toString());
            nextUrl.searchParams.set('page', String(page + 1));
            return ok(slice, {
              linkHeader: hasMore ? `<${nextUrl.toString()}>; rel="next"` : undefined
            }) as HttpResult<T>;
          }
          const cMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)\/commits$/);
          if (cMatch?.[1]) {
            const shaParam = url.searchParams.get('sha') ?? 'main';
            const branches = repoData[cMatch[1]] ?? {};
            const found =
              branches[shaParam] ??
              Object.values(branches).find(
                (b) => b.tipSha.toLowerCase() === shaParam.toLowerCase()
              );
            const items = (found?.commits ?? []).map((c) => ({
              sha: c.sha,
              commit: { message: c.message, author: { date: c.date } },
              author: c.authorLogin === null ? null : { login: c.authorLogin ?? 'ademkrks' }
            }));
            return ok(items) as HttpResult<T>;
          }
          throw new GitHubApiError(`Unhandled: ${endpoint}`, 404);
        }
      };
      return { transport, requested };
    };

    // Run 1 (maxBranchesPerRepo = 8): scans first 8 branches -> CipherGroup MUST stay partial (4 deferred)
    const s1 = createServer();
    const run1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: s1.transport,
      maxBranchesPerRepo: 8,
      nowIso: '2026-12-30T10:00:00.000Z'
    });
    const cipher1 = run1.privateActivity.projects.find((p) => p.projectSlug === 'ciphergroup')!;
    expect(run1.privateActivity.status).toBe('partial');
    expect(cipher1.syncStatus).toBe('partial');
    expect(cipher1.branchesListComplete).toBe(false);
    expect(cipher1.backfillComplete).toBe(false);
    expect(run1.nextDiscovery.ciphergroup.cycleScannedBranchIds).toHaveLength(8);
    expect(
      s1.requested.filter((e) => e.startsWith('/repos/ademkrks/ciphergroup/commits')).length
    ).toBe(8);

    // Privacy check: zero raw branch names or 40-char SHAs in nextDiscovery, nextCheckpoints, or privateActivity
    const serializedState1 = JSON.stringify({
      activity: run1.privateActivity,
      checkpoints: run1.nextCheckpoints,
      discovery: run1.nextDiscovery
    });
    expect(serializedState1).not.toContain('feature/branch-');
    expect(serializedState1).not.toMatch(/[0-9a-f]{40}/i);
    expect(() =>
      validatePublicSyncState({
        ...createEmptySyncState(),
        privateCheckpoints: run1.nextCheckpoints,
        privateDiscovery: run1.nextDiscovery
      })
    ).not.toThrow();

    // Run 2: skips the 8 unchanged-tip branches already scanned in Run 1, scans ONLY the remaining 4!
    const s2 = createServer();
    const run2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: s2.transport,
      previousPrivateActivity: run1.privateActivity,
      previousCheckpoints: run1.nextCheckpoints,
      previousDiscovery: run1.nextDiscovery,
      maxBranchesPerRepo: 8,
      nowIso: '2026-12-30T10:15:00.000Z'
    });
    const cipher2 = run2.privateActivity.projects.find((p) => p.projectSlug === 'ciphergroup')!;
    expect(
      s2.requested.filter((e) => e.startsWith('/repos/ademkrks/ciphergroup/commits')).length
    ).toBe(4);
    expect(cipher2.syncStatus).toBe('ok');
    expect(cipher2.branchesListComplete).toBe(true);
    expect(cipher2.backfillComplete).toBe(true);
    expect(cipher2.commitCount).toBe(4); // All 4 commits from branches #9-#12 recovered!
    expect(cipher2.withheldHeadlinesCount).toBe(4); // Fail-closed headline policy preserved!
    expect(cipher2.branchCoverage).toHaveLength(12);
    expect(run2.privateActivity.status).toBe('ok');
    expect(run2.nextDiscovery.ciphergroup.lastCompletedBranchSetHash).toMatch(
      /^bset_[0-9a-f]{16}$/
    );

    // Run 3 (steady state): 0 new commits -> ALL 12 unchanged-tip branches fast-path with 0 /commits calls!
    const s3 = createServer();
    const run3 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: s3.transport,
      previousPrivateActivity: run2.privateActivity,
      previousCheckpoints: run2.nextCheckpoints,
      previousDiscovery: run2.nextDiscovery,
      maxBranchesPerRepo: 8,
      nowIso: '2026-12-30T10:30:00.000Z'
    });
    expect(run3.privateActivity.status).toBe('ok');
    expect(
      s3.requested.filter((e) => e.startsWith('/repos/ademkrks/ciphergroup/commits')).length
    ).toBe(0);
    expect(
      run3.privateActivity.projects.find((p) => p.projectSlug === 'ciphergroup')?.commitCount
    ).toBe(4);
  });

  it('16. Phase 5.3: multi-page /branches pagination resumes across API failures, rate limits, pagination drift, branch creation/deletion/renaming, and force-push rewrites', async () => {
    interface MockCommit {
      sha: string;
      date: string;
      message: string;
    }

    const mkSha = (tag: string, n: number) =>
      `${tag}${n.toString(16).padStart(40 - tag.length, '0')}`;

    // 9 branches across 3 /branches pages (branchPerPage=3, maxBranchListPagesPerRun=2, maxBranchesPerRepo=4)
    const cipherBranches = new Map<string, MockCommit[]>();
    for (let i = 1; i <= 9; i++) {
      const name = i === 1 ? 'main' : `topic/part-${String(i).padStart(2, '0')}`;
      cipherBranches.set(name, [
        {
          sha: mkSha('b9', i),
          date: `2026-12-${String(10 + i).padStart(2, '0')}T10:00:00Z`,
          message: `commit for ${name}`
        }
      ]);
    }
    const fipSha = mkSha('fa', 1);
    const milevoraSha = mkSha('ea', 1);

    let faultHook: ((endpoint: string) => void) | null = null;
    const requested: string[] = [];

    const transport: GitHubTransport = {
      async request<T>(endpoint: string): Promise<HttpResult<T>> {
        requested.push(endpoint);
        faultHook?.(endpoint);

        const url = new URL(endpoint, 'https://api.github.com');
        const repoMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)$/);
        if (repoMatch?.[1]) {
          return ok({
            full_name: `ademkrks/${repoMatch[1]}`,
            private: true,
            default_branch: 'main'
          }) as HttpResult<T>;
        }

        const brMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)\/branches$/);
        if (brMatch?.[1]) {
          const repoName = brMatch[1];
          const entries =
            repoName === 'ciphergroup'
              ? Array.from(cipherBranches.entries())
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([name, commits]) => ({ name, commit: { sha: commits[0]!.sha } }))
              : repoName === 'FIP'
                ? [{ name: 'main', commit: { sha: fipSha } }]
                : [{ name: 'main', commit: { sha: milevoraSha } }];

          const perPage = Number.parseInt(url.searchParams.get('per_page') ?? '100', 10);
          const page = Number.parseInt(url.searchParams.get('page') ?? '1', 10);
          const start = (page - 1) * perPage;
          const slice = entries.slice(start, start + perPage);
          const hasMore = start + perPage < entries.length;
          const nextUrl = new URL(url.toString());
          nextUrl.searchParams.set('page', String(page + 1));
          return ok(slice, {
            linkHeader: hasMore ? `<${nextUrl.toString()}>; rel="next"` : undefined
          }) as HttpResult<T>;
        }

        const cMatch = url.pathname.match(/^\/repos\/ademkrks\/([^/]+)\/commits$/);
        if (cMatch?.[1]) {
          const repoName = cMatch[1];
          const shaParam = url.searchParams.get('sha') ?? 'main';
          const sinceParam = url.searchParams.get('since');

          let commits: MockCommit[];
          if (repoName === 'FIP') {
            commits = [{ sha: fipSha, date: '2026-12-20T10:00:00Z', message: 'fip' }];
          } else if (repoName === 'Milevora') {
            commits = [{ sha: milevoraSha, date: '2026-12-20T10:00:00Z', message: 'milevora' }];
          } else {
            commits =
              cipherBranches.get(shaParam) ??
              Array.from(cipherBranches.values()).find((arr) =>
                arr.some((c) => c.sha.toLowerCase() === shaParam.toLowerCase())
              ) ??
              [];
          }

          const filtered = sinceParam
            ? commits.filter((c) => Date.parse(c.date) >= Date.parse(sinceParam))
            : commits;

          return ok(
            filtered.map((c) => ({
              sha: c.sha,
              commit: { message: c.message, author: { date: c.date } },
              author: { login: 'ademkrks' }
            }))
          ) as HttpResult<T>;
        }

        throw new GitHubApiError(`Unhandled: ${endpoint}`, 404);
      }
    };

    // Run 1: Fetches /branches pages 1-2 (6 branches), scans 4 branches, persists nextBranchListPage=3 + witness hash
    const r1 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      branchPerPage: 3,
      maxBranchListPagesPerRun: 2,
      maxBranchesPerRepo: 4,
      nowIso: '2026-12-30T10:00:00.000Z'
    });
    expect(r1.privateActivity.status).toBe('partial');
    expect(r1.nextDiscovery.ciphergroup.nextBranchListPage).toBe(3);
    expect(r1.nextDiscovery.ciphergroup.branchListBoundaryPageHash).toMatch(/^bpg_[0-9a-f]{16}$/);

    // Run 2: Transient 500 error on /branches page 3 -> preserves prior commits & stays partial
    faultHook = (ep) => {
      if (ep.includes('/ciphergroup/branches') && ep.includes('&page=3')) {
        throw new GitHubApiError('Transient 500 on branch page 3', 500);
      }
    };
    const r2 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      previousPrivateActivity: r1.privateActivity,
      previousCheckpoints: r1.nextCheckpoints,
      previousDiscovery: r1.nextDiscovery,
      branchPerPage: 3,
      maxBranchListPagesPerRun: 2,
      maxBranchesPerRepo: 4,
      nowIso: '2026-12-30T10:15:00.000Z'
    });
    expect(r2.privateActivity.status).toBe('partial');
    expect(r2.nextDiscovery.ciphergroup.nextBranchListPage).toBe(3);

    // Run 3: Rate limit on /branches page 3 -> preserves commits & discovery cursor, marks truncatedByRateLimit
    faultHook = (ep) => {
      if (ep.includes('/ciphergroup/branches') && ep.includes('&page=3')) {
        throw new GitHubApiError('Rate limit exceeded', 403, true);
      }
    };
    const r3 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      previousPrivateActivity: r2.privateActivity,
      previousCheckpoints: r2.nextCheckpoints,
      previousDiscovery: r2.nextDiscovery,
      branchPerPage: 3,
      maxBranchListPagesPerRun: 2,
      maxBranchesPerRepo: 4,
      nowIso: '2026-12-30T10:30:00.000Z'
    });
    expect(r3.privateActivity.coverage.truncatedByRateLimit).toBe(true);
    expect(r3.privateActivity.status).toBe('partial');
    expect(r3.nextDiscovery.ciphergroup.nextBranchListPage).toBe(3);

    // Run 4: Branch-list pagination DRIFT (new branch inserted alphabetically before page 2 shifts witness page 2!)
    faultHook = null;
    const driftSha = mkSha('df', 1);
    cipherBranches.set('aaa-inserted-mid-sweep', [
      { sha: driftSha, date: '2026-12-25T10:00:00Z', message: 'inserted branch' }
    ]);
    const r4 = await fetchAuthorizedPrivateActivity({
      username: 'ademkrks',
      privateTransport: transport,
      previousPrivateActivity: r3.privateActivity,
      previousCheckpoints: r3.nextCheckpoints,
      previousDiscovery: r3.nextDiscovery,
      branchPerPage: 3,
      maxBranchListPagesPerRun: 2,
      maxBranchesPerRepo: 4,
      nowIso: '2026-12-30T10:45:00.000Z'
    });
    // Drift MUST be caught on witness page 2 -> resets nextBranchListPage to 1 and refuses to claim complete!
    expect(r4.privateActivity.status).toBe('partial');
    expect(r4.nextDiscovery.ciphergroup.nextBranchListPage).toBe(1);

    // Runs 5..N: Resume cleanly across all 4 branch pages (10 branches) until status === 'ok'
    let act = r4.privateActivity;
    let ckpt = r4.nextCheckpoints;
    let disc = r4.nextDiscovery;
    let step = 0;
    while (step < 8 && act.status !== 'ok') {
      step += 1;
      const res = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: transport,
        previousPrivateActivity: act,
        previousCheckpoints: ckpt,
        previousDiscovery: disc,
        branchPerPage: 3,
        maxBranchListPagesPerRun: 2,
        maxBranchesPerRepo: 4,
        nowIso: `2026-12-30T11:${String(step * 5).padStart(2, '0')}:00.000Z`
      });
      act = res.privateActivity;
      ckpt = res.nextCheckpoints;
      disc = res.nextDiscovery;
      // Validate privacy on every single persisted state
      expect(() =>
        validatePublicSyncState({
          ...createEmptySyncState(),
          privateCheckpoints: ckpt,
          privateDiscovery: disc
        })
      ).not.toThrow();
    }

    const cipherDone = act.projects.find((p) => p.projectSlug === 'ciphergroup')!;
    expect(act.status).toBe('ok');
    expect(cipherDone.branchesListComplete).toBe(true);
    expect(cipherDone.backfillComplete).toBe(true);
    expect(cipherDone.commitCount).toBe(10); // All 9 initial + 1 inserted branch commit recovered!
    expect(cipherDone.branchCoverage).toHaveLength(10);

    // Now test:
    // 1. Branch DELETION ('topic/part-09') -> prunes checkpoint while preserving verified historical commit!
    // 2. Branch RENAME ('topic/part-08' -> 'topic/part-08-renamed' with same commit) -> zero duplicates!
    // 3. Branch FORCE-PUSH ('main' rewritten with a new tip + an OLDER rewritten commit predating `since`!)
    const part8Commits = cipherBranches.get('topic/part-08')!;
    cipherBranches.delete('topic/part-09');
    cipherBranches.delete('topic/part-08');
    cipherBranches.set('topic/part-08-renamed', part8Commits);

    const forceTipSha = mkSha('f9', 2);
    const forceOlderRewrittenSha = mkSha('f9', 1);
    cipherBranches.set('main', [
      { sha: forceTipSha, date: '2026-12-29T10:00:00Z', message: 'rebased head' },
      { sha: forceOlderRewrittenSha, date: '2026-10-01T10:00:00Z', message: 'older rebased commit' }
    ]);

    // Run bounded passes until the post-mutation discovery sweep completes cleanly
    step = 0;
    do {
      step += 1;
      const res = await fetchAuthorizedPrivateActivity({
        username: 'ademkrks',
        privateTransport: transport,
        previousPrivateActivity: act,
        previousCheckpoints: ckpt,
        previousDiscovery: disc,
        branchPerPage: 3,
        maxBranchListPagesPerRun: 2,
        maxBranchesPerRepo: 4,
        nowIso: `2026-12-30T12:${String(step * 5).padStart(2, '0')}:00.000Z`
      });
      act = res.privateActivity;
      ckpt = res.nextCheckpoints;
      disc = res.nextDiscovery;
    } while (step < 6 && act.status !== 'ok');

    const cipherAfterMutations = act.projects.find((p) => p.projectSlug === 'ciphergroup')!;
    expect(act.status).toBe('ok');
    expect(cipherAfterMutations.branchesListComplete).toBe(true);
    expect(cipherAfterMutations.backfillComplete).toBe(true);
    // Deleted branch checkpoint pruned: 10 - 1 deleted = 9 active branch checkpoints!
    expect(cipherAfterMutations.branchCoverage).toHaveLength(9);
    // Verified history preserved (10 original, including deleted branch commit & deduplicated rename)
    // + 2 force-pushed commits (including older rewritten commit predating `since`!) = 12 unique commits!
    expect(cipherAfterMutations.commitCount).toBe(12);
    expect(
      act.commits.some(
        (c) => c.id === computeOpaquePrivateCommitId('ciphergroup', forceOlderRewrittenSha)
      )
    ).toBe(true);
    expect(
      act.commits.some((c) => c.id === computeOpaquePrivateCommitId('ciphergroup', mkSha('b9', 9)))
    ).toBe(true);
    // Zero raw branch names or 40-char SHAs in any persisted structure!
    const finalSerialized = JSON.stringify({ act, ckpt, disc });
    expect(finalSerialized).not.toContain('topic/part-');
    expect(finalSerialized).not.toContain('aaa-inserted-mid-sweep');
    expect(finalSerialized).not.toMatch(/[0-9a-f]{40}/i);
  });
});
