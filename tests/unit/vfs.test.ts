import { describe, expect, it } from 'vitest';
import { PORTFOLIO_SECTIONS, type PortfolioSections } from '#lib/content/sections.ts';
import {
  buildVirtualTree,
  completeVirtualPath,
  getVirtualTree,
  listVirtualDirectory,
  readVirtualFile,
  renderVirtualTree,
  resolveVirtualPath
} from '#lib/filesystem/vfs.ts';
import { createEmptySnapshot, type GitHubSnapshot } from '#lib/github/schema.ts';
import { executeCommand } from '#lib/terminal/registry.ts';

describe('isolated virtual filesystem', () => {
  it('lists root directories and reads allowed portfolio and github snapshot files', () => {
    const root = listVirtualDirectory('/');
    expect(root.ok).toBe(true);
    if (root.ok) {
      expect(root.entries).toContain('profile/');
      expect(root.entries).toContain('projects/');
      expect(root.entries).toContain('github/');
      expect(root.entries).toContain('certifications/');
    }

    const about = readVirtualFile('/', 'profile/about.md');
    expect(about.ok).toBe(true);
    if (about.ok) {
      expect(about.content).toContain('Ali Adem Karakaş');
    }

    const fipReadme = readVirtualFile('/projects/fip', 'README.md');
    expect(fipReadme.ok).toBe(true);
    if (fipReadme.ok) {
      expect(fipReadme.content).toContain('Financial Intelligence Platform (FIP)');
    }

    const ghStatus = readVirtualFile('/', '/github/status.json');
    expect(ghStatus.ok).toBe(true);
    if (ghStatus.ok) {
      expect(ghStatus.content).toContain('"username": "ademkrks"');
    }
  });

  it('allows valid cd .. navigation and clamps safely at virtual root', () => {
    const step1 = resolveVirtualPath('/projects/fip', '..');
    expect(step1.ok).toBe(true);
    if (step1.ok) expect(step1.path).toBe('/projects');

    const step2 = resolveVirtualPath('/projects', '..');
    expect(step2.ok).toBe(true);
    if (step2.ok) expect(step2.path).toBe('/');

    const clamped = resolveVirtualPath('/', '../../../../..');
    expect(clamped.ok).toBe(true);
    if (clamped.ok) expect(clamped.path).toBe('/');
  });

  it('blocks real OS paths, Windows drives, UNC shares, and null bytes', () => {
    const blockedTargets = [
      '/etc/passwd',
      'C:\\Windows\\win.ini',
      'C:/Users/aliad/.ssh/id_rsa',
      '\\\\server\\share\\file',
      '/proc/self/environ',
      'profile/about.md\0.txt',
      '~root'
    ];

    for (const target of blockedTargets) {
      const res = resolveVirtualPath('/', target);
      expect(res.ok, `Expected "${target}" to be rejected`).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('EACCES');
      }
    }
  });

  it('safely handles inherited prototype property names without throwing TypeErrors', () => {
    for (const prop of ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty']) {
      const readRes = readVirtualFile('/', `/${prop}`);
      expect(readRes.ok).toBe(false);
      if (!readRes.ok) expect(readRes.code).toBe('ENOENT');

      const listRes = listVirtualDirectory('/', `/${prop}`);
      expect(listRes.ok).toBe(false);
      if (!listRes.ok) expect(listRes.code).toBe('ENOENT');

      expect(completeVirtualPath('/', `/${prop}`)).toEqual([]);
    }
  });

  it('renders virtual directory tree and completes partial paths', () => {
    const tree = renderVirtualTree('/', 'projects');
    expect(tree.ok).toBe(true);
    if (tree.ok) {
      expect(tree.lines.join('\n')).toContain('fip/');
      expect(tree.lines.join('\n')).toContain('architecture.json');
    }

    expect(completeVirtualPath('/', 'proj')).toEqual(['projects/']);
    expect(completeVirtualPath('/projects', 'mov')).toEqual(['movieshelf/']);
  });

  it('localizes all user-facing portfolio VFS files and error messages in EN and TR while preserving paths, JSON keys, and verbatim commit headlines', () => {
    const trRoot = getVirtualTree('tr');
    const enRoot = getVirtualTree('en');

    // 1. Project README (TR vs EN)
    const fipReadmeTr = readVirtualFile('/', '/projects/fip/README.md', trRoot, 'tr');
    const fipReadmeEn = readVirtualFile('/', '/projects/fip/README.md', enRoot, 'en');
    expect(fipReadmeTr.ok && fipReadmeEn.ok).toBe(true);
    if (fipReadmeTr.ok && fipReadmeEn.ok) {
      expect(fipReadmeTr.content).toContain('Kategori: Öne Çıkan Projeler');
      expect(fipReadmeTr.content).toContain('Finansal piyasa verilerinin güvenilir biçimde');
      expect(fipReadmeTr.content).toContain('DuckDB'); // Tech name preserved
      expect(fipReadmeEn.content).toContain('Category: Featured Projects');
      expect(fipReadmeEn.content).toContain('reliable market data ingestion');
    }

    // 2. Architecture (.md & .json with stable schema keys)
    const archMdTr = readVirtualFile('/', '/projects/fingpt-micro/architecture.md', trRoot, 'tr');
    expect(archMdTr.ok).toBe(true);
    if (archMdTr.ok) {
      expect(archMdTr.content).toContain('FinGPT Micro Aşamalı Boru Hattı Mimarisi');
      expect(archMdTr.content).toContain('## Bileşenler');
      expect(archMdTr.content).toContain('[UYGULANDI]');
      expect(archMdTr.content).toContain('[PLANLANDI]');
    }
    const archJsonTr = readVirtualFile(
      '/',
      '/projects/fingpt-micro/architecture.json',
      trRoot,
      'tr'
    );
    expect(archJsonTr.ok).toBe(true);
    if (archJsonTr.ok) {
      const parsed = JSON.parse(archJsonTr.content) as {
        title: string;
        scopeNote: string;
        nodes: Array<{ id: string; name: string; technology: string; status: string }>;
      };
      expect(parsed.title).toContain('Mimarisi');
      expect(parsed.nodes[0]?.name).toBe('Veri Kaynakları');
      expect(parsed.nodes[0]?.status).toBe('implemented'); // Stable schema enum preserved
    }

    // 3. Implemented features & Roadmap
    const featTr = readVirtualFile('/', '/projects/fip/features.md', trRoot, 'tr');
    expect(featTr.ok).toBe(true);
    if (featTr.ok) {
      expect(featTr.content).toContain('Uygulanmış özellikler');
      expect(featTr.content).toContain('Tarihsel piyasa verisi altyapısı');
    }
    const roadmapTr = readVirtualFile('/', '/projects/fingpt-micro/roadmap.md', trRoot, 'tr');
    expect(roadmapTr.ok).toBe(true);
    if (roadmapTr.ok) {
      expect(roadmapTr.content).toContain('Aşama 1 — Veri Boru Hattı [TAMAMLANDI]');
      expect(roadmapTr.content).toContain('Aşama 2 — GPT Mimarisi [SONRAKİ HEDEF]');
    }

    // 4. Profile biography, education & skills.json (stable JSON keys + localized strings)
    const aboutTr = readVirtualFile('/', '/profile/about.md', trRoot, 'tr');
    expect(aboutTr.ok).toBe(true);
    if (aboutTr.ok) {
      expect(aboutTr.content).toContain(
        'Bilgisayar Mühendisliği Öğrencisi — Harran Üniversitesi — Son Sınıf'
      );
      expect(aboutTr.content).toContain(
        'Harran Üniversitesi Bilgisayar Mühendisliği son sınıf öğrencisiyim.'
      );
      expect(aboutTr.content).toContain('Odak alanları:');
    }
    const eduTr = readVirtualFile('/', '/profile/education.md', trRoot, 'tr');
    expect(eduTr.ok).toBe(true);
    if (eduTr.ok) {
      expect(eduTr.content).toContain('# Eğitim');
      expect(eduTr.content).toContain('Kurum: Harran Üniversitesi');
      expect(eduTr.content).toContain('Bitirme projesi: Financial Intelligence Platform (FIP)');
    }
    const skillsTr = readVirtualFile('/', '/profile/skills.json', trRoot, 'tr');
    expect(skillsTr.ok).toBe(true);
    if (skillsTr.ok) {
      const parsed = JSON.parse(skillsTr.content) as Array<{
        category: string;
        note: string;
        items: Array<{ name: string; stage: string; projects: string[] }>;
      }>;
      expect(parsed[0]?.category).toBe('Programlama Dilleri');
      expect(parsed.some((g) => g.items.some((i) => i.name.includes('Öğrenme Aşamasında')))).toBe(
        true
      );
    }

    // 5. Open-source contributions, Experience & Empty states
    const ossTr = readVirtualFile('/', '/open-source/dreamshift.md', trRoot, 'tr');
    expect(ossTr.ok).toBe(true);
    if (ossTr.ok) {
      expect(ossTr.content).toContain('# Açık Kaynak Katkıları — Dreamshift');
      expect(ossTr.content).toContain('Takvim Klavye Erişilebilirliği');
    }
    const expTr = readVirtualFile('/', '/experience/README.md', trRoot, 'tr');
    expect(expTr.ok).toBe(true);
    if (expTr.ok) {
      expect(expTr.content).toContain('Nokta Bilgisayar — Yazılım Geliştirme Stajyeri');
      expect(expTr.content).toContain('3 Ağustos 2026 — 11 Eylül 2026');
    }
    const notesTr = readVirtualFile('/', '/notes/README.md', trRoot, 'tr');
    const certsTr = readVirtualFile('/', '/certifications/README.md', trRoot, 'tr');
    const certsEn = readVirtualFile('/', '/certifications/README.md', enRoot, 'en');
    const resumeTr = readVirtualFile('/', '/resume/README.md', trRoot, 'tr');
    const resumeEn = readVirtualFile('/', '/resume/README.md', enRoot, 'en');
    const contactTr = readVirtualFile('/', '/contact/README.md', trRoot, 'tr');

    expect(
      notesTr.ok && notesTr.content.includes('Henüz yayımlanmış mühendislik notu bulunmuyor.')
    ).toBe(true);
    expect(
      certsTr.ok &&
        certsTr.content.includes('C++ ile Nesne Yönelimli Programlama') &&
        certsTr.content.includes('BTK Akademi')
    ).toBe(true);
    expect(
      certsEn.ok &&
        certsEn.content.includes('Object-Oriented Programming with C++') &&
        certsEn.content.includes('BTK Akademi')
    ).toBe(true);
    expect(
      resumeTr.ok &&
        resumeTr.content.includes('/cv/ali-adem-karakas-cv-tr.pdf') &&
        resumeTr.content.includes('/cv/ali-adem-karakas-cv-en.pdf') &&
        resumeTr.content.includes('2027-01-01')
    ).toBe(true);
    expect(
      resumeEn.ok &&
        resumeEn.content.includes('/cv/ali-adem-karakas-cv-en.pdf') &&
        resumeEn.content.includes('aliademkarakass@gmail.com')
    ).toBe(true);
    expect(
      contactTr.ok &&
        contactTr.content.includes('aliademkarakass@gmail.com') &&
        contactTr.content.includes('https://www.linkedin.com/in/ali-adem-karakas') &&
        contactTr.content.includes('https://ademkrks.dev')
    ).toBe(true);

    // 5b. Synthetic missing-content fallback behavior in VFS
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
    const emptyTrRoot = buildVirtualTree(createEmptySnapshot('ademkrks'), 'tr', emptySections);
    const emptyCertsTr = readVirtualFile('/', '/certifications/README.md', emptyTrRoot, 'tr');
    const emptyResumeTr = readVirtualFile('/', '/resume/README.md', emptyTrRoot, 'tr');
    expect(
      emptyCertsTr.ok && emptyCertsTr.content.includes('Henüz sertifika kaydı yayımlanmadı.')
    ).toBe(true);
    expect(
      emptyResumeTr.ok && emptyResumeTr.content.includes('CV PDF dosyaları henüz yüklenmedi')
    ).toBe(true);

    // 6. Localized VFS error messages in TR
    const eaccesTr = resolveVirtualPath('/', '/etc/passwd', trRoot, 'tr');
    expect(
      !eaccesTr.ok && eaccesTr.code === 'EACCES' && eaccesTr.message.includes('Erişim reddedildi')
    ).toBe(true);
    const enoentTr = readVirtualFile('/', '/nonexistent', trRoot, 'tr');
    expect(
      !enoentTr.ok && enoentTr.code === 'ENOENT' && enoentTr.message.includes('bulunamadı')
    ).toBe(true);
    const eisdirTr = readVirtualFile('/', '/projects', trRoot, 'tr');
    expect(
      !eisdirTr.ok &&
        eisdirTr.code === 'EISDIR' &&
        eisdirTr.message.includes('Dizin dosya olarak okunamaz')
    ).toBe(true);
    const enotdirTr = resolveVirtualPath('/', '/profile/about.md/child', trRoot, 'tr');
    expect(
      !enotdirTr.ok && enotdirTr.code === 'ENOTDIR' && enotdirTr.message.includes('Dizin değil')
    ).toBe(true);

    // 7. Authentic commit headlines in development.log are preserved verbatim (never translated)
    const snapWithCommit: GitHubSnapshot = {
      ...createEmptySnapshot('ademkrks'),
      commits: [
        {
          sha: '1234567890abcdef1234567890abcdef12345678',
          shortSha: '1234567',
          repoFullName: 'ademkrks/fingpt-micro',
          isExternalRepo: false,
          branch: 'main',
          messageHeadline: 'feat(data): add causal sliding window dataset',
          authoredAt: '2026-12-28T10:00:00Z',
          authorLogin: 'ademkrks',
          isOwnContribution: true,
          htmlUrl:
            'https://github.com/ademkrks/fingpt-micro/commit/1234567890abcdef1234567890abcdef12345678'
        }
      ]
    };
    const customTrRoot = buildVirtualTree(snapWithCommit, 'tr');
    const devLogTr = readVirtualFile(
      '/',
      '/projects/fingpt-micro/development.log',
      customTrRoot,
      'tr'
    );
    expect(devLogTr.ok).toBe(true);
    if (devLogTr.ok) {
      expect(devLogTr.content).toContain('feat(data): add causal sliding window dataset');
    }

    // 8. Terminal executeCommand respects active locale for cat/cd/ls errors and content
    const trCat = executeCommand('cat /projects/fip/README.md', {
      locale: 'tr',
      cwd: '/',
      history: [],
      theme: 'sage',
      motion: true
    });
    expect(trCat.lines.map((l) => l.text).join('\n')).toContain('Kategori: Öne Çıkan Projeler');
    const trCdFile = executeCommand('cd /profile/about.md', {
      locale: 'tr',
      cwd: '/',
      history: [],
      theme: 'sage',
      motion: true
    });
    expect(trCdFile.lines[0]?.text).toContain('Dizin değil');
  });
});
