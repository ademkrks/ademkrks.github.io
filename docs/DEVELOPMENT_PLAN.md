# Development Plan — ademkrks.dev

This plan governs all five phases of implementation. Local development proceeds phase-by-phase; public repository creation, commits, pushes, DNS updates, and production deployment require explicit user approval.

## Phase 1 — Foundation & UI _(Completed & Reviewed)_

**Objectives:**

- Initialize permanent project workspace at `C:\dev\ademkrks.dev`.
- Configure SvelteKit 3, Svelte 5, Vite 8, TypeScript `6.0.3` (strict), `@sveltejs/adapter-static`, ESLint, Prettier, Vitest, and Playwright with exact pinned versions and verified lockfile.
- Implement CSS design tokens for all five themes (`Sage`, `Amber`, `Slate`, `Graphite`, `Ivory`), `localStorage` persistence, and CSP-hashed FOUC prevention.
- Build the shared TUI shell (TopBar, Left Sidebar + clickable `projects/` tree, Center Panel, Collapsible Right Panel, Bottom Terminal pane, Footer Shortcut Bar) and mobile responsive layout (`>= 360px`).
- Build the `deltaTime` Canvas Binary Rain background with density/speed controls, `prefers-reduced-motion`, tab visibility pause, and hard RAF shutdown.
- Implement the default `Profile` screen (EN/TR) with honest empty states for unverified data.
- Set up unit and E2E test suites verifying themes, persistence, responsive layout, CSP cleanliness, and animation start/stop behavior.
- Produce updated `README.md` and `docs/{REQUIREMENTS,ARCHITECTURE,DEVELOPMENT_PLAN}.md`.

## Phase 2 — Portfolio & Terminal _(Completed & Reviewed)_

**Objectives:**

- Implement all portfolio routes (EN + TR with `trailingSlash: 'always'`): `/projects/`, `/projects/[slug]/`, `/github/`, `/experience/`, `/skills/`, `/notes/`, `/certifications/`, `/resume/`, `/contact/`.
- Implement the centralized `CommandRegistry`, argument validation, Tab autocomplete, Up/Down history, `Ctrl+L` clear, and `Ctrl+K` global command palette.
- Implement the isolated Virtual Filesystem (`ls`, `cd`, `pwd`, `tree`, `cat`) supporting safe relative `cd ..` while strictly blocking virtual-root escape and real OS access.
- Implement build-time Node-compatible Markdown sanitization (`marked` + `DOMPurify` with `jsdom` or equivalent strict sanitizer) with URL protocol validation.
- Build accessible, keyboard-navigable SVG architecture diagrams for FIP and featured projects with clear implemented vs. planned status badges.

## Phase 3 — GitHub Integration & Phase 3.1/3.2 Selective Private Hardening _(Completed & Reviewed)_

**Objectives:**

- Build `scripts/github-sync/` using Octokit + Zod for multi-source public data collection:
  - Owned public repos, languages, releases, and known public branches.
  - External public repository contributions (PRs, issues, PR commits) and public activity-based repo discovery.
  - Pagination, search-scope handling, ETag conditional requests, rate-limit backoff, and cross-branch/repo deduplication.
  - Public visibility reconciliation for both owned and external repositories.
  - Strict PII/secret/raw-payload exclusion across all public branches (`data/github-snapshot`).
  - Separated timestamps (`lastSuccessfulSyncAt`, `lastContentChangeAt`, `lastPublishedAt`) with bounded heartbeat and zero unnecessary deploys.
- Wire `/github/`, the collapsible Right Panel, the verified public activity calendar, and `git *` terminal commands to normalized snapshot data.
- Add mock-based integration tests for rate limits, API timeouts, malformed responses, duplicates, external/private repo visibility changes, and failed-sync preservation.
- Author SHA-pinned `.github/workflows/ci.yml` and `.github/workflows/sync-and-deploy.yml`.

## Phase 4 — Quality & Verification _(Completed Locally — Pending Review)_

**Objectives:**

- Complete carry-forward private synchronization hardening: strict URL-path vs. query-parameter validation supporting slash-separated branch names (`feature/example`) and independent opaque per-branch backfill tracking (`br_<16hex>`).
- Complete EN/TR localization across all UI chrome, terminal outputs, error messages, and user-verified content without fabricating missing personal details.
- Complete separate EN/TR CV PDF preview & download infrastructure, accessible Contact form (Formspree + honeypot + privacy notice + no simulated delivery), Markdown engineering notes pipeline (build-time syntax highlighting, interactive SVG diagrams, tags, references, `/notes/[slug]/` & `/tr/notes/[slug]/`), certifications, and enhanced project detail sections.
- Implement full SEO/GEO/AEO: prerendered `sitemap.xml`, `robots.txt`, `canonical`, EN/TR `hreflang`, unique per-route titles/descriptions, Open Graph + custom `1200×630` terminal `og-image.png`, and verified JSON-LD (`Person`, `WebSite`, `SoftwareSourceCode`/`CreativeWork`, `TechArticle`).
- Run comprehensive Vitest, Playwright, `@axe-core/playwright` (WCAG 2.2 AA), `npm audit`, bundle privacy verification, and reproducible Lighthouse production audits (target 95+ across Performance, Accessibility, Best Practices, and SEO).
- Complete `docs/SECURITY.md` and `docs/DEPLOYMENT.md`.

## Phase 5 — Release _(Requires Explicit User Approval)_

**Objectives:**

- Create public repository `ademkrks/ademkrks.github.io` and push verified codebase.
- Configure GitHub account-level TXT domain verification for `ademkrks.dev`.
- Configure repository GitHub Pages source (GitHub Actions) and custom domain (`ademkrks.dev`).
- Verify DNS configuration (A/AAAA/CNAME records; strictly no wildcard DNS records).
- Enable Enforce HTTPS and verify TLS certificate provisioning.
- Verify direct URL loads, hard refreshes across EN/TR routes, automated GitHub sync execution, live Lighthouse metrics, and zero console/broken-link errors.
