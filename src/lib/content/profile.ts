import { z } from 'zod';
import { PROJECTS, PROJECT_CATEGORIES, type ProjectCategory } from '#lib/content/projects.ts';
import type { Locale } from '#lib/validation/preferences.ts';

const LocalizedSchema = z.object({
  en: z.string().min(1),
  tr: z.string().min(1)
});

const FocusAreaSchema = z.object({
  id: z.string().min(1),
  label: LocalizedSchema,
  detail: LocalizedSchema
});

const ProjectTreeItemSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  category: z.enum(PROJECT_CATEGORIES),
  status: z.enum(['in_development', 'active', 'pending_details'])
});

export const ProfileContentSchema = z.object({
  fullName: z.string().min(1),
  domain: z.string().min(1),
  githubUsername: z.string().min(1),
  title: LocalizedSchema,
  education: LocalizedSchema,
  biography: z.object({
    en: z.array(z.string().min(1)).min(1),
    tr: z.array(z.string().min(1)).min(1)
  }),
  focusAreas: z.array(FocusAreaSchema).length(5),
  projectTree: z.array(ProjectTreeItemSchema).length(13)
});

export type ProfileContent = z.infer<typeof ProfileContentSchema>;
export type ProjectTreeItem = z.infer<typeof ProjectTreeItemSchema>;

const rawProfileContent: ProfileContent = {
  fullName: 'Ali Adem Karakaş',
  domain: 'ademkrks.dev',
  githubUsername: 'ademkrks',
  title: {
    en: 'Computer Engineering Student',
    tr: 'Bilgisayar Mühendisliği Öğrencisi'
  },
  education: {
    en: 'Harran University — Final Year',
    tr: 'Harran Üniversitesi — Son Sınıf'
  },
  biography: {
    en: [
      'I am a final-year Computer Engineering student at Harran University, working on software engineering, backend development, software architecture, data engineering, and artificial intelligence.',
      'Beyond building functional software, I focus on reliability, maintainability, testability, and extensibility.',
      'I am currently developing the Financial Intelligence Platform (FIP), focused on financial data engineering and machine learning, and FinGPT Micro, a project exploring the fundamental architecture of large language models.'
    ],
    tr: [
      'Harran Üniversitesi Bilgisayar Mühendisliği son sınıf öğrencisiyim. Yazılım mühendisliği, backend geliştirme, yazılım mimarisi, veri mühendisliği ve yapay zekâ alanlarında çalışmalar yürütüyorum.',
      'Geliştirdiğim sistemlerin yalnızca çalışmasını değil; güvenilir, sürdürülebilir, test edilebilir ve geliştirilebilir olmasını da önemsiyorum.',
      'Şu anda finansal veri mühendisliği ve makine öğrenmesi üzerine Financial Intelligence Platform (FIP) projesini ve büyük dil modellerinin temel mimarisini anlamaya yönelik FinGPT Micro projesini geliştiriyorum.'
    ]
  },
  focusAreas: [
    {
      id: 'software-engineering',
      label: { en: 'Software Engineering', tr: 'Yazılım Mühendisliği' },
      detail: {
        en: 'Reliability, maintainability, testability, and extensibility',
        tr: 'Güvenilirlik, sürdürülebilirlik, test edilebilirlik ve geliştirilebilirlik'
      }
    },
    {
      id: 'backend-engineering',
      label: { en: 'Backend Engineering', tr: 'Backend Geliştirme' },
      detail: {
        en: 'Layered REST APIs, modular services, and relational data design',
        tr: 'Katmanlı REST API’ler, modüler servisler ve ilişkisel veri tasarımı'
      }
    },
    {
      id: 'software-architecture',
      label: { en: 'Software Architecture', tr: 'Yazılım Mimarisi' },
      detail: {
        en: 'Clean module boundaries, domain modeling, and monorepo structure',
        tr: 'Temiz modül sınırları, alan modellemesi ve monorepo yapısı'
      }
    },
    {
      id: 'data-engineering',
      label: { en: 'Data Engineering', tr: 'Veri Mühendisliği' },
      detail: {
        en: 'Financial time-series pipelines, data integrity, and immutable storage',
        tr: 'Finansal zaman serisi boru hatları, veri bütünlüğü ve değiştirilemez depolama'
      }
    },
    {
      id: 'ai-ml',
      label: {
        en: 'Artificial Intelligence and Machine Learning',
        tr: 'Yapay Zekâ ve Makine Öğrenmesi'
      },
      detail: {
        en: 'Time-series research and fundamental LLM architecture study',
        tr: 'Zaman serisi araştırmaları ve temel LLM mimarisi çalışmaları'
      }
    }
  ],
  projectTree: PROJECTS.map((project) => ({
    slug: project.slug,
    name: `${project.slug}/`,
    category: project.category as ProjectCategory,
    status: project.status
  }))
};

export const PROFILE_CONTENT: ProfileContent = ProfileContentSchema.parse(rawProfileContent);

export function getLocalizedText(localized: { en: string; tr: string }, locale: Locale): string {
  return localized[locale];
}
