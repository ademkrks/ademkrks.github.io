import type { Locale, RainDensity, RainSpeed, ThemeId } from '#lib/validation/preferences.ts';

export type NavSectionId =
  | 'profile'
  | 'projects'
  | 'openSource'
  | 'github'
  | 'experience'
  | 'skills'
  | 'notes'
  | 'certifications'
  | 'resume'
  | 'contact';

export interface Dictionary {
  meta: {
    siteTitle: string;
    description: string;
    ownerRoleShort: string;
  };
  skipToContent: string;
  topBar: {
    languageLabel: string;
    themeLabel: string;
    motionLabel: string;
    motionOn: string;
    motionOff: string;
    motionSettings: string;
    speedLabel: string;
    densityLabel: string;
    toggleRightPanel: string;
    showGitHubPanel: string;
    hideGitHubPanel: string;
    openMenu: string;
    closeMenu: string;
  };
  themes: Record<ThemeId, string>;
  rainSpeeds: Record<RainSpeed, string>;
  rainDensities: Record<RainDensity, string>;
  nav: Record<NavSectionId, string>;
  navGroups: {
    sections: string;
    projectsTree: string;
  };
  mobileTabs: {
    content: string;
    navigation: string;
    github: string;
    terminal: string;
  };
  profile: {
    paneTitle: string;
    role: string;
    education: string;
    summary: string;
    focusHeading: string;
    currentResearchHeading: string;
    fipTitle: string;
    fipMeta: string;
    fipNote: string;
    fingptTitle: string;
    fingptMeta: string;
    fingptNote: string;
    ctaExploreProjects: string;
    ctaDownloadCv: string;
    ctaDownloadCvPdf: string;
    cvPendingNote: string;
    linksHeading: string;
  };
  projects: {
    paneTitle: string;
    inspectorPrefix: string;
    featuredBadge: string;
    categoryLabels: {
      featured: string;
      engineering: string;
      experiments_academic: string;
    };
    categoryAll: string;
    openSourceCallout: string;
    openSourceLinkLabel: string;
    backToProjects: string;
    openProject: string;
    viewArchitecture: string;
    purposeHeading: string;
    problemStatementHeading: string;
    overviewHeading: string;
    stackHeading: string;
    architectureHeading: string;
    decisionsHeading: string;
    implementedHeading: string;
    plannedHeading: string;
    challengesHeading: string;
    roadmapHeading: string;
    activityHeading: string;
    roadmapStatus: {
      completed: string;
      next: string;
      in_progress: string;
      planned: string;
    };
    verifiedResultsHeading: string;
    screenshotsHeading: string;
    linksHeading: string;
    publicRepoLabel: string;
    demoLabel: string;
    privateRepoNotice: string;
    notLinkedYet: string;
    pendingEmptyState: string;
    noArchitectureYet: string;
    noImplementedYet: string;
    noPlannedYet: string;
    statusLabels: {
      in_development: string;
      active: string;
      pending_details: string;
    };
    visibilityLabels: {
      private: string;
      public: string;
      unverified: string;
    };
  };
  diagram: {
    nodeStatus: {
      implemented: string;
      in_progress: string;
      planned: string;
    };
    instructions: string;
    selectedNodeHeading: string;
    roleLabel: string;
    technologyLabel: string;
    rationaleLabel: string;
    statusLabel: string;
    connectionsLabel: string;
    noConnections: string;
  };
  sections: {
    github: {
      paneTitle: string;
      heading: string;
      syncStatusLabel: string;
      freshnessLabels: {
        fresh: string;
        partial: string;
        stale: string;
        degraded: string;
        awaiting_first_sync: string;
      };
      lastSyncLabel: string;
      lastChangeLabel: string;
      lastPublishedLabel: string;
      scheduleNote: string;
      coverageHeading: string;
      calendarHeading: string;
      calendarSubtext: string;
      calendarEmpty: string;
      statsHeading: string;
      tabs: {
        activity: string;
        repos: string;
        prs: string;
        commits: string;
        issues: string;
        releases: string;
      };
      emptyTab: string;
      externalTag: string;
      ownedTag: string;
      profileLinkLabel: string;
      modes: {
        public: string;
        private: string;
        combined: string;
      };
      modeHeadings: {
        public: string;
        private: string;
        combined: string;
      };
      privateStatusLabel: string;
      privateStatusLabels: {
        ok: string;
        partial: string;
        unconfigured: string;
        unavailable: string;
        failed: string;
      };
      privateProjectsHeading: string;
      allPrivateProjects: string;
      privateCommitsLabel: string;
      privateNotSyncedLabel: string;
      privateWithheldBadge: string;
      privateWithheldFallback: string;
      privateUnconfiguredEmpty: string;
      privateEmptyAfterSync: string;
      privateScopeBanner: string;
      privateCalendarHeading: string;
      privateCalendarSubtext: string;
      combinedSummaryHeading: string;
      combinedCalendarHeading: string;
      combinedCalendarSubtext: string;
      combinedNotice: string;
      publicBadge: string;
      privateBadge: string;
    };
    openSource: {
      paneTitle: string;
      heading: string;
      intro: string;
      separateNote: string;
      statusLabels: {
        merged: string;
        open: string;
        closed: string;
        unknown: string;
      };
      staleBadge: string;
      viewPrLabel: string;
      snapshotNote: string;
    };
    experience: {
      paneTitle: string;
      heading: string;
      educationHeading: string;
      graduationProjectLabel: string;
      relatedProjectLabel: string;
      emptyState: string;
      honestNote: string;
    };
    skills: {
      paneTitle: string;
      heading: string;
      intro: string;
      learningBadge: string;
      projectsLabel: string;
    };
    notes: {
      paneTitle: string;
      heading: string;
      emptyState: string;
      pipelineNote: string;
      backToNotes: string;
      referencesHeading: string;
      diagramHeading: string;
      readArticle: string;
    };
    certifications: {
      paneTitle: string;
      heading: string;
      emptyState: string;
      honestNote: string;
      courseScopeNote: string;
      dateNotSpecified: string;
      verifyCredential: string;
    };
    resume: {
      paneTitle: string;
      heading: string;
      educationHeading: string;
      pdfHeading: string;
      englishPdfLabel: string;
      turkishPdfLabel: string;
      lastUpdatedLabel: string;
      previewHeading: string;
      pdfUnavailable: string;
      downloadAction: string;
      openInNewTab: string;
      contactHeading: string;
    };
    contact: {
      paneTitle: string;
      heading: string;
      intro: string;
      channelsHeading: string;
      emailLabel: string;
      portfolioLabel: string;
      directEmailFallback: string;
      formHeading: string;
      endpointPending: string;
      privacyNotice: string;
      fullName: string;
      email: string;
      companyOptional: string;
      subject: string;
      message: string;
      submitLabel: string;
      submittingLabel: string;
      validationError: string;
      unconfiguredError: string;
      rateLimitError: string;
      networkError: string;
      successMessage: string;
      notPublished: string;
    };
  };
  rightPanel: {
    activityHeading: string;
    syncStatusLabel: string;
    syncStatusValue: string;
    syncScheduleNote: string;
    activityEmpty: string;
    reposHeading: string;
    reposEmpty: string;
    collapseLabel: string;
    expandLabel: string;
    openGithubPage: string;
    privateHeading: string;
    privateUnconfigured: string;
  };
  terminal: {
    regionLabel: string;
    inputLabel: string;
    placeholder: string;
    bootLine: string;
    unknownCommand: string;
    autocompleteHint: string;
  };
  palette: {
    title: string;
    placeholder: string;
    empty: string;
    close: string;
    groups: {
      navigation: string;
      projects: string;
      themes: string;
      actions: string;
    };
  };
  statusBar: {
    focus: string;
    open: string;
    help: string;
    commands: string;
    downloadCv: string;
  };
}

export const DICTIONARIES: Record<Locale, Dictionary> = {
  en: {
    meta: {
      siteTitle: 'ademkrks.dev — Ali Adem Karakaş',
      description:
        'Interactive terminal portfolio of Ali Adem Karakaş — Computer Engineering final-year student focusing on software architecture, backend systems, data engineering, and applied ML.',
      ownerRoleShort: 'Ali Adem Karakaş · Computer Engineering'
    },
    skipToContent: 'Skip to main content',
    topBar: {
      languageLabel: 'Language',
      themeLabel: 'Theme',
      motionLabel: 'Motion',
      motionOn: 'On',
      motionOff: 'Off',
      motionSettings: 'Binary Rain settings',
      speedLabel: 'Speed',
      densityLabel: 'Density',
      toggleRightPanel: 'Toggle GitHub activity panel',
      showGitHubPanel: 'Show GitHub',
      hideGitHubPanel: 'Hide GitHub',
      openMenu: 'Menu',
      closeMenu: 'Close'
    },
    themes: {
      sage: 'Sage',
      amber: 'Amber',
      slate: 'Slate',
      graphite: 'Graphite',
      ivory: 'Ivory'
    },
    rainSpeeds: {
      slow: 'Slow',
      normal: 'Normal',
      brisk: 'Brisk'
    },
    rainDensities: {
      low: 'Low',
      medium: 'Medium',
      high: 'High'
    },
    nav: {
      profile: 'Profile',
      projects: 'Projects',
      openSource: 'Open Source',
      github: 'GitHub Activity',
      experience: 'Experience',
      skills: 'Skills',
      notes: 'Engineering Notes',
      certifications: 'Certifications',
      resume: 'CV / Resume',
      contact: 'Contact'
    },
    navGroups: {
      sections: 'Navigation',
      projectsTree: 'projects/'
    },
    mobileTabs: {
      content: 'Content',
      navigation: 'Menu',
      github: 'GitHub',
      terminal: 'Terminal'
    },
    profile: {
      paneTitle: 'PROFILE / whoami',
      role: 'Computer Engineering Student',
      education: 'Harran University — Final Year',
      summary:
        'I am a final-year Computer Engineering student at Harran University, working on software engineering, backend development, software architecture, data engineering, and artificial intelligence.',
      focusHeading: 'Focus areas',
      currentResearchHeading: 'Current projects',
      fipTitle: 'Financial Intelligence Platform (FIP)',
      fipMeta: 'Graduation project · In development · Private repository',
      fipNote:
        'Financial data engineering, data integrity, reproducible experiments, temporal leakage prevention, and time-series analysis.',
      fingptTitle: 'FinGPT Micro',
      fingptMeta: 'AI Research · In development · Public repository',
      fingptNote:
        'PyTorch project exploring the fundamental architecture of GPT-style language models and financial NLP through incremental milestones.',
      ctaExploreProjects: 'Explore projects',
      ctaDownloadCv: 'CV / Resume',
      ctaDownloadCvPdf: 'Download CV (EN PDF)',
      cvPendingNote: 'CV PDF has not been published yet; it will be linked once verified.',
      linksHeading: 'Public links'
    },
    projects: {
      paneTitle: 'PROJECTS / index',
      inspectorPrefix: 'PROJECT INSPECTOR /',
      featuredBadge: 'FEATURED',
      categoryLabels: {
        featured: 'Featured Projects',
        engineering: 'Engineering Projects',
        experiments_academic: 'Experiments & Academic Projects'
      },
      categoryAll: 'All (13)',
      openSourceCallout:
        'Open-source contributions (Dreamshift) are tracked separately and do not inflate the 13 owned portfolio projects.',
      openSourceLinkLabel: 'View open-source contributions',
      backToProjects: 'All projects',
      openProject: 'Open project',
      viewArchitecture: 'Architecture',
      purposeHeading: 'Purpose',
      problemStatementHeading: 'Problem statement',
      overviewHeading: 'Overview',
      stackHeading: 'Technical stack',
      architectureHeading: 'Interactive architecture',
      decisionsHeading: 'Technical decisions',
      implementedHeading: 'Implemented features',
      plannedHeading: 'Planned features',
      challengesHeading: 'Challenges & limitations',
      roadmapHeading: 'Development roadmap',
      activityHeading: 'Development activity',
      roadmapStatus: {
        completed: 'COMPLETED',
        next: 'NEXT MILESTONE',
        in_progress: 'IN PROGRESS',
        planned: 'PLANNED'
      },
      verifiedResultsHeading: 'Verified results',
      screenshotsHeading: 'Screenshots',
      linksHeading: 'Verified links',
      publicRepoLabel: 'Public repository',
      demoLabel: 'Live demo',
      privateRepoNotice: 'Repository is intentionally private.',
      notLinkedYet: 'Not published yet.',
      pendingEmptyState: 'Verified technical details for this project have not been supplied yet.',
      noArchitectureYet: 'No verified architecture diagram published for this project yet.',
      noImplementedYet: 'No public implemented feature list verified yet.',
      noPlannedYet: 'No additional planned items listed.',
      statusLabels: {
        in_development: 'In development',
        active: 'Active',
        pending_details: 'Details pending'
      },
      visibilityLabels: {
        private: 'Private repository',
        public: 'Public repository',
        unverified: 'Visibility unverified'
      }
    },
    diagram: {
      nodeStatus: {
        implemented: 'IMPLEMENTED',
        in_progress: 'IN PROGRESS',
        planned: 'PLANNED'
      },
      instructions:
        'Select or Tab to any component node to inspect its role, technology, and status.',
      selectedNodeHeading: 'Component inspector',
      roleLabel: 'Role',
      technologyLabel: 'Technology',
      rationaleLabel: 'Rationale',
      statusLabel: 'Status',
      connectionsLabel: 'Connected components',
      noConnections: 'Terminal stage (no downstream nodes).'
    },
    sections: {
      github: {
        paneTitle: 'GITHUB ACTIVITY / snapshot',
        heading: 'Public GitHub Activity',
        syncStatusLabel: 'Snapshot status:',
        freshnessLabels: {
          fresh: 'Verified public snapshot',
          partial: 'Partial coverage (rate-limit or endpoint warning)',
          stale: 'Stale snapshot (>36h since last successful check)',
          degraded: 'Degraded — showing last-known-good snapshot',
          awaiting_first_sync: 'Awaiting first verified sync'
        },
        lastSyncLabel: 'Last successful sync',
        lastChangeLabel: 'Last content change',
        lastPublishedLabel: 'Last published',
        scheduleNote:
          'Automated best-effort ~15 min GitHub Actions schedule; unchanged syncs skip redeployment.',
        coverageHeading: 'Scope & coverage limitations',
        calendarHeading: 'Verified Public Activity Heatmap',
        calendarSubtext:
          'Computed exclusively from verified public commits, pull requests, issues, and releases (excludes private contributions).',
        calendarEmpty: 'No verified public activity records in the current 52-week window.',
        statsHeading: 'Verified Public Summary',
        tabs: {
          activity: 'Activity',
          repos: 'Repositories',
          prs: 'Pull Requests',
          commits: 'Commits',
          issues: 'Issues',
          releases: 'Releases'
        },
        emptyTab: 'No verified public records in this category.',
        externalTag: 'external',
        ownedTag: 'owned',
        profileLinkLabel: 'View public profile on GitHub',
        modes: {
          public: 'Public Activity',
          private: 'Selected Private Projects',
          combined: 'Combined Activity'
        },
        modeHeadings: {
          public: 'Public GitHub Activity',
          private: 'Selected Private Project Activity',
          combined: 'Combined GitHub Activity'
        },
        privateStatusLabel: 'Private project sync:',
        privateStatusLabels: {
          ok: 'Verified allowlisted private metadata',
          partial: 'Partial coverage (historical backfill or sync incomplete)',
          unconfigured: 'Not configured yet',
          unavailable: 'Temporarily unavailable',
          failed: 'Sync unavailable — preserving last verified metadata'
        },
        privateProjectsHeading: 'Authorized Private Projects (Allowlist Only)',
        allPrivateProjects: 'All authorized (3)',
        privateCommitsLabel: 'verified commits',
        privateNotSyncedLabel: 'Not yet synchronized',
        privateWithheldBadge: '[Headline withheld]',
        privateWithheldFallback: 'Private development commit (message withheld by privacy policy)',
        privateUnconfiguredEmpty:
          'Private project activity has not been synchronized yet. Public GitHub synchronization continues independently; allowlisted metadata for FIP, CipherGroup, and Milevora will appear once private sync is enabled.',
        privateEmptyAfterSync:
          'No verified private commits were recorded in the current coverage window.',
        privateScopeBanner:
          'Private repositories remain strictly private. Only approved project display names, commit timestamps, short SHAs, counts, and explicitly approved headlines are published (unapproved commit messages remain withheld).',
        privateCalendarHeading: 'Authorized Private Project Heatmap',
        privateCalendarSubtext:
          'Computed exclusively from verified @ademkrks commits across allowlisted private projects (FIP, CipherGroup, Milevora).',
        combinedSummaryHeading: 'Combined Verified Summary (Public + Authorized Private)',
        combinedCalendarHeading: 'Combined Verified Activity Heatmap',
        combinedCalendarSubtext:
          'Combines verified public open-source records with deduplicated authorized private project commits without double-counting.',
        combinedNotice:
          'Public open-source contributions and authorized private project development are clearly separated and deduplicated.',
        publicBadge: 'PUBLIC',
        privateBadge: 'PRIVATE'
      },
      openSource: {
        paneTitle: 'OPEN SOURCE / contributions',
        heading: 'Open Source Contributions',
        intro:
          'Verified pull request contributions to external public open-source repositories. External forks are tracked separately and never counted as independently created projects.',
        separateNote:
          'Contribution statuses are read dynamically from the validated GitHub snapshot rather than hardcoded as permanently current.',
        statusLabels: {
          merged: 'MERGED',
          open: 'OPEN',
          closed: 'CLOSED',
          unknown: 'STATUS UNKNOWN'
        },
        staleBadge: 'SNAPSHOT STALE',
        viewPrLabel: 'View pull request on GitHub',
        snapshotNote: 'Status reflects the latest validated GitHub snapshot.'
      },
      experience: {
        paneTitle: 'EXPERIENCE & EDUCATION / timeline',
        heading: 'Experience & Education',
        educationHeading: 'Education',
        graduationProjectLabel: 'Graduation project',
        relatedProjectLabel: 'Inspect project',
        emptyState: 'No verified work or internship entries have been published yet.',
        honestNote: 'Entries will appear here once verified roles and dates are provided.'
      },
      skills: {
        paneTitle: 'SKILLS / evidence-matrix',
        heading: 'Technical Skills',
        intro:
          'Evidence-based technology groupings linked to the portfolio projects where each tool is applied or actively studied. Subjective skill meters and proficiency percentages are intentionally omitted.',
        learningBadge: 'Learning',
        projectsLabel: 'Projects:'
      },
      notes: {
        paneTitle: 'ENGINEERING NOTES / index',
        heading: 'Engineering Notes',
        emptyState: 'No engineering notes have been published yet.',
        pipelineNote:
          'Build-time sanitized Markdown rendering with syntax-highlighted code blocks, technical diagrams, tags, and verified references is active; technical articles will appear here once approved and published.',
        backToNotes: 'All engineering notes',
        referencesHeading: 'References',
        diagramHeading: 'Technical diagram',
        readArticle: 'Read article'
      },
      certifications: {
        paneTitle: 'CERTIFICATIONS / records',
        heading: 'Certifications',
        emptyState: 'No certifications have been published yet.',
        honestNote:
          'Course certificates or verified credentials will be listed here once approved.',
        courseScopeNote:
          'Owner-reported BTK Akademi course certificates (as listed in the owner CV). Issue dates, certificate IDs, and independent verification URLs are omitted because none were supplied.',
        dateNotSpecified: 'Course certificate · Issue date not specified',
        verifyCredential: 'Verify credential'
      },
      resume: {
        paneTitle: 'CV / RESUME',
        heading: 'Curriculum Vitae / Resume',
        educationHeading: 'Education',
        pdfHeading: 'CV PDF Documents (EN / TR)',
        englishPdfLabel: 'English CV (PDF)',
        turkishPdfLabel: 'Turkish CV (PDF)',
        lastUpdatedLabel: 'Last updated',
        previewHeading: 'Document preview',
        pdfUnavailable:
          'The verified English and Turkish CV PDF files have not been uploaded yet. Inline preview and direct downloads will activate once the official documents are supplied.',
        downloadAction: 'Download PDF',
        openInNewTab: 'Open PDF',
        contactHeading: 'Public contact channels'
      },
      contact: {
        paneTitle: 'CONTACT / channels',
        heading: 'Contact',
        intro: 'Reach out regarding software engineering, data systems, or research collaboration.',
        channelsHeading: 'Public channels',
        emailLabel: 'Email',
        portfolioLabel: 'Portfolio',
        directEmailFallback: 'Email directly',
        formHeading: 'Send a message',
        endpointPending:
          'Formspree endpoint is not configured yet. Submissions are disabled until a verified endpoint ID is connected (no simulated delivery). Please use direct email above.',
        privacyNotice:
          'Privacy notice: Submitted form fields are processed via Formspree (a third-party form service) to deliver email notifications.',
        fullName: 'Full Name',
        email: 'Email',
        companyOptional: 'Company / Organization (Optional)',
        subject: 'Subject',
        message: 'Message',
        submitLabel: 'Send message',
        submittingLabel: 'Sending...',
        validationError: 'Please check the required fields and fix any validation errors.',
        unconfiguredError: 'Cannot submit: Formspree endpoint is not yet configured.',
        rateLimitError:
          'Too many requests right now. Please wait a moment and try again, or use direct email.',
        networkError:
          'Submission failed due to a network or service error. Please try again later.',
        successMessage: 'Message delivered successfully.',
        notPublished: 'Not published yet'
      }
    },
    rightPanel: {
      activityHeading: 'GITHUB ACTIVITY',
      syncStatusLabel: 'Sync status:',
      syncStatusValue: 'Awaiting Phase 3 sync pipeline',
      syncScheduleNote: 'Automated ~15 min best-effort public sync planned in Phase 3.',
      activityEmpty: 'No verified public activity snapshot loaded yet.',
      reposHeading: 'PUBLIC REPOSITORIES',
      reposEmpty: 'Public repositories for @ademkrks will populate after the first verified sync.',
      collapseLabel: 'Collapse panel',
      expandLabel: 'Expand GitHub panel',
      openGithubPage: 'Open GitHub view',
      privateHeading: 'PRIVATE PROJECTS',
      privateUnconfigured: 'Private sync unconfigured (FIP, CipherGroup, Milevora)'
    },
    terminal: {
      regionLabel: 'Interactive portfolio terminal',
      inputLabel: 'Terminal command input',
      placeholder: 'type a command (help, ls, inspect fip, theme slate) — Tab to complete',
      bootLine: 'Ali Adem Karakaş — Computer Engineering Student (Harran University)',
      unknownCommand: 'Command not found. Type "help" to list available portfolio commands.',
      autocompleteHint: 'Matches:'
    },
    palette: {
      title: 'Command Palette',
      placeholder: 'Search sections, projects, commands, or themes...',
      empty: 'No matching commands or views.',
      close: 'Close',
      groups: {
        navigation: 'Navigation',
        projects: 'Projects',
        themes: 'Themes',
        actions: 'Actions'
      }
    },
    statusBar: {
      focus: 'Focus',
      open: 'Open',
      help: 'Help',
      commands: 'Commands',
      downloadCv: 'CV / Resume'
    }
  },
  tr: {
    meta: {
      siteTitle: 'ademkrks.dev — Ali Adem Karakaş',
      description:
        'Ali Adem Karakaş için etkileşimli terminal portfolyosu — Bilgisayar Mühendisliği son sınıf öğrencisi; yazılım mimarisi, backend sistemleri, veri mühendisliği ve uygulamalı makine öğrenmesi.',
      ownerRoleShort: 'Ali Adem Karakaş · Bilgisayar Mühendisliği'
    },
    skipToContent: 'Ana içeriğe geç',
    topBar: {
      languageLabel: 'Dil',
      themeLabel: 'Tema',
      motionLabel: 'Animasyon',
      motionOn: 'Açık',
      motionOff: 'Kapalı',
      motionSettings: 'Binary Rain ayarları',
      speedLabel: 'Hız',
      densityLabel: 'Yoğunluk',
      toggleRightPanel: 'GitHub aktivite panelini aç/kapat',
      showGitHubPanel: 'GitHub Göster',
      hideGitHubPanel: 'GitHub Gizle',
      openMenu: 'Menü',
      closeMenu: 'Kapat'
    },
    themes: {
      sage: 'Sage',
      amber: 'Amber',
      slate: 'Slate',
      graphite: 'Graphite',
      ivory: 'Ivory'
    },
    rainSpeeds: {
      slow: 'Yavaş',
      normal: 'Normal',
      brisk: 'Akıcı'
    },
    rainDensities: {
      low: 'Düşük',
      medium: 'Orta',
      high: 'Yüksek'
    },
    nav: {
      profile: 'Profil',
      projects: 'Projeler',
      openSource: 'Açık Kaynak',
      github: 'GitHub Aktivitesi',
      experience: 'Deneyim',
      skills: 'Yetenekler',
      notes: 'Mühendislik Notları',
      certifications: 'Sertifikalar',
      resume: 'CV / Özgeçmiş',
      contact: 'İletişim'
    },
    navGroups: {
      sections: 'Navigasyon',
      projectsTree: 'projects/'
    },
    mobileTabs: {
      content: 'İçerik',
      navigation: 'Menü',
      github: 'GitHub',
      terminal: 'Terminal'
    },
    profile: {
      paneTitle: 'PROFİL / whoami',
      role: 'Bilgisayar Mühendisliği Öğrencisi',
      education: 'Harran Üniversitesi — Son Sınıf',
      summary:
        'Harran Üniversitesi Bilgisayar Mühendisliği son sınıf öğrencisiyim. Yazılım mühendisliği, backend geliştirme, yazılım mimarisi, veri mühendisliği ve yapay zekâ alanlarında çalışmalar yürütüyorum.',
      focusHeading: 'Odak alanları',
      currentResearchHeading: 'Güncel projeler',
      fipTitle: 'Financial Intelligence Platform (FIP)',
      fipMeta: 'Bitirme projesi · Geliştirme aşamasında · Özel repository',
      fipNote:
        'Finansal veri mühendisliği, veri bütünlüğü, tekrarlanabilir deneyler, zamansal veri sızıntısının önlenmesi ve zaman serisi analizi.',
      fingptTitle: 'FinGPT Micro',
      fingptMeta: 'Yapay Zekâ Araştırması · Geliştirme aşamasında · Herkese açık repository',
      fingptNote:
        'GPT tabanlı dil modellerinin temel mimarisini ve finansal NLP uygulamalarını aşamalı olarak inceleyen PyTorch projesi.',
      ctaExploreProjects: 'Projeleri incele',
      ctaDownloadCv: 'CV / Özgeçmiş',
      ctaDownloadCvPdf: 'CV İndir (TR PDF)',
      cvPendingNote: 'CV PDF dosyası henüz yayımlanmadı; doğrulandığında eklenecektir.',
      linksHeading: 'Herkese açık bağlantılar'
    },
    projects: {
      paneTitle: 'PROJELER / dizin',
      inspectorPrefix: 'PROJE İNCELEME /',
      featuredBadge: 'ÖNE ÇIKAN',
      categoryLabels: {
        featured: 'Öne Çıkan Projeler',
        engineering: 'Mühendislik Projeleri',
        experiments_academic: 'Deneyler ve Akademik Projeler'
      },
      categoryAll: 'Tümü (13)',
      openSourceCallout:
        'Açık kaynak katkıları (Dreamshift) ayrı olarak takip edilir ve 13 kişisel proje sayısını şişirmez.',
      openSourceLinkLabel: 'Açık kaynak katkılarını görüntüle',
      backToProjects: 'Tüm projeler',
      openProject: 'Projeyi aç',
      viewArchitecture: 'Mimari',
      purposeHeading: 'Kullanım amacı',
      problemStatementHeading: 'Problem tanımı',
      overviewHeading: 'Genel bakış',
      stackHeading: 'Teknoloji seti',
      architectureHeading: 'İnteraktif mimari',
      decisionsHeading: 'Teknik kararlar',
      implementedHeading: 'Uygulanmış özellikler',
      plannedHeading: 'Planlanan özellikler',
      challengesHeading: 'Zorluklar ve sınırlılıklar',
      roadmapHeading: 'Geliştirme yol haritası',
      activityHeading: 'Geliştirme aktivitesi',
      roadmapStatus: {
        completed: 'TAMAMLANDI',
        next: 'SONRAKİ HEDEF',
        in_progress: 'GELİŞTİRİLİYOR',
        planned: 'PLANLANDI'
      },
      verifiedResultsHeading: 'Doğrulanmış sonuçlar',
      screenshotsHeading: 'Ekran görüntüleri',
      linksHeading: 'Doğrulanmış bağlantılar',
      publicRepoLabel: 'Herkese açık repository',
      demoLabel: 'Canlı demo',
      privateRepoNotice: 'Repository kasıtlı olarak private tutulmaktadır.',
      notLinkedYet: 'Henüz yayımlanmadı.',
      pendingEmptyState: 'Bu proje için doğrulanmış teknik detaylar henüz sağlanmadı.',
      noArchitectureYet: 'Bu proje için henüz doğrulanmış mimari diyagramı yayımlanmadı.',
      noImplementedYet: 'Henüz doğrulanmış uygulanmış özellik listesi eklenmedi.',
      noPlannedYet: 'Ek planlanan özellik belirtilmedi.',
      statusLabels: {
        in_development: 'Geliştirme aşamasında',
        active: 'Aktif',
        pending_details: 'Detaylar bekleniyor'
      },
      visibilityLabels: {
        private: 'Özel repository',
        public: 'Herkese açık repository',
        unverified: 'Görünürlük doğrulanmadı'
      }
    },
    diagram: {
      nodeStatus: {
        implemented: 'UYGULANDI',
        in_progress: 'GELİŞTİRİLİYOR',
        planned: 'PLANLANDI'
      },
      instructions:
        'Görevi, teknolojisi ve durumunu incelemek için herhangi bir bileşen düğümüne tıklayın veya Tab ile seçin.',
      selectedNodeHeading: 'Bileşen inceleyici',
      roleLabel: 'Görev',
      technologyLabel: 'Teknoloji',
      rationaleLabel: 'Tercih nedeni',
      statusLabel: 'Durum',
      connectionsLabel: 'Bağlantılı bileşenler',
      noConnections: 'Son aşama (bağlı alt bileşen yok).'
    },
    sections: {
      github: {
        paneTitle: 'GİTHUB AKTİVİTESİ / snapshot',
        heading: 'Herkese Açık GitHub Aktivitesi',
        syncStatusLabel: 'Snapshot durumu:',
        freshnessLabels: {
          fresh: 'Doğrulanmış public snapshot',
          partial: 'Kısmi kapsam (rate-limit veya uç nokta uyarısı)',
          stale: 'Eski snapshot (son başarılı kontrolden >36 saat geçti)',
          degraded: 'Hatalı son kontrol — son doğrulanmış snapshot gösteriliyor',
          awaiting_first_sync: 'İlk doğrulanmış senkronizasyon bekleniyor'
        },
        lastSyncLabel: 'Son başarılı senkronizasyon',
        lastChangeLabel: 'Son içerik değişikliği',
        lastPublishedLabel: 'Son yayınlama',
        scheduleNote:
          'GitHub Actions üzerinden yaklaşık 15 dakikalık best-effort zamanlama; veri değişmediğinde gereksiz deploy yapılmaz.',
        coverageHeading: 'Kapsam ve sınırlar',
        calendarHeading: 'Doğrulanmış Public Aktivite Takvimi',
        calendarSubtext:
          'Yalnızca doğrulanmış herkese açık commit, pull request, issue ve release kayıtlarından hesaplanır (özel repo katkılarını içermez).',
        calendarEmpty: 'Mevcut 52 haftalık pencerede doğrulanmış public aktivite kaydı yok.',
        statsHeading: 'Doğrulanmış Public Özet',
        tabs: {
          activity: 'Aktivite',
          repos: 'Repolar',
          prs: 'Pull Request',
          commits: 'Commitler',
          issues: 'Issue',
          releases: 'Release'
        },
        emptyTab: 'Bu kategoride doğrulanmış public kayıt bulunmuyor.',
        externalTag: 'dış repo',
        ownedTag: 'kendi',
        profileLinkLabel: 'GitHub public profilini görüntüle',
        modes: {
          public: 'Herkese Açık Aktivite',
          private: 'Seçili Özel Projeler',
          combined: 'Birleşik Aktivite'
        },
        modeHeadings: {
          public: 'Herkese Açık GitHub Aktivitesi',
          private: 'Seçili Özel Proje Aktivitesi',
          combined: 'Birleşik GitHub Aktivitesi'
        },
        privateStatusLabel: 'Özel proje senkronizasyonu:',
        privateStatusLabels: {
          ok: 'Doğrulanmış izinli özel proje metadatası',
          partial: 'Kısmi kapsam (tarihsel aktarım veya senkronizasyon tamamlanmadı)',
          unconfigured: 'Henüz yapılandırılmadı',
          unavailable: 'Geçici olarak erişilemiyor',
          failed: 'Senkronizasyon başarısız — son doğrulanmış metadata korunuyor'
        },
        privateProjectsHeading: 'Yetkilendirilmiş Özel Projeler (Sadece İzin Listesi)',
        allPrivateProjects: 'Tüm izinli projeler (3)',
        privateCommitsLabel: 'doğrulanmış commit',
        privateNotSyncedLabel: 'Henüz senkronize edilmedi',
        privateWithheldBadge: '[Başlık gizlendi]',
        privateWithheldFallback:
          'Özel proje geliştirme commiti (mesaj gizlilik politikası gereği gizlendi)',
        privateUnconfiguredEmpty:
          'Özel proje aktivitesi henüz senkronize edilmedi. Herkese açık GitHub senkronizasyonu bağımsız çalışır; FIP, CipherGroup ve Milevora için izinli metadata özel senkronizasyon etkinleştirildiğinde görünecektir.',
        privateEmptyAfterSync:
          'Mevcut kapsam penceresinde doğrulanmış özel proje commiti bulunamadı.',
        privateScopeBanner:
          'Özel repolar kesinlikle private kalır. Yalnızca onaylı proje adları, commit tarihleri, kısa SHA değerleri, sayılar ve açıkça onaylanmış başlıklar yayımlanır (onaylanmayan commit mesajları gizlenir).',
        privateCalendarHeading: 'Yetkilendirilmiş Özel Proje Aktivite Takvimi',
        privateCalendarSubtext:
          'Yalnızca izinli özel projelerdeki (FIP, CipherGroup, Milevora) doğrulanmış @ademkrks commit kayıtlarından hesaplanır.',
        combinedSummaryHeading: 'Birleşik Doğrulanmış Özet (Public + İzinli Özel)',
        combinedCalendarHeading: 'Birleşik Doğrulanmış Aktivite Takvimi',
        combinedCalendarSubtext:
          'Doğrulanmış herkese açık katkılar ile tekilleştirilmiş izinli özel proje commitlerini çifte sayım olmadan birleştirir.',
        combinedNotice:
          'Herkese açık açık kaynak katkıları ile özel proje geliştirmeleri açıkça ayrılır ve tekilleştirilir.',
        publicBadge: 'PUBLIC',
        privateBadge: 'ÖZEL'
      },
      openSource: {
        paneTitle: 'AÇIK KAYNAK / katkılar',
        heading: 'Açık Kaynak Katkıları',
        intro:
          'Harici herkese açık kaynaklı repolara yapılan doğrulanmış pull request katkıları. Dış proje çatallamaları ayrı olarak takip edilir ve kişisel proje olarak sayılmaz.',
        separateNote:
          'Katkı durumları kalıcı olarak sabitlenmez; doğrulanmış GitHub snapshot verisinden dinamik olarak okunur.',
        statusLabels: {
          merged: 'MERGE EDİLDİ',
          open: 'AÇIK',
          closed: 'KAPANDI',
          unknown: 'DURUM BİLİNMİYOR'
        },
        staleBadge: 'ESKİ SNAPSHOT',
        viewPrLabel: 'Pull request bağlantısını GitHub üzerinde aç',
        snapshotNote: 'Durum en son doğrulanmış GitHub snapshot kaydını yansıtır.'
      },
      experience: {
        paneTitle: 'DENEYİM VE EĞİTİM / zaman çizelgesi',
        heading: 'Deneyim ve Eğitim',
        educationHeading: 'Eğitim',
        graduationProjectLabel: 'Bitirme projesi',
        relatedProjectLabel: 'Projeyi incele',
        emptyState: 'Henüz doğrulanmış iş veya staj kaydı yayımlanmadı.',
        honestNote: 'Doğrulanmış rol ve tarih bilgileri sağlandığında burada listelenecektir.'
      },
      skills: {
        paneTitle: 'YETENEKLER / kanıt-matrisi',
        heading: 'Teknik Yetenekler',
        intro:
          'Her teknolojinin fiilen kullanıldığı veya öğrenme aşamasında incelendiği portfolyo projeleriyle ilişkilendirilmiş teknik alanlar. Öznel yetkinlik yüzdeleri ve seviye çubukları kasıtlı olarak kullanılmamıştır.',
        learningBadge: 'Öğrenme',
        projectsLabel: 'Projeler:'
      },
      notes: {
        paneTitle: 'MÜHENDİSLİK NOTLARI / dizin',
        heading: 'Mühendislik Notları',
        emptyState: 'Henüz yayımlanmış mühendislik notu bulunmuyor.',
        pipelineNote:
          'Kod renklendirme, teknik diyagram, etiket ve doğrulanmış kaynakça destekli build-time sanitize Markdown altyapısı hazırdır; teknik yazılar onaylandığında burada yayımlanacaktır.',
        backToNotes: 'Tüm mühendislik notları',
        referencesHeading: 'Kaynaklar',
        diagramHeading: 'Teknik diyagram',
        readArticle: 'Makaleyi oku'
      },
      certifications: {
        paneTitle: 'SERTİFİKALAR / kayıtlar',
        heading: 'Sertifikalar',
        emptyState: 'Henüz sertifika kaydı yayımlanmadı.',
        honestNote:
          'Kurs sertifikaları veya doğrulanmış belgeler onaylandığında burada listelenecektir.',
        courseScopeNote:
          'Sahibi tarafından bildirilen BTK Akademi kurs sertifikalarıdır (CV kaydına dayalıdır; bağımsız olarak doğrulanmış profesyonel yeterlilik belgesi değildir). Sağlanmadığı için düzenlenme tarihi, sertifika kimliği ve doğrulama bağlantısı yer almamaktadır.',
        dateNotSpecified: 'Kurs sertifikası · Düzenlenme tarihi belirtilmedi',
        verifyCredential: 'Sertifikayı doğrula'
      },
      resume: {
        paneTitle: 'CV / ÖZGEÇMİŞ',
        heading: 'CV / Özgeçmiş',
        educationHeading: 'Eğitim',
        pdfHeading: 'CV PDF Belgeleri (TR / EN)',
        englishPdfLabel: 'İngilizce CV (PDF)',
        turkishPdfLabel: 'Türkçe CV (PDF)',
        lastUpdatedLabel: 'Son güncelleme',
        previewHeading: 'Belge önizleme',
        pdfUnavailable:
          'Doğrulanmış Türkçe ve İngilizce CV PDF dosyaları henüz yüklenmedi. Resmî belgeler sağlandığında önizleme ve doğrudan indirme bağlantıları etkinleşecektir.',
        downloadAction: 'PDF İndir',
        openInNewTab: 'PDF Aç',
        contactHeading: 'Herkese açık iletişim kanalları'
      },
      contact: {
        paneTitle: 'İLETİŞİM / kanallar',
        heading: 'İletişim',
        intro:
          'Yazılım mühendisliği, veri sistemleri veya araştırma iş birlikleri için ulaşabilirsiniz.',
        channelsHeading: 'Herkese açık kanallar',
        emailLabel: 'E-posta',
        portfolioLabel: 'Portfolyo',
        directEmailFallback: 'Doğrudan e-posta gönder',
        formHeading: 'Mesaj gönder',
        endpointPending:
          'Formspree endpoint henüz yapılandırılmadı. Doğrulanmış endpoint ID bağlanana kadar gönderim devre dışıdır (sahte gönderim simülasyonu yapılmaz). Lütfen yukarıdaki doğrudan e-posta bağlantısını kullanın.',
        privacyNotice:
          'Gizlilik bildirimi: Gönderilen form verileri e-posta bildirimi amacıyla üçüncü taraf Formspree servisi üzerinden işlenir.',
        fullName: 'Ad Soyad',
        email: 'E-posta',
        companyOptional: 'Şirket / Kurum (Opsiyonel)',
        subject: 'Konu',
        message: 'Mesaj',
        submitLabel: 'Mesaj gönder',
        submittingLabel: 'Gönderiliyor...',
        validationError: 'Lütfen zorunlu alanları kontrol edin ve doğrulama hatalarını düzeltin.',
        unconfiguredError: 'Gönderilemiyor: Formspree endpoint henüz yapılandırılmadı.',
        rateLimitError:
          'Şu anda çok fazla istek gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin veya doğrudan e-posta kullanın.',
        networkError:
          'Ağ veya servis hatası nedeniyle gönderilemedi. Lütfen daha sonra tekrar deneyin.',
        successMessage: 'Mesajınız başarıyla iletildi.',
        notPublished: 'Henüz yayımlanmadı'
      }
    },
    rightPanel: {
      activityHeading: 'GİTHUB AKTİVİTESİ',
      syncStatusLabel: 'Senkronizasyon:',
      syncStatusValue: 'Aşama 3 senkronizasyonu bekleniyor',
      syncScheduleNote: 'Aşama 3 ile ~15 dakikalık otomatik public senkronizasyon planlanıyor.',
      activityEmpty: 'Henüz doğrulanmış public aktivite snapshot verisi yüklenmedi.',
      reposHeading: 'HERKESE AÇIK REPOLAR',
      reposEmpty: '@ademkrks herkese açık repoları ilk doğrulanmış senkronizasyonla listelenecek.',
      collapseLabel: 'Paneli daralt',
      expandLabel: 'GitHub panelini genişlet',
      openGithubPage: 'GitHub görünümünü aç',
      privateHeading: 'ÖZEL PROJELER',
      privateUnconfigured: 'Özel senkronizasyon yapılandırılmadı (FIP, CipherGroup, Milevora)'
    },
    terminal: {
      regionLabel: 'Etkileşimli portfolyo terminali',
      inputLabel: 'Terminal komut girişi',
      placeholder: 'komut yazın (help, ls, inspect fip, theme slate) — Tab ile tamamla',
      bootLine: 'Ali Adem Karakaş — Bilgisayar Mühendisliği Öğrencisi (Harran Üniversitesi)',
      unknownCommand: 'Komut bulunamadı. Kullanılabilir portfolyo komutları için "help" yazın.',
      autocompleteHint: 'Eşleşmeler:'
    },
    palette: {
      title: 'Komut Paleti',
      placeholder: 'Bölüm, proje, komut veya tema ara...',
      empty: 'Eşleşen komut veya görünüm bulunamadı.',
      close: 'Kapat',
      groups: {
        navigation: 'Navigasyon',
        projects: 'Projeler',
        themes: 'Temalar',
        actions: 'İşlemler'
      }
    },
    statusBar: {
      focus: 'Odak',
      open: 'Aç',
      help: 'Yardım',
      commands: 'Komutlar',
      downloadCv: 'CV / Özgeçmiş'
    }
  }
};

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}
