# Requirements Specification — ademkrks.dev

## 1. Identity and Scope

- **Site / Domain:** `ademkrks.dev`
- **Owner:** Ali Adem Karakaş (Harran University, Computer Engineering, final-year student)
- **GitHub Account:** `ademkrks`
- **Target Public Repository:** `ademkrks/ademkrks.github.io` (main branch: `main`, GitHub Pages)
- **Languages:** English (default), Turkish (secondary)
- **Core Concept:** Full-viewport Terminal User Interface (TUI) portfolio usable seamlessly via both mouse/touch navigation and a controlled portfolio command engine.

## 2. Functional Requirements

### 2.1 Visual Layout & Navigation

- **Top Bar:** Site identity (`ademkrks.dev`), owner title, language toggle (`EN / TR`), theme selector (5 themes), and Binary Rain motion toggle.
- **Left Panel:** Clickable section navigation (`Profile`, `Projects`, `GitHub Activity`, `Experience`, `Skills`, `Engineering Notes`, `Certifications`, `CV / Resume`, `Contact`) and clickable project tree (`fip`, `movieshelf`, `ciphergroup`, `milevora`, `nasa-space-apps`, `business-lead-finder`).
- **Center Panel:** Active view content (`Profile` as default opening view; project inspector, interactive SVG architecture diagrams, technical notes, experience, skills, certifications, resume, contact, and GitHub overview).
- **Right Panel (Collapsible):** Public GitHub activity feed, public repositories, pull request updates, and sync status metadata.
- **Bottom Panel:** Interactive portfolio terminal (input prompt, history, output stream, autocomplete, keyboard shortcuts, CV download shortcut).
- **Responsive Design:** Usable down to `360px` width without horizontal overflow by adapting desktop panes into an accessible single-column/tabbed mobile layout.

### 2.2 Theme System

- Five complete themes driven exclusively by CSS Custom Properties:
  1. **Sage** (default): calm muted green & charcoal tones
  2. **Amber**: matte amber tones
  3. **Slate**: cool gray and blue-gray tones
  4. **Graphite**: neutral dark gray tones
  5. **Ivory**: off-white calm light tones
- Theme, language, and motion preferences persist in `localStorage`.
- Zero theme flash (FOUC) on initial load.
- Accessible text and interactive contrast across all five themes (WCAG 2.2 AA).

### 2.3 Binary Rain Background Animation

- Sparse, slow-moving `0` and `1` characters rendered via HTML Canvas API outside and behind terminal panes.
- Must not impair text readability.
- Adapts automatically to the active theme palette.
- Supports on/off toggle, speed and density controls, and screen-size particle caps.
- Refresh-rate independent motion (`deltaTime`).
- Respects `prefers-reduced-motion: reduce`.
- Completely halts `requestAnimationFrame` when disabled or when the browser tab is hidden (`document.hidden`).
- Cleans up event listeners and animation handles on component unmount.

### 2.4 Terminal Engine & Virtual Filesystem (Phase 2)

- Controlled portfolio command registry (not a real OS shell).
- Navigation, VFS (`ls`, `cd`, `pwd`, `tree`, `cat`), project inspection (`inspect <slug> [--architecture]`), GitHub queries (`git *`), and system preference commands (`theme`, `lang`, `anim`, `clear`, `history`).
- Valid relative navigation such as `cd ..` is permitted within the virtual tree; escaping virtual root (`/`) or accessing real OS files, environment variables, or secrets is strictly prohibited.
- History navigation (Up/Down), Tab autocomplete, `Ctrl+L` clear, `Ctrl+K` global command palette, bounded history/output buffers.
- Every core action has a clickable mouse/touch UI equivalent.

### 2.5 Portfolio Content & Interactive Diagrams (Phases 2 & 4)

- Featured project: Financial Intelligence Platform (FIP — ongoing graduation research; repository remains strictly private).
- Additional projects: MovieShelf, CipherGroup, Milevora, NASA Space Apps Challenge, Business Lead Finder.
- No fabricated metrics, test counts, links, or unverified claims. Missing data renders honest empty states.
- Interactive, keyboard-accessible SVG architecture diagrams clearly distinguishing implemented vs. planned components.

### 2.6 Public GitHub Integration & Automation (Phase 3)

- Collects verified public data from `ademkrks` including:
  - Owned public repositories, descriptions, languages, stars, forks, releases.
  - Contributions to external public repositories.
  - Commits associated with public pull requests and known relevant public branches.
  - Repository discovery via recent public activity.
  - Public pull requests (including merged) and issues.
  - Public activity calendar derived transparently from verified public records (never conflated with GitHub's anonymized private contribution totals).
- Pagination, search-scope limits, ETag conditional requests, rate-limit handling, bounded retry/backoff, Zod validation, cross-branch/repo deduplication, and explicit coverage disclosure (never claiming a guaranteed complete lifetime history).
- Visibility reconciliation covers both owned and external public repositories so external records are not erroneously purged when only checking owned repos, while repos that become private or inaccessible are removed from the active public snapshot.
- Separate timestamps tracked: `lastSuccessfulSyncAt`, `lastContentChangeAt`, `lastPublishedAt`. Unchanged successful sync checks are not treated as stale.
- Automated ~15-minute best-effort GitHub Actions schedule + `main` push + `workflow_dispatch`, with concurrency control, no redundant deploys on unchanged data, and automated bot attribution (`github-actions[bot]`).

### 2.7 Security, Privacy, Accessibility & SEO

- Strict XSS prevention (`eval`, `new Function`, unsafe `innerHTML` forbidden), safe URL protocol allowlist, build-time Markdown sanitization, no secrets/tokens/personal commit emails in any public branch or bundle.
- Static prerendering (`@sveltejs/adapter-static`) with direct-loadable EN and TR URLs, `canonical`, `hreflang`, `sitemap.xml`, `robots.txt`, Open Graph, and JSON-LD structured data.
- Target WCAG 2.2 AA and Lighthouse 95+ across Performance, Accessibility, Best Practices, and SEO on production builds.

## 3. Out of Scope (V1)

- External LLM personal assistant
- Real OS emulator
- 3D workspace / mini-game world
- Separate backend REST server, database, or user authentication
- Admin dashboard or paid external services
