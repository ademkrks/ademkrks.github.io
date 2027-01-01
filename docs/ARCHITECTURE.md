# Architecture Overview — ademkrks.dev

## 1. Architectural Principles

- **Static-First, Zero Backend:** Built as a single non-monorepo SvelteKit 3 application using `@sveltejs/adapter-static` with `trailingSlash = 'always'`. Every route prerenders to standalone HTML (`<route>/index.html`) so direct navigation and hard refreshes work reliably on GitHub Pages.
- **No Unnecessary Abstractions:** Native CSS Custom Properties, Svelte 5 runes, standard Web APIs (Canvas, `localStorage`, History/URL), and strict TypeScript (`6.0.3`).
- **Dual Interaction Parity:** Terminal commands and mouse/touch UI controls manipulate the same reactive state and SvelteKit routes.
- **Security by Construction:** No `eval`, no `new Function`, no raw unsanitized HTML injection, no runtime external API keys, and strict Zod schema validation at all trust boundaries.

## 2. Verified Technology Stack

- **Framework & Build:** SvelteKit `3.7.0`, Svelte `5.63.0`, Vite `8.4.6`, `@sveltejs/adapter-static` `4.0.2`, `@sveltejs/vite-plugin-svelte` `7.4.0`.
  - SvelteKit 3 configures `sveltekit(...)` directly inside `vite.config.ts` and resolves internal modules via Node subpath imports (`#lib/*`).
- **Language & Validation:** TypeScript `6.0.3` (strict mode; pinned to `6.0.x` to maintain clean peer compatibility across SvelteKit 3, `svelte-check`, and `typescript-eslint@8.79.0`), Zod `4.6.7`.
- **Typography & Styling:** Self-hosted `@fontsource/jetbrains-mono` `6.0.1` + native CSS Custom Properties (`src/lib/styles/tokens.css`). No runtime CDN font requests.
- **Sanitization Strategy (Build-Time Markdown):** Markdown content (`src/lib/content/`) is rendered and sanitized strictly at build/prerender time in Node.js (`src/lib/content/markdown.server.ts`) using `marked@18.4.5` + `dompurify@3.5.2` paired with a `jsdom@31.3.0` window instance, enforcing an explicit HTML tag/attribute allowlist and safe URL protocol validation (`https:`, `http:`, `mailto:`). None of `marked`, `dompurify`, or `jsdom` are shipped to the client bundle. Security checks are never bypassed to resolve build errors.
- **Node.js Engine Alignment:** Declared `engines.node` is `^22.22.2 || ^24.15.0 || >=26.0.0`, matching the strictest locked dependency requirements (`jsdom`, `w3c-xmlserializer`, `undici`, `@sveltejs/kit`, `vite`, `vitest`, `eslint`).
- **Testing & Quality:** Vitest `5.1.2` (`jsdom` `31.3.0`), Playwright `1.66.1`, `@axe-core/playwright` `4.14.1`, ESLint `10.17.0`, `eslint-plugin-svelte` `3.24.1`, `typescript-eslint` `8.79.0`, Prettier `3.10.3`.

## 3. Application Structure

```text
src/
├── app.html                  # Root HTML shell with CSP-hashed no-FOUC boot script
├── app.css                   # Base reset, focus rules, and global layout primitives
├── lib/
│   ├── components/           # TUI shell (TopBar, Sidebar, RightPanel, TerminalPane, StatusBar, BinaryRain, MobileNav)
│   ├── content/              # Zod-validated profile & portfolio data modules
│   ├── diagrams/             # Accessible SVG architecture components (Phase 2)
│   ├── filesystem/           # Isolated read-only Virtual Filesystem (Phase 2)
│   ├── github/               # Snapshot types, staleness helpers, UI formatters (Phase 3)
│   ├── i18n/                 # EN/TR dictionaries and localized route helpers
│   ├── stores/               # Svelte 5 rune state (preferences, layout, terminal)
│   ├── styles/               # Five-theme design token definitions
│   ├── terminal/             # Command registry, parser, autocomplete, history (Phase 2)
│   └── validation/           # Shared Zod schemas and safe input/URL helpers
└── routes/
    ├── +layout.ts            # prerender = true, trailingSlash = 'always'
    ├── +layout.svelte        # Shared TUI shell + Binary Rain canvas
    ├── +page.svelte          # Default Profile screen (EN)
    └── tr/                   # Localized Turkish route mirror sharing view components
```

## 4. Theme, FOUC Prevention, and CSP Architecture

- **Theme Tokens:** Five themes (`sage`, `amber`, `slate`, `graphite`, `ivory`) are selected via `[data-theme="..."]` on `<html>`. All surfaces, borders, text tiers, accents, highlights, and Binary Rain glyph colors derive from CSS custom properties.
- **FOUC Prevention:** A minimal inline boot script in `src/app.html` reads `localStorage` (`ademkrks.preferences.v1`) and `matchMedia('(prefers-reduced-motion: reduce)')` synchronously before first paint to set `data-theme`, `data-lang`, and `data-motion`.
- **Content Security Policy on GitHub Pages:**
  - GitHub Pages does not allow custom HTTP response headers.
  - SvelteKit `csp: { mode: 'hash' }` generates `<meta http-equiv="content-security-policy">` in every prerendered HTML document, including the exact SHA-256 hash of the inline FOUC boot script.
  - Directives unenforceable via `<meta>` (`frame-ancestors`, `report-uri`, and HTTP-only headers such as `X-Frame-Options` or `Permissions-Policy`) are explicitly documented as GitHub Pages platform limitations rather than claimed as active protections.

## 5. Binary Rain Canvas Engine

- Implemented as a dedicated controller (`src/lib/components/binary-rain-engine.ts`) wrapped by `BinaryRain.svelte`:
  - Renders sparse `0`/`1` glyphs on a fixed viewport `<canvas aria-hidden="true">` positioned behind the opaque/semi-opaque TUI frame so text contrast inside panels is unaffected.
  - Uses `deltaTime` clamped to `<= 100ms` so drift speed is identical across 60Hz, 120Hz, and 144Hz displays.
  - Caches the active theme's `--rain-color` CSS variable only on theme change (never calling `getComputedStyle` per frame).
  - Enforces viewport-based particle count caps and supports configurable `speed` and `density` presets.
  - Stops `requestAnimationFrame` immediately when disabled, when `prefers-reduced-motion: reduce` is active (unless explicitly overridden by user toggle), or when `document.hidden === true`.
  - Removes all listeners and cancels pending RAF frames on unmount.

## 6. GitHub Sync & Snapshot Architecture (Phase 3 Design)

### 6.1 Public Visibility Assumption

Because `ademkrks/ademkrks.github.io` is a **public** repository, **every branch** — including `data/github-snapshot` and any sync state files — is publicly readable. Therefore:

- Raw API responses, access tokens, secrets, personal commit email addresses, and private repository metadata are **never written to any branch, file, or workflow log**.
- Only allowlisted, Zod-validated public fields are persisted.

### 6.2 Multi-Source Public Data Coverage & Deduplication

1. **Owned Public Repositories:** Paginated `GET /users/ademkrks/repos?type=owner&per_page=100` (`private === false`), languages, releases, and commits across known relevant public branches.
2. **External Public Repository Contributions:** Paginated Search API (`author:ademkrks is:public type:pr` and `type:issue`) plus PR commit listings and repository discovery via public activity streams (used strictly as a discovery signal, never as a historical source of truth).
3. **Cross-Repo / Cross-Branch Deduplication:** Commits deduplicated by canonical `(repoFullName, sha)`; PRs/Issues by stable `node_id`; releases by `id`. Own contributions are separated from third-party contributors.
4. **Honest Scope & Activity Calendar:** Because API pagination, search caps (1,000 items/query), branch lifecycles, and private activity boundaries limit visibility, the UI explicitly discloses coverage bounds and never claims a complete lifetime history. The activity calendar is computed transparently from verified public records (or explicitly labeled if GitHub's public-only GraphQL data is verified separately) and never conflated with GitHub's anonymized private contribution counts.

### 6.3 Visibility Reconciliation, Snapshot Branch Persistence & Timestamp Semantics

- **Visibility Reconciliation:** Both owned public repositories AND previously tracked external repositories require current public visibility evidence (`200` with `private: false`, `304 Not Modified`, or fresh `is:public` search evidence) before records are published. Transient API failures, rate limits, or partial pagination errors preserve the last-known-good snapshot without deleting history and without publishing unverified records. Confirmed private, deleted, or inaccessible repositories (`404`, non-rate-limit `403`, `private: true`, or absent from a complete owned-repo list) are immediately purged along with all linked records and cached ETag entries.
- **Archive Retention vs. UI Display Limits:** Normalized snapshots retain the full verified archive collected across incremental syncs without destructive array slicing; UI views and terminal commands apply their own presentation limits. Explicit per-sync pagination and branch/PR scan limits are disclosed in `coverage.limitations`.
- **Isolated Worktree Snapshot Persistence:** `scripts/github-sync/snapshot-branch.ts` manages `data/github-snapshot` using explicit fetch refspecs (`+refs/heads/data/github-snapshot:refs/remotes/origin/data/github-snapshot`, safe under single-branch shallow checkouts) and isolated temporary `git worktree` directories (preventing conflicts with modified tracked `src/lib/github/snapshot.json`). Restore failures are never suppressed with `|| true`, and both `public-snapshot.json` and `sync-state.json` are independently validated for schema and privacy before read or write.
- **Timestamp Separation & Post-Deploy Confirmation:**
  - `lastSuccessfulSyncAt`: Timestamp of the most recent successful sync verification check.
  - `lastContentChangeAt`: Timestamp when the normalized public data (`contentHash`) last meaningfully changed.
  - `lastPublishedAt` and `lastPublishedContentHash`: Recorded strictly in a post-deploy `record_published` job **only after** `actions/deploy-pages` succeeds. If a deployment fails, `lastPublishedContentHash` remains stale relative to `contentHash` so the next scheduled sync retries deployment even when fetched GitHub data is unchanged.
- **Bounded Static Heartbeat Policy:** Unchanged successful syncs within 24 hours of `lastPublishedAt` skip commits and deployments completely. Once 24 hours elapse (strictly below the 36-hour UI stale threshold), a single bounded daily heartbeat build refreshes the static site's `lastSuccessfulSyncAt` so healthy unchanged sites never appear permanently stale while avoiding redundant 15-minute builds and preventing GitHub's 60-day schedule auto-pause. Schedule triggers remain best-effort (~15 minutes, not guaranteed).
- **Workflow Safety Gate:** `build_and_deploy` requires `needs.sync.outputs.sync_ok == 'true'` even on `main`-branch pushes so failed synchronization, incomplete visibility verification, or privacy validation failures can never be bypassed.

### 6.4 Selective Private Repository Integration (Phase 3.1 / 3.2 Hardened)

- **Fail-Closed 3-Repository Allowlist & Request Validation:** `scripts/github-sync/private-policy.ts` authorizes only `ademkrks/FIP` (_Financial Intelligence Platform (FIP)_), `ademkrks/ciphergroup` (_CipherGroup_), and `ademkrks/Milevora` (_Milevora_). Private repository enumeration (`/user/repos`) is never called. Every outgoing private request and `Link: rel="next"` pagination URL is strictly validated against `https://api.github.com`, the exact authorized repository endpoint path, and permitted query parameters before execution, with HTTP redirects rejected fail-closed.
- **Credential Isolation:** Public synchronization uses exclusively `GITHUB_TOKEN`; private synchronization uses exclusively a dedicated read-only fine-grained PAT (`PRIVATE_REPO_READ_TOKEN`). Missing or expired private credentials degrade honestly without disrupting public synchronization. See [docs/PRIVATE_SYNC_SETUP.md](PRIVATE_SYNC_SETUP.md).
- **Fail-Closed Headline Publication & Revocation:** Conventional Commit formatting is never treated as proof of safety. Original first-line headlines are published **only** when explicitly approved by opaque commit ID (`priv_<16hex>`, never 7-char SHA prefixes) and free of hard sensitive-content indicators; all other headlines remain withheld. Every retained commit is re-evaluated against the current policy on every run (including when credentials are unavailable or sync fails), and newly withheld states override previously approved copies.
- **Resumable Bounded Backfill:** Incomplete branch listings or capped commit pagination (`maxPagesPerBranch`) explicitly report `partial` coverage (`backfillComplete: false`) and continue bounded backward backfill via `until` timestamps on subsequent runs rather than prematurely advancing to incremental-only `since` mode.
- **Collision-Safe Combined Deduplication:** Public and private project histories remain strictly independent; cross-scope deduplication occurs only inside combined projections (`src/lib/github/combined.ts`) using collision-resistant opaque `commitFingerprint` identifiers (`fp_<24hex>`) derived from full SHAs without ever publishing full private SHAs or collapsing distinct commits that share a 7-char short SHA prefix.
