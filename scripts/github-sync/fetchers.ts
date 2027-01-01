import { z } from 'zod';
import { GitHubApiError, extractNextPageEndpoint, type GitHubTransport } from './client.ts';
import { buildNormalizedSnapshot, sanitizeDescription, sanitizeHeadline } from './normalize.ts';
import {
  SafeEtagKeySchema,
  SafeEtagValueSchema,
  validatePublicSyncState,
  type GitHubSyncState
} from './privacy-guard.ts';
import type {
  GitHubCommit,
  GitHubIssue,
  GitHubPullRequest,
  GitHubRelease,
  GitHubRepo,
  GitHubSnapshot
} from '../../src/lib/github/schema.ts';
import { sanitizeExternalUrl } from '../../src/lib/validation/url.ts';

const ApiProfileSchema = z.object({
  login: z.string(),
  name: z.string().nullable().optional(),
  html_url: z.string(),
  public_repos: z.number().int().min(0),
  followers: z.number().int().min(0),
  created_at: z.string().nullable().optional()
});

const ApiRepoSchema = z.object({
  id: z.number().int().positive(),
  node_id: z.string(),
  full_name: z.string(),
  name: z.string(),
  owner: z.object({ login: z.string() }),
  private: z.boolean(),
  fork: z.boolean(),
  description: z.string().nullable().optional(),
  html_url: z.string(),
  homepage: z.string().nullable().optional(),
  default_branch: z.string().optional(),
  language: z.string().nullable().optional(),
  stargazers_count: z.number().int().min(0).optional(),
  forks_count: z.number().int().min(0).optional(),
  pushed_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional()
});

const ApiBranchSchema = z.object({
  name: z.string()
});

const ApiCommitItemSchema = z.object({
  sha: z.string(),
  html_url: z.string(),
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

const ApiSearchIssuesSchema = z.object({
  total_count: z.number().int().min(0),
  incomplete_results: z.boolean().optional(),
  items: z.array(
    z.object({
      node_id: z.string(),
      number: z.number().int().positive(),
      title: z.string(),
      state: z.enum(['open', 'closed']),
      created_at: z.string(),
      updated_at: z.string(),
      html_url: z.string(),
      repository_url: z.string(),
      user: z.object({ login: z.string() }).nullable().optional(),
      pull_request: z
        .object({
          merged_at: z.string().nullable().optional()
        })
        .optional()
    })
  )
});

const ApiReleaseSchema = z.object({
  id: z.number().int().positive(),
  tag_name: z.string(),
  name: z.string().nullable().optional(),
  published_at: z.string().nullable().optional(),
  created_at: z.string().optional(),
  html_url: z.string(),
  prerelease: z.boolean().optional(),
  draft: z.boolean().optional()
});

const ApiPublicEventSchema = z.object({
  type: z.string(),
  repo: z
    .object({
      name: z.string()
    })
    .optional()
});

export interface FetchSyncOptions {
  username: string;
  transport: GitHubTransport;
  previousState: GitHubSyncState;
  previousSnapshot?: GitHubSnapshot;
  nowIso?: string;
  maxPagesPerEndpoint?: number;
  maxBranchesPerRepo?: number;
  maxPrCommitsToFetch?: number;
}

export interface FetchSyncOutput {
  snapshot: GitHubSnapshot;
  nextState: GitHubSyncState;
  inaccessibleRepos: string[];
  unverifiedVisibilityRepos: string[];
}

type PaginatedResult<T> =
  | { status: 'ok'; items: T[]; hasMultiplePages: boolean }
  | { status: 'not_modified' }
  | { status: 'truncated'; items: T[] }
  | { status: 'partial_error'; items: T[] }
  | { status: 'error' };

function repoFullNameFromApiUrl(repositoryUrl: string): string | null {
  const match = repositoryUrl.match(/\/repos\/([^/]+\/[^/]+)$/);
  return match?.[1] ?? null;
}

function toGitHubRepo(
  raw: z.infer<typeof ApiRepoSchema>,
  isOwned: boolean,
  languages: Record<string, number>,
  trackedBranches: string[]
): GitHubRepo | null {
  if (raw.private) return null;
  const htmlUrl = sanitizeExternalUrl(raw.html_url);
  if (!htmlUrl) return null;

  return {
    id: raw.id,
    nodeId: raw.node_id,
    fullName: raw.full_name,
    name: raw.name,
    owner: raw.owner.login,
    isOwned,
    isFork: raw.fork,
    description: sanitizeDescription(raw.description),
    htmlUrl,
    homepage: sanitizeExternalUrl(raw.homepage),
    defaultBranch: raw.default_branch ?? 'main',
    primaryLanguage: raw.language ?? null,
    languages,
    stargazersCount: raw.stargazers_count ?? 0,
    forksCount: raw.forks_count ?? 0,
    pushedAt: raw.pushed_at ?? null,
    updatedAt: raw.updated_at ?? null,
    trackedBranches
  };
}

function pruneRepoEtags(etags: Record<string, string>, repoFullName: string): void {
  const prefix = `/repos/${repoFullName.toLowerCase()}`;
  for (const key of Object.keys(etags)) {
    if (key.toLowerCase() === prefix || key.toLowerCase().startsWith(`${prefix}/`)) {
      delete etags[key];
    }
  }
}

export async function fetchPublicGitHubData(options: FetchSyncOptions): Promise<FetchSyncOutput> {
  const {
    username,
    transport,
    previousState,
    previousSnapshot,
    nowIso = new Date().toISOString(),
    maxPagesPerEndpoint = 5,
    maxBranchesPerRepo = 4,
    maxPrCommitsToFetch = 15
  } = options;

  const hasValidPrevious = Boolean(
    previousSnapshot && previousSnapshot.syncStatus !== 'awaiting_first_sync'
  );

  // Only carry over validated ETags when we have a valid previous snapshot to preserve on 304
  const etags: Record<string, string> = hasValidPrevious ? { ...previousState.etags } : {};
  const previousMultiPage = new Set<string>(
    hasValidPrevious ? (previousState.multiPageEndpoints ?? []) : []
  );
  const nextMultiPage = new Set<string>();
  const failedEndpoints: string[] = [];
  const inaccessibleRepos: string[] = [];
  const unverifiedVisibilityRepos: string[] = [];
  let truncatedBySearchLimit = false;
  let truncatedByRateLimit = false;
  let branchesScanned = 0;

  function recordSafeEtag(endpoint: string, etag: string | undefined): void {
    if (!etag) return;
    if (
      SafeEtagKeySchema.safeParse(endpoint).success &&
      SafeEtagValueSchema.safeParse(etag).success
    ) {
      etags[endpoint] = etag;
    }
  }

  async function safeRequest<T>(
    endpoint: string,
    useEtag = true
  ): Promise<{
    data: T | null;
    notModified: boolean;
    linkHeader?: string;
    status: number;
    rateLimited?: boolean;
  } | null> {
    try {
      const res = await transport.request<T>(endpoint, {
        etag: useEtag && hasValidPrevious ? etags[endpoint] : undefined
      });
      if (useEtag) {
        recordSafeEtag(endpoint, res.etag);
      }
      if (typeof res.rateLimitRemaining === 'number' && res.rateLimitRemaining <= 2) {
        truncatedByRateLimit = true;
      }
      return {
        data: res.data,
        notModified: res.notModified,
        linkHeader: res.linkHeader,
        status: res.status
      };
    } catch (err: unknown) {
      if (err instanceof GitHubApiError) {
        if (err.isRateLimited) {
          truncatedByRateLimit = true;
          failedEndpoints.push(`${endpoint} (rate-limit)`);
          return { data: null, notModified: false, status: err.status, rateLimited: true };
        }
        if (err.status === 404 || err.status === 403) {
          return { data: null, notModified: false, status: err.status };
        }
      }
      failedEndpoints.push(endpoint);
      return null;
    }
  }

  function recordSafeMultiPage(endpoint: string): void {
    if (SafeEtagKeySchema.safeParse(endpoint).success) {
      nextMultiPage.add(endpoint);
      // Never retain a page-1 ETag for multi-page endpoints so changes on page 2+ cannot be concealed by 304
      delete etags[endpoint];
    }
  }

  async function fetchPaginated<T>(
    firstEndpoint: string,
    schema: z.ZodType<T[]>,
    maxPages = maxPagesPerEndpoint,
    allowEtagOnPage1 = true
  ): Promise<PaginatedResult<T>> {
    const collected: T[] = [];
    let next: string | null = firstEndpoint;
    let pageCount = 0;
    let sawNextPage = false;

    // If this endpoint previously spanned multiple pages, NEVER send a page-1 ETag
    // (a page-1 304 would silently conceal changes on page 2+).
    const canUsePage1Etag = allowEtagOnPage1 && !previousMultiPage.has(firstEndpoint);

    while (next && pageCount < maxPages) {
      pageCount += 1;
      const res = await safeRequest<unknown>(next, canUsePage1Etag && pageCount === 1);
      if (!res || res.rateLimited || res.status >= 400) {
        return pageCount === 1
          ? { status: 'error' }
          : { status: 'partial_error', items: collected };
      }
      if (res.notModified && pageCount === 1) {
        return { status: 'not_modified' };
      }
      const parsed = schema.safeParse(res.data);
      if (!parsed.success) {
        failedEndpoints.push(`${next} (schema)`);
        return pageCount === 1
          ? { status: 'error' }
          : { status: 'partial_error', items: collected };
      }
      collected.push(...parsed.data);
      next = extractNextPageEndpoint(res.linkHeader);
      if (next) {
        sawNextPage = true;
        recordSafeMultiPage(firstEndpoint);
      }
      if (next && truncatedByRateLimit) {
        return { status: 'partial_error', items: collected };
      }
    }

    // If Link: rel="next" still exists after hitting maxPages, the listing is incomplete!
    if (next) {
      recordSafeMultiPage(firstEndpoint);
      return { status: 'truncated', items: collected };
    }

    return { status: 'ok', items: collected, hasMultiplePages: sawNextPage };
  }

  // 1. Fetch public user profile (required; throws on fatal failure so last-known-good is preserved)
  const profileEndpoint = `/users/${encodeURIComponent(username)}`;
  const profileRes = await transport.request<unknown>(profileEndpoint, {
    etag: hasValidPrevious ? etags[profileEndpoint] : undefined
  });
  recordSafeEtag(profileEndpoint, profileRes.etag);

  let profileData: z.infer<typeof ApiProfileSchema> | null;
  if (profileRes.notModified) {
    if (!previousSnapshot?.profile) {
      throw new Error('Received 304 for profile without cached profile snapshot.');
    }
    profileData = {
      login: previousSnapshot.profile.login,
      name: previousSnapshot.profile.name,
      html_url: previousSnapshot.profile.htmlUrl,
      public_repos: previousSnapshot.profile.publicReposCount,
      followers: previousSnapshot.profile.followersCount,
      created_at: previousSnapshot.profile.createdAt
    };
  } else {
    profileData = ApiProfileSchema.parse(profileRes.data);
  }

  // 2. Fetch owned public repositories (current public visibility evidence is REQUIRED)
  const ownedEndpoint = `/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&per_page=100`;
  const ownedResult = await fetchPaginated(ownedEndpoint, z.array(ApiRepoSchema));

  const ownedRepoMap = new Map<string, GitHubRepo>();
  const ownedRawByKey = new Map<string, z.infer<typeof ApiRepoSchema>>();
  let ownedListUnchanged = false;

  if (ownedResult.status === 'not_modified' && hasValidPrevious && previousSnapshot) {
    ownedListUnchanged = true;
    for (const prevRepo of previousSnapshot.repositories) {
      if (prevRepo.isOwned) {
        ownedRepoMap.set(prevRepo.fullName.toLowerCase(), prevRepo);
      }
    }
  } else if (ownedResult.status === 'ok') {
    const ownedPublicRaw = ownedResult.items.filter(
      (r) =>
        !r.private && !/^(fip|financial-intelligence-platform|ciphergroup|milevora)$/i.test(r.name)
    );
    for (const repoRaw of ownedPublicRaw) {
      const key = repoRaw.full_name.toLowerCase();
      ownedRawByKey.set(key, repoRaw);
      const prevRepo = previousSnapshot?.repositories.find(
        (r) => r.isOwned && r.fullName.toLowerCase() === key
      );
      const initial = toGitHubRepo(
        repoRaw,
        true,
        prevRepo?.languages ?? {},
        prevRepo?.trackedBranches ?? [repoRaw.default_branch ?? 'main']
      );
      if (initial) {
        ownedRepoMap.set(key, initial);
      }
    }

    // Confirmed visibility transition: ONLY authoritative when pagination completed cleanly (status === 'ok')
    if (hasValidPrevious && previousSnapshot) {
      for (const prevRepo of previousSnapshot.repositories) {
        const key = prevRepo.fullName.toLowerCase();
        if (prevRepo.isOwned && !ownedRepoMap.has(key)) {
          inaccessibleRepos.push(prevRepo.fullName);
          pruneRepoEtags(etags, prevRepo.fullName);
        }
      }
    }
  } else if (
    (ownedResult.status === 'partial_error' || ownedResult.status === 'truncated') &&
    hasValidPrevious &&
    previousSnapshot
  ) {
    // Incomplete owned-repo listing (page 2+ error OR pagination limit reached):
    // NEVER treat missing repositories as confirmed deletions! Preserve previously verified owned repos
    // and flag incomplete visibility evidence so unverified state is not published.
    unverifiedVisibilityRepos.push(
      ownedResult.status === 'truncated' ? 'owned:* (pagination_limit)' : 'owned:*'
    );
    if (ownedResult.status === 'truncated') {
      failedEndpoints.push(`${ownedEndpoint} (pagination-limit)`);
    }
    for (const prevRepo of previousSnapshot.repositories) {
      if (prevRepo.isOwned) {
        ownedRepoMap.set(prevRepo.fullName.toLowerCase(), prevRepo);
      }
    }
    for (const repoRaw of ownedResult.items) {
      if (
        repoRaw.private ||
        /^(fip|financial-intelligence-platform|ciphergroup|milevora)$/i.test(repoRaw.name)
      ) {
        continue;
      }
      const key = repoRaw.full_name.toLowerCase();
      ownedRawByKey.set(key, repoRaw);
      const prevRepo = ownedRepoMap.get(key);
      const initial = toGitHubRepo(
        repoRaw,
        true,
        prevRepo?.languages ?? {},
        prevRepo?.trackedBranches ?? [repoRaw.default_branch ?? 'main']
      );
      if (initial) ownedRepoMap.set(key, initial);
    }
  } else if (ownedResult.status === 'truncated') {
    // Initial sync hit pagination cap on owned repos: keep fetched items and flag incomplete visibility
    unverifiedVisibilityRepos.push('owned:* (pagination_limit)');
    failedEndpoints.push(`${ownedEndpoint} (pagination-limit)`);
    for (const repoRaw of ownedResult.items) {
      if (
        repoRaw.private ||
        /^(fip|financial-intelligence-platform|ciphergroup|milevora)$/i.test(repoRaw.name)
      ) {
        continue;
      }
      const key = repoRaw.full_name.toLowerCase();
      ownedRawByKey.set(key, repoRaw);
      const initial = toGitHubRepo(repoRaw, true, {}, [repoRaw.default_branch ?? 'main']);
      if (initial) ownedRepoMap.set(key, initial);
    }
  } else {
    // Fatal error fetching owned repo list (malformed response / 5xx / timeout on page 1):
    // Abort rather than publishing an empty or unverified owned-repository list!
    throw new Error(
      'Failed to verify owned public repositories list; preserving previous snapshot.'
    );
  }

  // 3. Discover external & owned public PRs & Issues via paginated Search API
  //    (uses separate Search quota; preserves verified records on 304 or transient search failure)
  const allPrs: GitHubPullRequest[] = [];
  const allIssues: GitHubIssue[] = [];
  const discoveredExternalRepos = new Set<string>(previousState.knownExternalRepos);
  const freshlyConfirmedPublicExternalRepos = new Set<string>();

  async function searchPublicItems(kind: 'pr' | 'issue'): Promise<void> {
    let page = 1;
    let sawNotModified = false;
    let sawError = false;
    const fetchedForKind: Array<GitHubPullRequest | GitHubIssue> = [];

    const q = encodeURIComponent(`author:${username} is:public type:${kind}`);
    const page1Endpoint = `/search/issues?q=${q}&sort=updated&order=desc&per_page=100&page=1`;
    const canUsePage1Etag = !previousMultiPage.has(page1Endpoint);

    while (page <= Math.min(maxPagesPerEndpoint, 3)) {
      const endpoint = `/search/issues?q=${q}&sort=updated&order=desc&per_page=100&page=${page}`;
      const res = await safeRequest<unknown>(endpoint, canUsePage1Etag && page === 1);

      if (!res || res.rateLimited || res.status >= 400) {
        sawError = true;
        break;
      }
      if (res.notModified && page === 1) {
        sawNotModified = true;
        break;
      }

      const parsed = ApiSearchIssuesSchema.safeParse(res.data);
      if (!parsed.success) {
        failedEndpoints.push(`${endpoint} (schema)`);
        sawError = true;
        break;
      }

      if (parsed.data.total_count > 1000) {
        truncatedBySearchLimit = true;
      }
      if (parsed.data.total_count > 100 || parsed.data.items.length >= 100) {
        recordSafeMultiPage(page1Endpoint);
      }

      for (const item of parsed.data.items) {
        const repoFullName = repoFullNameFromApiUrl(item.repository_url);
        const url = sanitizeExternalUrl(item.html_url);
        if (!repoFullName || !url) continue;

        const isOwnedRepo = ownedRepoMap.has(repoFullName.toLowerCase());
        const isExternalRepo = !isOwnedRepo;
        if (isExternalRepo) {
          discoveredExternalRepos.add(repoFullName);
          freshlyConfirmedPublicExternalRepos.add(repoFullName);
        }

        const authorLogin = item.user?.login ?? username;
        const isOwnContribution = authorLogin.toLowerCase() === username.toLowerCase();

        if (kind === 'pr') {
          const mergedAt = item.pull_request?.merged_at ?? null;
          fetchedForKind.push({
            nodeId: item.node_id,
            number: item.number,
            repoFullName,
            isExternalRepo,
            title: sanitizeHeadline(item.title),
            state: mergedAt ? 'merged' : item.state,
            createdAt: item.created_at,
            updatedAt: item.updated_at,
            mergedAt,
            htmlUrl: url,
            authorLogin,
            isOwnContribution
          });
        } else {
          fetchedForKind.push({
            nodeId: item.node_id,
            number: item.number,
            repoFullName,
            isExternalRepo,
            title: sanitizeHeadline(item.title),
            state: item.state,
            createdAt: item.created_at,
            updatedAt: item.updated_at,
            htmlUrl: url,
            authorLogin,
            isOwnContribution
          });
        }
      }

      if (parsed.data.items.length < 100) break;
      page += 1;
    }

    // Preserve verified historical PRs/issues incrementally (cloned to avoid mutating previousSnapshot);
    // inaccessible repos are filtered out after visibility revalidation below!
    if (hasValidPrevious && previousSnapshot) {
      if (kind === 'pr') {
        allPrs.push(...previousSnapshot.pullRequests.map((p) => ({ ...p })));
        for (const p of previousSnapshot.pullRequests) {
          if (p.isExternalRepo) discoveredExternalRepos.add(p.repoFullName);
        }
      } else {
        allIssues.push(...previousSnapshot.issues.map((i) => ({ ...i })));
        for (const i of previousSnapshot.issues) {
          if (i.isExternalRepo) discoveredExternalRepos.add(i.repoFullName);
        }
      }
    }

    if (!sawNotModified && fetchedForKind.length > 0) {
      if (kind === 'pr') {
        allPrs.push(...(fetchedForKind as GitHubPullRequest[]));
      } else {
        allIssues.push(...(fetchedForKind as GitHubIssue[]));
      }
    } else if (sawError && !hasValidPrevious) {
      // Nothing cached to preserve; failure is already recorded in failedEndpoints
    }
  }

  await searchPublicItems('pr');
  await searchPublicItems('issue');

  // 4. Enrich owned public non-fork repos with languages, known public branches, commits, and releases
  const allCommits: GitHubCommit[] = [];
  const allReleases: GitHubRelease[] = [];

  for (const [repoKey, repo] of ownedRepoMap.entries()) {
    const prevCommitsForRepo =
      hasValidPrevious && previousSnapshot
        ? previousSnapshot.commits.filter((c) => c.repoFullName.toLowerCase() === repoKey)
        : [];
    const prevReleasesForRepo =
      hasValidPrevious && previousSnapshot
        ? previousSnapshot.releases.filter((r) => r.repoFullName.toLowerCase() === repoKey)
        : [];

    // Always retain verified history incrementally for still-public owned repos
    allCommits.push(...prevCommitsForRepo);
    allReleases.push(...prevReleasesForRepo);

    if (repo.isFork) continue;

    // If owned repo list returned 304 and rate-limited, keep cached data cleanly
    if (truncatedByRateLimit) {
      continue;
    }

    let languages: Record<string, number> = { ...repo.languages };
    const langRes = await safeRequest<unknown>(`/repos/${repo.fullName}/languages`);
    if (langRes && !langRes.notModified && !langRes.rateLimited && langRes.data) {
      const parsedLang = z.record(z.string(), z.number().int().min(0)).safeParse(langRes.data);
      if (parsedLang.success) {
        languages = parsedLang.data;
      }
    }

    // Branches: on 304 or failure, fall back to previously tracked branches
    const branchNames = new Set<string>(
      repo.trackedBranches.length > 0 ? repo.trackedBranches : [repo.defaultBranch]
    );
    if (!truncatedByRateLimit) {
      const branchRes = await safeRequest<unknown>(`/repos/${repo.fullName}/branches?per_page=30`);
      if (branchRes && !branchRes.notModified && !branchRes.rateLimited && branchRes.data) {
        const parsedBranches = z.array(ApiBranchSchema).safeParse(branchRes.data);
        if (parsedBranches.success) {
          for (const b of parsedBranches.data.slice(0, maxBranchesPerRepo)) {
            branchNames.add(b.name);
          }
        }
      }
    }

    const trackedBranches: string[] = [];
    for (const branch of Array.from(branchNames).slice(0, maxBranchesPerRepo)) {
      trackedBranches.push(branch);
      if (truncatedByRateLimit) continue;
      branchesScanned += 1;

      const commitsEndpoint = `/repos/${repo.fullName}/commits?sha=${encodeURIComponent(branch)}&author=${encodeURIComponent(username)}&per_page=100`;
      const commitsResult = await fetchPaginated(commitsEndpoint, z.array(ApiCommitItemSchema), 2);
      if (
        commitsResult.status === 'ok' ||
        commitsResult.status === 'partial_error' ||
        commitsResult.status === 'truncated'
      ) {
        for (const c of commitsResult.items) {
          const url = sanitizeExternalUrl(c.html_url);
          const authoredAt = c.commit.author?.date ?? c.commit.committer?.date;
          if (!url || !authoredAt) continue;
          const login = c.author?.login ?? null;
          allCommits.push({
            sha: c.sha,
            shortSha: c.sha.slice(0, 7),
            repoFullName: repo.fullName,
            isExternalRepo: false,
            branch,
            messageHeadline: sanitizeHeadline(c.commit.message),
            authoredAt,
            authorLogin: login,
            isOwnContribution: !login || login.toLowerCase() === username.toLowerCase(),
            htmlUrl: url
          });
        }
      }
      // On 'not_modified' or 'error', prevCommitsForRepo already preserved verified history!
    }

    if (!truncatedByRateLimit) {
      const releasesEndpoint = `/repos/${repo.fullName}/releases?per_page=30`;
      const relsResult = await fetchPaginated(releasesEndpoint, z.array(ApiReleaseSchema), 2);
      if (
        relsResult.status === 'ok' ||
        relsResult.status === 'partial_error' ||
        relsResult.status === 'truncated'
      ) {
        for (const rel of relsResult.items) {
          if (rel.draft) continue;
          const url = sanitizeExternalUrl(rel.html_url);
          const publishedAt = rel.published_at ?? rel.created_at;
          if (!url || !publishedAt) continue;
          allReleases.push({
            id: rel.id,
            repoFullName: repo.fullName,
            tagName: rel.tag_name,
            name: sanitizeHeadline(rel.name ?? rel.tag_name),
            publishedAt,
            htmlUrl: url,
            isPrerelease: Boolean(rel.prerelease)
          });
        }
      }
    }

    const rawMatch = ownedRawByKey.get(repoKey);
    if (rawMatch) {
      const updated = toGitHubRepo(rawMatch, true, languages, trackedBranches);
      if (updated) ownedRepoMap.set(repoKey, updated);
    } else if (ownedListUnchanged) {
      ownedRepoMap.set(repoKey, { ...repo, languages, trackedBranches });
    }
  }

  // 5. Lightweight repository discovery from public events (NEVER counted as commits!)
  if (!truncatedByRateLimit) {
    const eventsRes = await safeRequest<unknown>(
      `/users/${encodeURIComponent(username)}/events/public?per_page=100`
    );
    if (eventsRes && !eventsRes.notModified && !eventsRes.rateLimited && eventsRes.data) {
      const parsedEvents = z.array(ApiPublicEventSchema).safeParse(eventsRes.data);
      if (parsedEvents.success) {
        for (const ev of parsedEvents.data) {
          const repoName = ev.repo?.name;
          if (repoName && !ownedRepoMap.has(repoName.toLowerCase())) {
            discoveredExternalRepos.add(repoName);
          }
        }
      }
    }
  }

  // 6. Revalidate current public visibility of ALL external repositories
  //    - Confirmed 404/403 (non-rate-limit) or private=true -> purge repo, records, AND cached ETags!
  //    - 304 Not Modified -> GitHub confirms unchanged public repo (returns 404 if made private) -> preserve!
  //    - Freshly confirmed by Search API `is:public` in this run -> valid current public visibility!
  const verifiedExternalRepos = new Map<string, GitHubRepo>();
  const validExternalRepoNames: string[] = [];

  for (const fullName of discoveredExternalRepos) {
    const key = fullName.toLowerCase();
    if (ownedRepoMap.has(key)) continue;

    if (truncatedByRateLimit) {
      // Rate-limited: preserve previously verified repo without misclassifying as private,
      // but record lack of fresh visibility evidence unless confirmed by is:public search in this run
      const prev = previousSnapshot?.repositories.find(
        (r) => !r.isOwned && r.fullName.toLowerCase() === key
      );
      if (prev) {
        verifiedExternalRepos.set(key, prev);
        validExternalRepoNames.push(prev.fullName);
        if (!freshlyConfirmedPublicExternalRepos.has(fullName)) {
          unverifiedVisibilityRepos.push(prev.fullName);
        }
      } else if (freshlyConfirmedPublicExternalRepos.has(fullName)) {
        const [owner = '', name = ''] = fullName.split('/');
        const htmlUrl = sanitizeExternalUrl(`https://github.com/${fullName}`);
        if (owner && name && htmlUrl) {
          verifiedExternalRepos.set(key, {
            id:
              Math.abs(
                Array.from(fullName).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 1)
              ) || 1,
            nodeId: `ext:${fullName}`,
            fullName,
            name,
            owner,
            isOwned: false,
            isFork: false,
            description: null,
            htmlUrl,
            homepage: null,
            defaultBranch: 'main',
            primaryLanguage: null,
            languages: {},
            stargazersCount: 0,
            forksCount: 0,
            pushedAt: null,
            updatedAt: null,
            trackedBranches: []
          });
          validExternalRepoNames.push(fullName);
        }
      }
      continue;
    }

    const repoEndpoint = `/repos/${fullName}`;
    const repoRes = await safeRequest<unknown>(repoEndpoint);

    // Confirmed private or deleted -> purge repo, linked records, and cached ETags!
    if (repoRes && !repoRes.rateLimited && (repoRes.status === 404 || repoRes.status === 403)) {
      inaccessibleRepos.push(fullName);
      pruneRepoEtags(etags, fullName);
      continue;
    }

    if (repoRes?.notModified) {
      const prev = previousSnapshot?.repositories.find(
        (r) => !r.isOwned && r.fullName.toLowerCase() === key
      );
      if (prev) {
        verifiedExternalRepos.set(key, prev);
        validExternalRepoNames.push(prev.fullName);
      }
      continue;
    }

    if (!repoRes || repoRes.rateLimited || !repoRes.data) {
      // Transient 5xx or rate-limit: do not misclassify as deleted; preserve previously verified repo
      // and require current public visibility evidence before publishing
      const prev = previousSnapshot?.repositories.find(
        (r) => !r.isOwned && r.fullName.toLowerCase() === key
      );
      if (prev) {
        verifiedExternalRepos.set(key, prev);
        validExternalRepoNames.push(prev.fullName);
        if (!freshlyConfirmedPublicExternalRepos.has(fullName)) {
          unverifiedVisibilityRepos.push(prev.fullName);
        }
      }
      continue;
    }

    const parsedRepo = ApiRepoSchema.safeParse(repoRes.data);
    if (!parsedRepo.success) {
      failedEndpoints.push(`${repoEndpoint} (schema)`);
      const prev = previousSnapshot?.repositories.find(
        (r) => !r.isOwned && r.fullName.toLowerCase() === key
      );
      if (prev) {
        verifiedExternalRepos.set(key, prev);
        validExternalRepoNames.push(prev.fullName);
        if (!freshlyConfirmedPublicExternalRepos.has(fullName)) {
          unverifiedVisibilityRepos.push(prev.fullName);
        }
      }
      continue;
    }

    if (parsedRepo.data.private) {
      inaccessibleRepos.push(fullName);
      pruneRepoEtags(etags, fullName);
      continue;
    }

    const normalized = toGitHubRepo(parsedRepo.data, false, {}, [
      parsedRepo.data.default_branch ?? 'main'
    ]);
    if (normalized) {
      verifiedExternalRepos.set(key, normalized);
      validExternalRepoNames.push(normalized.fullName);
    }
  }

  // Preserve verified external commits incrementally (buildNormalizedSnapshot filters to verifiedExternalRepos!)
  if (hasValidPrevious && previousSnapshot) {
    for (const prevCommit of previousSnapshot.commits) {
      if (prevCommit.isExternalRepo) {
        allCommits.push(prevCommit);
      }
    }
  }

  // 7. Fetch commits associated with verified public PRs (external & owned)
  //    Prioritize brand-new and recently updated PRs first so historical entries
  //    never permanently starve newer contributions under maxPrCommitsToFetch!
  const previousPrByKey = new Map<string, GitHubPullRequest>();
  if (hasValidPrevious && previousSnapshot) {
    for (const prevPr of previousSnapshot.pullRequests) {
      previousPrByKey.set(`${prevPr.repoFullName.toLowerCase()}#${prevPr.number}`, prevPr);
    }
  }

  const mergedPrByKey = new Map<string, GitHubPullRequest>();
  for (const pr of allPrs) {
    const key = `${pr.repoFullName.toLowerCase()}#${pr.number}`;
    const existing = mergedPrByKey.get(key);
    if (!existing || pr.updatedAt >= existing.updatedAt) {
      mergedPrByKey.set(key, {
        ...existing,
        ...pr,
        commitsCount: pr.commitsCount ?? existing?.commitsCount
      });
    }
  }

  const prioritizedPrs = Array.from(mergedPrByKey.values()).sort((a, b) => {
    const keyA = `${a.repoFullName.toLowerCase()}#${a.number}`;
    const keyB = `${b.repoFullName.toLowerCase()}#${b.number}`;
    const prevA = previousPrByKey.get(keyA);
    const prevB = previousPrByKey.get(keyB);
    const isFreshOrUpdatedA =
      !prevA || a.updatedAt > prevA.updatedAt || a.commitsCount === undefined;
    const isFreshOrUpdatedB =
      !prevB || b.updatedAt > prevB.updatedAt || b.commitsCount === undefined;
    if (isFreshOrUpdatedA !== isFreshOrUpdatedB) {
      return isFreshOrUpdatedA ? -1 : 1;
    }
    return b.updatedAt.localeCompare(a.updatedAt) || b.number - a.number;
  });

  let prCommitFetchCount = 0;
  for (const pr of prioritizedPrs) {
    if (truncatedByRateLimit || prCommitFetchCount >= maxPrCommitsToFetch) break;
    const repoKey = pr.repoFullName.toLowerCase();
    if (!ownedRepoMap.has(repoKey) && !verifiedExternalRepos.has(repoKey)) continue;

    prCommitFetchCount += 1;
    const prCommitsEndpoint = `/repos/${pr.repoFullName}/pulls/${pr.number}/commits?per_page=100`;
    const prCommitsResult = await fetchPaginated(
      prCommitsEndpoint,
      z.array(ApiCommitItemSchema),
      1
    );

    if (
      prCommitsResult.status === 'ok' ||
      prCommitsResult.status === 'partial_error' ||
      prCommitsResult.status === 'truncated'
    ) {
      let ownPrCommits = 0;
      for (const c of prCommitsResult.items) {
        const url = sanitizeExternalUrl(c.html_url);
        const authoredAt = c.commit.author?.date ?? c.commit.committer?.date ?? pr.updatedAt;
        if (!url) continue;
        const login = c.author?.login ?? pr.authorLogin;
        const isOwn = login.toLowerCase() === username.toLowerCase();
        if (isOwn) ownPrCommits += 1;

        allCommits.push({
          sha: c.sha,
          shortSha: c.sha.slice(0, 7),
          repoFullName: pr.repoFullName,
          isExternalRepo: pr.isExternalRepo,
          branch: `pr#${pr.number}`,
          messageHeadline: sanitizeHeadline(c.commit.message),
          authoredAt,
          authorLogin: login,
          isOwnContribution: isOwn,
          htmlUrl: url,
          prNumber: pr.number
        });
      }
      if (prCommitsResult.items.length > 0) {
        pr.commitsCount = ownPrCommits > 0 ? ownPrCommits : prCommitsResult.items.length;
      }
    }
  }

  const allRepositories = [
    ...Array.from(ownedRepoMap.values()),
    ...Array.from(verifiedExternalRepos.values())
  ];

  const snapshot = buildNormalizedSnapshot({
    username,
    profile: profileData
      ? {
          login: profileData.login,
          name: profileData.name ?? null,
          html_url: profileData.html_url,
          public_repos: profileData.public_repos,
          followers: profileData.followers,
          created_at: profileData.created_at ?? null
        }
      : null,
    repositories: allRepositories,
    commits: allCommits,
    pullRequests: prioritizedPrs,
    issues: allIssues,
    releases: allReleases,
    branchesScanned,
    truncatedBySearchLimit,
    truncatedByRateLimit,
    failedEndpoints,
    trackingLimits: {
      maxPagesPerEndpoint,
      maxBranchesPerRepo,
      maxPrCommitsToFetch
    },
    privateActivity: previousSnapshot?.privateActivity,
    nowIso
  });

  const nextState = validatePublicSyncState({
    schemaVersion: 1,
    etags,
    multiPageEndpoints: Array.from(nextMultiPage).sort(),
    knownExternalRepos: Array.from(new Set(validExternalRepoNames)).sort(),
    lastHeartbeatAt: nowIso,
    lastPublishedContentHash: previousState.lastPublishedContentHash ?? null,
    lastPublishedAt: previousState.lastPublishedAt ?? null
  });

  return {
    snapshot,
    nextState,
    inaccessibleRepos: Array.from(new Set(inaccessibleRepos)).sort(),
    unverifiedVisibilityRepos: Array.from(new Set(unverifiedVisibilityRepos)).sort()
  };
}
