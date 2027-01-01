import { describe, expect, it } from 'vitest';
import {
  PROJECTS,
  PROJECT_SLUGS,
  getProjectBySlug,
  getProjectsByCategory
} from '#lib/content/projects.ts';
import { PORTFOLIO_SECTIONS, resolveContributionStatus } from '#lib/content/sections.ts';
import { listVirtualDirectory, readVirtualFile } from '#lib/filesystem/vfs.ts';
import { createEmptySnapshot } from '#lib/github/schema.ts';
import { GITHUB_SNAPSHOT } from '#lib/github/snapshot.ts';
import { getAllSitemapBasePaths } from '#lib/seo/metadata.ts';
import { executeCommand } from '#lib/terminal/registry.ts';

const INTERNAL_DRAFT_TOPICS = [
  'Preventing Look-Ahead Bias in Financial Machine Learning',
  'Building a Reliable Financial Data Pipeline',
  'Building a GPT Model from Scratch',
  'Testing Temporal Data Integrity',
  'Understanding Causal Self-Attention',
  'Fixing Git Diff Path Parsing in an Open Source Project',
  'Designing a Layered REST API',
  'Multi-Tenant Architecture in Logistics Software'
];

describe('Phase 5 — Complete 13-project inventory, FinGPT Micro, Skills, OSS, VFS & draft exclusion', () => {
  it('organizes exactly 13 owned projects into 3 categories without counting Dreamshift as an owned project', () => {
    expect(PROJECTS).toHaveLength(13);
    expect(PROJECT_SLUGS).toHaveLength(13);
    expect(getProjectsByCategory('featured').map((p) => p.slug)).toEqual([
      'fip',
      'fingpt-micro',
      'milevora',
      'movieshelf'
    ]);
    expect(getProjectsByCategory('engineering').map((p) => p.slug)).toEqual([
      'ciphergroup',
      'vault',
      'business-lead-finder',
      'soru-havuzu',
      'digital-maintenance-issue-tracker',
      'esya-takasi'
    ]);
    expect(getProjectsByCategory('experiments_academic').map((p) => p.slug)).toEqual([
      'nasa-space-apps',
      'efsane-vadisi-rpg',
      'cpp-ecommerce'
    ]);
    expect(PROJECTS.some((p) => p.slug.includes('dreamshift'))).toBe(false);

    // Private and unverified-repo projects must never invent publicRepoUrl
    for (const slug of [
      'fip',
      'milevora',
      'ciphergroup',
      'business-lead-finder',
      'nasa-space-apps'
    ]) {
      expect(getProjectBySlug(slug)?.publicRepoUrl).toBeNull();
    }
  });

  it('accurately represents FinGPT Micro 6-phase roadmap, architecture boundaries, and honest claims', () => {
    const fingpt = getProjectBySlug('fingpt-micro')!;
    expect(fingpt).toBeDefined();
    expect(fingpt.publicRepoUrl).toBe('https://github.com/ademkrks/fingpt-micro');
    expect(fingpt.roadmapPhases).toHaveLength(6);
    expect(fingpt.roadmapPhases[0]?.status).toBe('completed');
    expect(fingpt.roadmapPhases[1]?.status).toBe('next');
    expect(fingpt.roadmapPhases.slice(2).every((p) => p.status === 'planned')).toBe(true);

    expect(fingpt.architecture?.nodes).toHaveLength(8);
    expect(fingpt.architecture?.nodes.filter((n) => n.status === 'implemented')).toHaveLength(4);
    expect(fingpt.architecture?.nodes.filter((n) => n.status === 'planned')).toHaveLength(4);
  });

  it('maps skills across 6 evidence-based categories with valid project references and learning flags', () => {
    expect(PORTFOLIO_SECTIONS.skills).toHaveLength(6);
    const validSlugs = new Set<string>(PROJECT_SLUGS);
    for (const group of PORTFOLIO_SECTIONS.skills) {
      for (const item of group.items) {
        for (const slug of item.projectSlugs) {
          expect(validSlugs.has(slug)).toBe(true);
        }
      }
    }
    const aiGroup = PORTFOLIO_SECTIONS.skills.find((g) => g.id === 'ai-ml')!;
    const llmItem = aiGroup.items.find((i) => i.name.includes('LLM Architecture'))!;
    expect(llmItem.stage).toBe('learning');
    expect(llmItem.projectSlugs).toContain('fingpt-micro');
  });

  it('tracks Dreamshift open-source contributions separately with deterministic synthetic snapshot fixtures and production invariants', () => {
    const contribs = PORTFOLIO_SECTIONS.openSourceContributions;
    expect(contribs).toHaveLength(3);
    expect(contribs.map((c) => c.prNumber)).toEqual([8031, 8129, 8109]);

    const nowIso = '2026-12-30T12:00:00.000Z';
    const nowMs = Date.parse(nowIso);
    const makePr = (
      number: number,
      state: 'open' | 'merged' | 'closed',
      repoFullName = 'dreamshiftdev/dreamshift'
    ) => ({
      nodeId: `PR_${repoFullName}_${number}`,
      number,
      repoFullName,
      isExternalRepo: true,
      title: `Synthetic PR #${number}`,
      state,
      createdAt: '2026-12-20T09:00:00Z',
      updatedAt: '2026-12-29T09:00:00Z',
      mergedAt: state === 'merged' ? '2026-12-29T09:00:00Z' : null,
      htmlUrl: `https://github.com/${repoFullName}/pull/${number}`,
      authorLogin: 'ademkrks',
      isOwnContribution: true
    });

    // 1. Fresh synthetic snapshot covering merged, open, closed, and additional legitimate PRs
    const syntheticFresh = {
      ...createEmptySnapshot('ademkrks'),
      syncStatus: 'ok' as const,
      lastSuccessfulSyncAt: '2026-12-30T11:30:00.000Z',
      pullRequests: [
        makePr(8031, 'merged'),
        makePr(8129, 'closed'),
        makePr(8109, 'open'),
        makePr(9500, 'merged', 'other-org/other-oss-repo')
      ]
    };

    const resolvedFresh = contribs.map((c) => resolveContributionStatus(c, syntheticFresh, nowMs));
    expect(resolvedFresh.map((r) => r.state)).toEqual(['merged', 'closed', 'open']);
    expect(resolvedFresh.every((r) => r.isStale === false)).toBe(true);

    // 2. Transition from open -> merged reflected cleanly without breaking existing entries
    const syntheticTransitioned = {
      ...syntheticFresh,
      pullRequests: [
        makePr(8031, 'merged'),
        makePr(8129, 'merged'),
        makePr(8109, 'merged'),
        makePr(9500, 'merged', 'other-org/other-oss-repo')
      ]
    };
    expect(
      contribs.map((c) => resolveContributionStatus(c, syntheticTransitioned, nowMs).state)
    ).toEqual(['merged', 'merged', 'merged']);

    // 3. Missing PR falls back to unknown + stale while present PRs resolve accurately
    const syntheticPartial = {
      ...syntheticFresh,
      pullRequests: [makePr(8031, 'merged')]
    };
    const partialRes = contribs.map((c) => resolveContributionStatus(c, syntheticPartial, nowMs));
    expect(partialRes[0]?.state).toBe('merged');
    expect(partialRes[0]?.isStale).toBe(false);
    expect(partialRes[1]?.state).toBe('unknown');
    expect(partialRes[1]?.isStale).toBe(true);
    expect(partialRes[2]?.state).toBe('unknown');
    expect(partialRes[2]?.isStale).toBe(true);

    // 4. Stale snapshot (>36h old) preserves resolved states and flags isStale: true
    const syntheticStale = {
      ...syntheticFresh,
      lastSuccessfulSyncAt: '2026-12-27T00:00:00.000Z'
    };
    const staleRes = contribs.map((c) => resolveContributionStatus(c, syntheticStale, nowMs));
    expect(staleRes.map((r) => r.state)).toEqual(['merged', 'closed', 'open']);
    expect(staleRes.every((r) => r.isStale === true)).toBe(true);

    // 5. Empty / awaiting-first-sync snapshot gracefully degrades to unknown + stale
    const emptySnap = createEmptySnapshot('ademkrks');
    for (const c of contribs) {
      const res = resolveContributionStatus(c, emptySnap, nowMs);
      expect(res.state).toBe('unknown');
      expect(res.isStale).toBe(true);
    }

    // 6. Production GITHUB_SNAPSHOT structural/behavioral invariant (never asserts fixed PR states!)
    const validStates = new Set(['merged', 'open', 'closed', 'unknown']);
    for (const c of contribs) {
      const res = resolveContributionStatus(c, GITHUB_SNAPSHOT);
      expect(validStates.has(res.state)).toBe(true);
      const matchingPr = GITHUB_SNAPSHOT.pullRequests.find(
        (pr) =>
          pr.repoFullName.toLowerCase() === c.repoFullName.toLowerCase() && pr.number === c.prNumber
      );
      expect(res.state).toBe(matchingPr ? matchingPr.state : 'unknown');
    }
  });

  it('keeps VFS, terminal commands, and project content synchronized without decorative empty files or drafts', () => {
    const projDir = listVirtualDirectory('/', '/projects');
    expect(projDir.ok).toBe(true);
    if (projDir.ok) {
      expect(projDir.entries).toHaveLength(13);
      expect(projDir.entries).toContain('fingpt-micro/');
      expect(projDir.entries).toContain('cpp-ecommerce/');
    }

    const fingptFiles = listVirtualDirectory('/projects/fingpt-micro');
    expect(fingptFiles.ok).toBe(true);
    if (fingptFiles.ok) {
      expect(fingptFiles.entries).toContain('README.md');
      expect(fingptFiles.entries).toContain('architecture.md');
      expect(fingptFiles.entries).toContain('roadmap.md');
      expect(fingptFiles.entries).toContain('technologies.json');
      expect(fingptFiles.entries).not.toContain('verification.md');
    }

    const roadmap = readVirtualFile('/projects/fingpt-micro', 'roadmap.md');
    expect(roadmap.ok).toBe(true);
    if (roadmap.ok) {
      expect(roadmap.content).toContain('Phase 1 — Data Pipeline [COMPLETED]');
      expect(roadmap.content).toContain('Phase 2 — GPT Architecture [NEXT MILESTONE]');
    }

    const baseCtx = {
      locale: 'en' as const,
      cwd: '/',
      history: [],
      theme: 'sage' as const,
      motion: true
    };
    const inspectFingpt = executeCommand('inspect fingpt-micro', baseCtx);
    expect(inspectFingpt.navigateTo).toBe('/projects/fingpt-micro/');

    const ossCmd = executeCommand('opensource', baseCtx);
    expect(ossCmd.navigateTo).toBe('/open-source/');

    // Ensure zero internal draft article titles leak into public sections, sitemap, or VFS
    const serializedSections = JSON.stringify(PORTFOLIO_SECTIONS);
    const sitemapPaths = getAllSitemapBasePaths();
    const notesReadme = readVirtualFile('/', '/notes/README.md');
    for (const draft of INTERNAL_DRAFT_TOPICS) {
      expect(serializedSections).not.toContain(draft);
      expect(sitemapPaths.join(' ')).not.toContain(draft.toLowerCase());
      if (notesReadme.ok) {
        expect(notesReadme.content).not.toContain(draft);
      }
    }
  });
});
