import { describe, expect, it } from 'vitest';
import { PORTFOLIO_SECTIONS, type PortfolioSections } from '#lib/content/sections.ts';
import { createEmptySnapshot, type GitHubSnapshot } from '#lib/github/schema.ts';
import {
  COMMAND_REGISTRY,
  autocompleteInput,
  executeCommand,
  type CommandContext
} from '#lib/terminal/registry.ts';

const sampleSnapshot: GitHubSnapshot = {
  ...createEmptySnapshot('ademkrks'),
  syncStatus: 'ok',
  contentHash: 'abc123456789',
  lastSuccessfulSyncAt: '2026-12-29T18:00:00.000Z',
  lastContentChangeAt: '2026-12-29T17:00:00.000Z',
  lastPublishedAt: '2026-12-29T17:05:00.000Z',
  repositories: [
    {
      id: 1,
      nodeId: 'R_1',
      fullName: 'ademkrks/movie-shelf',
      name: 'movie-shelf',
      owner: 'ademkrks',
      isOwned: true,
      isFork: false,
      description: 'Movie discovery app',
      htmlUrl: 'https://github.com/ademkrks/movie-shelf',
      homepage: null,
      defaultBranch: 'main',
      primaryLanguage: 'TypeScript',
      languages: { TypeScript: 12000 },
      stargazersCount: 2,
      forksCount: 1,
      pushedAt: '2026-12-20T10:00:00Z',
      updatedAt: '2026-12-20T10:00:00Z',
      trackedBranches: ['main']
    },
    {
      id: 2,
      nodeId: 'R_2',
      fullName: 'dreamshiftdev/dreamshift',
      name: 'dreamshift',
      owner: 'dreamshiftdev',
      isOwned: false,
      isFork: false,
      description: 'Background AI agents',
      htmlUrl: 'https://github.com/dreamshiftdev/dreamshift',
      homepage: null,
      defaultBranch: 'main',
      primaryLanguage: 'TypeScript',
      languages: {},
      stargazersCount: 100,
      forksCount: 20,
      pushedAt: '2026-12-28T10:00:00Z',
      updatedAt: '2026-12-28T10:00:00Z',
      trackedBranches: ['main']
    }
  ],
  commits: [
    {
      sha: 'abcdef1234567890',
      shortSha: 'abcdef1',
      repoFullName: 'ademkrks/movie-shelf',
      isExternalRepo: false,
      branch: 'main',
      messageHeadline: 'feat: improve library search',
      authoredAt: '2026-12-28T12:00:00Z',
      authorLogin: 'ademkrks',
      isOwnContribution: true,
      htmlUrl: 'https://github.com/ademkrks/movie-shelf/commit/abcdef1234567890'
    }
  ],
  pullRequests: [
    {
      nodeId: 'PR_8031',
      number: 8031,
      repoFullName: 'dreamshiftdev/dreamshift',
      isExternalRepo: true,
      title: 'Inbox search: keep literal "me" in search highlights',
      state: 'merged',
      createdAt: '2026-12-20T09:00:00Z',
      updatedAt: '2026-12-21T09:00:00Z',
      mergedAt: '2026-12-21T09:00:00Z',
      htmlUrl: 'https://github.com/dreamshiftdev/dreamshift/pull/8031',
      authorLogin: 'ademkrks',
      isOwnContribution: true
    }
  ],
  issues: [
    {
      nodeId: 'ISS_1',
      number: 42,
      repoFullName: 'ademkrks/movie-shelf',
      isExternalRepo: false,
      title: 'Add keyboard shortcut hint',
      state: 'open',
      createdAt: '2026-12-22T09:00:00Z',
      updatedAt: '2026-12-22T09:00:00Z',
      htmlUrl: 'https://github.com/ademkrks/movie-shelf/issues/42',
      authorLogin: 'ademkrks',
      isOwnContribution: true
    }
  ],
  releases: [
    {
      id: 101,
      repoFullName: 'ademkrks/movie-shelf',
      tagName: 'v1.0.0',
      name: 'Initial Release',
      publishedAt: '2026-12-15T10:00:00Z',
      htmlUrl: 'https://github.com/ademkrks/movie-shelf/releases/tag/v1.0.0',
      isPrerelease: false
    }
  ],
  activity: [
    {
      id: 'pr:PR_8031',
      type: 'pr_merged',
      repoFullName: 'dreamshiftdev/dreamshift',
      isExternalRepo: true,
      title: 'Inbox search: keep literal "me" in search highlights',
      occurredAt: '2026-12-21T09:00:00Z',
      htmlUrl: 'https://github.com/dreamshiftdev/dreamshift/pull/8031',
      ref: '#8031'
    }
  ],
  calendar: {
    source: 'verified_public_records',
    startDate: '2025-12-30',
    endDate: '2026-12-29',
    totalPublicEvents: 4,
    days: [{ date: '2026-12-28', count: 2, level: 4 }]
  },
  stats: {
    ownedPublicRepos: 1,
    externalPublicRepos: 1,
    totalStars: 2,
    totalForks: 1,
    trackedCommits: 1,
    mergedPullRequests: 1,
    openPullRequests: 0,
    totalIssues: 1,
    totalReleases: 1,
    topLanguages: [{ name: 'TypeScript', bytes: 12000, percentage: 100 }]
  }
};

const baseCtx: CommandContext = {
  locale: 'en',
  cwd: '/',
  history: ['whoami', 'ls'],
  theme: 'sage',
  motion: true,
  githubSnapshot: sampleSnapshot
};

describe('terminal CommandRegistry', () => {
  it('contains all required core commands', () => {
    const names = COMMAND_REGISTRY.map((c) => c.name);
    for (const required of [
      'help',
      'whoami',
      'about',
      'projects',
      'skills',
      'experience',
      'education',
      'certifications',
      'notes',
      'contact',
      'resume',
      'github',
      'ls',
      'cd',
      'pwd',
      'tree',
      'cat',
      'inspect',
      'git',
      'theme',
      'lang',
      'anim',
      'clear',
      'history'
    ]) {
      expect(names).toContain(required);
    }
  });

  it('prevents inherited-property crashes for VFS and git commands and autocomplete', () => {
    const crashCases = [
      'cat /constructor',
      'ls /__proto__',
      'cd /toString',
      'git constructor',
      'git constructor --graph',
      'git __proto__',
      'git toString'
    ];

    for (const input of crashCases) {
      const res = executeCommand(input, baseCtx);
      expect(res.lines[0]?.kind, `Expected controlled error for "${input}"`).toBe('error');
    }

    expect(autocompleteInput('git constructor ', '/')).toEqual({
      completed: null,
      candidates: []
    });
    expect(autocompleteInput('git __proto__ ', '/')).toEqual({
      completed: null,
      candidates: []
    });
    expect(autocompleteInput('cat /__proto__', '/')).toEqual({
      completed: null,
      candidates: []
    });

    // Malformed non-string input returns controlled localized error
    const malformed = executeCommand(null as unknown as string, { ...baseCtx, locale: 'tr' });
    expect(malformed.lines[0]?.kind).toBe('error');
  });

  it('navigates cleanly in EN and TR and inspects FIP architecture', () => {
    expect(executeCommand('projects', baseCtx).navigateTo).toBe('/projects/');
    expect(executeCommand('projects', { ...baseCtx, locale: 'tr' }).navigateTo).toBe(
      '/tr/projects/'
    );

    const inspectArch = executeCommand('inspect fip --architecture', baseCtx);
    expect(inspectArch.navigateTo).toBe('/projects/fip/#architecture');
    expect(inspectArch.lines.some((l) => l.text.includes('Financial Intelligence Platform'))).toBe(
      true
    );
  });

  it('executes all read-only git commands against verified snapshot data', () => {
    expect(executeCommand('git log', baseCtx).lines[0]?.text).toContain('abcdef1');
    expect(executeCommand('git log --graph', baseCtx).lines[0]?.text).toContain('* abcdef1');
    expect(executeCommand('git repos', baseCtx).lines[0]?.text).toContain('ademkrks/movie-shelf');
    expect(executeCommand('git prs', baseCtx).lines[0]?.text).toContain('dreamshift#8031');
    expect(executeCommand('git prs --merged', baseCtx).lines[0]?.text).toContain('[MERGED]');
    expect(executeCommand('git issues', baseCtx).lines[0]?.text).toContain('#42');
    expect(executeCommand('git releases', baseCtx).lines[0]?.text).toContain('v1.0.0');
    expect(executeCommand('git activity', baseCtx).lines[0]?.text).toContain('[pr_merged]');
    expect(
      executeCommand('git stats', baseCtx)
        .lines.map((l) => l.text)
        .join('\n')
    ).toContain('TypeScript 100%');
    expect(
      executeCommand('git calendar', baseCtx)
        .lines.map((l) => l.text)
        .join('\n')
    ).toContain('Total verified');
    expect(
      executeCommand('git status', baseCtx)
        .lines.map((l) => l.text)
        .join('\n')
    ).toContain('lastSuccessfulSyncAt');

    const emptyCtx = { ...baseCtx, githubSnapshot: createEmptySnapshot('ademkrks') };
    expect(executeCommand('git status', emptyCtx).lines[1]?.text).toContain('Awaiting first');

    expect(executeCommand('git push origin main', baseCtx).lines[0]?.kind).toBe('error');
  });

  it('autocompletes commands, project slugs, flags, themes, and virtual paths', () => {
    expect(autocompleteInput('proj', '/').completed).toBe('projects');
    expect(autocompleteInput('inspect fi', '/').candidates).toEqual(['fip', 'fingpt-micro']);
    expect(autocompleteInput('inspect fing', '/').completed).toBe('inspect fingpt-micro');
    expect(autocompleteInput('inspect fip', '/').completed).toBe('inspect fip');
    expect(autocompleteInput('inspect fip --ar', '/').completed).toBe('inspect fip --architecture');
    expect(autocompleteInput('git lo', '/').completed).toBe('git log');
    expect(autocompleteInput('git log --g', '/').completed).toBe('git log --graph');
    expect(autocompleteInput('git log --pri', '/').completed).toBe('git log --private');
    expect(autocompleteInput('git log --pro', '/').completed).toBe('git log --project');
    expect(autocompleteInput('git log --project fi', '/').completed).toBe('git log --project fip');
    expect(autocompleteInput('git log --project ', '/').candidates).toEqual([
      'fip',
      'ciphergroup',
      'milevora'
    ]);
    expect(autocompleteInput('theme am', '/').completed).toBe('theme amber');
    expect(autocompleteInput('cd prof', '/').completed).toBe('cd profile/');
  });

  it('supports Phase 3.1 git log --public, --private, --all, and --project <fip|ciphergroup|milevora> with strict allowlist validation', () => {
    const withPrivate: GitHubSnapshot = {
      ...sampleSnapshot,
      privateActivity: {
        ...sampleSnapshot.privateActivity,
        status: 'ok',
        lastSuccessfulSyncAt: '2026-12-29T18:00:00.000Z',
        commits: [
          {
            id: 'priv_1111111111111111',
            commitFingerprint: 'fp_111111111111111111111111',
            projectSlug: 'fip',
            projectDisplayName: 'Financial Intelligence Platform (FIP)',
            shortSha: '1111111',
            authoredAt: '2026-12-29T11:00:00Z',
            headline: 'feat(pipeline): add validation checks',
            headlineStatus: 'approved'
          },
          {
            id: 'priv_2222222222222222',
            commitFingerprint: 'fp_222222222222222222222222',
            projectSlug: 'ciphergroup',
            projectDisplayName: 'CipherGroup',
            shortSha: '2222222',
            authoredAt: '2026-12-27T11:00:00Z',
            headline: null,
            headlineStatus: 'withheld'
          },
          {
            id: 'priv_3333333333333333',
            commitFingerprint: 'fp_333333333333333333333333',
            projectSlug: 'milevora',
            projectDisplayName: 'Milevora',
            shortSha: '3333333',
            authoredAt: '2026-12-26T11:00:00Z',
            headline: 'feat(routing): refine state transitions',
            headlineStatus: 'approved'
          }
        ],
        stats: {
          authorizedProjects: 3,
          totalCommits: 3,
          approvedHeadlines: 2,
          withheldHeadlines: 1
        }
      }
    };

    const ctx = { ...baseCtx, githubSnapshot: withPrivate };

    const pubLog = executeCommand('git log --public', ctx);
    expect(pubLog.navigateTo).toBe('/github/#mode=public');
    expect(pubLog.lines[0]?.text).toContain('abcdef1');
    expect(pubLog.lines.some((l) => l.text.includes('1111111'))).toBe(false);

    const privLog = executeCommand('git log --private', ctx);
    expect(privLog.navigateTo).toBe('/github/#mode=private');
    expect(privLog.lines.map((l) => l.text).join('\n')).toContain('[private:fip]');
    expect(privLog.lines.map((l) => l.text).join('\n')).toContain('[headline withheld]');

    const allLog = executeCommand('git log --all', ctx);
    expect(allLog.navigateTo).toBe('/github/#mode=combined');
    expect(allLog.lines).toHaveLength(4);

    const fipLog = executeCommand('git log --project fip', ctx);
    expect(fipLog.navigateTo).toBe('/github/#mode=private&project=fip');
    expect(fipLog.lines).toHaveLength(1);
    expect(fipLog.lines[0]?.text).toContain('1111111');

    const cipherLog = executeCommand('git log --project ciphergroup', ctx);
    expect(cipherLog.lines[0]?.text).toContain('[private:ciphergroup]');

    const milevoraLog = executeCommand('git log --project milevora', ctx);
    expect(milevoraLog.lines[0]?.text).toContain('[private:milevora]');

    // Rejects synthetic unauthorized project names and prototype keys cleanly
    for (const bad of [
      'git log --project synthetic-unlisted',
      'git log --project synthetic-archive',
      'git log --project constructor',
      'git log --project'
    ]) {
      expect(executeCommand(bad, ctx).lines[0]?.kind).toBe('error');
    }
  });

  it('outputs approved contact channels, EN/TR CV PDF links, and localized BTK Akademi certificates with missing-content fallbacks', () => {
    const enContact = executeCommand('contact', baseCtx);
    expect(enContact.navigateTo).toBe('/contact/');
    const enContactText = enContact.lines.map((l) => l.text).join('\n');
    expect(enContactText).toContain('aliademkarakass@gmail.com');
    expect(enContactText).toContain('https://www.linkedin.com/in/ali-adem-karakas');
    expect(enContactText).toContain('https://github.com/ademkrks');
    expect(enContactText).toContain('https://ademkrks.dev');

    const enResume = executeCommand('resume', baseCtx);
    expect(enResume.navigateTo).toBe('/resume/');
    expect(enResume.lines[1]?.text).toContain('[EN] /cv/ali-adem-karakas-cv-en.pdf');
    expect(enResume.lines[2]?.text).toContain('[TR] /cv/ali-adem-karakas-cv-tr.pdf');

    const trResume = executeCommand('resume', { ...baseCtx, locale: 'tr' });
    expect(trResume.navigateTo).toBe('/tr/resume/');
    expect(trResume.lines[1]?.text).toContain('[TR] /cv/ali-adem-karakas-cv-tr.pdf');
    expect(trResume.lines[2]?.text).toContain('[EN] /cv/ali-adem-karakas-cv-en.pdf');

    const enCerts = executeCommand('certifications', baseCtx);
    expect(enCerts.lines.map((l) => l.text).join('\n')).toContain(
      'Object-Oriented Programming with C++ (BTK Akademi)'
    );
    const trCerts = executeCommand('certifications', { ...baseCtx, locale: 'tr' });
    expect(trCerts.lines.map((l) => l.text).join('\n')).toContain(
      'C++ ile Nesne Yönelimli Programlama (BTK Akademi)'
    );

    // Synthetic missing-content fallback
    const emptySections: PortfolioSections = {
      ...PORTFOLIO_SECTIONS,
      certifications: [],
      resume: {
        ...PORTFOLIO_SECTIONS.resume,
        pdfUrls: { en: null, tr: null },
        lastUpdated: null
      },
      contact: {
        ...PORTFOLIO_SECTIONS.contact,
        email: null,
        linkedinUrl: null,
        formspreeEndpoint: null
      }
    };
    const emptyResume = executeCommand('resume', { ...baseCtx, sections: emptySections });
    expect(emptyResume.lines.map((l) => l.text).join('\n')).toContain('not been uploaded yet');
    const emptyCerts = executeCommand('certifications', { ...baseCtx, sections: emptySections });
    expect(emptyCerts.lines.map((l) => l.text).join('\n')).toContain(
      'No certifications have been published yet.'
    );
  });
});
