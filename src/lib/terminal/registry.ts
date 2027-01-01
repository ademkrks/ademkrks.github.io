import { PROFILE_CONTENT } from '#lib/content/profile.ts';
import { PROJECTS, getProjectBySlug } from '#lib/content/projects.ts';
import { PORTFOLIO_SECTIONS, type PortfolioSections } from '#lib/content/sections.ts';
import {
  completeVirtualPath,
  getVirtualTree,
  listVirtualDirectory,
  readVirtualFile,
  renderVirtualTree,
  resolveVirtualPath
} from '#lib/filesystem/vfs.ts';
import {
  GITHUB_SNAPSHOT,
  formatIsoDateShort,
  formatIsoDateTimeUtc,
  getSnapshotFreshness
} from '#lib/github/snapshot.ts';
import { buildUnifiedCommits, isPrivateSyncAvailable } from '#lib/github/combined.ts';
import {
  AUTHORIZED_PRIVATE_PROJECT_SLUGS,
  type AuthorizedPrivateProjectSlug,
  type GitHubSnapshot
} from '#lib/github/schema.ts';
import { localizePath } from '#lib/i18n/locale.ts';
import { THEME_IDS, type Locale, type ThemeId } from '#lib/validation/preferences.ts';

export type OutputLineKind = 'command' | 'output' | 'info' | 'error';

export interface CommandOutputLine {
  kind: OutputLineKind;
  text: string;
}

export interface CommandContext {
  locale: Locale;
  cwd: string;
  history: readonly string[];
  theme: ThemeId;
  motion: boolean;
  githubSnapshot?: GitHubSnapshot;
  sections?: PortfolioSections;
}

export interface CommandResult {
  lines: CommandOutputLine[];
  clear?: boolean;
  nextCwd?: string;
  navigateTo?: string;
  setTheme?: ThemeId;
  setLocale?: Locale;
  setMotion?: boolean;
}

export interface CommandDefinition {
  name: string;
  category: 'navigation' | 'vfs' | 'project' | 'github' | 'system';
  usage: string;
  description: { en: string; tr: string };
  autocomplete?: (args: string[], ctx: Pick<CommandContext, 'cwd'>) => string[];
  execute: (args: string[], ctx: CommandContext) => CommandResult;
}

interface GitSubcommandDef {
  flags: readonly string[];
  description: { en: string; tr: string };
}

const MAX_COMMAND_LENGTH = 256;
const PROJECT_SLUGS = PROJECTS.map((p) => p.slug);

// Prototype-safe Map prevents inherited-property lookups (e.g. "git constructor", "__proto__")
const GIT_SUBCOMMANDS = new Map<string, GitSubcommandDef>([
  [
    'log',
    {
      flags: ['--graph', '--public', '--private', '--all', '--project'],
      description: {
        en: 'Commit history (--public, --private, --all, --project <fip|ciphergroup|milevora>, --graph)',
        tr: 'Commit geçmişi (--public, --private, --all, --project <fip|ciphergroup|milevora>, --graph)'
      }
    }
  ],
  [
    'repos',
    {
      flags: [],
      description: { en: 'Public repositories list', tr: 'Herkese açık repolar listesi' }
    }
  ],
  [
    'prs',
    {
      flags: ['--merged'],
      description: { en: 'Public pull requests', tr: 'Herkese açık pull request kayıtları' }
    }
  ],
  [
    'issues',
    {
      flags: [],
      description: { en: 'Public issues', tr: 'Herkese açık issue kayıtları' }
    }
  ],
  [
    'releases',
    {
      flags: [],
      description: { en: 'Public releases', tr: 'Herkese açık release kayıtları' }
    }
  ],
  [
    'activity',
    {
      flags: [],
      description: {
        en: 'Recent public GitHub activity',
        tr: 'Son herkese açık GitHub aktiviteleri'
      }
    }
  ],
  [
    'stats',
    {
      flags: [],
      description: {
        en: 'Verified public snapshot metrics',
        tr: 'Doğrulanmış public snapshot metrikleri'
      }
    }
  ],
  [
    'calendar',
    {
      flags: [],
      description: { en: 'Public activity calendar', tr: 'Herkese açık aktivite takvimi' }
    }
  ],
  [
    'status',
    {
      flags: [],
      description: { en: 'GitHub sync status', tr: 'GitHub senkronizasyon durumu' }
    }
  ]
]);

function formatGitLogOutput(
  flag: string,
  projectSlug: AuthorizedPrivateProjectSlug | undefined,
  snapshot: GitHubSnapshot,
  locale: Locale
): CommandOutputLine[] {
  const withheldText =
    locale === 'tr'
      ? '[başlık gizlendi] Özel proje geliştirme commiti'
      : '[headline withheld] Private development commit';

  if (flag === '--private' || projectSlug) {
    const priv = snapshot.privateActivity;
    const synced = isPrivateSyncAvailable(snapshot);
    const items = buildUnifiedCommits(snapshot, {
      mode: 'private',
      project: projectSlug
    }).slice(0, 15);

    if (items.length === 0) {
      if (!synced) {
        return [
          {
            kind: 'info',
            text:
              locale === 'tr'
                ? 'Seçili özel proje senkronizasyonu henüz etkinleştirilmedi (commit sayısı: —).'
                : 'Selected private project synchronization is not yet enabled (commit count: —).'
          },
          {
            kind: 'output',
            text:
              locale === 'tr'
                ? 'İzinli projeler: Financial Intelligence Platform (FIP), CipherGroup, Milevora.'
                : 'Authorized allowlist: Financial Intelligence Platform (FIP), CipherGroup, Milevora.'
          }
        ];
      }
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? projectSlug
                ? `"${projectSlug}" özel projesi için mevcut kapsamda doğrulanmış commit kaydı bulunamadı [${priv.status}].`
                : `İzinli özel projeler için mevcut kapsamda doğrulanmış commit kaydı bulunamadı [${priv.status}].`
              : projectSlug
                ? `No verified private commits recorded for "${projectSlug}" in the current coverage window [${priv.status}].`
                : `No verified commits recorded for authorized private projects in the current coverage window [${priv.status}].`
        }
      ];
    }

    return items.map((c) => ({
      kind: 'output' as const,
      text: `${c.shortSha} ${formatIsoDateShort(c.authoredAt)} [private:${c.projectSlug}] ${c.headline ?? withheldText}`
    }));
  }

  if (flag === '--all') {
    const combined = buildUnifiedCommits(snapshot, { mode: 'combined' }).slice(0, 15);
    if (combined.length === 0) {
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? 'Doğrulanmış public veya izinli özel commit kaydı bulunamadı.'
              : 'No verified public or authorized private commits found.'
        }
      ];
    }
    return combined.map((c) => {
      const scopeTag =
        c.scope === 'private' ? `[private:${c.projectSlug}]` : `[public:${c.sourceLabel}]`;
      return {
        kind: 'output' as const,
        text: `${c.shortSha} ${formatIsoDateShort(c.authoredAt)} ${scopeTag} ${c.headline ?? withheldText}`
      };
    });
  }

  // Default, --public, or --graph
  const ownCommits = snapshot.commits.filter((c) => c.isOwnContribution).slice(0, 12);
  if (ownCommits.length === 0) {
    return [
      {
        kind: 'output',
        text:
          locale === 'tr'
            ? 'Doğrulanmış public commit kaydı bulunamadı.'
            : 'No verified public commits found in snapshot.'
      }
    ];
  }
  const isGraph = flag === '--graph';
  return ownCommits.map((c) => {
    const prefix = isGraph ? '* ' : '';
    const scope = c.isExternalRepo ? `[ext:${c.repoFullName}]` : `[${c.repoFullName}]`;
    return {
      kind: 'output' as const,
      text: `${prefix}${c.shortSha} ${formatIsoDateShort(c.authoredAt)} ${scope} ${c.messageHeadline}`
    };
  });
}

function formatGitCommandOutput(
  sub: string,
  flag: string,
  projectSlug: AuthorizedPrivateProjectSlug | undefined,
  snapshot: GitHubSnapshot,
  locale: Locale
): CommandOutputLine[] {
  const freshness = getSnapshotFreshness(snapshot);

  if (sub === 'log' && (flag === '--private' || flag === '--all' || projectSlug)) {
    return formatGitLogOutput(flag, projectSlug, snapshot, locale);
  }

  if (snapshot.syncStatus === 'awaiting_first_sync') {
    return [
      {
        kind: 'info',
        text: `git ${sub}${flag ? ` ${flag}` : ''}`
      },
      {
        kind: 'output',
        text:
          locale === 'tr'
            ? 'Durum: Henüz doğrulanmış ilk public GitHub senkronizasyonu tamamlanmadı (@ademkrks).'
            : 'Status: Awaiting first verified public GitHub synchronization (@ademkrks).'
      }
    ];
  }

  if (sub === 'status') {
    return [
      {
        kind: 'info',
        text:
          locale === 'tr'
            ? `GitHub Senkronizasyon Durumu (@${snapshot.username}) [${freshness}]`
            : `GitHub Sync Status (@${snapshot.username}) [${freshness}]`
      },
      {
        kind: 'output',
        text: `  lastSuccessfulSyncAt : ${formatIsoDateTimeUtc(snapshot.lastSuccessfulSyncAt)}`
      },
      {
        kind: 'output',
        text: `  lastContentChangeAt  : ${formatIsoDateTimeUtc(snapshot.lastContentChangeAt)}`
      },
      {
        kind: 'output',
        text: `  lastPublishedAt      : ${formatIsoDateTimeUtc(snapshot.lastPublishedAt)}`
      },
      {
        kind: 'output',
        text:
          locale === 'tr'
            ? `  Kapsam (Public)      : ${snapshot.coverage.ownedReposScanned} kendi public repo, ${snapshot.coverage.externalReposScanned} dış public repo, ${snapshot.coverage.branchesScanned} branch`
            : `  Coverage (Public)    : ${snapshot.coverage.ownedReposScanned} owned public repos, ${snapshot.coverage.externalReposScanned} external public repos, ${snapshot.coverage.branchesScanned} branches`
      },
      {
        kind: 'output',
        text:
          locale === 'tr'
            ? `  Özel Proje Durumu    : [${snapshot.privateActivity.status}] ${isPrivateSyncAvailable(snapshot) ? `${snapshot.privateActivity.stats.totalCommits} doğrulanmış commit` : '— (henüz senkronize edilmedi)'} (FIP, CipherGroup, Milevora)`
            : `  Private Allowlist    : [${snapshot.privateActivity.status}] ${isPrivateSyncAvailable(snapshot) ? `${snapshot.privateActivity.stats.totalCommits} verified commits` : '— (not yet synchronized)'} (FIP, CipherGroup, Milevora)`
      }
    ];
  }

  if (sub === 'log') {
    return formatGitLogOutput(flag, projectSlug, snapshot, locale);
  }

  if (sub === 'repos') {
    if (snapshot.repositories.length === 0) {
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? 'Doğrulanmış herkese açık repository bulunamadı.'
              : 'No verified public repositories found.'
        }
      ];
    }
    return snapshot.repositories.slice(0, 15).map((r) => {
      const tag = r.isOwned ? '[owned]' : '[external]';
      const lang = r.primaryLanguage ?? '—';
      return {
        kind: 'output' as const,
        text: `${tag.padEnd(11)} ${r.fullName} (${lang}) ★${r.stargazersCount} ⑂${r.forksCount}`
      };
    });
  }

  if (sub === 'prs') {
    const mergedOnly = flag === '--merged';
    const prs = snapshot.pullRequests
      .filter((p) => p.isOwnContribution && (!mergedOnly || p.state === 'merged'))
      .slice(0, 15);
    if (prs.length === 0) {
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? mergedOnly
                ? 'Doğrulanmış merge edilmiş public pull request bulunamadı.'
                : 'Doğrulanmış public pull request bulunamadı.'
              : mergedOnly
                ? 'No verified merged public pull requests found.'
                : 'No verified public pull requests found.'
        }
      ];
    }
    return prs.map((p) => ({
      kind: 'output' as const,
      text: `[${p.state.toUpperCase().padEnd(6)}] ${p.repoFullName}#${p.number} (${formatIsoDateShort(p.mergedAt ?? p.updatedAt)}) ${p.title}`
    }));
  }

  if (sub === 'issues') {
    const issues = snapshot.issues.filter((i) => i.isOwnContribution).slice(0, 12);
    if (issues.length === 0) {
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? 'Doğrulanmış public issue kaydı bulunamadı.'
              : 'No verified public issues found in snapshot.'
        }
      ];
    }
    return issues.map((i) => ({
      kind: 'output' as const,
      text: `[${i.state.toUpperCase().padEnd(6)}] ${i.repoFullName}#${i.number} ${i.title}`
    }));
  }

  if (sub === 'releases') {
    if (snapshot.releases.length === 0) {
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? 'Doğrulanmış public release kaydı bulunamadı.'
              : 'No verified public releases found in snapshot.'
        }
      ];
    }
    return snapshot.releases.slice(0, 12).map((rel) => ({
      kind: 'output' as const,
      text: `${rel.tagName} (${formatIsoDateShort(rel.publishedAt)}) ${rel.repoFullName} — ${rel.name}`
    }));
  }

  if (sub === 'activity') {
    const recent = snapshot.activity.slice(0, 12);
    if (recent.length === 0) {
      return [
        {
          kind: 'output',
          text:
            locale === 'tr'
              ? 'Doğrulanmış son public aktivite bulunamadı.'
              : 'No verified recent public activity found.'
        }
      ];
    }
    return recent.map((a) => ({
      kind: 'output' as const,
      text: `[${a.type.padEnd(9)}] ${formatIsoDateShort(a.occurredAt)} ${a.repoFullName} ${a.ref} — ${a.title}`
    }));
  }

  if (sub === 'stats') {
    const s = snapshot.stats;
    const langs =
      s.topLanguages.map((l) => `${l.name} ${l.percentage}%`).join(', ') ||
      (locale === 'tr' ? 'Veri yok' : 'No data');
    return [
      {
        kind: 'info',
        text:
          locale === 'tr'
            ? `Doğrulanmış Public GitHub İstatistikleri (@${snapshot.username})`
            : `Verified Public GitHub Stats (@${snapshot.username})`
      },
      {
        kind: 'output',
        text: `  Owned public repos : ${s.ownedPublicRepos} | External repos : ${s.externalPublicRepos}`
      },
      {
        kind: 'output',
        text: `  Tracked commits    : ${s.trackedCommits} | Merged PRs : ${s.mergedPullRequests} | Open PRs : ${s.openPullRequests}`
      },
      {
        kind: 'output',
        text: `  Issues : ${s.totalIssues} | Releases : ${s.totalReleases} | Stars : ${s.totalStars} | Forks : ${s.totalForks}`
      },
      {
        kind: 'output',
        text: `  Languages          : ${langs}`
      }
    ];
  }

  // calendar
  const cal = snapshot.calendar;
  const activeDays = cal.days.filter((d) => d.count > 0);
  const recentWeeks = cal.days.slice(-28);
  const glyphs = ['.', ':', '+', '#', '@'];
  const spark = recentWeeks.map((d) => glyphs[d.level] ?? '.').join('');
  return [
    {
      kind: 'info',
      text:
        locale === 'tr'
          ? `Doğrulanmış Public Aktivite Takvimi (${cal.startDate} .. ${cal.endDate})`
          : `Verified Public Activity Calendar (${cal.startDate} .. ${cal.endDate})`
    },
    {
      kind: 'output',
      text:
        locale === 'tr'
          ? `  Toplam doğrulanmış public kayıt: ${cal.totalPublicEvents} (${activeDays.length} aktif gün)`
          : `  Total verified public records: ${cal.totalPublicEvents} (${activeDays.length} active days)`
    },
    {
      kind: 'output',
      text: `  Last 28d [${spark}]  (. 0, : low, + med, # high, @ peak)`
    }
  ];
}

function navCommand(
  name: string,
  basePath: string,
  description: { en: string; tr: string },
  extraLines?: (ctx: CommandContext) => CommandOutputLine[]
): CommandDefinition {
  return {
    name,
    category: 'navigation',
    usage: name,
    description,
    execute(args, ctx) {
      if (args.length > 0) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Hata: "${name}" komutu ek argüman kabul etmez. Kullanım: ${name}`
                  : `Error: "${name}" does not accept arguments. Usage: ${name}`
            }
          ]
        };
      }
      const target = localizePath(basePath, ctx.locale);
      return {
        navigateTo: target,
        lines: extraLines
          ? extraLines(ctx)
          : [
              {
                kind: 'info',
                text:
                  ctx.locale === 'tr' ? `Yönlendiriliyor -> ${target}` : `Navigating -> ${target}`
              }
            ]
      };
    }
  };
}

export const COMMAND_REGISTRY: readonly CommandDefinition[] = [
  {
    name: 'help',
    category: 'navigation',
    usage: 'help [command]',
    description: {
      en: 'List all available portfolio commands or inspect a command',
      tr: 'Tüm portfolyo komutlarını listele veya bir komutu incele'
    },
    autocomplete: (args) => {
      const prefix = (args[0] ?? '').toLowerCase();
      return COMMAND_REGISTRY.map((c) => c.name).filter((n) => n.startsWith(prefix));
    },
    execute(args, ctx) {
      if (args.length > 1) {
        return {
          lines: [
            {
              kind: 'error',
              text: ctx.locale === 'tr' ? 'Kullanım: help [komut]' : 'Usage: help [command]'
            }
          ]
        };
      }
      if (args.length === 1) {
        const name = (args[0] ?? '').toLowerCase();
        const found = COMMAND_REGISTRY.find((c) => c.name === name);
        if (!found) {
          return {
            lines: [
              {
                kind: 'error',
                text:
                  ctx.locale === 'tr'
                    ? `Bilinmeyen komut: "${name}".`
                    : `Unknown command: "${name}".`
              }
            ]
          };
        }
        return {
          lines: [
            { kind: 'info', text: `${found.usage}` },
            { kind: 'output', text: `  ${found.description[ctx.locale]}` }
          ]
        };
      }

      const groups: Array<{ key: CommandDefinition['category']; title: string }> = [
        { key: 'navigation', title: ctx.locale === 'tr' ? 'Navigasyon' : 'Navigation' },
        { key: 'vfs', title: ctx.locale === 'tr' ? 'Sanal Dosya Sistemi' : 'Virtual Filesystem' },
        { key: 'project', title: ctx.locale === 'tr' ? 'Proje İnceleme' : 'Project Inspection' },
        { key: 'github', title: 'GitHub' },
        { key: 'system', title: ctx.locale === 'tr' ? 'Sistem Tercihleri' : 'System Preferences' }
      ];

      const lines: CommandOutputLine[] = [];
      for (const group of groups) {
        const cmds = COMMAND_REGISTRY.filter((c) => c.category === group.key)
          .map((c) => c.name)
          .join(', ');
        lines.push({ kind: 'info', text: `[${group.title}]` });
        lines.push({ kind: 'output', text: `  ${cmds}` });
      }
      lines.push({
        kind: 'output',
        text:
          ctx.locale === 'tr'
            ? 'İpucu: Tab ile tamamlayın, Ctrl+K ile komut paletini açın, Ctrl+L ile temizleyin.'
            : 'Tip: Press Tab to autocomplete, Ctrl+K for command palette, Ctrl+L to clear.'
      });
      return { lines };
    }
  },
  navCommand(
    'whoami',
    '/',
    {
      en: 'Display profile identity and navigate home',
      tr: 'Profil kimliğini göster ve ana ekrana dön'
    },
    (ctx) => {
      const sections = ctx.sections ?? PORTFOLIO_SECTIONS;
      const lines: CommandOutputLine[] = [
        {
          kind: 'info',
          text: `${PROFILE_CONTENT.fullName} — ${PROFILE_CONTENT.title[ctx.locale]} (${PROFILE_CONTENT.education[ctx.locale]})`
        },
        {
          kind: 'output',
          text: PROFILE_CONTENT.biography[ctx.locale][0] ?? ''
        },
        {
          kind: 'output',
          text: PROFILE_CONTENT.biography[ctx.locale][2] ?? ''
        },
        {
          kind: 'output',
          text: [
            sections.contact.portfolioUrl,
            sections.contact.githubUrl,
            ...(sections.contact.linkedinUrl ? [sections.contact.linkedinUrl] : []),
            ...(sections.contact.email ? [sections.contact.email] : [])
          ].join(' | ')
        }
      ];
      return lines;
    }
  ),
  navCommand('about', '/', { en: 'Open profile overview', tr: 'Profil özetini aç' }),
  navCommand('projects', '/projects/', {
    en: 'Browse all 13 portfolio projects across 3 categories',
    tr: '3 kategorideki 13 portfolyo projesini listele'
  }),
  navCommand('opensource', '/open-source/', {
    en: 'Inspect verified open-source contributions (Dreamshift)',
    tr: 'Doğrulanmış açık kaynak katkılarını incele (Dreamshift)'
  }),
  navCommand('skills', '/skills/', {
    en: 'Open technical skills matrix',
    tr: 'Teknik yetenekleri aç'
  }),
  navCommand('experience', '/experience/', {
    en: 'Open experience timeline',
    tr: 'Deneyim bölümünü aç'
  }),
  navCommand(
    'education',
    '/resume/',
    { en: 'View education summary', tr: 'Eğitim bilgisini görüntüle' },
    (ctx) => [
      {
        kind: 'output',
        text: `${PORTFOLIO_SECTIONS.resume.education.institution[ctx.locale]} — ${PORTFOLIO_SECTIONS.resume.education.program[ctx.locale]} (${PORTFOLIO_SECTIONS.resume.education.status[ctx.locale]})`
      }
    ]
  ),
  navCommand(
    'certifications',
    '/certifications/',
    {
      en: 'Open certifications records',
      tr: 'Sertifikalar bölümünü aç'
    },
    (ctx) => {
      const sections = ctx.sections ?? PORTFOLIO_SECTIONS;
      const target = localizePath('/certifications/', ctx.locale);
      if (sections.certifications.length === 0) {
        return [
          {
            kind: 'info',
            text: ctx.locale === 'tr' ? `Yönlendiriliyor -> ${target}` : `Navigating -> ${target}`
          },
          {
            kind: 'output',
            text:
              ctx.locale === 'tr'
                ? 'Henüz sertifika kaydı yayımlanmadı.'
                : 'No certifications have been published yet.'
          }
        ];
      }
      return [
        {
          kind: 'info',
          text:
            ctx.locale === 'tr'
              ? `Sertifikalar (${sections.certifications.length}) -> ${target}`
              : `Certifications (${sections.certifications.length}) -> ${target}`
        },
        ...sections.certifications.map((cert) => ({
          kind: 'output' as const,
          text: cert.issuedDate
            ? `  - ${cert.title[ctx.locale]} (${cert.issuer} · ${cert.issuedDate})`
            : `  - ${cert.title[ctx.locale]} (${cert.issuer})`
        }))
      ];
    }
  ),
  navCommand('notes', '/notes/', {
    en: 'Open engineering notes',
    tr: 'Mühendislik notlarını aç'
  }),
  navCommand(
    'contact',
    '/contact/',
    {
      en: 'Open contact form and channels',
      tr: 'İletişim formunu ve kanallarını aç'
    },
    (ctx) => {
      const sections = ctx.sections ?? PORTFOLIO_SECTIONS;
      const target = localizePath('/contact/', ctx.locale);
      const lines: CommandOutputLine[] = [
        {
          kind: 'info',
          text:
            ctx.locale === 'tr'
              ? `İletişim kanalları -> ${target}`
              : `Contact channels -> ${target}`
        },
        { kind: 'output', text: `  GitHub    : ${sections.contact.githubUrl}` },
        { kind: 'output', text: `  Portfolio : ${sections.contact.portfolioUrl}` }
      ];
      if (sections.contact.email) {
        lines.push({
          kind: 'output',
          text: `  ${ctx.locale === 'tr' ? 'E-posta  ' : 'Email    '} : ${sections.contact.email}`
        });
      }
      if (sections.contact.linkedinUrl) {
        lines.push({
          kind: 'output',
          text: `  LinkedIn  : ${sections.contact.linkedinUrl}`
        });
      }
      if (sections.contact.formspreeEndpoint) {
        lines.push({
          kind: 'output',
          text:
            ctx.locale === 'tr'
              ? '  Formspree : etkin (iletişim formu aktif)'
              : '  Formspree : enabled (contact form active)'
        });
      } else {
        lines.push({
          kind: 'output',
          text:
            ctx.locale === 'tr'
              ? '  Formspree : yapılandırılmadı (lütfen doğrudan e-posta kullanın)'
              : '  Formspree : unconfigured (please use direct email)'
        });
      }
      return lines;
    }
  ),
  navCommand(
    'resume',
    '/resume/',
    {
      en: 'Open CV / Resume view',
      tr: 'CV / Özgeçmiş görünümünü aç'
    },
    (ctx) => {
      const sections = ctx.sections ?? PORTFOLIO_SECTIONS;
      const target = localizePath('/resume/', ctx.locale);
      const activePdf = sections.resume.pdfUrls[ctx.locale];
      const otherLocale: Locale = ctx.locale === 'tr' ? 'en' : 'tr';
      const otherPdf = sections.resume.pdfUrls[otherLocale];
      const lines: CommandOutputLine[] = [
        {
          kind: 'info',
          text: ctx.locale === 'tr' ? `CV / Özgeçmiş -> ${target}` : `CV / Resume -> ${target}`
        }
      ];
      if (!activePdf && !otherPdf) {
        lines.push({
          kind: 'output',
          text:
            ctx.locale === 'tr'
              ? 'CV PDF dosyaları henüz yüklenmedi.'
              : 'CV PDF files have not been uploaded yet.'
        });
        return lines;
      }
      if (activePdf) {
        lines.push({
          kind: 'output',
          text: `  [${ctx.locale.toUpperCase()}] ${activePdf}`
        });
      }
      if (otherPdf) {
        lines.push({
          kind: 'output',
          text: `  [${otherLocale.toUpperCase()}] ${otherPdf}`
        });
      }
      if (sections.resume.lastUpdated) {
        lines.push({
          kind: 'output',
          text:
            ctx.locale === 'tr'
              ? `  Son güncelleme: ${sections.resume.lastUpdated}`
              : `  Last updated: ${sections.resume.lastUpdated}`
        });
      }
      return lines;
    }
  ),
  navCommand('github', '/github/', {
    en: 'Open public GitHub activity view',
    tr: 'GitHub aktivite görünümünü aç'
  }),

  // Virtual Filesystem commands
  {
    name: 'pwd',
    category: 'vfs',
    usage: 'pwd',
    description: {
      en: 'Print current virtual working directory',
      tr: 'Mevcut sanal çalışma dizinini yazdır'
    },
    execute(args, ctx) {
      if (args.length > 0) {
        return {
          lines: [
            {
              kind: 'error',
              text: ctx.locale === 'tr' ? 'Kullanım: pwd' : 'Usage: pwd'
            }
          ]
        };
      }
      return { lines: [{ kind: 'output', text: ctx.cwd }] };
    }
  },
  {
    name: 'ls',
    category: 'vfs',
    usage: 'ls [path]',
    description: {
      en: 'List files and directories in the isolated virtual filesystem',
      tr: 'İzole sanal dosya sistemindeki dosya ve klasörleri listele'
    },
    autocomplete: (args, ctx) => completeVirtualPath(ctx.cwd, args[0] ?? ''),
    execute(args, ctx) {
      if (args.length > 1) {
        return {
          lines: [
            { kind: 'error', text: ctx.locale === 'tr' ? 'Kullanım: ls [yol]' : 'Usage: ls [path]' }
          ]
        };
      }
      const vfsRoot = getVirtualTree(ctx.locale, ctx.githubSnapshot, ctx.sections);
      const res = listVirtualDirectory(ctx.cwd, args[0], vfsRoot, ctx.locale);
      if (!res.ok) {
        return { lines: [{ kind: 'error', text: res.message }] };
      }
      return {
        lines: [
          {
            kind: 'output',
            text: res.entries.join('   ') || (ctx.locale === 'tr' ? '(boş)' : '(empty)')
          }
        ]
      };
    }
  },
  {
    name: 'cd',
    category: 'vfs',
    usage: 'cd [path]',
    description: {
      en: 'Change virtual directory (supports cd .. within virtual root)',
      tr: 'Sanal dizin değiştir (sanal kök içinde cd .. desteklenir)'
    },
    autocomplete: (args, ctx) => completeVirtualPath(ctx.cwd, args[0] ?? ''),
    execute(args, ctx) {
      if (args.length > 1) {
        return {
          lines: [
            { kind: 'error', text: ctx.locale === 'tr' ? 'Kullanım: cd [yol]' : 'Usage: cd [path]' }
          ]
        };
      }
      const target = args[0] ?? '/';
      const vfsRoot = getVirtualTree(ctx.locale, ctx.githubSnapshot, ctx.sections);
      const resolved = resolveVirtualPath(ctx.cwd, target, vfsRoot, ctx.locale);
      if (!resolved.ok) {
        return { lines: [{ kind: 'error', text: resolved.message }] };
      }
      if (resolved.node.type !== 'dir') {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Dizin değil: "${resolved.path}"`
                  : `Not a directory: "${resolved.path}"`
            }
          ]
        };
      }
      return {
        nextCwd: resolved.path,
        lines: [{ kind: 'info', text: resolved.path }]
      };
    }
  },
  {
    name: 'tree',
    category: 'vfs',
    usage: 'tree [path]',
    description: {
      en: 'Render virtual directory hierarchy',
      tr: 'Sanal dizin ağacını görüntüle'
    },
    autocomplete: (args, ctx) => completeVirtualPath(ctx.cwd, args[0] ?? ''),
    execute(args, ctx) {
      if (args.length > 1) {
        return {
          lines: [
            {
              kind: 'error',
              text: ctx.locale === 'tr' ? 'Kullanım: tree [yol]' : 'Usage: tree [path]'
            }
          ]
        };
      }
      const vfsRoot = getVirtualTree(ctx.locale, ctx.githubSnapshot, ctx.sections);
      const res = renderVirtualTree(ctx.cwd, args[0], vfsRoot, ctx.locale);
      if (!res.ok) {
        return { lines: [{ kind: 'error', text: res.message }] };
      }
      return {
        lines: res.lines.map((text) => ({ kind: 'output' as const, text }))
      };
    }
  },
  {
    name: 'cat',
    category: 'vfs',
    usage: 'cat <file>',
    description: {
      en: 'Print contents of an allowed virtual file',
      tr: 'İzin verilen sanal bir dosyanın içeriğini görüntüle'
    },
    autocomplete: (args, ctx) => completeVirtualPath(ctx.cwd, args[0] ?? ''),
    execute(args, ctx) {
      if (args.length !== 1 || !args[0]) {
        return {
          lines: [
            {
              kind: 'error',
              text: ctx.locale === 'tr' ? 'Kullanım: cat <dosya>' : 'Usage: cat <file>'
            }
          ]
        };
      }
      const vfsRoot = getVirtualTree(ctx.locale, ctx.githubSnapshot, ctx.sections);
      const res = readVirtualFile(ctx.cwd, args[0], vfsRoot, ctx.locale);
      if (!res.ok) {
        return { lines: [{ kind: 'error', text: res.message }] };
      }
      return {
        lines: res.content.split('\n').map((text) => ({ kind: 'output' as const, text }))
      };
    }
  },

  // Project inspection
  {
    name: 'inspect',
    category: 'project',
    usage: 'inspect <project-slug> [--architecture]',
    description: {
      en: 'Inspect a portfolio project and optionally jump to its architecture diagram',
      tr: 'Bir portfolyo projesini incele ve opsiyonel olarak mimari diyagramına geç'
    },
    autocomplete(args) {
      if (args.length <= 1) {
        const prefix = (args[0] ?? '').toLowerCase();
        return PROJECT_SLUGS.filter((s) => s.startsWith(prefix));
      }
      if (args.length === 2) {
        const prefix = (args[1] ?? '').toLowerCase();
        return ['--architecture'].filter((f) => f.startsWith(prefix));
      }
      return [];
    },
    execute(args, ctx) {
      const slug = (args[0] ?? '').toLowerCase();
      const flag = (args[1] ?? '').toLowerCase();

      if (!slug || args.length > 2) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Kullanım: inspect <proje> [--architecture]. Projeler: ${PROJECT_SLUGS.join(', ')}`
                  : `Usage: inspect <project> [--architecture]. Projects: ${PROJECT_SLUGS.join(', ')}`
            }
          ]
        };
      }

      if (flag && flag !== '--architecture') {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Geçersiz bayrak "${flag}". Desteklenen: --architecture`
                  : `Invalid flag "${flag}". Supported: --architecture`
            }
          ]
        };
      }

      const project = getProjectBySlug(slug);
      if (!project) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Proje bulunamadı: "${slug}". Geçerli projeler: ${PROJECT_SLUGS.join(', ')}`
                  : `Project not found: "${slug}". Valid projects: ${PROJECT_SLUGS.join(', ')}`
            }
          ]
        };
      }

      const baseRoute = localizePath(`/projects/${project.slug}/`, ctx.locale);
      const target = flag === '--architecture' ? `${baseRoute}#architecture` : baseRoute;

      const lines: CommandOutputLine[] = [
        { kind: 'info', text: `${project.name} [${project.status}]` },
        { kind: 'output', text: project.shortDescription[ctx.locale] }
      ];

      if (flag === '--architecture') {
        lines.push({
          kind: 'info',
          text: project.architecture
            ? ctx.locale === 'tr'
              ? `Mimari görünümü açılıyor (${project.architecture.nodes.length} bileşen)...`
              : `Opening architecture inspector (${project.architecture.nodes.length} components)...`
            : ctx.locale === 'tr'
              ? 'Bu proje için henüz doğrulanmış mimari diyagramı bulunmuyor.'
              : 'No verified architecture diagram published for this project yet.'
        });
      }

      return { navigateTo: target, lines };
    }
  },

  // GitHub commands backed by verified public & authorized private snapshot
  {
    name: 'git',
    category: 'github',
    usage:
      'git <log|repos|prs|issues|releases|activity|stats|calendar|status> [--graph|--public|--private|--all|--project <fip|ciphergroup|milevora>|--merged]',
    description: {
      en: 'Query verified public and authorized private GitHub portfolio data (read-only)',
      tr: 'Doğrulanmış herkese açık ve izinli özel GitHub portfolyo verilerini sorgula (salt okunur)'
    },
    autocomplete(args) {
      const subNames = Array.from(GIT_SUBCOMMANDS.keys());
      if (args.length <= 1) {
        const prefix = (args[0] ?? '').toLowerCase();
        return subNames.filter((s) => s.startsWith(prefix));
      }
      if (args.length === 2) {
        const sub = (args[0] ?? '').toLowerCase();
        const prefix = (args[1] ?? '').toLowerCase();
        const def = GIT_SUBCOMMANDS.get(sub);
        if (!def) return [];
        return def.flags.filter((f) => f.startsWith(prefix));
      }
      if (args.length === 3) {
        const sub = (args[0] ?? '').toLowerCase();
        const flag = (args[1] ?? '').toLowerCase();
        const prefix = (args[2] ?? '').toLowerCase();
        if (sub === 'log' && flag === '--project') {
          return [...AUTHORIZED_PRIVATE_PROJECT_SLUGS].filter((slug) => slug.startsWith(prefix));
        }
      }
      return [];
    },
    execute(args, ctx) {
      const sub = (args[0] ?? '').toLowerCase();
      const flag = (args[1] ?? '').toLowerCase();
      const extra = (args[2] ?? '').toLowerCase();
      const def = GIT_SUBCOMMANDS.get(sub);
      const validSubNames = Array.from(GIT_SUBCOMMANDS.keys());

      if (!sub || !def || args.length > 3) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Kullanım: git <${validSubNames.join('|')}>`
                  : `Usage: git <${validSubNames.join('|')}>`
            }
          ]
        };
      }

      if (flag && !def.flags.includes(flag)) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `"git ${sub}" için geçersiz bayrak: "${flag}".`
                  : `Invalid flag "${flag}" for "git ${sub}".`
            }
          ]
        };
      }

      let projectSlug: AuthorizedPrivateProjectSlug | undefined;
      if (sub === 'log' && flag === '--project') {
        if (
          args.length !== 3 ||
          !(AUTHORIZED_PRIVATE_PROJECT_SLUGS as readonly string[]).includes(extra)
        ) {
          return {
            lines: [
              {
                kind: 'error',
                text:
                  ctx.locale === 'tr'
                    ? `Geçersiz veya eksik proje. İzinli projeler: ${AUTHORIZED_PRIVATE_PROJECT_SLUGS.join(', ')}. Kullanım: git log --project <fip|ciphergroup|milevora>`
                    : `Invalid or missing project. Authorized projects: ${AUTHORIZED_PRIVATE_PROJECT_SLUGS.join(', ')}. Usage: git log --project <fip|ciphergroup|milevora>`
              }
            ]
          };
        }
        projectSlug = extra as AuthorizedPrivateProjectSlug;
      } else if (args.length > 2) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `"git ${sub}" komutu beklenmeyen ek argüman içeriyor.`
                  : `Unexpected extra arguments for "git ${sub}".`
            }
          ]
        };
      }

      const snapshot = ctx.githubSnapshot ?? GITHUB_SNAPSHOT;
      let target = localizePath('/github/', ctx.locale);
      if (sub === 'log') {
        if (projectSlug) {
          target = `${target}#mode=private&project=${projectSlug}`;
        } else if (flag === '--private') {
          target = `${target}#mode=private`;
        } else if (flag === '--all') {
          target = `${target}#mode=combined`;
        } else if (flag === '--public') {
          target = `${target}#mode=public`;
        }
      }

      return {
        navigateTo: target,
        lines: formatGitCommandOutput(sub, flag, projectSlug, snapshot, ctx.locale)
      };
    }
  },

  // System preference commands
  {
    name: 'theme',
    category: 'system',
    usage: 'theme [sage|amber|slate|graphite|ivory]',
    description: {
      en: 'Show current theme or switch between the five TUI themes',
      tr: 'Mevcut temayı göster veya beş TUI teması arasında geçiş yap'
    },
    autocomplete: (args) => {
      const prefix = (args[0] ?? '').toLowerCase();
      return [...THEME_IDS].filter((t) => t.startsWith(prefix));
    },
    execute(args, ctx) {
      if (args.length === 0) {
        return {
          lines: [
            {
              kind: 'output',
              text:
                ctx.locale === 'tr'
                  ? `Aktif tema: ${ctx.theme}. Mevcut temalar: ${THEME_IDS.join(', ')}`
                  : `Active theme: ${ctx.theme}. Available: ${THEME_IDS.join(', ')}`
            }
          ]
        };
      }
      if (args.length > 1) {
        return {
          lines: [{ kind: 'error', text: `Usage: theme [${THEME_IDS.join('|')}]` }]
        };
      }
      const next = (args[0] ?? '').toLowerCase();
      if (!(THEME_IDS as readonly string[]).includes(next)) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr'
                  ? `Geçersiz tema "${next}". Geçerli temalar: ${THEME_IDS.join(', ')}`
                  : `Invalid theme "${next}". Valid themes: ${THEME_IDS.join(', ')}`
            }
          ]
        };
      }
      return {
        setTheme: next as ThemeId,
        lines: [
          {
            kind: 'info',
            text: ctx.locale === 'tr' ? `Tema değiştirildi: ${next}` : `Theme set to: ${next}`
          }
        ]
      };
    }
  },
  {
    name: 'lang',
    category: 'system',
    usage: 'lang <en|tr>',
    description: {
      en: 'Switch interface language between English and Turkish',
      tr: 'Arayüz dilini İngilizce ve Türkçe arasında değiştir'
    },
    autocomplete: (args) => {
      const prefix = (args[0] ?? '').toLowerCase();
      return ['en', 'tr'].filter((l) => l.startsWith(prefix));
    },
    execute(args, ctx) {
      const target = (args[0] ?? '').toLowerCase();
      if (args.length !== 1 || (target !== 'en' && target !== 'tr')) {
        return {
          lines: [
            {
              kind: 'error',
              text: ctx.locale === 'tr' ? 'Kullanım: lang en | lang tr' : 'Usage: lang en | lang tr'
            }
          ]
        };
      }
      return {
        setLocale: target,
        lines: [
          {
            kind: 'info',
            text: target === 'tr' ? 'Dil değiştirildi: TR' : 'Language set to: EN'
          }
        ]
      };
    }
  },
  {
    name: 'anim',
    category: 'system',
    usage: 'anim <on|off>',
    description: {
      en: 'Start or completely halt the Binary Rain background animation',
      tr: 'Binary Rain arka plan animasyonunu başlat veya tamamen durdur'
    },
    autocomplete: (args) => {
      const prefix = (args[0] ?? '').toLowerCase();
      return ['on', 'off'].filter((m) => m.startsWith(prefix));
    },
    execute(args, ctx) {
      const arg = (args[0] ?? '').toLowerCase();
      if (args.length !== 1 || (arg !== 'on' && arg !== 'off')) {
        return {
          lines: [
            {
              kind: 'error',
              text:
                ctx.locale === 'tr' ? 'Kullanım: anim on | anim off' : 'Usage: anim on | anim off'
            }
          ]
        };
      }
      const enabled = arg === 'on';
      return {
        setMotion: enabled,
        lines: [
          {
            kind: 'info',
            text:
              ctx.locale === 'tr'
                ? `Binary Rain animasyonu: ${enabled ? 'açık' : 'kapalı'}`
                : `Binary Rain animation: ${enabled ? 'on' : 'off'}`
          }
        ]
      };
    }
  },
  {
    name: 'clear',
    category: 'system',
    usage: 'clear',
    description: {
      en: 'Clear terminal output history (shortcut: Ctrl+L)',
      tr: 'Terminal çıktı ekranını temizle (kısayol: Ctrl+L)'
    },
    execute(args, ctx) {
      if (args.length > 0) {
        return {
          lines: [{ kind: 'error', text: ctx.locale === 'tr' ? 'Kullanım: clear' : 'Usage: clear' }]
        };
      }
      return { clear: true, lines: [] };
    }
  },
  {
    name: 'history',
    category: 'system',
    usage: 'history',
    description: {
      en: 'Show recent terminal command history',
      tr: 'Son terminal komut geçmişini göster'
    },
    execute(args, ctx) {
      if (args.length > 0) {
        return {
          lines: [
            { kind: 'error', text: ctx.locale === 'tr' ? 'Kullanım: history' : 'Usage: history' }
          ]
        };
      }
      if (ctx.history.length === 0) {
        return {
          lines: [
            {
              kind: 'output',
              text: ctx.locale === 'tr' ? '(komut geçmişi boş)' : '(command history is empty)'
            }
          ]
        };
      }
      return {
        lines: ctx.history.map((cmd, idx) => ({
          kind: 'output' as const,
          text: `${String(idx + 1).padStart(3, ' ')}  ${cmd}`
        }))
      };
    }
  }
];

export function tokenizeCommand(raw: string): string[] {
  return raw.trim().split(/\s+/).filter(Boolean);
}

export function executeCommand(rawInput: string, ctx: CommandContext): CommandResult {
  try {
    if (typeof rawInput !== 'string') {
      return {
        lines: [
          {
            kind: 'error',
            text: ctx.locale === 'tr' ? 'Geçersiz komut girdisi.' : 'Malformed command input.'
          }
        ]
      };
    }

    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { lines: [] };
    }

    if (trimmed.length > MAX_COMMAND_LENGTH) {
      return {
        lines: [
          {
            kind: 'error',
            text:
              ctx.locale === 'tr'
                ? `Komut maksimum ${MAX_COMMAND_LENGTH} karakter sınırını aşıyor.`
                : `Command exceeds maximum length of ${MAX_COMMAND_LENGTH} characters.`
          }
        ]
      };
    }

    const tokens = tokenizeCommand(trimmed);
    const rawCmd = (tokens[0] ?? '').toLowerCase();
    const args = tokens.slice(1);

    if (rawCmd === '?') {
      const helpCmd = COMMAND_REGISTRY.find((c) => c.name === 'help');
      return helpCmd ? helpCmd.execute(args, ctx) : { lines: [] };
    }

    const def = COMMAND_REGISTRY.find((c) => c.name === rawCmd);
    if (!def) {
      return {
        lines: [
          {
            kind: 'error',
            text:
              ctx.locale === 'tr'
                ? `Komut bulunamadı: "${rawCmd}". Kullanılabilir komutlar için "help" yazın.`
                : `Command not found: "${rawCmd}". Type "help" to list available commands.`
          }
        ]
      };
    }

    return def.execute(args, ctx);
  } catch {
    return {
      lines: [
        {
          kind: 'error',
          text:
            ctx.locale === 'tr'
              ? 'Komut çalıştırılırken beklenmeyen bir hata oluştu.'
              : 'An unexpected error occurred while executing the command.'
        }
      ]
    };
  }
}

export interface AutocompleteResult {
  completed: string | null;
  candidates: string[];
}

export function autocompleteInput(rawInput: string, cwd: string): AutocompleteResult {
  try {
    if (typeof rawInput !== 'string') {
      return { completed: null, candidates: [] };
    }

    const hasTrailingSpace = /\s$/.test(rawInput);
    const trimmed = rawInput.trim();

    if (!trimmed) {
      return { completed: null, candidates: COMMAND_REGISTRY.map((c) => c.name) };
    }

    const tokens = trimmed.split(/\s+/);
    const cmdName = (tokens[0] ?? '').toLowerCase();

    if (tokens.length === 1 && !hasTrailingSpace) {
      const matches = COMMAND_REGISTRY.map((c) => c.name).filter((n) => n.startsWith(cmdName));
      if (matches.length === 1 && matches[0]) {
        return { completed: matches[0], candidates: matches };
      }
      return { completed: null, candidates: matches };
    }

    const def = COMMAND_REGISTRY.find((c) => c.name === cmdName);
    if (!def?.autocomplete) {
      return { completed: null, candidates: [] };
    }

    const argTokens = tokens.slice(1);
    if (hasTrailingSpace) {
      argTokens.push('');
    }

    const candidates = def.autocomplete(argTokens, { cwd });
    if (candidates.length === 1 && candidates[0]) {
      const prefixTokens = [def.name, ...argTokens.slice(0, -1), candidates[0]];
      return { completed: prefixTokens.join(' '), candidates };
    }

    return { completed: null, candidates };
  } catch {
    return { completed: null, candidates: [] };
  }
}
