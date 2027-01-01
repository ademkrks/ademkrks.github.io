import { Octokit } from 'octokit';

export interface HttpResult<T> {
  status: number;
  data: T | null;
  etag?: string;
  notModified: boolean;
  rateLimitRemaining?: number;
  rateLimitReset?: number;
  linkHeader?: string;
}

export interface RequestOptions {
  etag?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface GitHubTransport {
  request<T>(endpoint: string, options?: RequestOptions): Promise<HttpResult<T>>;
}

export interface ClientConfig {
  token?: string;
  userAgent?: string;
  defaultTimeoutMs?: number;
  maxRetries?: number;
  forbidRedirects?: boolean;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RETRIES = 3;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseIntHeader(value: string | number | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export class GitHubApiError extends Error {
  readonly status: number;
  readonly isRateLimited: boolean;

  constructor(message: string, status: number, isRateLimited = false) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.isRateLimited = isRateLimited;
  }
}

export class OctokitClient implements GitHubTransport {
  private readonly octokit: Octokit;
  private readonly defaultTimeoutMs: number;
  private readonly maxRetries: number;
  private readonly forbidRedirects: boolean;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(config: ClientConfig = {}) {
    this.octokit = new Octokit({
      auth: config.token || undefined,
      userAgent: config.userAgent ?? 'ademkrks-dev-public-sync/1.0'
    });
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.forbidRedirects = Boolean(config.forbidRedirects);
    this.sleep = config.sleep ?? defaultSleep;
  }

  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<HttpResult<T>> {
    const maxRetries = options.maxRetries ?? this.maxRetries;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (options.etag) {
      headers['If-None-Match'] = options.etag;
    }

    let attempt = 0;
    while (true) {
      attempt += 1;
      try {
        const response = await this.octokit.request(`GET ${endpoint}`, {
          headers,
          request: {
            signal: AbortSignal.timeout(timeoutMs),
            ...(this.forbidRedirects ? { redirect: 'manual' } : {})
          }
        });

        if (
          this.forbidRedirects &&
          response.status >= 300 &&
          response.status < 400 &&
          response.status !== 304
        ) {
          throw new GitHubApiError(
            `Rejected unexpected redirect (${response.status}) for protected endpoint`,
            response.status
          );
        }

        const resHeaders = response.headers as Record<string, string | number | undefined>;
        return {
          status: response.status,
          data: response.data as T,
          etag: typeof resHeaders.etag === 'string' ? resHeaders.etag : undefined,
          notModified: false,
          rateLimitRemaining: parseIntHeader(resHeaders['x-ratelimit-remaining']),
          rateLimitReset: parseIntHeader(resHeaders['x-ratelimit-reset']),
          linkHeader: typeof resHeaders.link === 'string' ? resHeaders.link : undefined
        };
      } catch (err: unknown) {
        const errorObj = err as {
          status?: number;
          message?: string;
          name?: string;
          response?: { headers?: Record<string, string | number | undefined> };
        };
        const status = errorObj.status ?? 0;

        if (status === 304) {
          if (this.forbidRedirects && status >= 300 && status < 400) {
            throw new GitHubApiError(
              `Rejected unexpected redirect (${status}) for protected endpoint`,
              status
            );
          }

          const resHeaders = errorObj.response?.headers ?? {};
          return {
            status: 304,
            data: null,
            etag: typeof resHeaders.etag === 'string' ? resHeaders.etag : options.etag,
            notModified: true,
            rateLimitRemaining: parseIntHeader(resHeaders['x-ratelimit-remaining']),
            rateLimitReset: parseIntHeader(resHeaders['x-ratelimit-reset'])
          };
        }

        if (this.forbidRedirects && status >= 300 && status < 400) {
          throw new GitHubApiError(
            `Rejected unexpected redirect (${status}) for protected endpoint`,
            status
          );
        }

        const resHeaders = errorObj.response?.headers ?? {};
        const remaining = parseIntHeader(resHeaders['x-ratelimit-remaining']);
        const retryAfter = parseIntHeader(resHeaders['retry-after']);
        const isRateLimited = status === 429 || (status === 403 && remaining === 0);
        const isTransient =
          status === 0 || status >= 500 || status === 429 || errorObj.name === 'TimeoutError';

        if (attempt <= maxRetries && isTransient && !isRateLimited) {
          const backoffMs = retryAfter
            ? Math.min(retryAfter * 1000, 10_000)
            : Math.min(500 * 2 ** (attempt - 1), 8_000);
          await this.sleep(backoffMs);
          continue;
        }

        throw new GitHubApiError(
          `GitHub API request failed (${status || 'network'}) for ${endpoint}`,
          status,
          isRateLimited
        );
      }
    }
  }
}

export function extractNextPageEndpoint(linkHeader: string | undefined): string | null {
  if (!linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match?.[1]) {
      try {
        const parsed = new URL(match[1]);
        if (
          parsed.protocol !== 'https:' ||
          parsed.hostname.toLowerCase() !== 'api.github.com' ||
          parsed.username !== '' ||
          parsed.password !== '' ||
          parsed.port !== ''
        ) {
          return null;
        }
        return `${parsed.pathname}${parsed.search}`;
      } catch {
        return null;
      }
    }
  }
  return null;
}
