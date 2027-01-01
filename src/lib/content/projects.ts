import { z } from 'zod';
import { SafeExternalUrlSchema } from '#lib/validation/url.ts';

const LocalizedStringSchema = z.object({
  en: z.string().min(1),
  tr: z.string().min(1)
});

export const PROJECT_CATEGORIES = ['featured', 'engineering', 'experiments_academic'] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const PROJECT_SLUGS = [
  'fip',
  'fingpt-micro',
  'milevora',
  'movieshelf',
  'ciphergroup',
  'vault',
  'business-lead-finder',
  'soru-havuzu',
  'digital-maintenance-issue-tracker',
  'esya-takasi',
  'nasa-space-apps',
  'efsane-vadisi-rpg',
  'cpp-ecommerce'
] as const;

export type ProjectSlug = (typeof PROJECT_SLUGS)[number];

export const ArchitectureNodeStatusSchema = z.enum(['implemented', 'in_progress', 'planned']);
export type ArchitectureNodeStatus = z.infer<typeof ArchitectureNodeStatusSchema>;

export const ArchitectureNodeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: LocalizedStringSchema,
  role: LocalizedStringSchema,
  technology: z.string().min(1),
  rationale: LocalizedStringSchema,
  status: ArchitectureNodeStatusSchema,
  x: z.number().min(0).max(900),
  y: z.number().min(0).max(460),
  width: z.number().min(100).max(260),
  height: z.number().min(48).max(110),
  connections: z.array(z.string())
});

export const ArchitectureEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  label: LocalizedStringSchema.optional()
});

export const ArchitectureDiagramSchema = z.object({
  title: LocalizedStringSchema,
  scopeNote: LocalizedStringSchema,
  viewBoxWidth: z.number().int().positive(),
  viewBoxHeight: z.number().int().positive(),
  nodes: z.array(ArchitectureNodeSchema).min(1),
  edges: z.array(ArchitectureEdgeSchema)
});

export type ArchitectureNode = z.infer<typeof ArchitectureNodeSchema>;
export type ArchitectureDiagram = z.infer<typeof ArchitectureDiagramSchema>;

export const TechnicalDecisionSchema = z.object({
  title: LocalizedStringSchema,
  rationale: LocalizedStringSchema
});

export const RoadmapPhaseSchema = z.object({
  phase: z.string().min(1),
  title: LocalizedStringSchema,
  status: z.enum(['completed', 'next', 'in_progress', 'planned']),
  items: z.array(LocalizedStringSchema).min(1)
});

export type RoadmapPhase = z.infer<typeof RoadmapPhaseSchema>;

export const ProjectSchema = z.object({
  slug: z.enum(PROJECT_SLUGS),
  name: z.string().min(1),
  category: z.enum(PROJECT_CATEGORIES),
  featured: z.boolean(),
  classification: LocalizedStringSchema,
  shortDescription: LocalizedStringSchema,
  problemStatement: LocalizedStringSchema.nullable().default(null),
  detailedMarkdown: LocalizedStringSchema,
  purpose: LocalizedStringSchema,
  status: z.enum(['in_development', 'active', 'pending_details']),
  visibility: z.enum(['private', 'public', 'unverified']),
  techStack: z.array(z.string()),
  architecture: ArchitectureDiagramSchema.nullable(),
  technicalDecisions: z.array(TechnicalDecisionSchema),
  implementedFeatures: z.array(LocalizedStringSchema),
  plannedFeatures: z.array(LocalizedStringSchema),
  challengesAndLimitations: z.array(LocalizedStringSchema).default([]),
  roadmapPhases: z.array(RoadmapPhaseSchema).default([]),
  verifiedResults: z.array(LocalizedStringSchema).default([]),
  images: z.array(
    z.object({
      src: z.string().min(1),
      alt: LocalizedStringSchema,
      caption: LocalizedStringSchema.optional()
    })
  ),
  publicRepoUrl: SafeExternalUrlSchema.nullable(),
  demoUrl: SafeExternalUrlSchema.nullable()
});

export type Project = z.infer<typeof ProjectSchema>;

const rawProjects: Project[] = [
  // =========================================================================
  // FEATURED PROJECTS (4)
  // =========================================================================
  {
    slug: 'fip',
    name: 'Financial Intelligence Platform (FIP)',
    category: 'featured',
    featured: true,
    classification: {
      en: 'Featured · Graduation Project · In Development · Private Repository',
      tr: 'Öne Çıkan · Bitirme Projesi · Geliştirme Aşamasında · Özel Repository'
    },
    shortDescription: {
      en: 'A financial intelligence and machine learning research platform designed for reliable market data ingestion, storage, validation, and analysis. It focuses on data integrity, reproducible experiments, temporal leakage prevention, and time-series analysis.',
      tr: 'Finansal piyasa verilerinin güvenilir biçimde toplanması, saklanması, doğrulanması ve analiz edilmesi amacıyla geliştirilen finansal istihbarat ve makine öğrenmesi araştırma platformu. Veri bütünlüğü, tekrarlanabilir deneyler, zamansal veri sızıntısının önlenmesi ve zaman serisi analizi üzerine odaklanmaktadır.'
    },
    problemStatement: {
      en: 'Ad-hoc financial scripts frequently suffer from silent schema drift, missing timestamps, mutable datasets, and temporal look-ahead leakage before analytical modeling even begins.',
      tr: 'Tek seferlik finansal veri betikleri çoğu zaman modelleme aşamasına geçilmeden önce sessiz şema kayması, eksik zaman damgaları, değişen veri setleri ve zamansal veri sızıntısı sorunlarıyla karşılaşır.'
    },
    detailedMarkdown: {
      en: `**Financial Intelligence Platform (FIP)** is a graduation and research platform engineered around strict data integrity, reproducible experimentation, and leakage-resistant time-series analysis.

- **Initial research market:** Binance Spot \`BTC/USDT\`.
- **Engineering focus:** Immutable market data storage, point-in-time data contracts, validation gates, and read-only inspection workflows prior to downstream ML modeling.
- **Future research direction:** Evaluating whether **FinGPT Micro** can contribute to FIP's financial news intelligence and market impact research (research direction only — not an implemented runtime dependency).

> **Visibility & Scope Notice:** The FIP repository remains strictly private. No proprietary source code, unpublished research findings, trained production models, live trading capabilities, or unverified forecasting accuracy claims are published here.`,
      tr: `**Financial Intelligence Platform (FIP)**; sıkı veri bütünlüğü, tekrarlanabilir deneyler ve zamansal veri sızıntısına dayanıklı zaman serisi analizi odağında geliştirilen bitirme ve araştırma platformudur.

- **Başlangıç araştırma piyasası:** Binance Spot \`BTC/USDT\`.
- **Mühendislik odağı:** Değiştirilemez piyasa veri depolaması, nokta-zamanlı (point-in-time) veri sözleşmeleri, doğrulama kapıları ve makine öğrenmesi modellemesi öncesinde salt okunur veri inceleme altyapısı.
- **Gelecek araştırma yönü:** **FinGPT Micro** projesinin FIP'in finansal haber istihbaratı ve piyasa etkisi araştırmalarına katkı sağlayıp sağlayamayacağının değerlendirilmesi (yalnızca araştırma yönüdür; uygulanmış bir bağımlılık değildir).

> **Görünürlük ve Kapsam Notu:** FIP repository'si kesinlikle private kalmaktadır. Burada özel kaynak kodları, yayımlanmamış araştırma belgeleri, eğitilmiş üretim modelleri, canlı alım-satım veya doğrulanmamış tahmin başarısı iddiaları yayımlanmaz.`
    },
    purpose: {
      en: 'Establish a disciplined, reproducible financial data engineering and time-series research foundation with strict temporal integrity guarantees before introducing predictive models.',
      tr: 'Tahmin modellerine geçmeden önce sıkı zamansal bütünlük garantilerine sahip disiplinli ve tekrarlanabilir bir finansal veri mühendisliği ve zaman serisi araştırma temeli oluşturmak.'
    },
    status: 'in_development',
    visibility: 'private',
    techStack: ['Python', 'DuckDB', 'Apache Parquet', 'SQLite', 'SQL'],
    architecture: {
      title: {
        en: 'FIP High-Level Research Pipeline',
        tr: 'FIP Üst Düzey Araştırma Mimarisi'
      },
      scopeNote: {
        en: 'High-level public overview only. Established data foundations are clearly separated from planned research modules.',
        tr: 'Yalnızca üst düzey herkese açık özet. Kurulmuş veri temelleri ile planlanan araştırma modülleri açıkça ayrılmıştır.'
      },
      viewBoxWidth: 760,
      viewBoxHeight: 250,
      nodes: [
        {
          id: 'ingestion',
          name: { en: 'Market Data Ingestion', tr: 'Piyasa Veri Alımı' },
          role: {
            en: 'Acquires historical Binance Spot BTC/USDT market data into reproducible staging workflows.',
            tr: 'Tarihsel Binance Spot BTC/USDT piyasa verilerini tekrarlanabilir hazırlık akışlarına alır.'
          },
          technology: 'Python',
          rationale: {
            en: 'Deterministic data ingestion scripts with explicit schema and range controls.',
            tr: 'Açık şema ve aralık denetimlerine sahip deterministik veri alım betikleri.'
          },
          status: 'implemented',
          x: 20,
          y: 30,
          width: 190,
          height: 68,
          connections: ['validation']
        },
        {
          id: 'validation',
          name: {
            en: 'Validation & Point-in-Time Contracts',
            tr: 'Doğrulama ve Point-in-Time Sözleşmeleri'
          },
          role: {
            en: 'Enforces data integrity checks, timestamp invariants, and leakage-resistant point-in-time boundaries.',
            tr: 'Veri bütünlüğü kontrollerini, zaman damgası kurallarını ve sızıntıya dayanıklı nokta-zaman sınırlarını uygular.'
          },
          technology: 'Python + SQL Contracts',
          rationale: {
            en: 'Prevents silent corruption and look-ahead bias before datasets enter analytical storage.',
            tr: 'Veri setleri analitik depolamaya girmeden önce sessiz bozulmayı ve gelecek verisi sızıntısını önler.'
          },
          status: 'implemented',
          x: 275,
          y: 30,
          width: 210,
          height: 68,
          connections: ['storage', 'metadata']
        },
        {
          id: 'storage',
          name: { en: 'Immutable Analytical Storage', tr: 'Değiştirilemez Analitik Depolama' },
          role: {
            en: 'Persists immutable columnar datasets and supports read-only data inspection queries.',
            tr: 'Değiştirilemez sütun tabanlı veri setlerini saklar ve salt okunur veri inceleme sorgularını destekler.'
          },
          technology: 'DuckDB + Apache Parquet',
          rationale: {
            en: 'Fast embedded vectorized SQL and immutable Parquet partitions without external database servers.',
            tr: 'Harici veritabanı sunucusu olmadan hızlı gömülü vektörel SQL ve değiştirilemez Parquet bölümleri.'
          },
          status: 'implemented',
          x: 545,
          y: 30,
          width: 195,
          height: 68,
          connections: ['ml-research']
        },
        {
          id: 'metadata',
          name: { en: 'Run & Lineage Ledger', tr: 'Çalışma ve İz Kaydı' },
          role: {
            en: 'Tracks reproducible processing runs, dataset provenance, and integrity verification records.',
            tr: 'Tekrarlanabilir işleme koşularını, veri kökenini ve bütünlük doğrulama kayıtlarını tutar.'
          },
          technology: 'SQLite + SQL',
          rationale: {
            en: 'Lightweight transactional metadata tracking with zero external server overhead.',
            tr: 'Harici sunucu gerektirmeyen hafif ve işlemsel metadata takibi.'
          },
          status: 'implemented',
          x: 275,
          y: 150,
          width: 210,
          height: 68,
          connections: ['storage']
        },
        {
          id: 'ml-research',
          name: {
            en: 'Forecasting, Regime & News Research',
            tr: 'Tahmin, Rejim ve Haber Araştırması'
          },
          role: {
            en: 'Planned research modules covering 15m/30m/60m horizons, regime detection, drift monitoring, backtesting, and paper trading.',
            tr: '15dk/30dk/60dk ufukları, rejim tespiti, kavram kayması izleme, backtesting ve paper trading araştırmalarını kapsayan planlı modüller.'
          },
          technology: 'Python ML Research',
          rationale: {
            en: 'Keeps experimental modeling strictly downstream of verified point-in-time data contracts.',
            tr: 'Deneysel modellemeyi doğrulanmış nokta-zamanlı veri sözleşmelerinin kesin olarak sonrasında tutar.'
          },
          status: 'planned',
          x: 545,
          y: 150,
          width: 195,
          height: 68,
          connections: []
        }
      ],
      edges: [
        { from: 'ingestion', to: 'validation' },
        { from: 'validation', to: 'storage' },
        { from: 'validation', to: 'metadata' },
        { from: 'metadata', to: 'storage' },
        { from: 'storage', to: 'ml-research' }
      ]
    },
    technicalDecisions: [
      {
        title: {
          en: 'Immutable Apache Parquet storage queried via embedded DuckDB',
          tr: 'Gömülü DuckDB ile sorgulanan değiştirilemez Apache Parquet depolaması'
        },
        rationale: {
          en: 'Provides reproducible dataset snapshots, columnar compression, and fast local SQL inspection without operating an external database cluster.',
          tr: 'Ayrı bir veritabanı kümesi işletmeden tekrarlanabilir veri anlık görüntüleri, sütun sıkıştırma ve hızlı yerel SQL incelemesi sağlar.'
        }
      },
      {
        title: {
          en: 'Point-in-time data contracts before predictive modeling',
          tr: 'Tahmin modellemesi öncesinde point-in-time veri sözleşmeleri'
        },
        rationale: {
          en: 'Isolates temporal leakage prevention as a first-class engineering boundary rather than an afterthought in modeling notebooks.',
          tr: 'Zamansal veri sızıntısının önlenmesini modelleme not defterlerinde ikincil bir kontrol değil, birinci sınıf mühendislik sınırı olarak ele alır.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'Historical market data infrastructure (initial market: Binance Spot BTC/USDT)',
        tr: 'Tarihsel piyasa verisi altyapısı (başlangıç piyasası: Binance Spot BTC/USDT)'
      },
      {
        en: 'Data integrity and validation mechanisms',
        tr: 'Veri bütünlüğü ve doğrulama mekanizmaları'
      },
      {
        en: 'Reproducible data processing workflows',
        tr: 'Tekrarlanabilir veri işleme iş akışları'
      },
      {
        en: 'Immutable data storage principles (Apache Parquet + DuckDB)',
        tr: 'Değiştirilemez veri depolama prensipleri (Apache Parquet + DuckDB)'
      },
      {
        en: 'Point-in-time data contracts and leakage-resistant evaluation foundations',
        tr: 'Point-in-time veri sözleşmeleri ve veri sızıntısına dayanıklı değerlendirme temelleri'
      },
      {
        en: 'Read-only data inspection infrastructure',
        tr: 'Salt okunur veri inceleme altyapısı'
      }
    ],
    plannedFeatures: [
      {
        en: 'Short-horizon price, volume, and volatility forecasting (15m, 30m, and 60m research horizons)',
        tr: 'Kısa ufuklu fiyat, hacim ve volatilite tahmini (15dk, 30dk ve 60dk araştırma ufukları)'
      },
      {
        en: 'Market regime detection and concept drift monitoring',
        tr: 'Piyasa rejimi tespiti ve kavram kayması (concept drift) izleme'
      },
      {
        en: 'Whale activity and order-flow analysis',
        tr: 'Balina aktivitesi ve emir akışı (order-flow) analizi'
      },
      {
        en: 'Financial news intelligence and market impact analysis (potential future research synergy with FinGPT Micro)',
        tr: 'Finansal haber istihbaratı ve piyasa etkisi analizi (FinGPT Micro ile olası gelecek araştırma entegrasyonu)'
      },
      {
        en: 'Backtesting, paper trading, and multi-asset expansion',
        tr: 'Backtesting, paper trading ve çoklu varlık genişlemesi'
      }
    ],
    challengesAndLimitations: [
      {
        en: 'Active graduation research project; no trained production models, live trading execution, or validated forecasting accuracy are claimed.',
        tr: 'Devam eden bitirme araştırmasıdır; eğitilmiş üretim modeli, canlı alım-satım veya doğrulanmış tahmin başarısı iddia edilmez.'
      },
      {
        en: 'Repository remains strictly private to protect unpublished research structure and internal data contracts.',
        tr: 'Yayımlanmamış araştırma yapısını ve dahili veri sözleşmelerini korumak amacıyla repository kesinlikle private tutulmaktadır.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: null,
    demoUrl: null
  },
  {
    slug: 'fingpt-micro',
    name: 'FinGPT Micro',
    category: 'featured',
    featured: true,
    classification: {
      en: 'Featured · AI Research · In Development · Public Repository',
      tr: 'Öne Çıkan · Yapay Zekâ Araştırması · Geliştirme Aşamasında · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A PyTorch-based project focused on understanding the fundamental mechanisms of GPT-style language models and exploring their applications in financial natural language processing. It covers data preparation, Transformer architecture, model training, financial fine-tuning, and inference optimization through incremental development.',
      tr: 'GPT tabanlı büyük dil modellerinin temel çalışma prensiplerini anlamak ve finansal doğal dil işleme uygulamalarını araştırmak için geliştirilen PyTorch tabanlı bir proje. Veri hazırlama, Transformer mimarisi, model eğitimi, finansal ince ayar ve çıkarım optimizasyonunu aşamalı olarak ele almaktadır.'
    },
    problemStatement: {
      en: 'Treating large language models strictly as black-box APIs obscures how tokenization, document packing, causal attention, and chronological data splitting govern model behavior — especially in temporal financial NLP domains.',
      tr: 'Büyük dil modellerini yalnızca kapalı kutu API olarak kullanmak; tokenizasyon, belge paketleme, nedensel dikkat mekanizması ve kronolojik veri ayrımının özellikle zamansal finansal NLP alanındaki davranışını gizler.'
    },
    detailedMarkdown: {
      en: `**FinGPT Micro** is an incremental PyTorch research project exploring the core building blocks of decoder-only GPT language models and financial-domain NLP extensions.

- **Educational Lineage:** Inspired by the educational progression of Sebastian Raschka's *Build a Large Language Model (From Scratch)*, paired with independent engineering discipline, strict typing, automated tests, and planned financial-domain temporal integrity extensions.
- **Current Verified Progress:** **Phase 1 — Data Pipeline** is completed (GPT-2 BPE tokenizer integration via \`tiktoken\`, typed tokenizer wrapper, document packing, sliding-window causal LM dataset, input/target token preparation, DataLoader integration, and automated \`pytest\` suite).
- **Next Milestone:** **Phase 2 — GPT Architecture** (embeddings, causal multi-head self-attention, layer normalization, feed-forward networks, Transformer blocks, decoder-only GPT model).
- **Future Research Direction:** Evaluating whether FinGPT Micro can contribute to FIP's financial news intelligence and market impact analysis.

> **Accuracy Notice:** \`tiktoken\` is integrated as an existing GPT-2 BPE tokenizer library (not implemented from scratch). The GPT architecture, GPT-2 124M weight-loading compatibility, LoRA fine-tuning, KV-Cache inference, and trained financial model weights are **planned** milestones — not completed features.`,
      tr: `**FinGPT Micro**, decoder-only GPT dil modellerinin temel yapı taşlarını ve finansal alan odaklı doğal dil işleme uzantılarını aşamalı olarak inceleyen PyTorch tabanlı bir araştırma projesidir.

- **Eğitsel Kaynak:** Sebastian Raschka'nın *Build a Large Language Model (From Scratch)* eserinin öğretici ilerleyişinden esinlenmiş olup bağımsız mühendislik disiplini, tip güvenliği, otomatik testler ve planlanan finansal zamansal veri bütünlüğü uzantılarıyla geliştirilmektedir.
- **Son İncelenen Geliştirme Durumu:** **Aşama 1 — Veri Boru Hattı** tamamlanmıştır (\`tiktoken\` üzerinden GPT-2 BPE tokenizer entegrasyonu, tipli tokenizer sarmalayıcısı, belge paketleme, kayan pencereli nedensel dil modelleme veri seti, girdi/hedef token hazırlığı, DataLoader entegrasyonu ve otomatik \`pytest\` testleri).
- **Sonraki Hedef:** **Aşama 2 — GPT Mimarisi** (token ve konumsal gömmeler, nedensel çok başlı öz-dikkat, katman normalizasyonu, ileri beslemeli ağlar, Transformer blokları, decoder-only GPT mimarisi).
- **Gelecek Araştırma:** FinGPT Micro'nun FIP'in finansal haber istihbaratı ve piyasa etkisi araştırmalarına katkı sağlayıp sağlayamayacağının değerlendirilmesi.

> **Doğruluk Notu:** \`tiktoken\` mevcut bir GPT-2 BPE tokenizer kütüphanesi olarak entegre edilmiştir (sıfırdan yazılmış bir tokenizer algoritması değildir). GPT motoru, GPT-2 124M ağırlık uyumluluğu, LoRA, KV-Cache ve eğitilmiş model ağırlıkları henüz **planlanan** aşamalardır.`
    },
    purpose: {
      en: 'Build deep engineering fluency in GPT-style Transformer internals through testable, phase-gated milestones while investigating temporal data integrity for financial NLP.',
      tr: 'Test edilebilir ve aşamalı hedeflerle GPT tarzı Transformer iç mekanizmalarında derin mühendislik hakimiyeti kazanmak ve finansal NLP için zamansal veri bütünlüğünü araştırmak.'
    },
    status: 'in_development',
    visibility: 'public',
    techStack: ['Python', 'PyTorch', 'tiktoken', 'pytest', 'Ruff'],
    architecture: {
      title: {
        en: 'FinGPT Micro Incremental Pipeline Architecture',
        tr: 'FinGPT Micro Aşamalı Boru Hattı Mimarisi'
      },
      scopeNote: {
        en: 'Phase 1 data pipeline stages (left 4 nodes) are implemented; GPT modeling, training, fine-tuning, and evaluation stages (bottom row) are planned.',
        tr: 'Aşama 1 veri boru hattı bileşenleri (üst sıra, ilk 4 düğüm) uygulanmıştır; GPT modeli, eğitim, ince ayar ve değerlendirme aşamaları (alt sıra) planlanmıştır.'
      },
      viewBoxWidth: 820,
      viewBoxHeight: 260,
      nodes: [
        {
          id: 'data-sources',
          name: { en: 'Data Sources', tr: 'Veri Kaynakları' },
          role: {
            en: 'Provides raw text corpora for causal language modeling preparation.',
            tr: 'Nedensel dil modelleme hazırlığı için ham metin derlemlerini sağlar.'
          },
          technology: 'Python',
          rationale: {
            en: 'Decouples source corpus loading from tokenization and tensor batching.',
            tr: 'Kaynak derlem yüklemesini tokenizasyon ve tensör gruplamasından ayırır.'
          },
          status: 'implemented',
          x: 15,
          y: 25,
          width: 175,
          height: 68,
          connections: ['tokenizer']
        },
        {
          id: 'tokenizer',
          name: { en: 'Tokenizer Wrapper', tr: 'Tokenizer Sarmalayıcı' },
          role: {
            en: 'Wraps GPT-2 BPE encoding and decoding via tiktoken with typed interfaces.',
            tr: 'tiktoken üzerinden GPT-2 BPE kodlama ve çözme işlemlerini tipli arayüzle sarmalar.'
          },
          technology: 'tiktoken (GPT-2 BPE)',
          rationale: {
            en: 'Reuses battle-tested GPT-2 BPE vocabulary for future GPT-2 weight compatibility.',
            tr: 'Gelecekteki GPT-2 ağırlık uyumluluğu için doğrulanmış GPT-2 BPE sözlüğünü kullanır.'
          },
          status: 'implemented',
          x: 220,
          y: 25,
          width: 175,
          height: 68,
          connections: ['packing']
        },
        {
          id: 'packing',
          name: { en: 'Document Packing', tr: 'Belge Paketleme' },
          role: {
            en: 'Packs tokenized sequences cleanly for fixed-context causal modeling windows.',
            tr: 'Tokenize edilmiş dizileri sabit bağlamlı nedensel modelleme pencereleri için paketler.'
          },
          technology: 'Python + PyTorch',
          rationale: {
            en: 'Minimizes wasted padding tokens during sequence batching.',
            tr: 'Dizi gruplaması sırasında gereksiz dolgu (padding) token israfını azaltır.'
          },
          status: 'implemented',
          x: 425,
          y: 25,
          width: 175,
          height: 68,
          connections: ['causal-dataset']
        },
        {
          id: 'causal-dataset',
          name: { en: 'Causal LM Dataset', tr: 'Nedensel LM Veri Seti' },
          role: {
            en: 'Builds sliding-window input/target token pairs with PyTorch DataLoader integration.',
            tr: 'PyTorch DataLoader entegrasyonuyla kayan pencereli girdi/hedef token çiftleri üretir.'
          },
          technology: 'PyTorch Dataset + DataLoader',
          rationale: {
            en: 'Verified with automated pytest checks prior to Transformer block implementation.',
            tr: 'Transformer blokları yazılmadan önce otomatik pytest testleriyle doğrulanmıştır.'
          },
          status: 'implemented',
          x: 630,
          y: 25,
          width: 175,
          height: 68,
          connections: ['gpt-model']
        },
        {
          id: 'gpt-model',
          name: { en: 'GPT Model', tr: 'GPT Modeli' },
          role: {
            en: 'Next milestone: embeddings, causal multi-head self-attention, LayerNorm, FFN, and Transformer blocks.',
            tr: 'Sonraki aşama: gömmeler, nedensel çok başlı öz-dikkat, LayerNorm, FFN ve Transformer blokları.'
          },
          technology: 'PyTorch nn.Module',
          rationale: {
            en: 'Explicit decoder-only architecture built transparently to study attention mechanics.',
            tr: 'Dikkat mekanizmalarını şeffaf biçimde incelemek için açık decoder-only mimari.'
          },
          status: 'planned',
          x: 630,
          y: 155,
          width: 175,
          height: 68,
          connections: ['training']
        },
        {
          id: 'training',
          name: { en: 'Training & Weights', tr: 'Eğitim ve Ağırlıklar' },
          role: {
            en: 'Planned small-scale pretraining loops, loss/perplexity metrics, and GPT-2 124M weight compatibility.',
            tr: 'Planlanan küçük ölçekli ön eğitim döngüleri, kayıp/perplexity ölçümleri ve GPT-2 124M ağırlık uyumluluğu.'
          },
          technology: 'PyTorch Training Loop',
          rationale: {
            en: 'Verifies architectural correctness via weight compatibility and reproducible loss curves.',
            tr: 'Ağırlık uyumluluğu ve tekrarlanabilir kayıp eğrileriyle mimari doğruluğu sınar.'
          },
          status: 'planned',
          x: 425,
          y: 155,
          width: 175,
          height: 68,
          connections: ['fine-tuning']
        },
        {
          id: 'fine-tuning',
          name: { en: 'Financial Fine-Tuning', tr: 'Finansal İnce Ayar' },
          role: {
            en: 'Planned chronological dataset splits, leakage checks, custom LoRA, and KV-Cache inference.',
            tr: 'Planlanan kronolojik veri ayrımı, sızıntı denetimleri, özel LoRA ve KV-Cache çıkarımı.'
          },
          technology: 'PyTorch + Custom LoRA',
          rationale: {
            en: 'Explores memory-constrained financial NLP adaptation without look-ahead bias.',
            tr: 'Gelecek verisi sızıntısı olmadan bellek kısıtlı finansal NLP uyarlamasını araştırır.'
          },
          status: 'planned',
          x: 220,
          y: 155,
          width: 175,
          height: 68,
          connections: ['evaluation']
        },
        {
          id: 'evaluation',
          name: { en: 'Evaluation', tr: 'Değerlendirme' },
          role: {
            en: 'Planned benchmarking, financial task evaluation, inference latency profiling, and attention visualization.',
            tr: 'Planlanan kıyaslamalar, finansal görev değerlendirmesi, çıkarım performansı ve dikkat görselleştirmesi.'
          },
          technology: 'pytest + Benchmarks',
          rationale: {
            en: 'Measures behavior rigorously before considering any downstream integration with FIP.',
            tr: 'FIP ile olası entegrasyon değerlendirilmeden önce davranışı nesnel olarak ölçer.'
          },
          status: 'planned',
          x: 15,
          y: 155,
          width: 175,
          height: 68,
          connections: []
        }
      ],
      edges: [
        { from: 'data-sources', to: 'tokenizer' },
        { from: 'tokenizer', to: 'packing' },
        { from: 'packing', to: 'causal-dataset' },
        { from: 'causal-dataset', to: 'gpt-model' },
        { from: 'gpt-model', to: 'training' },
        { from: 'training', to: 'fine-tuning' },
        { from: 'fine-tuning', to: 'evaluation' }
      ]
    },
    technicalDecisions: [
      {
        title: {
          en: 'Typed tiktoken GPT-2 BPE wrapper instead of an incompatible ad-hoc tokenizer',
          tr: 'Uyumsuz özel bir tokenizer yerine tipli tiktoken GPT-2 BPE sarmalayıcısı'
        },
        rationale: {
          en: 'Preserves exact vocabulary compatibility for planned Phase 3 GPT-2 124M weight loading while isolating external tokenizer dependencies behind a clean Python interface.',
          tr: 'Planlanan Aşama 3 GPT-2 124M ağırlık yükleme uyumluluğunu korurken harici tokenizer bağımlılığını temiz bir Python arayüzü arkasında izole eder.'
        }
      },
      {
        title: {
          en: 'Phase-gated development with pytest and Ruff quality checks from Phase 1',
          tr: 'Aşama 1’den itibaren pytest ve Ruff kalite kontrolleriyle aşamalı geliştirme'
        },
        rationale: {
          en: 'Ensures tensor shapes, windowing offsets, and packing boundaries are verified by automated tests before constructing Transformer blocks.',
          tr: 'Transformer blokları kurulmadan önce tensör boyutlarının, pencere kaydırmalarının ve paketleme sınırlarının otomatik testlerle doğrulanmasını sağlar.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'Phase 1 — GPT-2 BPE tokenizer integration through tiktoken and typed tokenizer wrapper',
        tr: 'Aşama 1 — tiktoken üzerinden GPT-2 BPE tokenizer entegrasyonu ve tipli tokenizer sarmalayıcısı'
      },
      {
        en: 'Phase 1 — Document packing and sliding-window causal language modeling dataset',
        tr: 'Aşama 1 — Belge paketleme ve kayan pencereli nedensel dil modelleme veri seti'
      },
      {
        en: 'Phase 1 — Input/target token preparation, PyTorch DataLoader integration, and automated pytest suite',
        tr: 'Aşama 1 — Girdi/hedef token hazırlığı, PyTorch DataLoader entegrasyonu ve otomatik pytest test paketi'
      }
    ],
    plannedFeatures: [
      {
        en: 'Phase 2 (Next) — Decoder-only GPT architecture (embeddings, causal multi-head self-attention, LayerNorm, FFN, Transformer blocks)',
        tr: 'Aşama 2 (Sonraki) — Decoder-only GPT mimarisi (gömmeler, nedensel çok başlı öz-dikkat, LayerNorm, FFN, Transformer blokları)'
      },
      {
        en: 'Phase 3 — Small-scale pretraining, loss/perplexity loops, and GPT-2 124M weight-loading compatibility',
        tr: 'Aşama 3 — Küçük ölçekli ön eğitim, kayıp/perplexity döngüleri ve GPT-2 124M ağırlık yükleme uyumluluğu'
      },
      {
        en: 'Phase 4 — Financial dataset preparation, chronological splitting, look-ahead bias prevention, and automated temporal leakage checks',
        tr: 'Aşama 4 — Finansal veri seti hazırlığı, kronolojik veri ayrımı, look-ahead yanlılığını önleme ve otomatik zamansal sızıntı kontrolleri'
      },
      {
        en: 'Phase 5 — Custom LoRA fine-tuning, KV-Cache inference, and memory-constrained experimentation',
        tr: 'Aşama 5 — Özel LoRA ince ayarı, KV-Cache çıkarımı ve bellek kısıtlı deneyler'
      },
      {
        en: 'Phase 6 — Benchmarking, financial task evaluation, inference measurements, attention visualization, and technical documentation',
        tr: 'Aşama 6 — Kıyaslama, finansal görev değerlendirmesi, çıkarım ölçümleri, dikkat görselleştirmesi ve teknik dokümantasyon'
      }
    ],
    challengesAndLimitations: [
      {
        en: 'Only Phase 1 (Data Pipeline) is currently completed; GPT architecture, GPT-2 weight compatibility, LoRA, KV-Cache, and trained weights are not yet implemented.',
        tr: 'Şu anda yalnızca Aşama 1 (Veri Boru Hattı) tamamlanmıştır; GPT mimarisi, GPT-2 ağırlık uyumluluğu, LoRA, KV-Cache ve eğitilmiş ağırlıklar henüz uygulanmamıştır.'
      },
      {
        en: 'No financial prediction accuracy or production NLP capability is claimed.',
        tr: 'Herhangi bir finansal tahmin başarısı veya üretim seviyesi NLP yeteneği iddia edilmemektedir.'
      }
    ],
    roadmapPhases: [
      {
        phase: 'Phase 1',
        title: { en: 'Data Pipeline', tr: 'Veri Boru Hattı' },
        status: 'completed',
        items: [
          {
            en: 'GPT-2 BPE tokenizer integration through tiktoken & typed wrapper',
            tr: 'tiktoken üzerinden GPT-2 BPE tokenizer entegrasyonu ve tipli sarmalayıcı'
          },
          {
            en: 'Document packing & sliding-window causal language modeling dataset',
            tr: 'Belge paketleme ve kayan pencereli nedensel dil modelleme veri seti'
          },
          {
            en: 'Input/target token preparation, DataLoader integration & automated pytest tests',
            tr: 'Girdi/hedef token hazırlığı, DataLoader entegrasyonu ve otomatik pytest testleri'
          }
        ]
      },
      {
        phase: 'Phase 2',
        title: { en: 'GPT Architecture', tr: 'GPT Mimarisi' },
        status: 'next',
        items: [
          { en: 'Token and positional embeddings', tr: 'Token ve konumsal gömmeler' },
          {
            en: 'Causal multi-head self-attention & layer normalization',
            tr: 'Nedensel çok başlı öz-dikkat ve katman normalizasyonu'
          },
          {
            en: 'Feed-forward networks, Transformer blocks & decoder-only GPT model',
            tr: 'İleri beslemeli ağlar, Transformer blokları ve decoder-only GPT mimarisi'
          }
        ]
      },
      {
        phase: 'Phase 3',
        title: { en: 'Training & Weight Compatibility', tr: 'Eğitim ve Ağırlık Uyumluluğu' },
        status: 'planned',
        items: [
          {
            en: 'Small-scale pretraining, training/evaluation loops, loss & perplexity',
            tr: 'Küçük ölçekli ön eğitim, eğitim/değerlendirme döngüleri, kayıp ve perplexity'
          },
          {
            en: 'GPT-2 124M weight-loading compatibility',
            tr: 'GPT-2 124M ağırlık yükleme uyumluluğu'
          }
        ]
      },
      {
        phase: 'Phase 4',
        title: { en: 'Temporal Data Integrity', tr: 'Zamansal Veri Bütünlüğü' },
        status: 'planned',
        items: [
          {
            en: 'Financial dataset preparation & chronological splitting',
            tr: 'Finansal veri seti hazırlığı ve kronolojik veri ayrımı'
          },
          {
            en: 'Look-ahead bias prevention & automated temporal leakage checks',
            tr: 'Gelecek verisi sızıntısını önleme ve otomatik zamansal sızıntı kontrolleri'
          }
        ]
      },
      {
        phase: 'Phase 5',
        title: { en: 'Fine-Tuning & Inference', tr: 'İnce Ayar ve Çıkarım' },
        status: 'planned',
        items: [
          {
            en: 'Custom LoRA implementation & financial NLP fine-tuning',
            tr: 'Özel LoRA uygulaması ve finansal NLP ince ayarı'
          },
          {
            en: 'KV-Cache inference & memory-constrained experimentation',
            tr: 'KV-Cache çıkarımı ve bellek kısıtlı deneyler'
          }
        ]
      },
      {
        phase: 'Phase 6',
        title: { en: 'Evaluation', tr: 'Değerlendirme' },
        status: 'planned',
        items: [
          {
            en: 'Benchmarking, financial task evaluation & inference performance measurements',
            tr: 'Kıyaslama, finansal görev değerlendirmesi ve çıkarım performansı ölçümleri'
          },
          {
            en: 'Attention visualization & technical documentation',
            tr: 'Dikkat görselleştirmesi ve teknik dokümantasyon'
          }
        ]
      }
    ],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/fingpt-micro',
    demoUrl: null
  },
  {
    slug: 'milevora',
    name: 'Milevora',
    category: 'featured',
    featured: true,
    classification: {
      en: 'Featured · In Development · Private Repository',
      tr: 'Öne Çıkan · Geliştirme Aşamasında · Özel Repository'
    },
    shortDescription: {
      en: 'A modular software platform designed for the transportation and logistics industry, focusing on identity and access management, organizational structures, fleet management, and the digitalization of freight operations.',
      tr: 'Taşımacılık ve lojistik sektörüne yönelik geliştirilen, modüler mimariye sahip bir yazılım platformu. Kimlik ve yetki yönetimi, organizasyon yapısı, filo yönetimi ve taşımacılık operasyonlarının dijitalleştirilmesi üzerine odaklanmaktadır.'
    },
    problemStatement: {
      en: 'Transportation and logistics workflows frequently rely on disconnected spreadsheets and messaging channels, lacking explicit tenant isolation, role boundaries, and structured fleet or freight domain models.',
      tr: 'Taşımacılık ve lojistik süreçleri çoğunlukla dağınık elektronik tablolar ve mesajlaşma kanalları üzerinden yürütülmekte; açık kiracı (tenant) sınırları, rol yönetimi ve yapılandırılmış filo/yük veri modelleri eksik kalmaktadır.'
    },
    detailedMarkdown: {
      en: `**Milevora** is a modular software engineering platform targeting transportation and logistics workflows within a unified TypeScript monorepo.

- **Architecture:** Modular NestJS backend paired with React web and React Native / Expo mobile clients, PostgreSQL with PostGIS geospatial capabilities, and Drizzle ORM.
- **Core Domain Foundations:** Identity and access management, organizational/tenant boundaries, role-based access control, fleet management foundations, and freight operation modeling.

> **Scope & Visibility Notice:** Milevora is under active development in a private repository. No commercial deployment, active customer base, automated route optimization engine, or completed logistics automation is claimed.`,
      tr: `**Milevora**, tek bir TypeScript monorepo yapısı içinde taşımacılık ve lojistik iş akışlarını hedefleyen modüler bir yazılım platformudur.

- **Mimari:** Modüler NestJS backend, React web ve React Native / Expo mobil istemcileri, coğrafi uzantılı PostgreSQL + PostGIS veritabanı ve Drizzle ORM katmanı.
- **Temel Alan Modülleri:** Kimlik ve yetki yönetimi, organizasyon ve kiracı (tenant) sınırları, rol tabanlı erişim denetimi, filo yönetimi temelleri ve yük operasyonları modellemesi.

> **Kapsam ve Görünürlük Notu:** Milevora özel bir repository içinde geliştirilmektedir. Ticari yayın, aktif müşteri kullanımı, operasyonel rota optimizasyonu veya tamamlanmış lojistik otomasyonu iddia edilmez.`
    },
    purpose: {
      en: 'Design a clean, multi-tenant modular logistics software foundation covering web, mobile, and geospatial relational data modeling.',
      tr: 'Web, mobil ve coğrafi ilişkisel veri modellemesini kapsayan temiz ve çok kiracılı (multi-tenant) modüler bir lojistik yazılım temeli tasarlamak.'
    },
    status: 'in_development',
    visibility: 'private',
    techStack: [
      'TypeScript',
      'NestJS',
      'React',
      'React Native',
      'Expo',
      'PostgreSQL',
      'PostGIS',
      'Drizzle ORM',
      'pnpm'
    ],
    architecture: {
      title: {
        en: 'Milevora Modular Platform Architecture',
        tr: 'Milevora Modüler Platform Mimarisi'
      },
      scopeNote: {
        en: 'High-level public architectural boundaries only; internal schemas and private business rules are omitted.',
        tr: 'Yalnızca üst düzey herkese açık mimari sınırlar gösterilmektedir; dahili şemalar ve özel iş kuralları gizli tutulmaktadır.'
      },
      viewBoxWidth: 760,
      viewBoxHeight: 220,
      nodes: [
        {
          id: 'clients',
          name: { en: 'Web & Mobile Clients', tr: 'Web ve Mobil İstemciler' },
          role: {
            en: 'Role-aware web dashboard and mobile interfaces within a shared pnpm monorepo.',
            tr: 'Ortak pnpm monorepo içinde rol odaklı web paneli ve mobil arayüzler.'
          },
          technology: 'React + React Native + Expo',
          rationale: {
            en: 'Shares domain TypeScript types across dispatch web views and mobile clients.',
            tr: 'Operasyon web ekranları ile mobil istemciler arasında ortak TypeScript tiplerini paylaşır.'
          },
          status: 'in_progress',
          x: 20,
          y: 72,
          width: 190,
          height: 70,
          connections: ['iam', 'domain-modules']
        },
        {
          id: 'iam',
          name: { en: 'IAM & Tenant Boundaries', tr: 'Kimlik, Yetki ve Tenant Sınırları' },
          role: {
            en: 'Handles authentication, organizational scoping, and role-based access control.',
            tr: 'Kimlik doğrulama, organizasyon kapsamı ve rol tabanlı erişim denetimini yönetir.'
          },
          technology: 'NestJS Guards & Modules',
          rationale: {
            en: 'Enforces explicit tenant and role separation across modular services.',
            tr: 'Modüler servisler boyunca açık organizasyon ve rol ayrımını zorunlu kılar.'
          },
          status: 'in_progress',
          x: 275,
          y: 25,
          width: 205,
          height: 68,
          connections: ['persistence']
        },
        {
          id: 'domain-modules',
          name: { en: 'Fleet & Freight Modules', tr: 'Filo ve Yük Modülleri' },
          role: {
            en: 'Models fleet entities, organizational hierarchies, and freight operation states.',
            tr: 'Filo varlıklarını, organizasyon hiyerarşilerini ve taşımacılık operasyon durumlarını modeller.'
          },
          technology: 'TypeScript + NestJS',
          rationale: {
            en: 'Keeps business boundaries modular so each logistics domain evolves independently.',
            tr: 'Her lojistik alanının bağımsız gelişebilmesi için iş sınırlarını modüler tutar.'
          },
          status: 'in_progress',
          x: 275,
          y: 125,
          width: 205,
          height: 68,
          connections: ['persistence']
        },
        {
          id: 'persistence',
          name: { en: 'Spatial Relational Store', tr: 'Coğrafi İlişkisel Depolama' },
          role: {
            en: 'Stores tenant records, fleet state, and geospatial operational entities.',
            tr: 'Organizasyon kayıtlarını, filo durumlarını ve coğrafi operasyon verilerini saklar.'
          },
          technology: 'PostgreSQL + PostGIS + Drizzle ORM',
          rationale: {
            en: 'Combines SQL relational integrity, PostGIS geospatial primitives, and type-safe Drizzle queries.',
            tr: 'SQL ilişkisel bütünlüğü, PostGIS coğrafi yetenekleri ve tip güvenli Drizzle sorgularını birleştirir.'
          },
          status: 'in_progress',
          x: 545,
          y: 72,
          width: 195,
          height: 70,
          connections: []
        }
      ],
      edges: [
        { from: 'clients', to: 'iam' },
        { from: 'clients', to: 'domain-modules' },
        { from: 'iam', to: 'persistence' },
        { from: 'domain-modules', to: 'persistence' }
      ]
    },
    technicalDecisions: [
      {
        title: {
          en: 'Modular NestJS monolith inside a pnpm TypeScript monorepo',
          tr: 'pnpm TypeScript monorepo içinde modüler NestJS monolit mimarisi'
        },
        rationale: {
          en: 'Enforces explicit module boundaries and shared contracts without the premature operational overhead of distributed microservices.',
          tr: 'Erken aşama mikroservis karmaşıklığına girmeden açık modül sınırları ve paylaşılan tip sözleşmeleri sağlar.'
        }
      },
      {
        title: {
          en: 'PostgreSQL + PostGIS with Drizzle ORM',
          tr: 'Drizzle ORM ile PostgreSQL + PostGIS veri katmanı'
        },
        rationale: {
          en: 'Supports spatial logistics modeling alongside strict SQL migrations and lightweight TypeScript query generation.',
          tr: 'Sıkı SQL göçleri ve hafif TypeScript sorgu üretimiyle birlikte coğrafi lojistik modellemesini destekler.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'Modular NestJS backend architecture and pnpm monorepo organization',
        tr: 'Modüler NestJS backend mimarisi ve pnpm monorepo organizasyonu'
      },
      {
        en: 'Authentication, authorization, and role-based access foundations',
        tr: 'Kimlik doğrulama, yetkilendirme ve rol tabanlı erişim temelleri'
      },
      {
        en: 'Organizational and multi-tenant boundary modeling',
        tr: 'Organizasyon ve çok kiracılı (tenant) sınır modellemesi'
      },
      {
        en: 'Fleet management foundations and freight operation domain modeling',
        tr: 'Filo yönetimi temelleri ve taşımacılık operasyon modellemesi'
      }
    ],
    plannedFeatures: [
      {
        en: 'Expanded operational dispatch workflows and end-to-end freight lifecycle views',
        tr: 'Genişletilmiş operasyonel sevk iş akışları ve uçtan uca yük yaşam döngüsü ekranları'
      },
      {
        en: 'Geospatial analytics and PostGIS-backed logistics tracking views',
        tr: 'Coğrafi analitik ve PostGIS destekli lojistik takip görünümleri'
      }
    ],
    challengesAndLimitations: [
      {
        en: 'Active development project in a private repository; no commercial deployment, active customers, or completed route optimization automation is claimed.',
        tr: 'Özel repository içinde geliştirme aşamasındadır; ticari yayın, aktif müşteri veya tamamlanmış rota optimizasyonu otomasyonu iddia edilmez.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: null,
    demoUrl: null
  },
  {
    slug: 'movieshelf',
    name: 'MovieShelf',
    category: 'featured',
    featured: true,
    classification: {
      en: 'Featured · Internship Project · Full Stack · Public Repository',
      tr: 'Öne Çıkan · Staj Projesi · Full Stack · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A full-stack web and mobile application that allows users to discover movies, create personal watchlists, manage favorites, rate films, and write reviews. Built around a layered REST API architecture.',
      tr: 'Kullanıcıların film keşfetmesine, kişisel izleme listeleri oluşturmasına, favorilerini yönetmesine, filmleri değerlendirmesine ve yorum yapmasına olanak sağlayan web ve mobil uygulama. Katmanlı REST API mimarisiyle geliştirilmiştir.'
    },
    problemStatement: {
      en: 'Delivering consistent movie discovery, watchlists, ratings, and reviews across both web and mobile clients requires cleanly separated API middleware, controller, service, and relational persistence layers.',
      tr: 'Hem web hem mobil istemcilerde tutarlı film keşfi, izleme listeleri, puanlama ve yorum deneyimi sunmak için ara katman, denetleyici, servis ve ilişkisel veritabanı katmanlarının temiz biçimde ayrılması gerekir.'
    },
    detailedMarkdown: {
      en: `**MovieShelf** is a full-stack web and mobile application developed during the software development internship at **Nokta Bilgisayar**.

- **Architecture:** Layered Node.js / Express.js REST API separating middleware, controllers, services, and Prisma ORM persistence on PostgreSQL, consumed by React web and React Native / Expo mobile clients with TMDB API movie metadata integration.
- **Public Repository:** Verified source code available at [ademkrks/movie-shelf](https://github.com/ademkrks/movie-shelf).`,
      tr: `**MovieShelf**, **Nokta Bilgisayar** yazılım geliştirme stajı süresince geliştirilen full-stack web ve mobil uygulamadır.

- **Mimari:** Ara katman (middleware), denetleyici (controller), servis ve PostgreSQL üzerinde Prisma ORM katmanlarını ayıran katmanlı Node.js / Express.js REST API; TMDB API film verisi entegrasyonu ile React web ve React Native / Expo mobil istemcileri.
- **Herkese Açık Repository:** Doğrulanmış kaynak kodu [ademkrks/movie-shelf](https://github.com/ademkrks/movie-shelf) adresinde yer almaktadır.`
    },
    purpose: {
      en: 'Build a unified cross-platform movie discovery and personal library system backed by a clean layered REST API and relational PostgreSQL schema.',
      tr: 'Temiz katmanlı REST API ve ilişkisel PostgreSQL şeması ile desteklenen çok platformlu film keşif ve kişisel kütüphane sistemi geliştirmek.'
    },
    status: 'active',
    visibility: 'public',
    techStack: [
      'Node.js',
      'Express.js',
      'Prisma',
      'PostgreSQL',
      'React',
      'React Native',
      'Expo',
      'TMDB API'
    ],
    architecture: {
      title: {
        en: 'MovieShelf Layered REST API Architecture',
        tr: 'MovieShelf Katmanlı REST API Mimarisi'
      },
      scopeNote: {
        en: 'End-to-end layered flow from Web and Mobile clients through Express middleware, controllers, services, Prisma ORM, and PostgreSQL.',
        tr: 'Web ve Mobil istemcilerden Express middleware, controller, service, Prisma ORM ve PostgreSQL katmanlarına uzanan katmanlı akış.'
      },
      viewBoxWidth: 820,
      viewBoxHeight: 240,
      nodes: [
        {
          id: 'clients',
          name: { en: 'Web & Mobile Clients', tr: 'Web ve Mobil İstemciler' },
          role: {
            en: 'Provides movie browsing, watchlists, favorites, ratings, and reviews on web and mobile.',
            tr: 'Web ve mobilde film keşfi, izleme listeleri, favoriler, puanlama ve yorum arayüzlerini sunar.'
          },
          technology: 'React + React Native + Expo',
          rationale: {
            en: 'Consistent client state and API consumption across browser and mobile platforms.',
            tr: 'Tarayıcı ve mobil platformlarda tutarlı istemci durumu ve API kullanımı sağlar.'
          },
          status: 'implemented',
          x: 15,
          y: 25,
          width: 175,
          height: 68,
          connections: ['rest-api']
        },
        {
          id: 'rest-api',
          name: { en: 'REST API & Middleware', tr: 'REST API ve Middleware' },
          role: {
            en: 'Routes HTTP endpoints and applies authentication, validation, and error-handling middleware.',
            tr: 'HTTP uç noktalarını yönlendirir; kimlik doğrulama, doğrulama ve hata ara katmanlarını uygular.'
          },
          technology: 'Node.js + Express.js',
          rationale: {
            en: 'Centralizes cross-cutting request concerns before business logic executes.',
            tr: 'İş mantığı çalışmadan önce çapraz istek kontrollerini merkezileştirir.'
          },
          status: 'implemented',
          x: 220,
          y: 25,
          width: 175,
          height: 68,
          connections: ['controllers']
        },
        {
          id: 'controllers',
          name: { en: 'Controllers', tr: 'Controller Katmanı' },
          role: {
            en: 'Translates validated HTTP requests into service calls and structured JSON responses.',
            tr: 'Doğrulanmış HTTP isteklerini servis çağrılarına ve yapılandırılmış JSON yanıtlarına dönüştürür.'
          },
          technology: 'Express Controllers',
          rationale: {
            en: 'Keeps HTTP transport handling separate from domain and persistence rules.',
            tr: 'HTTP aktarım yönetimini iş mantığı ve veritabanı kurallarından ayırır.'
          },
          status: 'implemented',
          x: 425,
          y: 25,
          width: 175,
          height: 68,
          connections: ['services']
        },
        {
          id: 'services',
          name: { en: 'Services & TMDB Integration', tr: 'Servis Katmanı ve TMDB' },
          role: {
            en: 'Implements watchlist, favorites, rating/review logic, and TMDB API movie discovery.',
            tr: 'İzleme listesi, favori, puan/yorum mantığını ve TMDB API film keşfini uygular.'
          },
          technology: 'Node.js Services + TMDB API',
          rationale: {
            en: 'Encapsulates reusable domain workflows independently of HTTP routing.',
            tr: 'Yeniden kullanılabilir iş akışlarını HTTP yönlendirmesinden bağımsız biçimde kapsüller.'
          },
          status: 'implemented',
          x: 630,
          y: 25,
          width: 175,
          height: 68,
          connections: ['prisma']
        },
        {
          id: 'prisma',
          name: { en: 'Prisma ORM', tr: 'Prisma ORM' },
          role: {
            en: 'Provides strongly typed database access and schema migrations.',
            tr: 'Güçlü tipli veritabanı erişimi ve şema göçlerini yönetir.'
          },
          technology: 'Prisma',
          rationale: {
            en: 'Eliminates raw query drift between application services and relational tables.',
            tr: 'Uygulama servisleri ile ilişkisel tablolar arasındaki sorgu uyumsuzluğunu ortadan kaldırır.'
          },
          status: 'implemented',
          x: 425,
          y: 145,
          width: 175,
          height: 68,
          connections: ['postgresql']
        },
        {
          id: 'postgresql',
          name: { en: 'PostgreSQL', tr: 'PostgreSQL' },
          role: {
            en: 'Persists users, watchlists, favorites, film ratings, and written reviews.',
            tr: 'Kullanıcıları, izleme listelerini, favorileri, film puanlarını ve yorumları saklar.'
          },
          technology: 'PostgreSQL',
          rationale: {
            en: 'Ensures relational integrity across user libraries, ratings, and review records.',
            tr: 'Kullanıcı kütüphaneleri, puanlamalar ve yorum kayıtları arasında ilişkisel bütünlük sağlar.'
          },
          status: 'implemented',
          x: 220,
          y: 145,
          width: 175,
          height: 68,
          connections: []
        }
      ],
      edges: [
        { from: 'clients', to: 'rest-api' },
        { from: 'rest-api', to: 'controllers' },
        { from: 'controllers', to: 'services' },
        { from: 'services', to: 'prisma' },
        { from: 'prisma', to: 'postgresql' }
      ]
    },
    technicalDecisions: [
      {
        title: {
          en: 'Strict Middleware → Controller → Service → Prisma layering',
          tr: 'Katı Middleware → Controller → Service → Prisma katmanlaşması'
        },
        rationale: {
          en: 'Prevents route handlers from coupling directly to SQL schemas and improves readability across web and mobile API endpoints.',
          tr: 'Uç nokta işleyicilerinin doğrudan veritabanı şemasına bağlanmasını önler ve web/mobil API uç noktalarının sürdürülebilirliğini artırır.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'User authentication and account sessions',
        tr: 'Kullanıcı kimlik doğrulama ve oturum yönetimi'
      },
      { en: 'Movie discovery backed by TMDB API', tr: 'TMDB API destekli film keşfi' },
      {
        en: 'Personal watchlists and favorites management',
        tr: 'Kişisel izleme listeleri ve favori yönetimi'
      },
      { en: 'Film ratings and written reviews', tr: 'Film puanlama ve yorum yazma' },
      {
        en: 'Web (React) and mobile (React Native / Expo) clients',
        tr: 'Web (React) ve mobil (React Native / Expo) istemcileri'
      },
      {
        en: 'Layered Express.js REST API with Prisma and PostgreSQL',
        tr: 'Prisma ve PostgreSQL destekli katmanlı Express.js REST API'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [
      {
        en: 'Project screenshots are intentionally omitted until owner-verified screenshots free of private user data or credentials are approved.',
        tr: 'Özel kullanıcı verisi veya kimlik bilgisi içermeyen onaylı ekran görüntüleri sağlanana kadar görseller kasıtlı olarak eklenmemiştir.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/movie-shelf',
    demoUrl: null
  },

  // =========================================================================
  // ENGINEERING PROJECTS (6)
  // =========================================================================
  {
    slug: 'ciphergroup',
    name: 'CipherGroup',
    category: 'engineering',
    featured: false,
    classification: {
      en: 'Engineering · Early-Stage Research · In Development · Private Repository',
      tr: 'Mühendislik · Erken Aşama Araştırma · Geliştirme Aşamasında · Özel Repository'
    },
    shortDescription: {
      en: 'An early-stage research project exploring privacy-focused messaging systems, secure communication protocols, and memory-based message relaying.',
      tr: 'Gizlilik odaklı mesajlaşma sistemleri, güvenli iletişim protokolleri ve bellek tabanlı mesaj yönlendirme üzerine erken aşama araştırma projesi.'
    },
    problemStatement: {
      en: 'Conventional messaging backends routinely persist message metadata and routing records on disk, motivating architectural research into minimal-retention, memory-based relay designs.',
      tr: 'Geleneksel mesajlaşma sunucuları mesaj metadatası ve yönlendirme kayıtlarını diske yazmakta; bu durum minimum veri saklama odaklı bellek tabanlı aktarım mimarilerinin araştırılmasını gerektirmektedir.'
    },
    detailedMarkdown: {
      en: `**CipherGroup** is an early-stage research project investigating privacy-focused messaging architectures, Rust-based memory-oriented message relaying concepts, and Android/Kotlin client prototypes.

> **Important Security & Status Boundary:** CipherGroup is an **early-stage research prototype**, not a production-hardened or independently audited messaging system. End-to-end encrypted messaging, seed-based identity, blind signatures, and key transparency are **planned research areas** and must not be treated as completed or security-certified capabilities.`,
      tr: `**CipherGroup**, gizlilik odaklı mesajlaşma mimarilerini, Rust tabanlı bellek odaklı mesaj aktarım yaklaşımlarını ve Android/Kotlin istemci prototiplerini inceleyen erken aşama bir araştırma projesidir.

> **Önemli Güvenlik ve Durum Sınırı:** CipherGroup üretim düzeyinde sertleştirilmiş veya bağımsız güvenlik denetiminden geçmiş bir sistem değil, **erken aşama bir araştırma prototipidir**. Uçtan uca şifreli mesajlaşma, seed tabanlı kimlik, kör imzalar ve anahtar şeffaflığı **planlanan araştırma alanlarıdır**; tamamlanmış veya sertifikalı özellikler olarak değerlendirilmemelidir.`
    },
    purpose: {
      en: 'Study protocol design trade-offs, memory-based relay architecture in Rust, and native Android/Kotlin client foundations for privacy-oriented messaging.',
      tr: 'Gizlilik odaklı mesajlaşma için protokol tasarım ödünleşimlerini, Rust ile bellek tabanlı aktarım mimarisini ve yerel Android/Kotlin istemci temellerini incelemek.'
    },
    status: 'in_development',
    visibility: 'private',
    techStack: ['Rust', 'Kotlin', 'Android'],
    architecture: {
      title: {
        en: 'CipherGroup Research Architecture Boundaries',
        tr: 'CipherGroup Araştırma Mimarisi Sınırları'
      },
      scopeNote: {
        en: 'Explicitly separates early architectural foundations from planned cryptographic research modules.',
        tr: 'Erken aşama mimari temelleri ile planlanan kriptografik araştırma modüllerini açıkça ayırır.'
      },
      viewBoxWidth: 740,
      viewBoxHeight: 170,
      nodes: [
        {
          id: 'android-client',
          name: { en: 'Android Client Prototype', tr: 'Android İstemci Prototipi' },
          role: {
            en: 'Native client interface exploring local state and message transport boundaries.',
            tr: 'Yerel durum ve mesaj aktarım sınırlarını inceleyen yerel istemci arayüzü.'
          },
          technology: 'Kotlin + Android',
          rationale: {
            en: 'Direct access to native Android platform lifecycle and memory controls.',
            tr: 'Yerel Android yaşam döngüsü ve bellek denetimlerine doğrudan erişim.'
          },
          status: 'in_progress',
          x: 20,
          y: 45,
          width: 200,
          height: 70,
          connections: ['relay']
        },
        {
          id: 'relay',
          name: { en: 'Memory-Based Relay Core', tr: 'Bellek Tabanlı Aktarım Çekirdeği' },
          role: {
            en: 'Explores transient in-memory message relaying without persistent disk message logs.',
            tr: 'Kalıcı disk mesaj günlükleri olmadan geçici bellek içi mesaj aktarımını araştırır.'
          },
          technology: 'Rust',
          rationale: {
            en: 'Memory safety guarantees and predictable low-level resource management.',
            tr: 'Bellek güvenliği garantileri ve öngörülebilir düşük seviye kaynak yönetimi.'
          },
          status: 'in_progress',
          x: 270,
          y: 45,
          width: 205,
          height: 70,
          connections: ['crypto-research']
        },
        {
          id: 'crypto-research',
          name: { en: 'Cryptographic Protocol Research', tr: 'Kriptografik Protokol Araştırması' },
          role: {
            en: 'Planned exploration of E2EE messaging, seed-based identity, blind signatures, and key transparency.',
            tr: 'Uçtan uca şifreleme, seed tabanlı kimlik, kör imza ve anahtar şeffaflığı üzerine planlanan araştırma.'
          },
          technology: 'Protocol Research (Planned)',
          rationale: {
            en: 'Requires formal design review; explicitly separated from current foundations.',
            tr: 'Resmî tasarım incelemesi gerektirir; mevcut mimari temellerden açıkça ayrılmıştır.'
          },
          status: 'planned',
          x: 525,
          y: 45,
          width: 195,
          height: 70,
          connections: []
        }
      ],
      edges: [
        { from: 'android-client', to: 'relay' },
        { from: 'relay', to: 'crypto-research' }
      ]
    },
    technicalDecisions: [
      {
        title: {
          en: 'Rust for transient relay logic and Kotlin for native Android prototyping',
          tr: 'Geçici aktarım mantığı için Rust, yerel Android prototipi için Kotlin'
        },
        rationale: {
          en: 'Combines strict compile-time memory safety on the relay side with native Android client semantics.',
          tr: 'Aktarım tarafında derleme zamanı bellek güvenliğini yerel Android istemci yapısıyla birleştirir.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'Early-stage architectural foundations for Rust memory-based relay and Kotlin/Android client exploration',
        tr: 'Rust bellek tabanlı aktarım ve Kotlin/Android istemci keşfi için erken aşama mimari temeller'
      }
    ],
    plannedFeatures: [
      {
        en: 'End-to-end encrypted messaging protocol research (planned, not completed)',
        tr: 'Uçtan uca şifreli mesajlaşma protokol araştırması (planlandı, tamamlanmadı)'
      },
      {
        en: 'Seed-based identity, blind signatures, and key transparency research (planned, not security-certified)',
        tr: 'Seed tabanlı kimlik, kör imzalar ve anahtar şeffaflığı araştırması (planlandı, güvenlik sertifikalı değil)'
      }
    ],
    challengesAndLimitations: [
      {
        en: 'Early-stage private research project; cryptographic mechanisms are planned research topics, not completed or independently audited implementations.',
        tr: 'Erken aşama özel araştırma projesidir; kriptografik mekanizmalar tamamlanmış veya bağımsız denetimden geçmiş uygulamalar değil, planlanan araştırma konularıdır.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: null,
    demoUrl: null
  },
  {
    slug: 'vault',
    name: 'Vault',
    category: 'engineering',
    featured: false,
    classification: {
      en: 'Engineering · Full Stack · Public Repository',
      tr: 'Mühendislik · Full Stack · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A full-stack application exploring authentication, access control, and encrypted data management.',
      tr: 'Kimlik doğrulama, erişim kontrolü ve şifrelenmiş veri yönetimi üzerine geliştirilen full-stack uygulama.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `**Vault** is a full-stack engineering project built with Java, Spring Boot, PostgreSQL, Docker, and a TypeScript / React Native / Redux client to study authentication flows, access-control boundaries, and encrypted record handling.

> **Security Scope Notice:** Vault is an engineering exploration project and does not claim independent cryptographic verification or production-grade security certification.`,
      tr: `**Vault**; kimlik doğrulama akışlarını, erişim kontrolü sınırlarını ve şifrelenmiş veri yönetimini incelemek amacıyla Java, Spring Boot, PostgreSQL, Docker ve TypeScript / React Native / Redux istemcisiyle geliştirilmiş full-stack bir mühendislik projesidir.

> **Güvenlik Kapsamı Notu:** Vault bir mühendislik çalışmasıdır; bağımsız kriptografik doğrulama veya üretim seviyesi güvenlik sertifikasyonu iddia edilmemektedir.`
    },
    purpose: {
      en: 'Practice backend security boundaries, relational persistence, containerized local environments, and mobile state management in a full-stack system.',
      tr: 'Full-stack bir sistemde backend güvenlik sınırlarını, ilişkisel veri saklamayı, konteyner tabanlı yerel ortamı ve mobil durum yönetimini uygulamak.'
    },
    status: 'active',
    visibility: 'public',
    techStack: [
      'Java',
      'Spring Boot',
      'PostgreSQL',
      'React Native',
      'TypeScript',
      'Redux',
      'Docker'
    ],
    architecture: null,
    technicalDecisions: [
      {
        title: {
          en: 'Spring Boot backend with containerized PostgreSQL and Redux mobile state',
          tr: 'Konteynerize PostgreSQL ile Spring Boot backend ve Redux mobil durum yönetimi'
        },
        rationale: {
          en: 'Enables reproducible local database setup with Docker while practicing structured Java backend APIs and predictable client state.',
          tr: 'Docker ile tekrarlanabilir yerel veritabanı kurulumu sağlarken yapılandırılmış Java backend API ve öngörülebilir istemci durum yönetimini uygular.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'User authentication and access control workflows',
        tr: 'Kullanıcı kimlik doğrulama ve erişim kontrolü iş akışları'
      },
      {
        en: 'Encrypted data management exploration with Spring Boot and PostgreSQL',
        tr: 'Spring Boot ve PostgreSQL ile şifrelenmiş veri yönetimi çalışması'
      },
      {
        en: 'React Native TypeScript mobile client with Redux state management',
        tr: 'Redux durum yönetimli React Native TypeScript mobil istemcisi'
      },
      {
        en: 'Dockerized development environment setup',
        tr: 'Docker destekli geliştirme ortamı yapılandırması'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [
      {
        en: 'Not independently cryptographically audited or certified for production secrets storage.',
        tr: 'Bağımsız kriptografik denetimden geçmemiştir ve üretim ortamı gizli veri saklama sertifikasyonuna sahip değildir.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/Vault',
    demoUrl: null
  },
  {
    slug: 'business-lead-finder',
    name: 'Business Lead Finder',
    category: 'engineering',
    featured: false,
    classification: {
      en: 'Engineering · Data Analysis Tool',
      tr: 'Mühendislik · Veri Analiz Aracı'
    },
    shortDescription: {
      en: 'A data analysis tool that discovers businesses through open geographic datasets, examines their digital presence, and supports lead research.',
      tr: 'Açık coğrafi veri kaynaklarıyla işletmeleri tespit eden, dijital varlıklarını inceleyen ve potansiyel müşteri araştırmasını kolaylaştıran veri analiz aracı.'
    },
    problemStatement: {
      en: 'Manual research across open map datasets produces duplicate business records and inconsistent website checks unless ingestion, classification, deduplication, and review steps are structured.',
      tr: 'Açık harita veri kaynakları üzerinde manuel araştırma yapmak; alım, sınıflandırma, tekilleştirme ve doğrulama adımları yapılandırılmadığında tekrarlanan kayıtlar ve tutarsız incelemeler doğurur.'
    },
    detailedMarkdown: {
      en: `**Business Lead Finder** is a data analysis workflow designed to ingest open geographic datasets, classify discovered businesses, check public digital presence, deduplicate entries, support manual verification, and export structured review tables.

> **Data Privacy Notice:** No collected personal contact information or underlying business datasets are published in this portfolio.`,
      tr: `**Business Lead Finder**; açık coğrafi veri kaynaklarını işleyen, tespit edilen işletmeleri sınıflandıran, herkese açık dijital varlıklarını inceleyen, kayıtları tekilleştiren, manuel doğrulamayı destekleyen ve yapılandırılmış veri dışa aktarımı sağlayan bir veri analiz aracıdır.

> **Veri Gizliliği Notu:** Toplanmış kişisel iletişim bilgileri veya işletme veri setleri bu portfolyoda kesinlikle yayımlanmamaktadır.`
    },
    purpose: {
      en: 'Structure open geographic dataset ingestion, digital presence inspection, deduplication, and human-in-the-loop lead verification.',
      tr: 'Açık coğrafi veri alımı, dijital varlık incelemesi, tekilleştirme ve insan onaylı doğrulama sürecini yapılandırmak.'
    },
    status: 'active',
    visibility: 'unverified',
    techStack: ['Python', 'Data Analysis', 'Open Geographic Datasets'],
    architecture: null,
    technicalDecisions: [
      {
        title: {
          en: 'Explicit manual verification stage prior to export',
          tr: 'Dışa aktarım öncesinde açık manuel doğrulama aşaması'
        },
        rationale: {
          en: 'Prevents noisy automated classifications from polluting final research lists.',
          tr: 'Hatalı otomatik sınıflandırmaların nihai araştırma listelerini bozmasını önler.'
        }
      }
    ],
    implementedFeatures: [
      {
        en: 'Geographic data ingestion from open datasets',
        tr: 'Açık veri kaynaklarından coğrafi veri alımı'
      },
      { en: 'Business discovery and classification', tr: 'İşletme tespiti ve sınıflandırma' },
      {
        en: 'Website presence investigation and record deduplication',
        tr: 'Web sitesi varlığı incelemesi ve kayıt tekilleştirme'
      },
      {
        en: 'Manual verification workflow and structured data export',
        tr: 'Manuel doğrulama iş akışı ve yapılandırılmış veri dışa aktarımı'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [
      {
        en: 'No public GitHub repository is linked; collected business datasets and personal contact details are strictly excluded from publication.',
        tr: 'Herkese açık bir GitHub repository bağlantısı bulunmamaktadır; toplanmış işletme veri setleri ve kişisel iletişim bilgileri yayımlanmaz.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: null,
    demoUrl: null
  },
  {
    slug: 'soru-havuzu',
    name: 'Soru Havuzu',
    category: 'engineering',
    featured: false,
    classification: {
      en: 'Engineering · Web Application · Public Repository',
      tr: 'Mühendislik · Web Uygulaması · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'An examination platform featuring question management, timed assessments, randomized question selection, and result evaluation.',
      tr: 'Soru yönetimi, süreli sınavlar, rastgele soru seçimi ve sonuç değerlendirme özelliklerine sahip sınav platformu.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `**Soru Havuzu** is a full-stack web examination platform built with JavaScript, React, Vite, and Node.js. It supports authenticated administrative question management, randomized question selection, timed exams, controlled submission, and automated result evaluation.`,
      tr: `**Soru Havuzu**; JavaScript, React, Vite ve Node.js ile geliştirilmiş bir web sınav platformudur. Kimlik doğrulamalı yönetici soru yönetimi, rastgele soru seçimi, süreli sınavlar, kontrollü sınav teslimi ve sonuç değerlendirme özelliklerini içerir.`
    },
    purpose: {
      en: 'Provide a structured web application for authoring question banks and administering timed, randomized assessments.',
      tr: 'Soru bankaları oluşturmak ve süreli, rastgele soru seçimli değerlendirmeler yürütmek için yapılandırılmış bir web uygulaması sunmak.'
    },
    status: 'active',
    visibility: 'public',
    techStack: ['JavaScript', 'React', 'Vite', 'Node.js'],
    architecture: null,
    technicalDecisions: [],
    implementedFeatures: [
      {
        en: 'User authentication and administrative question management',
        tr: 'Kimlik doğrulama ve yönetici soru yönetimi'
      },
      {
        en: 'Randomized question selection and timed examinations',
        tr: 'Rastgele soru seçimi ve süreli sınavlar'
      },
      {
        en: 'Controlled examination submission and result evaluation',
        tr: 'Kontrollü sınav teslimi ve sonuç değerlendirme'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/Soru-havuzu',
    demoUrl: null
  },
  {
    slug: 'digital-maintenance-issue-tracker',
    name: 'Digital Maintenance Issue Tracker',
    category: 'engineering',
    featured: false,
    classification: {
      en: 'Engineering · Mobile Application · Public Repository',
      tr: 'Mühendislik · Mobil Uygulama · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A mobile application for creating, tracking, and managing maintenance requests and field operations.',
      tr: 'Bakım taleplerinin oluşturulması, takibi ve saha personeli tarafından yönetilmesine yönelik mobil uygulama.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `**Digital Maintenance Issue Tracker** is a Flutter and Firebase mobile application supporting field maintenance operations. It enables users to submit maintenance requests with image-based evidence while providing real-time tracking and role-based workflows for field personnel and administrators.`,
      tr: `**Digital Maintenance Issue Tracker**, saha bakım operasyonlarını destekleyen Flutter ve Firebase tabanlı bir mobil uygulamadır. Görsel kanıt eklenebilen bakım taleplerinin oluşturulmasını, gerçek zamanlı takibini ve saha personeli ile yöneticiler için rol tabanlı iş akışlarını destekler.`
    },
    purpose: {
      en: 'Digitize maintenance issue reporting, field assignment tracking, and photo evidence collection on mobile devices.',
      tr: 'Bakım talebi bildirimi, saha görev takibi ve görsel kanıt toplama süreçlerini mobil cihazlarda dijitalleştirmek.'
    },
    status: 'active',
    visibility: 'public',
    techStack: [
      'Flutter',
      'Dart',
      'Firebase Authentication',
      'Cloud Firestore',
      'Firebase Storage'
    ],
    architecture: null,
    technicalDecisions: [],
    implementedFeatures: [
      {
        en: 'Maintenance request creation and lifecycle management',
        tr: 'Bakım talebi oluşturma ve yaşam döngüsü yönetimi'
      },
      {
        en: 'Role-based workflows for field personnel and administrators',
        tr: 'Saha personeli ve yöneticiler için rol tabanlı iş akışları'
      },
      {
        en: 'Real-time status tracking with Cloud Firestore',
        tr: 'Cloud Firestore ile gerçek zamanlı durum takibi'
      },
      {
        en: 'Image-based evidence uploads via Firebase Storage',
        tr: 'Firebase Storage üzerinden görsel kanıt yükleme'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/Digital-Maintenance-Issue-Tracker',
    demoUrl: null
  },
  {
    slug: 'esya-takasi',
    name: 'Eşya Takası',
    category: 'engineering',
    featured: false,
    classification: {
      en: 'Engineering · Mobile Application · Public Repository',
      tr: 'Mühendislik · Mobil Uygulama · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A mobile application for creating item listings and managing exchange offers.',
      tr: 'Kullanıcıların ürün ilanları oluşturmasına ve takas tekliflerini yönetmesine yönelik mobil uygulama.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `**Eşya Takası** is a Flutter and Firebase mobile application using Provider for state management, enabling users to authenticate, create item listings, submit exchange offers, and handle offer acceptance workflows.`,
      tr: `**Eşya Takası**; durum yönetimi için Provider kullanan Flutter ve Firebase tabanlı bir mobil uygulamadır. Kullanıcıların kimlik doğrulaması yapmasına, ürün ilanı oluşturmasına, takas teklifi sunmasına ve teklif kabul akışlarını yönetmesine olanak tanır.`
    },
    purpose: {
      en: 'Build a peer-to-peer item exchange mobile workflow with authenticated listings and offer acceptance state transitions.',
      tr: 'Kimlik doğrulamalı ilanlar ve teklif kabul durum geçişleriyle eşler arası ürün takası mobil iş akışı oluşturmak.'
    },
    status: 'active',
    visibility: 'public',
    techStack: ['Flutter', 'Dart', 'Firebase', 'Provider'],
    architecture: null,
    technicalDecisions: [],
    implementedFeatures: [
      { en: 'User authentication', tr: 'Kullanıcı kimlik doğrulama' },
      { en: 'Item listing creation and browsing', tr: 'Ürün ilanı oluşturma ve inceleme' },
      {
        en: 'Exchange offer submission and offer acceptance workflows',
        tr: 'Takas teklifi gönderme ve teklif kabul iş akışları'
      }
    ],
    plannedFeatures: [
      {
        en: 'Completion of end-to-end item image upload functionality',
        tr: 'Uçtan uca ürün görseli yükleme işlevinin tamamlanması'
      }
    ],
    challengesAndLimitations: [
      {
        en: 'Image upload functionality is incomplete and is intentionally not presented as a finished capability.',
        tr: 'Görsel yükleme işlevi henüz tamamlanmamıştır ve tamamlanmış bir özellik olarak sunulmamaktadır.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/esya_takasi',
    demoUrl: null
  },

  // =========================================================================
  // EXPERIMENTS & ACADEMIC PROJECTS (3)
  // =========================================================================
  {
    slug: 'nasa-space-apps',
    name: 'NASA Space Apps Challenge',
    category: 'experiments_academic',
    featured: false,
    classification: {
      en: 'Experiments & Academic · Hackathon Project · Team: Göbeklitepe Space',
      tr: 'Deneyler ve Akademik · Hackathon Projesi · Takım: Göbeklitepe Space'
    },
    shortDescription: {
      en: 'A hackathon project exploring combustion processes in microgravity, developed with the Göbeklitepe Space team.',
      tr: 'Göbeklitepe Space takımıyla mikro yerçekimi ortamında yanma süreçleri üzerine gerçekleştirilen hackathon çalışması.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `Developed collaboratively with the **Göbeklitepe Space** team during the **NASA Space Apps Challenge** hackathon, this project explores combustion processes in microgravity through an interactive React + Vite + Recharts frontend backed by a Python FastAPI + Pydantic service.

> **Disclaimer:** Participation in the hackathon does not imply NASA employment, institutional affiliation, awards, or competition placement.`,
      tr: `**NASA Space Apps Challenge** hackathonu kapsamında **Göbeklitepe Space** takımıyla birlikte geliştirilen bu proje; mikro yerçekimi ortamında yanma süreçlerini Python FastAPI + Pydantic servisi destekli etkileşimli bir React + Vite + Recharts arayüzü üzerinden incelemektedir.

> **Açıklama:** Hackathon katılımı; NASA çalışanlığı, kurumsal bağlılık, ödül veya derece iddiası anlamına gelmez.`
    },
    purpose: {
      en: 'Explore and visualize microgravity combustion concepts within a rapid, team-based hackathon architecture.',
      tr: 'Takım temelli bir hackathon mimarisi içinde mikro yerçekiminde yanma süreçlerini incelemek ve görselleştirmek.'
    },
    status: 'active',
    visibility: 'unverified',
    techStack: ['React', 'Vite', 'FastAPI', 'Python', 'Pydantic', 'Recharts'],
    architecture: null,
    technicalDecisions: [],
    implementedFeatures: [
      {
        en: 'Interactive microgravity combustion exploration interface with Recharts visualizations',
        tr: 'Recharts görselleştirmeleriyle etkileşimli mikro yerçekimi yanma inceleme arayüzü'
      },
      {
        en: 'Typed Python FastAPI and Pydantic backend endpoints',
        tr: 'Tipli Python FastAPI ve Pydantic backend uç noktaları'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [
      {
        en: 'Independent hackathon participation with Team Göbeklitepe Space; no public repository URL, NASA affiliation, or award placement is claimed.',
        tr: 'Göbeklitepe Space takımıyla gerçekleştirilen bağımsız hackathon çalışmasıdır; herkese açık repository bağlantısı, NASA bağlılığı veya ödül iddiası bulunmamaktadır.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: null,
    demoUrl: null
  },
  {
    slug: 'efsane-vadisi-rpg',
    name: 'Efsane Vadisi RPG',
    category: 'experiments_academic',
    featured: false,
    classification: {
      en: 'Experiments & Academic · Systems / CLI Game · Public Repository',
      tr: 'Deneyler ve Akademik · Terminal RPG · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A terminal-based RPG featuring turn-based combat, inventory management, crafting, and character progression.',
      tr: 'Sıra tabanlı savaş, envanter, eşya üretimi ve karakter gelişimi içeren terminal tabanlı RPG.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `**Efsane Vadisi RPG** is a C++17 terminal game built with the Standard Template Library (STL) to practice game-loop state management, turn-based combat mechanics, inventory handling, item crafting, and character progression.`,
      tr: `**Efsane Vadisi RPG**; oyun döngüsü durum yönetimi, sıra tabanlı savaş mekanikleri, envanter kontrolü, eşya üretimi ve karakter gelişimi pratiklerini uygulamak için C++17 ve Standart Şablon Kütüphanesi (STL) ile geliştirilmiş terminal tabanlı bir RPG oyunudur.`
    },
    purpose: {
      en: 'Apply modern C++17 and STL data structures to an interactive command-line game engine.',
      tr: 'Modern C++17 ve STL veri yapılarını etkileşimli bir komut satırı oyun motorunda uygulamak.'
    },
    status: 'active',
    visibility: 'public',
    techStack: ['C++17', 'STL'],
    architecture: null,
    technicalDecisions: [],
    implementedFeatures: [
      { en: 'Turn-based combat mechanics', tr: 'Sıra tabanlı savaş mekanikleri' },
      { en: 'Inventory management and item crafting', tr: 'Envanter yönetimi ve eşya üretimi' },
      {
        en: 'Character progression system in terminal UI',
        tr: 'Terminal arayüzünde karakter gelişim sistemi'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/efsane-vadisi-rpg',
    demoUrl: null
  },
  {
    slug: 'cpp-ecommerce',
    name: 'C++ E-Commerce System',
    category: 'experiments_academic',
    featured: false,
    classification: {
      en: 'Experiments & Academic · Educational OOP Simulation · Public Repository',
      tr: 'Deneyler ve Akademik · Eğitsel NYP Simülasyonu · Herkese Açık Repository'
    },
    shortDescription: {
      en: 'A shopping cart, inventory, and payment simulation built using object-oriented programming principles.',
      tr: 'Nesne yönelimli programlama prensipleriyle geliştirilen sepet, stok ve ödeme simülasyonu.'
    },
    problemStatement: null,
    detailedMarkdown: {
      en: `**C++ E-Commerce System** is an educational C++ simulation modeling shopping carts, stock inventory, and polymorphic payment workflows to practice object-oriented programming principles including inheritance and polymorphism.

> **Educational Simulation Notice:** This project is an academic OOP simulation and **not** a real payment processing system.`,
      tr: `**C++ E-Commerce System**; kalıtım ve çok biçimlilik gibi nesne yönelimli programlama prensiplerini uygulamak amacıyla alışveriş sepeti, stok yönetimi ve çok biçimli ödeme akışlarını modelleyen eğitsel bir C++ simülasyonudur.

> **Eğitsel Simülasyon Notu:** Bu çalışma akademik bir nesne yönelimli programlama simülasyonudur; gerçek bir ödeme işleme sistemi **değildir**.`
    },
    purpose: {
      en: 'Demonstrate C++ class hierarchies, inheritance, and polymorphism through a structured e-commerce domain simulation.',
      tr: 'Yapılandırılmış bir e-ticaret alan simülasyonu aracılığıyla C++ sınıf hiyerarşileri, kalıtım ve çok biçimlilik kavramlarını uygulamak.'
    },
    status: 'active',
    visibility: 'public',
    techStack: ['C++', 'OOP', 'Inheritance', 'Polymorphism'],
    architecture: null,
    technicalDecisions: [],
    implementedFeatures: [
      {
        en: 'Shopping cart and inventory modeling in C++',
        tr: 'C++ ile alışveriş sepeti ve stok modellemesi'
      },
      {
        en: 'Simulated payment method abstraction using inheritance and polymorphism',
        tr: 'Kalıtım ve çok biçimlilik kullanılarak simüle edilmiş ödeme yöntemi soyutlaması'
      }
    ],
    plannedFeatures: [],
    challengesAndLimitations: [
      {
        en: 'Educational OOP simulation only; does not perform real payment processing or connect to payment gateways.',
        tr: 'Yalnızca eğitsel bir NYP simülasyonudur; gerçek ödeme işlemi yapmaz veya ödeme sağlayıcılarına bağlanmaz.'
      }
    ],
    roadmapPhases: [],
    verifiedResults: [],
    images: [],
    publicRepoUrl: 'https://github.com/ademkrks/E-ticaret-sistemi',
    demoUrl: null
  }
];

export const PROJECTS: readonly Project[] = z.array(ProjectSchema).parse(rawProjects);

export function getProjectBySlug(slug: string): Project | undefined {
  return PROJECTS.find((project) => project.slug === slug);
}

export function getProjectsByCategory(category: ProjectCategory): Project[] {
  return PROJECTS.filter((project) => project.category === category);
}
