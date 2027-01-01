import { z } from 'zod';
import {
  ArchitectureDiagramSchema,
  PROJECT_SLUGS,
  type ProjectSlug
} from '#lib/content/projects.ts';
import type { GitHubSnapshot } from '#lib/github/schema.ts';
import { getSnapshotFreshness } from '#lib/github/snapshot.ts';
import { SafeExternalUrlSchema } from '#lib/validation/url.ts';

const LocalizedTextSchema = z.object({
  en: z.string().min(1),
  tr: z.string().min(1)
});

const SkillItemSchema = z.object({
  name: z.string().min(1),
  label: LocalizedTextSchema.optional(),
  stage: z.enum(['applied', 'learning']).default('applied'),
  projectSlugs: z.array(z.enum(PROJECT_SLUGS)).default([])
});

const SkillGroupSchema = z.object({
  id: z.string().min(1),
  title: LocalizedTextSchema,
  items: z.array(SkillItemSchema).min(1),
  note: LocalizedTextSchema
});

const ExperienceEntrySchema = z.object({
  id: z.string().min(1),
  role: LocalizedTextSchema,
  organization: z.string().min(1),
  period: LocalizedTextSchema,
  summary: LocalizedTextSchema,
  relatedProjectSlug: z.enum(PROJECT_SLUGS).optional()
});

const OpenSourceContributionSchema = z.object({
  id: z.string().min(1),
  project: z.string().min(1),
  repoFullName: z.string().min(1),
  prNumber: z.number().int().positive(),
  prUrl: SafeExternalUrlSchema,
  title: LocalizedTextSchema,
  summary: LocalizedTextSchema
});

export const CertificationEntrySchema = z.object({
  id: z.string().min(1),
  title: LocalizedTextSchema,
  issuer: z.string().min(1),
  issuedDate: z.string().min(1).nullable(),
  credentialId: z.string().min(1).optional(),
  credentialUrl: SafeExternalUrlSchema.nullable()
});

const NoteReferenceSchema = z.object({
  title: z.string().min(1),
  url: SafeExternalUrlSchema
});

export const NoteEntrySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: LocalizedTextSchema,
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updatedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  tags: z.array(z.string().min(1)).default([]),
  readingTimeMinutes: z.number().int().positive().optional(),
  summary: LocalizedTextSchema,
  markdown: LocalizedTextSchema,
  diagram: ArchitectureDiagramSchema.nullable().default(null),
  references: z.array(NoteReferenceSchema).default([])
});

export type SkillItem = z.infer<typeof SkillItemSchema>;
export type SkillGroup = z.infer<typeof SkillGroupSchema>;
export type ExperienceEntry = z.infer<typeof ExperienceEntrySchema>;
export type OpenSourceContribution = z.infer<typeof OpenSourceContributionSchema>;
export type NoteEntry = z.infer<typeof NoteEntrySchema>;
export type CertificationEntry = z.infer<typeof CertificationEntrySchema>;

const SafeSameOriginPdfPathSchema = z
  .string()
  .regex(/^\/[a-zA-Z0-9_./-]+\.pdf$/, 'CV PDF path must be a safe same-origin .pdf path');

export const PortfolioSectionsSchema = z.object({
  skills: z.array(SkillGroupSchema).length(6),
  openSourceContributions: z.array(OpenSourceContributionSchema).min(1),
  experience: z.array(ExperienceEntrySchema),
  certifications: z.array(CertificationEntrySchema),
  notes: z.array(NoteEntrySchema),
  resume: z.object({
    pdfUrls: z.object({
      en: SafeSameOriginPdfPathSchema.nullable(),
      tr: SafeSameOriginPdfPathSchema.nullable()
    }),
    lastUpdated: z.string().nullable(),
    education: z.object({
      institution: LocalizedTextSchema,
      program: LocalizedTextSchema,
      status: LocalizedTextSchema,
      graduationProject: LocalizedTextSchema
    })
  }),
  contact: z.object({
    formspreeEndpoint: SafeExternalUrlSchema.nullable(),
    githubUrl: SafeExternalUrlSchema,
    portfolioUrl: SafeExternalUrlSchema,
    email: z.string().email().nullable(),
    linkedinUrl: SafeExternalUrlSchema.nullable()
  })
});

export type PortfolioSections = z.infer<typeof PortfolioSectionsSchema>;

/**
 * Single centralized configuration location for owner-supplied public publication values.
 * Only owner-approved public values are populated here; unconfigured fields remain `null` / `[]`:
 * - resume.pdfUrls.en   -> '/cv/ali-adem-karakas-cv-en.pdf'
 * - resume.pdfUrls.tr   -> '/cv/ali-adem-karakas-cv-tr.pdf'
 * - resume.lastUpdated  -> 'YYYY-MM-DD'
 * - contact.formspreeEndpoint -> 'https://formspree.io/f/myejvrga' (owner-approved Formspree endpoint)
 * - contact.email       -> owner-approved public contact email
 * - contact.linkedinUrl -> owner-approved public LinkedIn profile URL
 * - certifications      -> owner-approved CertificationEntry[] (dates/URLs omitted if not supplied)
 * - notes               -> owner-authored published NoteEntry[] (internal drafts live in docs/EDITORIAL_BACKLOG.md only)
 */
const PENDING_OWNER_CONFIG = {
  resumePdfEn: '/cv/ali-adem-karakas-cv-en.pdf' as string | null,
  resumePdfTr: '/cv/ali-adem-karakas-cv-tr.pdf' as string | null,
  resumeLastUpdated: '2027-01-01' as string | null,
  formspreeEndpoint: 'https://formspree.io/f/myejvrga' as string | null,
  publicEmail: 'aliademkarakass@gmail.com' as string | null,
  linkedinUrl: 'https://www.linkedin.com/in/ali-adem-karakas' as string | null,
  portfolioUrl: 'https://ademkrks.dev',
  certifications: [
    {
      id: 'btk-c-programming',
      title: {
        en: 'C Programming',
        tr: 'C Programlama'
      },
      issuer: 'BTK Akademi',
      issuedDate: null,
      credentialUrl: null
    },
    {
      id: 'btk-cpp-oop',
      title: {
        en: 'Object-Oriented Programming with C++',
        tr: 'C++ ile Nesne Yönelimli Programlama'
      },
      issuer: 'BTK Akademi',
      issuedDate: null,
      credentialUrl: null
    },
    {
      id: 'btk-dart-programming',
      title: {
        en: 'Dart Programming',
        tr: 'Dart Programlama'
      },
      issuer: 'BTK Akademi',
      issuedDate: null,
      credentialUrl: null
    }
  ] as CertificationEntry[],
  notes: [] as NoteEntry[]
};

const rawSections: PortfolioSections = {
  skills: [
    {
      id: 'programming-languages',
      title: { en: 'Programming Languages', tr: 'Programlama Dilleri' },
      items: [
        {
          name: 'Python',
          stage: 'applied',
          projectSlugs: ['fip', 'fingpt-micro', 'nasa-space-apps', 'business-lead-finder']
        },
        { name: 'JavaScript', stage: 'applied', projectSlugs: ['soru-havuzu', 'movieshelf'] },
        { name: 'TypeScript', stage: 'applied', projectSlugs: ['milevora', 'vault'] },
        { name: 'SQL', stage: 'applied', projectSlugs: ['fip', 'milevora', 'movieshelf', 'vault'] },
        { name: 'Java', stage: 'applied', projectSlugs: ['vault'] },
        { name: 'C++', stage: 'applied', projectSlugs: ['efsane-vadisi-rpg', 'cpp-ecommerce'] },
        { name: 'Rust', stage: 'applied', projectSlugs: ['ciphergroup'] },
        { name: 'Kotlin', stage: 'applied', projectSlugs: ['ciphergroup'] },
        {
          name: 'Dart',
          stage: 'applied',
          projectSlugs: ['digital-maintenance-issue-tracker', 'esya-takasi']
        }
      ],
      note: {
        en: 'Associated strictly with projects where each language is actively used.',
        tr: 'Her dil yalnızca fiilen kullanıldığı projelerle ilişkilendirilmiştir.'
      }
    },
    {
      id: 'backend-engineering',
      title: { en: 'Backend Engineering', tr: 'Backend Geliştirme' },
      items: [
        { name: 'Node.js', stage: 'applied', projectSlugs: ['movieshelf', 'soru-havuzu'] },
        { name: 'Express.js', stage: 'applied', projectSlugs: ['movieshelf'] },
        { name: 'NestJS', stage: 'applied', projectSlugs: ['milevora'] },
        { name: 'FastAPI', stage: 'applied', projectSlugs: ['nasa-space-apps'] },
        { name: 'Spring Boot', stage: 'applied', projectSlugs: ['vault'] },
        {
          name: 'REST APIs',
          stage: 'applied',
          projectSlugs: ['movieshelf', 'milevora', 'vault', 'nasa-space-apps', 'soru-havuzu']
        }
      ],
      note: {
        en: 'Layered API architecture, authentication, validation, and modular backend boundaries.',
        tr: 'Katmanlı API mimarisi, kimlik doğrulama, doğrulama ve modüler backend sınırları.'
      }
    },
    {
      id: 'frontend-mobile',
      title: { en: 'Frontend and Mobile', tr: 'Frontend ve Mobil' },
      items: [
        {
          name: 'React',
          stage: 'applied',
          projectSlugs: ['milevora', 'movieshelf', 'soru-havuzu', 'nasa-space-apps']
        },
        {
          name: 'React Native',
          stage: 'applied',
          projectSlugs: ['milevora', 'movieshelf', 'vault']
        },
        { name: 'Expo', stage: 'applied', projectSlugs: ['milevora', 'movieshelf'] },
        {
          name: 'Flutter',
          stage: 'applied',
          projectSlugs: ['digital-maintenance-issue-tracker', 'esya-takasi']
        },
        { name: 'Vite', stage: 'applied', projectSlugs: ['soru-havuzu', 'nasa-space-apps'] }
      ],
      note: {
        en: 'Cross-platform web and mobile clients integrated with backend services.',
        tr: 'Backend servisleriyle entegre çok platformlu web ve mobil istemciler.'
      }
    },
    {
      id: 'data-engineering',
      title: { en: 'Data Engineering', tr: 'Veri Mühendisliği' },
      items: [
        { name: 'PostgreSQL', stage: 'applied', projectSlugs: ['milevora', 'movieshelf', 'vault'] },
        { name: 'PostGIS', stage: 'applied', projectSlugs: ['milevora'] },
        { name: 'DuckDB', stage: 'applied', projectSlugs: ['fip'] },
        { name: 'SQLite', stage: 'applied', projectSlugs: ['fip'] },
        { name: 'Apache Parquet', stage: 'applied', projectSlugs: ['fip'] },
        { name: 'Pandas', stage: 'applied', projectSlugs: ['fip', 'business-lead-finder'] },
        { name: 'NumPy', stage: 'applied', projectSlugs: ['fip'] }
      ],
      note: {
        en: 'Relational schemas, geospatial modeling, immutable Parquet storage, and reproducible data validation.',
        tr: 'İlişkisel şemalar, coğrafi modelleme, değiştirilemez Parquet depolaması ve tekrarlanabilir veri doğrulama.'
      }
    },
    {
      id: 'ai-ml',
      title: { en: 'AI and Machine Learning', tr: 'Yapay Zekâ ve Makine Öğrenmesi' },
      items: [
        { name: 'PyTorch', stage: 'applied', projectSlugs: ['fingpt-micro'] },
        { name: 'Scikit-learn', stage: 'learning', projectSlugs: ['fip'] },
        {
          name: 'Time-Series Analysis',
          label: { en: 'Time-Series Analysis', tr: 'Zaman Serisi Analizi' },
          stage: 'applied',
          projectSlugs: ['fip']
        },
        {
          name: 'LLM Architecture (Learning)',
          label: { en: 'LLM Architecture (Learning)', tr: 'LLM Mimarisi (Öğrenme Aşamasında)' },
          stage: 'learning',
          projectSlugs: ['fingpt-micro']
        }
      ],
      note: {
        en: 'Distinguishes applied coursework and active project usage from topics currently in structured study.',
        tr: 'Aktif proje uygulamaları ile yapılandırılmış öğrenme aşamasındaki alanları açıkça ayırır.'
      }
    },
    {
      id: 'dev-infrastructure',
      title: { en: 'Development and Infrastructure', tr: 'Geliştirme ve Altyapı' },
      items: [
        { name: 'Git', stage: 'applied', projectSlugs: ['fip', 'fingpt-micro', 'movieshelf'] },
        { name: 'GitHub Actions', stage: 'applied', projectSlugs: [] },
        { name: 'Docker', stage: 'applied', projectSlugs: ['vault'] },
        { name: 'Linux/WSL', stage: 'applied', projectSlugs: ['fip', 'fingpt-micro'] },
        { name: 'Postman', stage: 'applied', projectSlugs: ['movieshelf', 'vault'] },
        { name: 'CI/CD', stage: 'applied', projectSlugs: ['fingpt-micro'] }
      ],
      note: {
        en: 'Automated verification, containerization, API testing, and version-controlled delivery workflows.',
        tr: 'Otomatik doğrulama, konteynerizasyon, API testleri ve sürüm kontrollü geliştirme akışları.'
      }
    }
  ],
  openSourceContributions: [
    {
      id: 'dreamshift-8031',
      project: 'Dreamshift',
      repoFullName: 'dreamshiftdev/dreamshift',
      prNumber: 8031,
      prUrl: 'https://github.com/dreamshiftdev/dreamshift/pull/8031',
      title: {
        en: 'Inbox Search Highlighting',
        tr: 'Gelen Kutusu Arama Vurgulama'
      },
      summary: {
        en: 'Fixed search highlighting behavior for literal occurrences of "me".',
        tr: 'Arama sonuçlarında "me" ifadesinin hatalı biçimde vurgulama dışı bırakılması problemini düzeltti.'
      }
    },
    {
      id: 'dreamshift-8129',
      project: 'Dreamshift',
      repoFullName: 'dreamshiftdev/dreamshift',
      prNumber: 8129,
      prUrl: 'https://github.com/dreamshiftdev/dreamshift/pull/8129',
      title: {
        en: 'Calendar Keyboard Accessibility',
        tr: 'Takvim Klavye Erişilebilirliği'
      },
      summary: {
        en: 'Improved keyboard accessibility for calendar events.',
        tr: 'Takvim etkinliklerinin klavye ile erişilebilirliğini iyileştirdi.'
      }
    },
    {
      id: 'dreamshift-8109',
      project: 'Dreamshift',
      repoFullName: 'dreamshiftdev/dreamshift',
      prNumber: 8109,
      prUrl: 'https://github.com/dreamshiftdev/dreamshift/pull/8109',
      title: {
        en: 'Git Diff Path Parsing',
        tr: 'Git Diff Dosya Yolu Ayrıştırma'
      },
      summary: {
        en: 'Corrected Git diff parsing behavior for file paths containing a specific space-delimited pattern.',
        tr: 'Belirli boşluk desenlerini içeren Git dosya yollarının hatalı ayrıştırılması problemini düzeltti.'
      }
    }
  ],
  experience: [
    {
      id: 'nokta-bilgisayar-intern',
      role: {
        en: 'Software Development Intern',
        tr: 'Yazılım Geliştirme Stajyeri'
      },
      organization: 'Nokta Bilgisayar',
      period: {
        en: '3 August 2026 — 11 September 2026',
        tr: '3 Ağustos 2026 — 11 Eylül 2026'
      },
      summary: {
        en: 'Worked on the web, mobile, and backend components of the MovieShelf project. Gained hands-on experience in REST API development, relational database design, user authentication, and client-server integration.',
        tr: 'Staj süresince MovieShelf projesinin web, mobil ve backend bileşenleri üzerinde çalıştım. REST API geliştirme, ilişkisel veritabanı tasarımı, kullanıcı kimlik doğrulama ve istemci-sunucu entegrasyonu konularında uygulamalı deneyim kazandım.'
      },
      relatedProjectSlug: 'movieshelf' as ProjectSlug
    }
  ],
  certifications: PENDING_OWNER_CONFIG.certifications,
  notes: PENDING_OWNER_CONFIG.notes,
  resume: {
    pdfUrls: {
      en: PENDING_OWNER_CONFIG.resumePdfEn,
      tr: PENDING_OWNER_CONFIG.resumePdfTr
    },
    lastUpdated: PENDING_OWNER_CONFIG.resumeLastUpdated,
    education: {
      institution: { en: 'Harran University', tr: 'Harran Üniversitesi' },
      program: {
        en: "Computer Engineering — Bachelor's Degree",
        tr: 'Bilgisayar Mühendisliği — Lisans'
      },
      status: { en: 'Final-year student', tr: 'Son sınıf öğrencisi' },
      graduationProject: {
        en: 'Financial Intelligence Platform (FIP)',
        tr: 'Financial Intelligence Platform (FIP)'
      }
    }
  },
  contact: {
    formspreeEndpoint: PENDING_OWNER_CONFIG.formspreeEndpoint,
    githubUrl: 'https://github.com/ademkrks',
    portfolioUrl: PENDING_OWNER_CONFIG.portfolioUrl,
    email: PENDING_OWNER_CONFIG.publicEmail,
    linkedinUrl: PENDING_OWNER_CONFIG.linkedinUrl
  }
};

export const PORTFOLIO_SECTIONS: PortfolioSections = PortfolioSectionsSchema.parse(rawSections);

export function getNoteBySlug(slug: string): NoteEntry | undefined {
  return PORTFOLIO_SECTIONS.notes.find((n) => n.slug === slug);
}

export interface ResolvedContributionStatus {
  state: 'merged' | 'open' | 'closed' | 'unknown';
  isStale: boolean;
  verifiedAt: string | null;
  prUpdatedAt: string | null;
}

/**
 * Resolves the current status of an open-source contribution dynamically from the
 * validated GitHub snapshot rather than hardcoding permanent statuses.
 */
export function resolveContributionStatus(
  contrib: OpenSourceContribution,
  snapshot: GitHubSnapshot,
  nowMs?: number
): ResolvedContributionStatus {
  const freshness = getSnapshotFreshness(snapshot, nowMs);
  const isStale =
    freshness === 'stale' || freshness === 'degraded' || freshness === 'awaiting_first_sync';
  const match = snapshot.pullRequests.find(
    (pr) =>
      pr.repoFullName.toLowerCase() === contrib.repoFullName.toLowerCase() &&
      pr.number === contrib.prNumber
  );
  if (!match) {
    return {
      state: 'unknown',
      isStale: true,
      verifiedAt: snapshot.lastSuccessfulSyncAt,
      prUpdatedAt: null
    };
  }
  return {
    state: match.state,
    isStale,
    verifiedAt: snapshot.lastSuccessfulSyncAt,
    prUpdatedAt: match.mergedAt ?? match.updatedAt
  };
}
