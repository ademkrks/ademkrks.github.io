# ademkrks.dev

Interactive, static-generated Terminal User Interface (TUI) engineering portfolio for **Ali Adem Karakaş** (Final-year Computer Engineering student, Harran University).

Built with SvelteKit 3, Svelte 5, Vite 8, TypeScript (strict mode), native CSS design tokens, HTML Canvas API, and Zod. Hosted statically on GitHub Pages with automated public GitHub activity synchronization.

## Prerequisites

- **Node.js** `^22.22.2 || ^24.15.0 || >=26.0.0` (aligned with locked dependencies including `jsdom` and SvelteKit 3)
- **npm** `>= 10`

## Installation

```bash
npm ci
```

If running Playwright E2E tests for the first time on a machine:

```bash
npx playwright install chromium
```

## Development Commands

| Command             | Description                                                |
| :------------------ | :--------------------------------------------------------- |
| `npm run dev`       | Start local Vite development server                        |
| `npm run build`     | Build static production bundle (`build/`)                  |
| `npm run preview`   | Preview the static production build locally                |
| `npm run check`     | Run `svelte-kit sync` and `svelte-check`                   |
| `npm run typecheck` | Run TypeScript compiler (`tsc --noEmit`)                   |
| `npm run lint`      | Run ESLint and Prettier format check                       |
| `npm run format`    | Format codebase with Prettier                              |
| `npm run test:unit` | Execute Vitest unit and integration tests                  |
| `npm run test:e2e`  | Execute Playwright E2E and accessibility tests             |
| `npm run verify`    | Run `check`, `typecheck`, `lint`, `test:unit`, and `build` |

## Documentation

- [Requirements](docs/REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Development Plan](docs/DEVELOPMENT_PLAN.md)
- [Security Architecture](docs/SECURITY.md)
- [Deployment & Release Guide](docs/DEPLOYMENT.md)
- [Private Repository Sync Setup Guide](docs/PRIVATE_SYNC_SETUP.md)

## Project Status

- **Phase 1 — Foundation & UI:** Completed and reviewed.
- **Phase 2 — Portfolio & Terminal:** Completed and reviewed.
- **Phase 3 / 3.1 / 3.2 — GitHub Integration & Selective Private Hardening:** Completed and reviewed (carry-forward branch-encoding & per-branch opaque backfill fixes applied in Phase 4).
- **Phase 4 — Content Completion, Quality & Production Readiness:** Completed locally (separate EN/TR CV infrastructure, syntax-highlighted Markdown notes & detail routes, verified SEO/GEO/AEO with `sitemap.xml`, `robots.txt`, `og-image.png`, JSON-LD, `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, regression tests, and reproducible Lighthouse audits).
- **Phase 5 — Release:** Pending explicit owner approval per [Deployment Guide](docs/DEPLOYMENT.md).
