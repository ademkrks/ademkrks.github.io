import { describe, expect, it } from 'vitest';
import {
  CertificationEntrySchema,
  PORTFOLIO_SECTIONS,
  PortfolioSectionsSchema
} from '#lib/content/sections.ts';
import {
  OG_IMAGE_URL,
  SITE_ORIGIN,
  buildRouteSeoMetadata,
  getAllSitemapBasePaths,
  serializeJsonLd
} from '#lib/seo/metadata.ts';
import { ContactFormSchema } from '#lib/validation/url.ts';

describe('Phase 4 SEO metadata, JSON-LD, sitemap & contact validation', () => {
  it('generates unique localized titles, descriptions, canonical URLs, hreflang alternates, and OG metadata', () => {
    const enHome = buildRouteSeoMetadata('/');
    const trHome = buildRouteSeoMetadata('/tr/');
    const fipEn = buildRouteSeoMetadata('/projects/fip/');
    const fipTr = buildRouteSeoMetadata('/tr/projects/fip/');
    const movieEn = buildRouteSeoMetadata('/projects/movieshelf/');

    expect(enHome.title).not.toBe(trHome.title);
    expect(enHome.title).not.toBe(fipEn.title);
    expect(fipEn.title).not.toBe(movieEn.title);
    expect(enHome.canonicalUrl).toBe(`${SITE_ORIGIN}/`);
    expect(enHome.enAlternateUrl).toBe(`${SITE_ORIGIN}/`);
    expect(enHome.trAlternateUrl).toBe(`${SITE_ORIGIN}/tr/`);
    expect(trHome.canonicalUrl).toBe(`${SITE_ORIGIN}/tr/`);
    expect(fipTr.canonicalUrl).toBe(`${SITE_ORIGIN}/tr/projects/fip/`);
    expect(fipTr.enAlternateUrl).toBe(`${SITE_ORIGIN}/projects/fip/`);
    expect(OG_IMAGE_URL).toBe(`${SITE_ORIGIN}/og-image.png`);

    // Home JSON-LD contains verified Person + WebSite graph with approved public channels (no phone/address)
    const homeGraph = enHome.jsonLd['@graph'] as Array<Record<string, unknown>>;
    const personNode = homeGraph.find(
      (node) => node['@type'] === 'Person' && node.name === 'Ali Adem Karakaş'
    );
    expect(personNode).toBeDefined();
    expect(personNode?.url).toBe('https://ademkrks.dev');
    expect(personNode?.email).toBe('mailto:aliademkarakass@gmail.com');
    expect(personNode?.sameAs).toEqual([
      'https://github.com/ademkrks',
      'https://www.linkedin.com/in/ali-adem-karakas'
    ]);
    expect(personNode?.telephone).toBeUndefined();
    expect(personNode?.address).toBeUndefined();
    expect(homeGraph.some((node) => node['@type'] === 'WebSite' && node.url === SITE_ORIGIN)).toBe(
      true
    );

    // Private FIP uses CreativeWork with NO codeRepository; public MovieShelf uses SoftwareSourceCode with verified URL
    expect(fipEn.jsonLd['@type']).toBe('CreativeWork');
    expect(fipEn.jsonLd.codeRepository).toBeUndefined();
    expect(movieEn.jsonLd['@type']).toBe('SoftwareSourceCode');
    expect(movieEn.jsonLd.codeRepository).toBe('https://github.com/ademkrks/movie-shelf');

    // JSON-LD serializer escapes `<` to prevent script breakout
    expect(serializeJsonLd({ test: '</script><script>alert(1)</script>' })).not.toContain(
      '</script>'
    );
  });

  it('includes all canonical routes and project slugs in sitemap base paths', () => {
    const paths = getAllSitemapBasePaths();
    expect(paths).toContain('/');
    expect(paths).toContain('/projects/fip/');
    expect(paths).toContain('/projects/movieshelf/');
    expect(paths).toContain('/github/');
    expect(paths).toContain('/resume/');
    expect(paths).toContain('/contact/');
    expect(paths.length).toBeGreaterThanOrEqual(15);
  });

  it('validates owner-approved contact, CV PDFs, BTK Akademi certificates, contact form validation, and missing-content schema fallbacks', () => {
    // Approved CV PDF paths & update date
    expect(PORTFOLIO_SECTIONS.resume.pdfUrls.en).toBe('/cv/ali-adem-karakas-cv-en.pdf');
    expect(PORTFOLIO_SECTIONS.resume.pdfUrls.tr).toBe('/cv/ali-adem-karakas-cv-tr.pdf');
    expect(PORTFOLIO_SECTIONS.resume.lastUpdated).toBe('2027-01-01');

    // Approved public contact links & activated Formspree endpoint
    expect(PORTFOLIO_SECTIONS.contact.email).toBe('aliademkarakass@gmail.com');
    expect(PORTFOLIO_SECTIONS.contact.linkedinUrl).toBe(
      'https://www.linkedin.com/in/ali-adem-karakas'
    );
    expect(PORTFOLIO_SECTIONS.contact.githubUrl).toBe('https://github.com/ademkrks');
    expect(PORTFOLIO_SECTIONS.contact.portfolioUrl).toBe('https://ademkrks.dev');
    expect(PORTFOLIO_SECTIONS.contact.formspreeEndpoint).toBe('https://formspree.io/f/myejvrga');

    // Engineering notes remain empty until real articles are supplied
    expect(PORTFOLIO_SECTIONS.notes).toHaveLength(0);

    // Owner-reported BTK Akademi course certificates (localized titles, unknown dates/URLs kept null)
    expect(PORTFOLIO_SECTIONS.certifications).toHaveLength(3);
    expect(PORTFOLIO_SECTIONS.certifications.map((c) => c.id)).toEqual([
      'btk-c-programming',
      'btk-cpp-oop',
      'btk-dart-programming'
    ]);
    for (const cert of PORTFOLIO_SECTIONS.certifications) {
      expect(cert.issuer).toBe('BTK Akademi');
      expect(cert.issuedDate).toBeNull();
      expect(cert.credentialUrl).toBeNull();
      expect(cert.title.en.length).toBeGreaterThan(0);
      expect(cert.title.tr.length).toBeGreaterThan(0);
    }

    expect(PORTFOLIO_SECTIONS.experience).toHaveLength(1);
    expect(PORTFOLIO_SECTIONS.experience[0]?.organization).toBe('Nokta Bilgisayar');

    // Synthetic fallback validation: missing CV/contact/certifications still parse cleanly
    const syntheticEmptySections = PortfolioSectionsSchema.safeParse({
      ...PORTFOLIO_SECTIONS,
      certifications: [],
      notes: [],
      resume: {
        ...PORTFOLIO_SECTIONS.resume,
        pdfUrls: { en: null, tr: null },
        lastUpdated: null
      },
      contact: {
        ...PORTFOLIO_SECTIONS.contact,
        formspreeEndpoint: null,
        email: null,
        linkedinUrl: null
      }
    });
    expect(syntheticEmptySections.success).toBe(true);

    // CertificationEntrySchema accepts both null issuedDate and explicit issuedDate, rejects empty string
    expect(
      CertificationEntrySchema.safeParse({
        id: 'synthetic-cert',
        title: { en: 'Sample Course', tr: 'Örnek Kurs' },
        issuer: 'Example Issuer',
        issuedDate: null,
        credentialUrl: null
      }).success
    ).toBe(true);
    expect(
      CertificationEntrySchema.safeParse({
        id: 'synthetic-bad-date',
        title: { en: 'Sample Course', tr: 'Örnek Kurs' },
        issuer: 'Example Issuer',
        issuedDate: '',
        credentialUrl: null
      }).success
    ).toBe(false);

    const valid = ContactFormSchema.safeParse({
      fullName: 'Ada Lovelace',
      email: 'ada@example.org',
      company: 'Analytical Engine Lab',
      subject: 'Engineering collaboration',
      message: 'Hello, reaching out regarding systems engineering research.',
      honeypot: ''
    });
    expect(valid.success).toBe(true);

    // Non-empty honeypot MUST fail spam validation
    const spam = ContactFormSchema.safeParse({
      fullName: 'Spam Bot',
      email: 'bot@example.org',
      company: '',
      subject: 'Offer',
      message: 'Automated spam payload exceeding minimum length.',
      honeypot: 'filled-by-bot'
    });
    expect(spam.success).toBe(false);
  });
});
