# Private Repository Synchronization Setup Guide — `ademkrks.dev`

This document explains how the repository owner can manually create and configure the dedicated fine-grained Personal Access Token (`PRIVATE_REPO_READ_TOKEN`) for selective private repository integration.

> **Important:** Do **not** create tokens or configure secrets inside application source files, public branches, or logs. All three authorized repositories remain strictly private.

## 1. Authorized Repository Scope (Fail-Closed Allowlist)

Only the following three private repositories are authorized by `scripts/github-sync/private-policy.ts`:

| Repository             | Published Display Name                |
| ---------------------- | ------------------------------------- |
| `ademkrks/FIP`         | Financial Intelligence Platform (FIP) |
| `ademkrks/ciphergroup` | CipherGroup                           |
| `ademkrks/Milevora`    | Milevora                              |

All other private repositories remain strictly excluded by the fail-closed allowlist. Repository enumeration endpoints (`/user/repos`) are never called, and every outgoing private API request and pagination link is strictly validated against the authorized repository path, `https://api.github.com` host, and permitted query parameters before execution (redirects are rejected fail-closed).

## 2. Create a Dedicated Fine-Grained Personal Access Token

1. Sign in to GitHub as `ademkrks` and open **Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Select **Generate new token**.
3. Configure token settings:
   - **Token name:** `ademkrks-dev-private-activity-readonly`
   - **Expiration:** Choose a bounded rotation window (for example, 90 days) and calendar a reminder to rotate before expiry.
   - **Resource owner:** `ademkrks`
   - **Repository access:** Select **Only select repositories** and choose **exclusively**:
     - `ademkrks/FIP`
     - `ademkrks/ciphergroup`
     - `ademkrks/Milevora`
4. Configure **Repository permissions** (minimum required):
   - **Contents:** `Read-only`
   - **Metadata:** `Read-only` (mandatory when Contents is selected)
   - Leave **all other repository and account permissions** at **No access** (never grant write, delete, admin, pull requests, issues, or unrestricted repository access).
5. Generate the token and copy it once into a secure password manager.

## 3. Configure the GitHub Actions Repository Secret

1. Open the public deployment repository `ademkrks/ademkrks.github.io` on GitHub.
2. Navigate to **Settings → Secrets and variables → Actions**.
3. Under **Repository secrets**, select **New repository secret**:
   - **Name:** `PRIVATE_REPO_READ_TOKEN`
   - **Secret:** Paste the fine-grained token created above.
4. Save the secret.

### Credential Isolation Guarantee

- Public synchronization uses **only** `GITHUB_TOKEN` inside `fetchPublicGitHubData()`.
- Private synchronization uses **only** `PRIVATE_REPO_READ_TOKEN` (with `forbidRedirects: true`) inside `fetchAuthorizedPrivateActivity()`.
- If `PRIVATE_REPO_READ_TOKEN` is absent, expired, or revoked, public synchronization continues uninterrupted and private activity displays an honest unsynchronized or unavailable status.

## 4. Fail-Closed Publication Policy, Revocation & History Permanence

- **Allowed fields only:** Approved project display name, verified `@ademkrks` commit count, commit timestamps, 7-character short commit SHA, opaque non-reversible project commit ID (`priv_<16hex>`), collision-resistant opaque commit fingerprint (`fp_<24hex>`), contribution calendar, sync/backfill coverage status, and explicitly approved first-line commit headlines.
- **Strictly excluded:** Source code, full commit bodies, file names/paths, diffs/patches, branch names, private repository URLs/API endpoints, full 40-character commit SHAs, personal emails, credentials, vulnerability details, customer/account identifiers, unpublished research metrics, and raw API responses.
- **Fail-closed headline approval:** Conventional Commit syntax is **never** auto-approved. An original first-line commit headline is published **only** when its exact opaque commit ID (`priv_<16hex>`, never a 7-char SHA prefix) is explicitly listed in `PrivatePublicationPolicy.approvedHeadlineIds` **and** passes all hard sensitive-content checks. All other headlines remain withheld (`headline: null`, `headlineStatus: "withheld"`).
- **Immediate revocation & policy re-evaluation:** Every retained commit is re-evaluated against the current policy on every run — including when private credentials are absent or synchronization fails. Revoking an approval, adding a commit to `excludedCommitRefs`, disabling `publishApprovedHeadlines`, or removing a repository from `authorizedProjects` takes effect in the next publishable snapshot, with newly withheld states always overriding previously approved copies.
- **Resumable bounded branch discovery, pagination & watermark safety:** Projects with more than `maxBranchesPerRepo` (`8`) branches or multiple `/branches` pages are discovered incrementally across runs rather than repeatedly scanning only the first 8 branches. Strictly opaque discovery checkpoints (`nextBranchListPage`, `branchListBoundaryPageHash` `bpg_<16hex>`, `branchListBoundaryTailId`, `sweepObservedBranchIds`, `cycleScannedBranchIds`, `lastCompletedBranchSetHash` `bset_<16hex>`) and per-branch commit recovery checkpoints (`recoveryLowerBoundAt`, `recoveryUpperBoundAt`, `recoveryNextPage`, `lastObservedTipId`, `needsHeadVerification`) are persisted exclusively inside `sync-state.json` (`privateDiscovery` and `privateCheckpoints`, never copied into frontend `build/` artifacts). Witness-overlap pagination verification catches branch-list or commit-list ordering drift; deleted branches prune stale checkpoints only after a complete drift-free sweep while preserving verified commit history; unchanged-tip branches skip redundant `/commits` calls; force-pushed branches fall back cleanly to bounded full-history backfill; and projects never report `ok` until both branch discovery and historical commit reconciliation are verified complete.
- **History permanence caveat:** Data previously published in public Git history (`main` or `data/github-snapshot`), CDN caches, web archives, search indexes, or third-party downloaded copies cannot be guaranteed to disappear retroactively after a revocation or allowlist removal. Review every opaque ID carefully before adding it to `approvedHeadlineIds`.
