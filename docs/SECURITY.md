# Security Architecture & Threat Posture — `ademkrks.dev`

This document describes the active security controls, privacy boundaries, static-hosting platform limitations, and operational safeguards implemented for `ademkrks.dev`.

## 1. Threat Model & Security Boundaries

`ademkrks.dev` is a static-generated SvelteKit application deployed to GitHub Pages (`ademkrks/ademkrks.github.io`, public repository) with automated GitHub Actions synchronization. Because both the deployed site and every Git branch (including `data/github-snapshot`) are publicly readable, security relies on strict build-time validation, credential isolation, and fail-closed allowlisting rather than obscurity.

## 2. Content Security Policy (CSP) & GitHub Pages Limitations

### Active `<meta>` CSP Controls

SvelteKit (`csp: { mode: 'hash' }` in `vite.config.ts`) injects a `<meta http-equiv="content-security-policy">` directive into every prerendered HTML document with the exact SHA-256 hash of the inline no-FOUC boot script:

- `default-src 'self'`
- `script-src 'self' 'sha256-<fouc-boot-hash>'` (no `'unsafe-inline'`, no `'unsafe-eval'`)
- `style-src 'self' 'unsafe-inline'`
- `font-src 'self'` (`build.assetsInlineLimit: 0` ensures `@fontsource/jetbrains-mono` woff2 files load strictly from `'self'` without `data:` font URIs)
- `img-src 'self' data:`
- `connect-src 'self' https://formspree.io`
- `frame-src 'self'` (same-origin CV PDF preview only)
- `base-uri 'self'`
- `form-action 'self' https://formspree.io`
- `object-src 'none'`

### Explicit GitHub Pages Platform Limitations

GitHub Pages does **not** permit custom HTTP response headers. Accordingly, the following HTTP-only protections are **not** enforceable by this static site and are not claimed as active:

- `frame-ancestors` (ignored in `<meta>` CSP)
- `X-Frame-Options`
- `Strict-Transport-Security` (managed at GitHub Pages TLS layer only when Enforce HTTPS is enabled; custom HSTS preload headers cannot be configured per file)
- `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `X-Content-Type-Options`, `Referrer-Policy` HTTP headers

## 3. XSS, Markdown Sanitization & Safe URL Validation

- **No Unsafe Execution:** `eval`, `new Function`, OS shell execution, and raw unsanitized `innerHTML` are forbidden across the codebase.
- **Build-Time Markdown Sanitization (`src/lib/content/markdown.server.ts`):** All Markdown (projects and engineering notes) is rendered and sanitized strictly in Node.js at build/prerender time using `marked` + `DOMPurify` + `jsdom` with an explicit tag allowlist, attribute allowlist (`href`, `title`, `target`, `rel`, `class`), and strict `class` token allowlist (`tok-kw|tok-str|tok-num|com|type`, `language-*`, `code-block`). `marked`, `dompurify`, and `jsdom` are never bundled into client assets.
- **URL Protocol Allowlist (`src/lib/validation/url.ts`):** External links permit strictly `https:`, `http:`, and `mailto:` (plus safe relative paths where applicable). `javascript:`, `data:`, `vbscript:`, and malformed URLs are stripped or rejected by Zod schemas.
- **External Links:** All external links enforce `target="_blank" rel="noopener noreferrer"`.
- **JSON-LD Escaping (`src/lib/seo/metadata.ts`):** Structured data escapes `<` as `\u003c` before injection into `<script type="application/ld+json">`.

## 4. Terminal Engine & Virtual Filesystem Isolation

- **Read-Only Portfolio Engine:** The terminal (`src/lib/terminal/registry.ts`) executes only allowlisted portfolio commands stored in prototype-safe `Map` registries (`GIT_SUBCOMMANDS`) and validated arrays. Inherited prototype keys (`constructor`, `__proto__`, `toString`) are safely rejected without uncaught exceptions.
- **Isolated Virtual Filesystem (`src/lib/filesystem/vfs.ts`):** Built purely in memory from verified static portfolio data using `Map` children. Relative navigation (`cd ..`) clamps at `/`; OS paths (`C:\`, `\\`, `/etc`, `/proc`, `~user`, null bytes) are rejected with `EACCES`. No real OS files, environment variables, secrets, or private source files are accessible.

## 5. Contact Form & Third-Party Privacy

- **Validation & Spam Protection (`src/lib/components/views/ContactView.svelte`, `src/lib/validation/url.ts`):** Validates required fields with `ContactFormSchema` (Zod), enforces a hidden honeypot field (`_gotcha`), and displays explicit privacy notice explaining that submitted fields are processed by Formspree (third-party form processor) once configured.
- **No Simulated Delivery:** Submissions remain disabled unless a verified `https://formspree.io/...` endpoint is explicitly configured.

## 6. GitHub Synchronization & Private Metadata Controls

- **Public vs. Private Credential Isolation:**
  - Public synchronization (`scripts/github-sync/fetchers.ts`) uses **only** `GITHUB_TOKEN` (default public scope) and never calls private repo enumeration.
  - Selective private synchronization (`scripts/github-sync/private-fetchers.ts`) uses **only** the dedicated fine-grained PAT `PRIVATE_REPO_READ_TOKEN` (restricted to `Contents: Read-only` + `Metadata: Read-only` on the 3 allowlisted repos) with HTTP redirects rejected fail-closed (`forbidRedirects: true`).
  - Neither token, nor `octokit`, nor `scripts/github-sync/privacy-guard.ts` is ever imported in `src/` or shipped in frontend bundles.
- **Strict 3-Repository Allowlist & Request Validation (`scripts/github-sync/private-policy.ts`):**
  - Exclusive allowlist: `ademkrks/FIP`, `ademkrks/ciphergroup`, `ademkrks/Milevora`.
  - Every outgoing private request and `Link: rel="next"` URL is validated against `https://api.github.com`, exact authorized repository path (rejecting traversal/encoded slashes in path segments while allowing properly encoded slash-separated Git branch names in query parameters), and permitted query keys before execution.
- **Fail-Closed Headline Policy & Revocation:**
  - Conventional Commit syntax is **never** auto-approved.
  - Original first-line private commit headlines are published **only** when explicitly listed by opaque commit ID (`priv_<16hex>`, never 7-char short SHAs) in `approvedHeadlineIds` **and** passing hard sensitive-content checks.
  - Every retained private commit is re-evaluated against the active policy on every sync (including when private credentials are absent or failing), with newly `withheld` status always overriding previously `approved` records.
  - Independent opaque per-branch coverage (`br_<16hex>`) tracks backfill completeness in `snapshot.json`, while internal resumable branch-discovery cursors (`privateDiscovery`: `nextBranchListPage`, `branchListBoundaryPageHash` `bpg_<16hex>`, `branchListBoundaryTailId`, `sweepObservedBranchIds`, `cycleScannedBranchIds`, `lastCompletedBranchSetHash` `bset_<16hex>`) and per-branch commit recovery checkpoints (`privateCheckpoints`: `recoveryLowerBoundAt`, `recoveryUpperBoundAt`, `recoveryNextPage`, `reconciledHeadCommitId`, `recoveryAnchorTipId`, `recoveryBoundaryPageHash`, `recoveryBoundaryTailId`, `lastObservedTipId`, `needsHeadVerification`) are stored exclusively inside `sync-state.json` on `data/github-snapshot` and are never copied into public frontend build artifacts (`build/`). Repositories with more than 8 branches or multi-page `/branches` responses make starvation-free bounded forward progress across runs, detect branch-list or commit-list pagination drift via witness-overlap hashes, reconcile branch deletions/renames only after a complete drift-free sweep without discarding verified commit history, and detect force-push rewrites via opaque tip comparison. Neither file contains branch names, private URLs, full 40-char private SHAs, source files, diffs, or raw API responses.
- **Snapshot Validation & Workflow Gate:**
  - `scripts/github-sync/privacy-guard.ts` validates both `GitHubSnapshot` and public `sync-state.json` (including `privateCheckpoints` and `privateDiscovery`: zero personal emails, tokens, unauthorized repos, raw private branch names, full 40-char private SHAs, private URLs, or private ETag keys).
  - `.github/workflows/sync-and-deploy.yml` pins all actions by verified full commit SHA, enforces workflow `concurrency`, restricts permissions per job, persists `data/github-snapshot` via isolated temporary `git worktree` as `github-actions[bot]`, and requires `needs.sync.outputs.sync_ok == 'true'` before `build_and_deploy` can run (even on `main` pushes).
- **History Permanence Caveat:** Metadata previously published to public Git history (`main` or `data/github-snapshot`), CDN caches, or external archives cannot be guaranteed to disappear retroactively after revocation or allowlist removal.

## 7. Dependency & Secret Verification

- Dependencies are exact-pinned in `package.json` with a committed `package-lock.json`.
- `npm audit --audit-level=moderate` runs in CI (`.github/workflows/ci.yml`) and pre-release verification (`0` vulnerabilities verified in Phase 4).
- Automated bundle privacy checks verify zero `octokit`, zero token prefixes, zero internal secret variable names, and zero raw private repo references in `build/`.
