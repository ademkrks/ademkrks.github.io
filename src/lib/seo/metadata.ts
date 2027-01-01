import { PROFILE_CONTENT } from '#lib/content/profile.ts';
import { PROJECTS, getProjectBySlug } from '#lib/content/projects.ts';
import { PORTFOLIO_SECTIONS, getNoteBySlug } from '#lib/content/sections.ts';
import { detectRouteLocale, localizePath, stripLocalePrefix } from '#lib/i18n/locale.ts';
import type { Locale } from '#lib/validation/preferences.ts';

export const SITE_ORIGIN = 'https://ademkrks.dev';
export const OG_IMAGE_URL = `${SITE_ORIGIN}/og-image.png`;
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

export interface RouteSeoMetadata {
  locale: Locale;
  title: string;
  description: string;
  canonicalUrl: string;
  enAlternateUrl: string;
  trAlternateUrl: string;
  ogType: 'website' | 'profile' | 'article';
  ogLocale: 'en_US' | 'tr_TR';
  ogLocaleAlternate: 'en_US' | 'tr_TR';
  ogImageAlt: string;
  jsonLd: Record<string, unknown>;
}

const SECTION_META: Record<
  string,
  {
    title: { en: string; tr: string };
    description: { en: string; tr: string };
  }
> = {
  '/': {
    title: {
      en: 'ademkrks.dev — Ali Adem Karakaş | Computer Engineering Portfolio',
      tr: 'ademkrks.dev — Ali Adem Karakaş | Bilgisayar Mühendisliği Portfolyosu'
    },
    description: {
      en: 'Interactive terminal portfolio of Ali Adem Karakaş, final-year Computer Engineering student at Harran University developing Financial Intelligence Platform (FIP) and FinGPT Micro.',
      tr: 'Harran Üniversitesi Bilgisayar Mühendisliği son sınıf öğrencisi Ali Adem Karakaş için Financial Intelligence Platform (FIP) ve FinGPT Micro çalışmalarını içeren etkileşimli terminal portfolyosu.'
    }
  },
  '/projects/': {
    title: {
      en: 'Projects (13) — Ali Adem Karakaş | ademkrks.dev',
      tr: 'Projeler (13) — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: '13 software engineering, AI research, and academic projects by Ali Adem Karakaş, featuring Financial Intelligence Platform (FIP), FinGPT Micro, Milevora, and MovieShelf.',
      tr: 'Ali Adem Karakaş tarafından geliştirilen 13 yazılım mühendisliği, yapay zekâ ve akademik proje: Financial Intelligence Platform (FIP), FinGPT Micro, Milevora ve MovieShelf.'
    }
  },
  '/open-source/': {
    title: {
      en: 'Open Source Contributions — Ali Adem Karakaş | ademkrks.dev',
      tr: 'Açık Kaynak Katkıları — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Verified open-source pull request contributions to Dreamshift with live snapshot status tracking.',
      tr: 'Doğrulanmış GitHub snapshot durum takibiyle Dreamshift açık kaynak pull request katkıları.'
    }
  },
  '/github/': {
    title: {
      en: 'GitHub Activity — Ali Adem Karakaş (@ademkrks) | ademkrks.dev',
      tr: 'GitHub Aktivitesi — Ali Adem Karakaş (@ademkrks) | ademkrks.dev'
    },
    description: {
      en: 'Verified public GitHub repositories, pull requests, commits, releases, activity calendar, and authorized private project metadata for @ademkrks.',
      tr: '@ademkrks için doğrulanmış herkese açık GitHub repoları, pull request kayıtları, commitler, sürümler, aktivite takvimi ve izinli özel proje metadatası.'
    }
  },
  '/experience/': {
    title: {
      en: 'Experience & Education — Ali Adem Karakaş | ademkrks.dev',
      tr: 'Deneyim ve Eğitim — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Software Development Internship at Nokta Bilgisayar and Computer Engineering undergraduate studies at Harran University.',
      tr: 'Nokta Bilgisayar Yazılım Geliştirme Stajı ve Harran Üniversitesi Bilgisayar Mühendisliği lisans eğitimi.'
    }
  },
  '/skills/': {
    title: {
      en: 'Technical Skills — Ali Adem Karakaş | ademkrks.dev',
      tr: 'Teknik Yetenekler — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Programming languages, backend systems, data engineering, applied ML, and automated testing stack used by Ali Adem Karakaş.',
      tr: 'Ali Adem Karakaş tarafından kullanılan programlama dilleri, backend sistemleri, veri mühendisliği, uygulamalı ML ve test araçları.'
    }
  },
  '/notes/': {
    title: {
      en: 'Engineering Notes — Ali Adem Karakaş | ademkrks.dev',
      tr: 'Mühendislik Notları — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Technical engineering articles, architecture write-ups, and system design notes by Ali Adem Karakaş.',
      tr: 'Ali Adem Karakaş tarafından hazırlanan teknik mühendislik yazıları, mimari incelemeler ve sistem tasarımı notları.'
    }
  },
  '/certifications/': {
    title: {
      en: 'Certifications — Ali Adem Karakaş | ademkrks.dev',
      tr: 'Sertifikalar — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Owner-reported BTK Akademi programming course certificates for Ali Adem Karakaş (C, C++ OOP, Dart).',
      tr: 'Ali Adem Karakaş tarafından tamamlanan BTK Akademi programlama kurs sertifikaları (C, C++ OOP, Dart).'
    }
  },
  '/resume/': {
    title: {
      en: 'CV / Resume — Ali Adem Karakaş | ademkrks.dev',
      tr: 'CV / Özgeçmiş — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Education summary (Harran University, Computer Engineering) and English/Turkish CV PDF documents for Ali Adem Karakaş.',
      tr: 'Ali Adem Karakaş eğitim özeti (Harran Üniversitesi, Bilgisayar Mühendisliği) ve Türkçe/İngilizce CV PDF belgeleri.'
    }
  },
  '/contact/': {
    title: {
      en: 'Contact — Ali Adem Karakaş | ademkrks.dev',
      tr: 'İletişim — Ali Adem Karakaş | ademkrks.dev'
    },
    description: {
      en: 'Contact channels and accessible contact form to reach Ali Adem Karakaş regarding software engineering, data systems, or research.',
      tr: 'Yazılım mühendisliği, veri sistemleri veya araştırma iş birlikleri için Ali Adem Karakaş iletişim kanalları ve formu.'
    }
  }
};

function buildPersonEntity(locale: Locale): Record<string, unknown> {
  const sameAs = [PORTFOLIO_SECTIONS.contact.githubUrl];
  if (PORTFOLIO_SECTIONS.contact.linkedinUrl) {
    sameAs.push(PORTFOLIO_SECTIONS.contact.linkedinUrl);
  }

  const person: Record<string, unknown> = {
    '@type': 'Person',
    '@id': `${SITE_ORIGIN}/#person`,
    name: PROFILE_CONTENT.fullName,
    url: PORTFOLIO_SECTIONS.contact.portfolioUrl,
    sameAs,
    jobTitle:
      locale === 'tr'
        ? 'Bilgisayar Mühendisliği Son Sınıf Öğrencisi'
        : 'Final-year Computer Engineering Undergraduate Student',
    affiliation: {
      '@type': 'CollegeOrUniversity',
      name: locale === 'tr' ? 'Harran Üniversitesi' : 'Harran University'
    },
    knowsAbout: [
      'Software Engineering',
      'Software Architecture',
      'Backend Systems',
      'Data Engineering',
      'Applied Machine Learning'
    ]
  };

  if (PORTFOLIO_SECTIONS.contact.email) {
    person.email = `mailto:${PORTFOLIO_SECTIONS.contact.email}`;
  }

  return person;
}

function normalizeTrailingSlash(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

export function buildRouteSeoMetadata(pathname: string): RouteSeoMetadata {
  const normalizedPath = normalizeTrailingSlash(pathname);
  const locale = detectRouteLocale(normalizedPath);
  const basePath = stripLocalePrefix(normalizedPath);

  const enPath = localizePath(basePath, 'en');
  const trPath = localizePath(basePath, 'tr');
  const canonicalUrl = `${SITE_ORIGIN}${locale === 'tr' ? trPath : enPath}`;
  const enAlternateUrl = `${SITE_ORIGIN}${enPath}`;
  const trAlternateUrl = `${SITE_ORIGIN}${trPath}`;

  const ogLocale = locale === 'tr' ? 'tr_TR' : 'en_US';
  const ogLocaleAlternate = locale === 'tr' ? 'en_US' : 'tr_TR';
  const ogImageAlt =
    locale === 'tr'
      ? 'ademkrks.dev — Ali Adem Karakaş etkileşimli terminal portfolyosu önizlemesi'
      : 'ademkrks.dev — Interactive TUI engineering portfolio of Ali Adem Karakaş';

  // Project detail route
  const projectMatch = basePath.match(/^\/projects\/([a-z0-9-]+)\/$/);
  if (projectMatch?.[1]) {
    const project = getProjectBySlug(projectMatch[1]);
    if (project) {
      const title = `${project.name} — ${locale === 'tr' ? 'Proje' : 'Project'} | ademkrks.dev`;
      const description = project.shortDescription[locale];
      const entity: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': project.publicRepoUrl ? 'SoftwareSourceCode' : 'CreativeWork',
        name: project.name,
        description,
        url: canonicalUrl,
        inLanguage: locale,
        author: {
          '@id': `${SITE_ORIGIN}/#person`,
          '@type': 'Person',
          name: PROFILE_CONTENT.fullName
        }
      };
      if (project.techStack.length > 0) {
        entity.programmingLanguage = project.techStack;
      }
      if (project.publicRepoUrl) {
        entity.codeRepository = project.publicRepoUrl;
      }
      return {
        locale,
        title,
        description,
        canonicalUrl,
        enAlternateUrl,
        trAlternateUrl,
        ogType: 'website',
        ogLocale,
        ogLocaleAlternate,
        ogImageAlt,
        jsonLd: entity
      };
    }
  }

  // Engineering note detail route
  const noteMatch = basePath.match(/^\/notes\/([a-z0-9-]+)\/$/);
  if (noteMatch?.[1]) {
    const note = getNoteBySlug(noteMatch[1]);
    if (note) {
      const title = `${note.title[locale]} — ${locale === 'tr' ? 'Mühendislik Notu' : 'Engineering Note'} | ademkrks.dev`;
      const description = note.summary[locale];
      return {
        locale,
        title,
        description,
        canonicalUrl,
        enAlternateUrl,
        trAlternateUrl,
        ogType: 'article',
        ogLocale,
        ogLocaleAlternate,
        ogImageAlt,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: note.title[locale],
          description,
          url: canonicalUrl,
          inLanguage: locale,
          datePublished: note.publishedAt,
          dateModified: note.updatedAt ?? note.publishedAt,
          keywords: note.tags.join(', '),
          author: {
            '@id': `${SITE_ORIGIN}/#person`,
            '@type': 'Person',
            name: PROFILE_CONTENT.fullName
          }
        }
      };
    }
  }

  const section = SECTION_META[basePath] ?? SECTION_META['/']!;
  const title = section.title[locale];
  const description = section.description[locale];

  if (basePath === '/') {
    return {
      locale,
      title,
      description,
      canonicalUrl,
      enAlternateUrl,
      trAlternateUrl,
      ogType: 'profile',
      ogLocale,
      ogLocaleAlternate,
      ogImageAlt,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          buildPersonEntity(locale),
          {
            '@type': 'WebSite',
            '@id': `${SITE_ORIGIN}/#website`,
            url: SITE_ORIGIN,
            name: 'ademkrks.dev',
            inLanguage: ['en', 'tr'],
            publisher: { '@id': `${SITE_ORIGIN}/#person` }
          }
        ]
      }
    };
  }

  return {
    locale,
    title,
    description,
    canonicalUrl,
    enAlternateUrl,
    trAlternateUrl,
    ogType: 'website',
    ogLocale,
    ogLocaleAlternate,
    ogImageAlt,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: canonicalUrl,
      inLanguage: locale,
      isPartOf: { '@id': `${SITE_ORIGIN}/#website`, '@type': 'WebSite', url: SITE_ORIGIN },
      about: { '@id': `${SITE_ORIGIN}/#person`, '@type': 'Person', name: PROFILE_CONTENT.fullName }
    }
  };
}

/**
 * Safely serializes JSON-LD escaping `<` to `\u003c` to prevent script tag breakout.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

/**
 * Returns all canonical base paths (EN canonical, with automatic TR mirror) for sitemap generation.
 */
export function getAllSitemapBasePaths(): string[] {
  const staticPaths = [
    '/',
    '/projects/',
    '/open-source/',
    '/github/',
    '/experience/',
    '/skills/',
    '/notes/',
    '/certifications/',
    '/resume/',
    '/contact/'
  ];
  const projectPaths = PROJECTS.map((p) => `/projects/${p.slug}/`);
  const notePaths = PORTFOLIO_SECTIONS.notes.map((n) => `/notes/${n.slug}/`);
  return [...staticPaths, ...projectPaths, ...notePaths];
}
