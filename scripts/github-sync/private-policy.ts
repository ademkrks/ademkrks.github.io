import { createHash } from 'node:crypto';
import type { AuthorizedPrivateProjectSlug } from '../../src/lib/github/schema.ts';

export interface AuthorizedPrivateRepoSpec {
  readonly projectSlug: AuthorizedPrivateProjectSlug;
  readonly owner: 'ademkrks';
  readonly repo: 'FIP' | 'ciphergroup' | 'Milevora';
  readonly fullName: 'ademkrks/FIP' | 'ademkrks/ciphergroup' | 'ademkrks/Milevora';
  readonly displayName: 'Financial Intelligence Platform (FIP)' | 'CipherGroup' | 'Milevora';
}

/**
 * Strict, frozen, fail-closed allowlist of exactly three authorized private repositories.
 * No other private repository may ever be queried, enumerated, or published.
 */
export const AUTHORIZED_PRIVATE_REPOS: readonly AuthorizedPrivateRepoSpec[] = Object.freeze([
  Object.freeze({
    projectSlug: 'fip',
    owner: 'ademkrks',
    repo: 'FIP',
    fullName: 'ademkrks/FIP',
    displayName: 'Financial Intelligence Platform (FIP)'
  }),
  Object.freeze({
    projectSlug: 'ciphergroup',
    owner: 'ademkrks',
    repo: 'ciphergroup',
    fullName: 'ademkrks/ciphergroup',
    displayName: 'CipherGroup'
  }),
  Object.freeze({
    projectSlug: 'milevora',
    owner: 'ademkrks',
    repo: 'Milevora',
    fullName: 'ademkrks/Milevora',
    displayName: 'Milevora'
  })
]);

const ALLOWLIST_BY_FULL_NAME = new Map<string, AuthorizedPrivateRepoSpec>(
  AUTHORIZED_PRIVATE_REPOS.map((spec) => [spec.fullName.toLowerCase(), spec])
);

const ALLOWLIST_BY_SLUG = new Map<AuthorizedPrivateProjectSlug, AuthorizedPrivateRepoSpec>(
  AUTHORIZED_PRIVATE_REPOS.map((spec) => [spec.projectSlug, spec])
);

export const OPAQUE_PRIVATE_COMMIT_ID_REGEX = /^priv_[0-9a-f]{16}$/;

export interface PrivatePublicationPolicy {
  /**
   * Explicit subset of authorized project slugs permitted for publication.
   * Removing a slug purges all associated records from the next published snapshot.
   */
  authorizedProjects: readonly AuthorizedPrivateProjectSlug[];
  /**
   * Field-level switch controlling whether explicitly approved commit headlines may be published.
   * When false, every private commit uses safe metadata-only fallback (headline: null).
   */
  publishApprovedHeadlines: boolean;
  /**
   * Commit-level exclusion list using opaque commit IDs (`priv_<16hex>`).
   * Excluded commits are omitted entirely from the published snapshot.
   */
  excludedCommitRefs: readonly string[];
  /**
   * Explicit manual approval list using ONLY opaque commit IDs (`priv_<16hex>`).
   * 7-character short SHA prefixes are intentionally rejected as approval keys.
   * Original first-line headlines are published ONLY when listed here AND free of
   * hard sensitive-content indicators.
   */
  approvedHeadlineIds: readonly string[];
}

export const DEFAULT_PRIVATE_PUBLICATION_POLICY: PrivatePublicationPolicy =
  Object.freeze<PrivatePublicationPolicy>({
    authorizedProjects: ['fip', 'ciphergroup', 'milevora'],
    publishApprovedHeadlines: true,
    excludedCommitRefs: [],
    approvedHeadlineIds: []
  });

/**
 * Resolves an authorized private repository strictly against the fail-closed allowlist
 * and active policy. Returns null for ANY unauthorized repository.
 */
export function resolveAuthorizedPrivateRepo(
  fullNameOrSlug: string,
  policy: PrivatePublicationPolicy = DEFAULT_PRIVATE_PUBLICATION_POLICY
): AuthorizedPrivateRepoSpec | null {
  const normalized = fullNameOrSlug.trim().toLowerCase();
  const byFull = ALLOWLIST_BY_FULL_NAME.get(normalized);
  const spec = byFull ?? ALLOWLIST_BY_SLUG.get(normalized as AuthorizedPrivateProjectSlug) ?? null;
  if (!spec) return null;
  if (!policy.authorizedProjects.includes(spec.projectSlug)) return null;
  return spec;
}

/**
 * Returns the exact allowlisted repository specs enabled by the current policy.
 */
export function getEnabledPrivateRepos(
  policy: PrivatePublicationPolicy = DEFAULT_PRIVATE_PUBLICATION_POLICY
): AuthorizedPrivateRepoSpec[] {
  const enabled = new Set(policy.authorizedProjects);
  return AUTHORIZED_PRIVATE_REPOS.filter((spec) => enabled.has(spec.projectSlug));
}

/**
 * Generates an opaque, deterministic, non-reversible project-scoped deduplication identifier
 * without exposing the full 40-character private commit SHA.
 */
export function computeOpaquePrivateCommitId(
  projectSlug: AuthorizedPrivateProjectSlug,
  fullSha: string
): string {
  const digest = createHash('sha256')
    .update(`ademkrks:private-commit:v1:${projectSlug}:${fullSha.toLowerCase()}`, 'utf-8')
    .digest('hex')
    .slice(0, 16);
  return `priv_${digest}`;
}

/**
 * Generates a collision-resistant, scope-agnostic opaque commit fingerprint (96-bit SHA-256 prefix)
 * from the full commit SHA for accurate cross-scope combined deduplication without ever publishing
 * full private commit SHAs or collapsing distinct commits that share a 7-char short SHA prefix.
 */
export function computeCommitFingerprint(fullSha: string): string {
  const digest = createHash('sha256')
    .update(`ademkrks:commit-identity:v1:${fullSha.toLowerCase()}`, 'utf-8')
    .digest('hex')
    .slice(0, 24);
  return `fp_${digest}`;
}

/**
 * Generates an opaque, non-reversible branch tracking ID (`br_<16hex>`) for independent
 * per-branch historical backfill tracking without ever publishing private branch names.
 */
export function computeOpaqueBranchId(
  projectSlug: AuthorizedPrivateProjectSlug,
  branchName: string
): string {
  const digest = createHash('sha256')
    .update(`ademkrks:private-branch:v1:${projectSlug}:${branchName}`, 'utf-8')
    .digest('hex')
    .slice(0, 16);
  return `br_${digest}`;
}

export function isCommitExcludedByPolicy(
  opaqueId: string,
  policy: PrivatePublicationPolicy
): boolean {
  if (policy.excludedCommitRefs.length === 0) return false;
  const blocked = new Set(
    policy.excludedCommitRefs
      .map((ref) => ref.trim().toLowerCase())
      .filter((ref) => OPAQUE_PRIVATE_COMMIT_ID_REGEX.test(ref))
  );
  return blocked.has(opaqueId.toLowerCase());
}

/**
 * Hard-blocked sensitive content patterns: NEVER publishable even when explicitly listed
 * in approvedHeadlineIds.
 */
const HARD_SENSITIVE_PATTERNS: readonly RegExp[] = [
  // Emails & credentials
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  /\b(ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|sk-[A-Za-z0-9]|xox[baprs]-|AKIA[0-9A-Z]{16})/i,
  /\b(bearer|password|passwd|secret|api[_-]?key|private[_-]?key|access[_-]?token|credential|auth[_-]?token|\.env)\b/i,
  // URLs, API endpoints, internal hosts, file paths & extensions
  /https?:\/\/|api\.github\.com|github\.com\/|localhost:\d+|\b\d{1,3}(?:\.\d{1,3}){3}\b/i,
  /(?:^|\s)[A-Za-z]:\\|(?:^|\s)\/(?:etc|var|home|Users|repos|api)\b|[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+\.[a-z0-9]{1,8}\b/i,
  /\b[a-zA-Z0-9_-]+\.(py|ts|tsx|js|jsx|svelte|sql|parquet|duckdb|sqlite|db|json|yaml|yml|toml|pem|key|env|csv|xlsx)\b/i,
  // Security vulnerabilities & exploits
  /\b(cve-\d{4}-\d+|sqli|xss|rce|ssrf|csrf|0day|zero-day|exploit|vulnerability|auth\s+bypass|privilege\s+escalation)\b/i,
  // Customer/account identifiers & unpublished financial/research internals
  /\b(acct[-_#]?\d+|cust[-_#]?\d+|client[-_#]?\d+|iban|swift\s+code|routing\s+number)\b/i,
  /\b(confidential|proprietary|internal\s+only|do\s+not\s+share|nda|broker|exchange\s+key|trading\s+signal|alpha\s+factor|sharpe|backtest|pnl|portfolio\s+weight|model\s+weight|hyperparameter|holdout|leakage\s+test|oracle\d*)\b/i,
  // Full 40-char SHA or raw private owner/repo slug
  /\b[0-9a-f]{40}\b/i,
  /\bademkrks\/[A-Za-z0-9_.-]+\b/i
];

export function containsHardSensitiveContent(text: string): boolean {
  return HARD_SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
}

export interface HeadlineEvaluationResult {
  headline: string | null;
  headlineStatus: 'approved' | 'withheld';
  reason: 'approved_explicit' | 'policy_disabled' | 'sensitive' | 'unapproved';
}

/**
 * Strictly fail-closed private commit headline evaluator.
 * - Extracts ONLY the first line (never logs or retains unapproved bodies).
 * - NEVER auto-approves based on Conventional Commit syntax or absence of detected secrets.
 * - Publishes the exact original first line ONLY when:
 *   1. policy.publishApprovedHeadlines is true,
 *   2. the opaque commit identifier (`priv_<16hex>`) is explicitly listed in approvedHeadlineIds
 *      (7-character short SHA prefixes are NOT accepted), AND
 *   3. the headline passes all hard sensitive-content checks.
 * - All other headlines remain withheld (headline: null, headlineStatus: 'withheld').
 */
export function evaluatePrivateCommitHeadline(
  rawMessage: string,
  opaqueId: string,
  policy: PrivatePublicationPolicy = DEFAULT_PRIVATE_PUBLICATION_POLICY
): HeadlineEvaluationResult {
  if (!policy.publishApprovedHeadlines) {
    return { headline: null, headlineStatus: 'withheld', reason: 'policy_disabled' };
  }

  const firstLine = (rawMessage.split(/\r?\n/)[0] ?? '').trim();
  if (!firstLine) {
    return { headline: null, headlineStatus: 'withheld', reason: 'unapproved' };
  }

  // Hard sensitive blocklist always wins — never publishable even if explicitly approved
  if (containsHardSensitiveContent(firstLine)) {
    return { headline: null, headlineStatus: 'withheld', reason: 'sensitive' };
  }

  if (!OPAQUE_PRIVATE_COMMIT_ID_REGEX.test(opaqueId)) {
    return { headline: null, headlineStatus: 'withheld', reason: 'unapproved' };
  }

  const validApprovedOpaqueIds = new Set(
    policy.approvedHeadlineIds
      .map((id) => id.trim().toLowerCase())
      .filter((id) => OPAQUE_PRIVATE_COMMIT_ID_REGEX.test(id))
  );

  if (validApprovedOpaqueIds.has(opaqueId.toLowerCase())) {
    return {
      headline: firstLine.slice(0, 120),
      headlineStatus: 'approved',
      reason: 'approved_explicit'
    };
  }

  return { headline: null, headlineStatus: 'withheld', reason: 'unapproved' };
}

export type PrivateEndpointKind = 'repo' | 'branches' | 'commits';

const ALLOWED_QUERY_KEYS: Record<PrivateEndpointKind, ReadonlySet<string>> = {
  repo: new Set<string>(),
  branches: new Set<string>(['per_page', 'page']),
  commits: new Set<string>(['sha', 'author', 'per_page', 'page', 'since', 'until'])
};

/**
 * Validates EVERY outgoing private API request (including pagination links) strictly against:
 * - expected GitHub API origin (`https://api.github.com`)
 * - exact authorized repository path (`/repos/<owner>/<repo>[/branches|/commits]`)
 * - permitted query parameters and safe values (no path traversal, no unexpected repos, no extra params)
 * Throws on any violation before a network request is issued.
 */
export function validatePrivateApiEndpoint(
  rawEndpointOrUrl: string,
  expectedSpec: AuthorizedPrivateRepoSpec,
  expectedKind: PrivateEndpointKind,
  expectedAuthor?: string
): string {
  const trimmed = rawEndpointOrUrl.trim();
  if (!trimmed || /[\r\n\0]/.test(trimmed)) {
    throw new Error('Rejected malformed private API endpoint.');
  }

  let parsed: URL;
  let rawPathPart: string;
  if (/^https?:\/\//i.test(trimmed)) {
    parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname.toLowerCase() !== 'api.github.com' ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      parsed.port !== ''
    ) {
      throw new Error('Rejected private API request to unauthorized host or protocol.');
    }
    const afterHost = trimmed.replace(/^https:\/\/api\.github\.com/i, '');
    rawPathPart = afterHost.split(/[?#]/, 1)[0] ?? '';
  } else {
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
      throw new Error('Rejected non-relative or protocol-relative private API endpoint.');
    }
    parsed = new URL(trimmed, 'https://api.github.com');
    if (parsed.hostname.toLowerCase() !== 'api.github.com') {
      throw new Error('Rejected private API endpoint resolving outside api.github.com.');
    }
    rawPathPart = trimmed.split(/[?#]/, 1)[0] ?? '';
  }

  // Reject path traversal or percent-encoded slash/dot segments strictly on the URL PATH
  // (never on query parameter values such as sha=feature%2Fexample!)
  if (
    parsed.pathname.includes('..') ||
    rawPathPart.includes('..') ||
    /%2f|%5c|%2e/i.test(rawPathPart) ||
    parsed.hash !== ''
  ) {
    throw new Error('Rejected private API endpoint containing traversal or encoded path segments.');
  }

  const expectedBasePath = `/repos/${expectedSpec.owner}/${expectedSpec.repo}`;
  const expectedPath =
    expectedKind === 'repo' ? expectedBasePath : `${expectedBasePath}/${expectedKind}`;

  if (parsed.pathname !== expectedPath) {
    throw new Error(
      'Rejected private API request targeting unexpected repository or endpoint path.'
    );
  }

  const allowedParams = ALLOWED_QUERY_KEYS[expectedKind];
  for (const [key, value] of parsed.searchParams.entries()) {
    if (!allowedParams.has(key)) {
      throw new Error(`Rejected unauthorized query parameter "${key}" on private API request.`);
    }
    if (key === 'per_page' || key === 'page') {
      if (!/^\d{1,4}$/.test(value) || Number.parseInt(value, 10) <= 0) {
        throw new Error(`Rejected invalid numeric pagination parameter "${key}".`);
      }
    } else if (key === 'author' && expectedAuthor) {
      if (value.toLowerCase() !== expectedAuthor.toLowerCase()) {
        throw new Error('Rejected private commits request with mismatched author filter.');
      }
    } else if (key === 'since' || key === 'until') {
      if (!Number.isFinite(Date.parse(value))) {
        throw new Error(`Rejected invalid ISO timestamp parameter "${key}".`);
      }
    } else if (key === 'sha') {
      // Valid Git branch names (including slash-separated refs like feature/example or release/v1.2)
      if (
        !value ||
        value.length > 200 ||
        value.startsWith('-') ||
        value.startsWith('/') ||
        value.endsWith('/') ||
        value.includes('..') ||
        value.includes('//') ||
        /[\s\\~^:?*[\]\0\r\n]/.test(value)
      ) {
        throw new Error('Rejected invalid branch/sha parameter.');
      }
    }
  }

  return `${parsed.pathname}${parsed.search}`;
}

/**
 * Extracts and strictly validates a `Link: rel="next"` pagination URL for an authorized
 * private repository endpoint. Returns:
 * - `{ status: 'none' }` when no rel="next" link exists
 * - `{ status: 'valid', endpoint }` when strictly validated
 * - `{ status: 'invalid' }` when the link header has a malformed, off-host, or unauthorized target
 */
export function extractAuthorizedPrivateNextPage(
  linkHeader: string | undefined,
  expectedSpec: AuthorizedPrivateRepoSpec,
  expectedKind: Exclude<PrivateEndpointKind, 'repo'>,
  expectedAuthor?: string
): { status: 'none' } | { status: 'valid'; endpoint: string } | { status: 'invalid' } {
  if (!linkHeader) return { status: 'none' };
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match?.[1]) {
      try {
        const candidateUrl = match[1].trim();
        // Pagination links MUST be full https://api.github.com URLs
        if (!/^https:\/\/api\.github\.com\//i.test(candidateUrl)) {
          return { status: 'invalid' };
        }
        const validated = validatePrivateApiEndpoint(
          candidateUrl,
          expectedSpec,
          expectedKind,
          expectedAuthor
        );
        return { status: 'valid', endpoint: validated };
      } catch {
        return { status: 'invalid' };
      }
    }
  }
  return { status: 'none' };
}
