import { PROFILE_CONTENT } from '#lib/content/profile.ts';
import { PROJECTS, type Project } from '#lib/content/projects.ts';
import {
  PORTFOLIO_SECTIONS,
  resolveContributionStatus,
  type PortfolioSections
} from '#lib/content/sections.ts';
import { AUTHORIZED_PRIVATE_PROJECT_SLUGS, type GitHubSnapshot } from '#lib/github/schema.ts';
import { GITHUB_SNAPSHOT } from '#lib/github/snapshot.ts';
import { getDictionary } from '#lib/i18n/dictionary.ts';
import type { Locale } from '#lib/validation/preferences.ts';

export type VfsNode =
  | {
      type: 'dir';
      name: string;
      children: Map<string, VfsNode>;
    }
  | {
      type: 'file';
      name: string;
      content: string;
    };

export interface VfsResolutionSuccess {
  ok: true;
  path: string;
  node: VfsNode;
}

export interface VfsResolutionError {
  ok: false;
  code: 'EACCES' | 'ENOENT' | 'ENOTDIR' | 'EISDIR';
  message: string;
}

export type VfsResult = VfsResolutionSuccess | VfsResolutionError;

function dirNode(name: string, entries: Array<[string, VfsNode]>): VfsNode {
  return {
    type: 'dir',
    name,
    children: new Map<string, VfsNode>(entries)
  };
}

function fileNode(name: string, content: string): VfsNode {
  return { type: 'file', name, content };
}

function buildProjectDevLog(
  project: Project,
  snapshot: GitHubSnapshot,
  locale: Locale
): string | null {
  if (project.publicRepoUrl) {
    const match = project.publicRepoUrl.match(/^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\/|$)/i);
    const repoKey = match?.[1]?.toLowerCase();
    if (repoKey) {
      const commits = snapshot.commits
        .filter((c) => c.repoFullName.toLowerCase() === repoKey && c.isOwnContribution)
        .slice(0, 15);
      if (commits.length > 0) {
        // Authentic GitHub commit headlines are preserved verbatim (never translated)
        return commits
          .map(
            (c) => `${c.shortSha} ${c.authoredAt.slice(0, 10)} [${c.branch}] ${c.messageHeadline}`
          )
          .join('\n');
      }
    }
  }

  if ((AUTHORIZED_PRIVATE_PROJECT_SLUGS as readonly string[]).includes(project.slug)) {
    const privCommits = snapshot.privateActivity.commits
      .filter((c) => c.projectSlug === project.slug)
      .slice(0, 15);
    if (privCommits.length > 0) {
      const withheld = locale === 'tr' ? '[başlık gizlendi]' : '[headline withheld]';
      return privCommits
        .map(
          (c) =>
            `${c.shortSha} ${c.authoredAt.slice(0, 10)} [private:${c.projectSlug}] ${
              c.headline ?? withheld
            }`
        )
        .join('\n');
    }
  }

  return null;
}

export function buildVirtualTree(
  snapshot: GitHubSnapshot = GITHUB_SNAPSHOT,
  locale: Locale = 'en',
  sections: PortfolioSections = PORTFOLIO_SECTIONS
): VfsNode {
  const dict = getDictionary(locale);
  const isTr = locale === 'tr';
  const projectEntries: Array<[string, VfsNode]> = [];

  for (const project of PROJECTS) {
    const categoryLabel = dict.projects.categoryLabels[project.category];
    const statusLabel = dict.projects.statusLabels[project.status];
    const visibilityLabel = dict.projects.visibilityLabels[project.visibility];

    const files: Array<[string, VfsNode]> = [
      [
        'README.md',
        fileNode(
          'README.md',
          [
            `# ${project.name}`,
            '',
            `${isTr ? 'Kategori' : 'Category'}: ${categoryLabel}`,
            `${isTr ? 'Sınıflandırma' : 'Classification'}: ${project.classification[locale]}`,
            `${isTr ? 'Durum' : 'Status'}: ${statusLabel}`,
            `${isTr ? 'Görünürlük' : 'Visibility'}: ${visibilityLabel}`,
            project.techStack.length > 0
              ? `${isTr ? 'Teknolojiler' : 'Stack'}: ${project.techStack.join(', ')}`
              : `${isTr ? 'Teknolojiler' : 'Stack'}: ${isTr ? 'doğrulama bekleniyor' : 'pending verification'}`,
            project.publicRepoUrl
              ? `${isTr ? 'Repository' : 'Repository'}: ${project.publicRepoUrl}`
              : `${isTr ? 'Repository' : 'Repository'}: ${
                  project.visibility === 'private'
                    ? dict.projects.privateRepoNotice
                    : dict.projects.notLinkedYet
                }`,
            '',
            project.shortDescription[locale]
          ].join('\n')
        )
      ]
    ];

    if (project.techStack.length > 0) {
      files.push([
        'technologies.json',
        fileNode(
          'technologies.json',
          JSON.stringify(
            {
              project: project.name,
              slug: project.slug,
              technologies: project.techStack
            },
            null,
            2
          )
        )
      ]);
    }

    if (project.architecture) {
      files.push([
        'architecture.md',
        fileNode(
          'architecture.md',
          [
            `# ${project.architecture.title[locale]}`,
            '',
            project.architecture.scopeNote[locale],
            '',
            isTr ? '## Bileşenler' : '## Components',
            ...project.architecture.nodes.map(
              (n) =>
                `- [${dict.diagram.nodeStatus[n.status]}] ${n.name[locale]} (${n.technology}): ${n.role[locale]}`
            )
          ].join('\n')
        )
      ]);
      files.push([
        'architecture.json',
        fileNode(
          'architecture.json',
          JSON.stringify(
            {
              title: project.architecture.title[locale],
              scopeNote: project.architecture.scopeNote[locale],
              nodes: project.architecture.nodes.map((n) => ({
                id: n.id,
                name: n.name[locale],
                technology: n.technology,
                status: n.status,
                connections: n.connections
              }))
            },
            null,
            2
          )
        )
      ]);
    }

    if (project.implementedFeatures.length > 0) {
      files.push([
        'features.md',
        fileNode(
          'features.md',
          [
            `# ${project.name} — ${dict.projects.implementedHeading}`,
            '',
            ...project.implementedFeatures.map((f) => `- ${f[locale]}`)
          ].join('\n')
        )
      ]);
    }

    if (project.roadmapPhases.length > 0 || project.plannedFeatures.length > 0) {
      const roadmapLines: string[] = [`# ${project.name} — ${dict.projects.roadmapHeading}`, ''];
      if (project.roadmapPhases.length > 0) {
        for (const phase of project.roadmapPhases) {
          const phaseLabel = isTr ? phase.phase.replace(/^Phase\b/, 'Aşama') : phase.phase;
          roadmapLines.push(
            `## ${phaseLabel} — ${phase.title[locale]} [${dict.projects.roadmapStatus[phase.status]}]`
          );
          for (const item of phase.items) {
            roadmapLines.push(`- ${item[locale]}`);
          }
          roadmapLines.push('');
        }
      } else {
        for (const item of project.plannedFeatures) {
          roadmapLines.push(`- ${item[locale]}`);
        }
      }
      files.push(['roadmap.md', fileNode('roadmap.md', roadmapLines.join('\n').trimEnd())]);
    }

    const devLog = buildProjectDevLog(project, snapshot, locale);
    if (devLog) {
      files.push(['development.log', fileNode('development.log', devLog)]);
    }

    projectEntries.push([project.slug, dirNode(project.slug, files)]);
  }

  const contactLines: string[] = [
    `- GitHub: ${sections.contact.githubUrl}`,
    `- ${dict.sections.contact.portfolioLabel}: ${sections.contact.portfolioUrl}`
  ];
  if (sections.contact.linkedinUrl) {
    contactLines.push(`- LinkedIn: ${sections.contact.linkedinUrl}`);
  }
  if (sections.contact.email) {
    contactLines.push(`- ${dict.sections.contact.emailLabel}: ${sections.contact.email}`);
  }

  const certificationsContent =
    sections.certifications.length === 0
      ? `# ${dict.sections.certifications.heading}\n\n${dict.sections.certifications.emptyState}`
      : [
          `# ${dict.sections.certifications.heading}`,
          '',
          dict.sections.certifications.courseScopeNote,
          '',
          ...sections.certifications.map((cert) => {
            const meta = cert.issuedDate
              ? `${cert.issuer} · ${cert.issuedDate}`
              : `${cert.issuer} · ${dict.sections.certifications.dateNotSpecified}`;
            return `- ${cert.title[locale]} (${meta})`;
          })
        ].join('\n');

  const activeCvUrl = sections.resume.pdfUrls[locale];
  const alternateLocale: Locale = locale === 'tr' ? 'en' : 'tr';
  const alternateCvUrl = sections.resume.pdfUrls[alternateLocale];
  const hasAnyCv = Boolean(sections.resume.pdfUrls.en || sections.resume.pdfUrls.tr);

  const resumeContent = !hasAnyCv
    ? `# ${dict.sections.resume.heading}\n\n${dict.sections.resume.pdfUnavailable}`
    : [
        `# ${dict.sections.resume.heading}`,
        '',
        `- ${isTr ? 'Kurum' : 'Institution'}: ${sections.resume.education.institution[locale]}`,
        `- ${isTr ? 'Program' : 'Program'}: ${sections.resume.education.program[locale]}`,
        `- ${isTr ? 'Durum' : 'Status'}: ${sections.resume.education.status[locale]}`,
        ...(sections.resume.lastUpdated
          ? [`- ${dict.sections.resume.lastUpdatedLabel}: ${sections.resume.lastUpdated}`]
          : []),
        '',
        `## ${dict.sections.resume.pdfHeading}`,
        ...(activeCvUrl
          ? [
              `- ${locale === 'tr' ? dict.sections.resume.turkishPdfLabel : dict.sections.resume.englishPdfLabel}: ${activeCvUrl}`
            ]
          : []),
        ...(alternateCvUrl
          ? [
              `- ${alternateLocale === 'tr' ? dict.sections.resume.turkishPdfLabel : dict.sections.resume.englishPdfLabel}: ${alternateCvUrl}`
            ]
          : []),
        '',
        `## ${dict.sections.resume.contactHeading}`,
        ...contactLines
      ].join('\n');

  const contactReadmeContent = [
    `# ${dict.sections.contact.heading}`,
    '',
    dict.sections.contact.intro,
    '',
    `## ${dict.sections.contact.channelsHeading}`,
    ...contactLines,
    '',
    ...(sections.contact.formspreeEndpoint
      ? [
          `${isTr ? 'İletişim formu' : 'Contact form'}: ${isTr ? 'Etkin' : 'Enabled'} (${sections.contact.formspreeEndpoint})`
        ]
      : [dict.sections.contact.endpointPending])
  ].join('\n');

  return dirNode('/', [
    [
      'profile',
      dirNode('profile', [
        [
          'about.md',
          fileNode(
            'about.md',
            [
              `# ${PROFILE_CONTENT.fullName}`,
              '',
              `${PROFILE_CONTENT.title[locale]} — ${PROFILE_CONTENT.education[locale]}`,
              '',
              ...PROFILE_CONTENT.biography[locale].flatMap((p) => [p, '']),
              `${dict.profile.focusHeading}:`,
              ...PROFILE_CONTENT.focusAreas.map((a) => `- ${a.label[locale]}: ${a.detail[locale]}`),
              '',
              `${dict.profile.linksHeading}:`,
              ...contactLines
            ].join('\n')
          )
        ],
        [
          'education.md',
          fileNode(
            'education.md',
            [
              `# ${dict.sections.resume.educationHeading}`,
              '',
              `- ${isTr ? 'Kurum' : 'Institution'}: ${sections.resume.education.institution[locale]}`,
              `- ${isTr ? 'Program' : 'Program'}: ${sections.resume.education.program[locale]}`,
              `- ${isTr ? 'Durum' : 'Status'}: ${sections.resume.education.status[locale]}`,
              `- ${dict.sections.experience.graduationProjectLabel}: ${sections.resume.education.graduationProject[locale]}`
            ].join('\n')
          )
        ],
        [
          'skills.json',
          fileNode(
            'skills.json',
            JSON.stringify(
              sections.skills.map((g) => ({
                category: g.title[locale],
                note: g.note[locale],
                items: g.items.map((item) => ({
                  name: item.label ? item.label[locale] : item.name,
                  stage: item.stage,
                  projects: item.projectSlugs
                }))
              })),
              null,
              2
            )
          )
        ]
      ])
    ],
    ['projects', dirNode('projects', projectEntries)],
    [
      'open-source',
      dirNode('open-source', [
        [
          'dreamshift.md',
          fileNode(
            'dreamshift.md',
            [
              `# ${dict.sections.openSource.heading} — Dreamshift`,
              '',
              ...sections.openSourceContributions.map((c) => {
                const st = resolveContributionStatus(c, snapshot);
                const statusText = dict.sections.openSource.statusLabels[st.state];
                return `- [${statusText}] ${c.title[locale]} (${c.repoFullName}#${c.prNumber}): ${c.summary[locale]}\n  ${c.prUrl}`;
              })
            ].join('\n')
          )
        ]
      ])
    ],
    [
      'github',
      dirNode('github', [
        [
          'status.json',
          fileNode(
            'status.json',
            JSON.stringify(
              {
                username: snapshot.username,
                syncStatus: snapshot.syncStatus,
                lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
                lastContentChangeAt: snapshot.lastContentChangeAt,
                lastPublishedAt: snapshot.lastPublishedAt,
                stats: snapshot.stats,
                coverage: snapshot.coverage,
                privateActivityStatus: snapshot.privateActivity.status,
                privateStats: snapshot.privateActivity.stats
              },
              null,
              2
            )
          )
        ],
        [
          'repos.json',
          fileNode(
            'repos.json',
            JSON.stringify(
              snapshot.repositories.map((r) => ({
                fullName: r.fullName,
                isOwned: r.isOwned,
                primaryLanguage: r.primaryLanguage,
                stars: r.stargazersCount,
                forks: r.forksCount,
                url: r.htmlUrl
              })),
              null,
              2
            )
          )
        ],
        [
          'activity.json',
          fileNode(
            'activity.json',
            JSON.stringify(
              {
                syncStatus: snapshot.syncStatus,
                lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
                items: snapshot.activity.slice(0, 30)
              },
              null,
              2
            )
          )
        ],
        [
          'commits.json',
          fileNode(
            'commits.json',
            JSON.stringify(
              {
                syncStatus: snapshot.syncStatus,
                trackedCommits: snapshot.stats.trackedCommits,
                commits: snapshot.commits.slice(0, 40)
              },
              null,
              2
            )
          )
        ],
        [
          'pull-requests.json',
          fileNode(
            'pull-requests.json',
            JSON.stringify(
              {
                syncStatus: snapshot.syncStatus,
                merged: snapshot.stats.mergedPullRequests,
                open: snapshot.stats.openPullRequests,
                pullRequests: snapshot.pullRequests.slice(0, 40)
              },
              null,
              2
            )
          )
        ],
        [
          'private-activity.json',
          fileNode(
            'private-activity.json',
            JSON.stringify(
              {
                status: snapshot.privateActivity.status,
                lastSuccessfulSyncAt: snapshot.privateActivity.lastSuccessfulSyncAt,
                projects: snapshot.privateActivity.projects.map((p) => ({
                  projectSlug: p.projectSlug,
                  displayName: p.displayName,
                  commitCount: p.commitCount,
                  approvedHeadlinesCount: p.approvedHeadlinesCount,
                  withheldHeadlinesCount: p.withheldHeadlinesCount,
                  latestCommitAt: p.latestCommitAt,
                  syncStatus: p.syncStatus,
                  backfillComplete: p.backfillComplete,
                  branchesListComplete: p.branchesListComplete
                })),
                stats: snapshot.privateActivity.stats,
                coverage: snapshot.privateActivity.coverage,
                commits: snapshot.privateActivity.commits.slice(0, 8)
              },
              null,
              2
            )
          )
        ]
      ])
    ],
    [
      'experience',
      dirNode('experience', [
        [
          'README.md',
          fileNode(
            'README.md',
            [
              `# ${dict.sections.experience.heading}`,
              '',
              ...sections.experience.flatMap((e) => [
                `## ${e.organization} — ${e.role[locale]}`,
                `${isTr ? 'Tarih' : 'Dates'}: ${e.period[locale]}`,
                e.summary[locale],
                ''
              ]),
              `## ${sections.resume.education.institution[locale]}`,
              `${sections.resume.education.program[locale]} (${sections.resume.education.status[locale]})`,
              `${dict.sections.experience.graduationProjectLabel}: ${sections.resume.education.graduationProject[locale]}`
            ].join('\n')
          )
        ]
      ])
    ],
    [
      'certifications',
      dirNode('certifications', [['README.md', fileNode('README.md', certificationsContent)]])
    ],
    [
      'notes',
      dirNode('notes', [
        [
          'README.md',
          fileNode(
            'README.md',
            `# ${dict.sections.notes.heading}\n\n${dict.sections.notes.emptyState}`
          )
        ]
      ])
    ],
    ['resume', dirNode('resume', [['README.md', fileNode('README.md', resumeContent)]])],
    ['contact', dirNode('contact', [['README.md', fileNode('README.md', contactReadmeContent)]])]
  ]);
}

export const VIRTUAL_FS_ROOTS: Record<Locale, VfsNode> = {
  en: buildVirtualTree(GITHUB_SNAPSHOT, 'en'),
  tr: buildVirtualTree(GITHUB_SNAPSHOT, 'tr')
};

export const VIRTUAL_FS_ROOT: VfsNode = VIRTUAL_FS_ROOTS.en;

export function getVirtualTree(
  locale: Locale = 'en',
  snapshot?: GitHubSnapshot,
  sections?: PortfolioSections
): VfsNode {
  if (
    (!snapshot || snapshot === GITHUB_SNAPSHOT) &&
    (!sections || sections === PORTFOLIO_SECTIONS)
  ) {
    return VIRTUAL_FS_ROOTS[locale];
  }
  return buildVirtualTree(snapshot ?? GITHUB_SNAPSHOT, locale, sections ?? PORTFOLIO_SECTIONS);
}

const OS_ESCAPE_PATTERNS = [
  /^[a-zA-Z]:[\\/]/, // Windows drive prefix (e.g. C:\ or C:/)
  /\\/, // Backslashes / UNC paths
  /\0/, // Null byte
  /^~(?![/]?$)/, // Named home directory (~root)
  /^\/(etc|proc|sys|var|usr|bin|sbin|dev|root|home|Users|Windows)\b/i
];

export function hasDisallowedOsPath(raw: string): boolean {
  const trimmed = raw.trim();
  return OS_ESCAPE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function formatVfsError(
  code: VfsResolutionError['code'],
  target: string,
  locale: Locale
): VfsResolutionError {
  if (locale === 'tr') {
    switch (code) {
      case 'EACCES':
        return {
          ok: false,
          code,
          message: `Erişim reddedildi: "${target}" izole portfolyo sanal dosya sisteminin dışındadır.`
        };
      case 'ENOTDIR':
        return { ok: false, code, message: `Dizin değil: "${target}"` };
      case 'ENOENT':
        return {
          ok: false,
          code,
          message: `Böyle bir sanal dosya veya dizin bulunamadı: "${target}"`
        };
      case 'EISDIR':
        return { ok: false, code, message: `Dizin dosya olarak okunamaz: "${target}"` };
    }
  }
  switch (code) {
    case 'EACCES':
      return {
        ok: false,
        code,
        message: `Access denied: "${target}" is outside the isolated portfolio virtual filesystem.`
      };
    case 'ENOTDIR':
      return { ok: false, code, message: `Not a directory: "${target}"` };
    case 'ENOENT':
      return { ok: false, code, message: `No such virtual file or directory: "${target}"` };
    case 'EISDIR':
      return { ok: false, code, message: `Cannot read directory as file: "${target}"` };
  }
}

/**
 * Resolves a virtual path strictly within root using prototype-safe Map lookups.
 * Allows valid relative navigation (`cd ..`, `.`, `../projects/fip`) while clamping at `/`
 * and explicitly blocking OS paths or escape attempts.
 */
export function resolveVirtualPath(
  cwd: string,
  rawTarget?: string,
  root: VfsNode = VIRTUAL_FS_ROOT,
  locale: Locale = 'en'
): VfsResult {
  const target = (rawTarget ?? '.').trim();

  if (hasDisallowedOsPath(target)) {
    return formatVfsError('EACCES', target, locale);
  }

  const normalizedTarget = target === '~' || target === '~/' ? '/' : target;
  const isAbsolute = normalizedTarget.startsWith('/');
  const baseSegments = isAbsolute ? [] : cwd.split('/').filter(Boolean);
  const targetSegments = normalizedTarget.split('/').filter(Boolean);

  const stack = [...baseSegments];
  for (const seg of targetSegments) {
    if (seg === '.') continue;
    if (seg === '..') {
      if (stack.length > 0) {
        stack.pop();
      }
      continue;
    }
    stack.push(seg);
  }

  let current: VfsNode = root;
  for (const seg of stack) {
    if (current.type !== 'dir') {
      return formatVfsError('ENOTDIR', `/${stack.join('/')}`, locale);
    }
    const next = current.children.get(seg);
    if (!next) {
      return formatVfsError('ENOENT', `/${stack.join('/')}`, locale);
    }
    current = next;
  }

  return {
    ok: true,
    path: stack.length === 0 ? '/' : `/${stack.join('/')}`,
    node: current
  };
}

export function listVirtualDirectory(
  cwd: string,
  target?: string,
  root: VfsNode = VIRTUAL_FS_ROOT,
  locale: Locale = 'en'
): { ok: true; path: string; entries: string[] } | VfsResolutionError {
  const resolved = resolveVirtualPath(cwd, target, root, locale);
  if (!resolved.ok) return resolved;

  if (resolved.node.type === 'file') {
    return { ok: true, path: resolved.path, entries: [resolved.node.name] };
  }

  const entries = Array.from(resolved.node.children.values())
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .map((entry) => (entry.type === 'dir' ? `${entry.name}/` : entry.name));

  return { ok: true, path: resolved.path, entries };
}

export function readVirtualFile(
  cwd: string,
  target: string,
  root: VfsNode = VIRTUAL_FS_ROOT,
  locale: Locale = 'en'
): { ok: true; path: string; content: string } | VfsResolutionError {
  const resolved = resolveVirtualPath(cwd, target, root, locale);
  if (!resolved.ok) return resolved;

  if (resolved.node.type === 'dir') {
    return formatVfsError('EISDIR', resolved.path, locale);
  }

  return { ok: true, path: resolved.path, content: resolved.node.content };
}

export function renderVirtualTree(
  cwd: string,
  target?: string,
  root: VfsNode = VIRTUAL_FS_ROOT,
  locale: Locale = 'en'
): { ok: true; lines: string[] } | VfsResolutionError {
  const resolved = resolveVirtualPath(cwd, target, root, locale);
  if (!resolved.ok) return resolved;

  const lines: string[] = [resolved.path];

  function walk(node: VfsNode, prefix: string): void {
    if (node.type !== 'dir') return;
    const children = Array.from(node.children.values()).sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    children.forEach((child, idx) => {
      const isLast = idx === children.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const suffix = child.type === 'dir' ? '/' : '';
      lines.push(`${prefix}${connector}${child.name}${suffix}`);
      if (child.type === 'dir') {
        walk(child, `${prefix}${isLast ? '    ' : '│   '}`);
      }
    });
  }

  walk(resolved.node, '');
  return { ok: true, lines };
}

export function completeVirtualPath(
  cwd: string,
  partial: string,
  root: VfsNode = VIRTUAL_FS_ROOT
): string[] {
  if (hasDisallowedOsPath(partial)) return [];

  const lastSlash = partial.lastIndexOf('/');
  const dirPart = lastSlash === -1 ? '.' : partial.slice(0, lastSlash + 1);
  const namePrefix = lastSlash === -1 ? partial : partial.slice(lastSlash + 1);

  const resolved = resolveVirtualPath(cwd, dirPart, root);
  if (!resolved.ok || resolved.node.type !== 'dir') return [];

  const basePrefix = lastSlash === -1 ? '' : partial.slice(0, lastSlash + 1);
  return Array.from(resolved.node.children.values())
    .filter((child) => child.name.startsWith(namePrefix))
    .map((child) => `${basePrefix}${child.name}${child.type === 'dir' ? '/' : ''}`)
    .sort();
}
