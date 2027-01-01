# Deployment & Release Guide — `ademkrks.dev`

This document defines the exact Phase 5 production release procedure, custom domain verification, GitHub Pages configuration, optional private sync activation, and rollback steps for `ademkrks.dev`.

> **Important:** Execute Phase 5 release steps **only** after explicit owner approval. Never push unverified snapshots, never configure wildcard DNS records, and never store tokens in repository files.

## 1. Pre-Release Checklist (Phase 5 Gate)

Before initializing the remote repository or deploying:

- [ ] `npm ci` installs cleanly from locked `package-lock.json` on Node `^22.22.2 || ^24.15.0 || >=26.0.0`.
- [ ] `npm run verify` passes (`svelte-check`, `tsc --noEmit`, `eslint`, `prettier --check`, Vitest unit & integration suites, production static build).
- [ ] `npm run test:e2e` passes all Playwright & axe-core WCAG 2.2 AA tests.
- [ ] `npm audit --audit-level=moderate` reports `0` vulnerabilities.
- [ ] Production bundle audit confirms zero `octokit`, zero token patterns, zero `PRIVATE_REPO_READ_TOKEN`, and zero unauthorized private repository references in `build/`.
- [ ] Owner has reviewed and approved missing optional content items (CV PDFs, Formspree endpoint, contact email/LinkedIn, optional certifications/experience/project screenshots).

## 2. Repository Creation & GitHub Pages Configuration

1. Create the public GitHub repository `ademkrks/ademkrks.github.io` with default branch `main`.
2. Push the verified codebase to `main` (only after explicit owner authorization).
3. In repository **Settings → Pages**:
   - Under **Build and deployment → Source**, select **GitHub Actions** (do **not** deploy from a branch).
4. Verify workflow permissions under **Settings → Actions → General**:
   - Workflow permissions: **Read repository contents and packages permissions** (each workflow job elevates strictly the minimum permissions it requires: `contents: write` on `sync` and `record_published`; `pages: write` + `id-token: write` on `build_and_deploy`).
5. Confirm `.github/workflows/sync-and-deploy.yml` and `.github/workflows/ci.yml` use full commit-SHA pinned actions:
   - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (`v7.0.1`)
   - `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (`v7.2.0`)
   - `actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d` (`v6.0.0`)
   - `actions/upload-pages-artifact@184611a949513b20f61dfa428290541c8711cfdf` (`v5.0.1`)
   - `actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346` (`v5.0.1`)

## 3. Custom Domain Verification & DNS Setup (`ademkrks.dev`)

### 3.1 Account-Level Domain Verification (Prevents Domain Takeover)

1. Open GitHub **Settings → Pages → Verified domains** (account-level).
2. Add `ademkrks.dev` and copy the generated `_github-pages-challenge-ademkrks` TXT record.
3. Add the TXT record at your DNS provider, wait for propagation, and click **Verify** in GitHub Settings.

### 3.2 Explicit DNS Records (Strictly No Wildcard Records)

Configure explicit apex records for `ademkrks.dev` pointing to GitHub Pages (verify current official GitHub Pages IPs before applying):

- **A records** for `@` (`ademkrks.dev`):
  - `185.199.108.153`
  - `185.199.109.153`
  - `185.199.110.153`
  - `185.199.111.153`
- **AAAA records** for `@` (`ademkrks.dev`):
  - `2606:50c0:8000::153`
  - `2606:50c0:8001::153`
  - `2606:50c0:8002::153`
  - `2606:50c0:8003::153`
- **Optional `www` redirect CNAME:** `www` → `ademkrks.github.io.`
- **Do NOT configure wildcard (`*`) DNS records.**

### 3.3 Repository Custom Domain & HTTPS

1. In `ademkrks/ademkrks.github.io` → **Settings → Pages → Custom domain**, enter `ademkrks.dev` and save.
2. Wait for DNS check and TLS certificate provisioning.
3. Enable **Enforce HTTPS**.

## 4. Automated GitHub Synchronization & Optional Private Sync Activation

- **Public Sync:** Runs automatically on `main` push, manual `workflow_dispatch`, and best-effort ~15-minute `schedule` (`*/15 * * * *`; exact cron timing is not guaranteed by GitHub Actions).
- **Snapshot Branch (`data/github-snapshot`):** Created automatically on first successful workflow run via `scripts/github-sync/snapshot-branch.ts` using an isolated temporary `git worktree` and `github-actions[bot]` attribution.
- **Confirmed Deployment Tracking:** `record_published` updates `lastPublishedAt` and `lastPublishedContentHash` strictly **after** `actions/deploy-pages` succeeds. Failed deployments retry automatically on the next sync even if fetched data is unchanged. Unchanged healthy sites refresh `lastSuccessfulSyncAt` via a bounded 24-hour heartbeat.
- **Optional Selective Private Sync:** Public sync works independently without private credentials. To activate allowlisted private metadata (`FIP`, `CipherGroup`, `Milevora`), follow [docs/PRIVATE_SYNC_SETUP.md](PRIVATE_SYNC_SETUP.md) to create and configure the `PRIVATE_REPO_READ_TOKEN` repository secret.

## 5. Post-Deployment Verification

After the first production Pages deployment completes:

1. Verify `https://ademkrks.dev/` loads over HTTPS with a valid TLS certificate and redirects HTTP → HTTPS.
2. Verify direct loads and hard refreshes across EN and TR static routes:
   - `/`, `/tr/`
   - `/projects/`, `/projects/fip/`, `/projects/movieshelf/`, `/tr/projects/fip/`
   - `/github/`, `/tr/github/`
   - `/skills/`, `/experience/`, `/notes/`, `/certifications/`, `/resume/`, `/contact/`
   - `/sitemap.xml`, `/robots.txt`, `/og-image.png`
3. Verify zero browser console errors and zero CSP violations in DevTools.
4. Confirm `record_published` updated `lastPublishedAt` on `data/github-snapshot`.
5. Run live Lighthouse check on `https://ademkrks.dev/` and `/projects/fip/`.

## 6. Recovery & Rollback

- **Code Regression:** Revert the offending commit on `main` and push; `sync-and-deploy.yml` verifies and redeploys the reverted static site.
- **Failed Sync or Rate Limit:** `sync` exits without overwriting `data/github-snapshot` and `build_and_deploy` is gated on `sync_ok == 'true'`, preserving the live last-known-good site automatically.
- **Private Headline Revocation or Allowlist Removal:** Remove the opaque ID from `approvedHeadlineIds` (or remove the project from `authorizedProjects`) on `main` and trigger `workflow_dispatch`; policy re-evaluation strips the metadata even if private credentials are disabled.
