# Internal Engineering Notes Editorial Backlog (Unpublished Drafts)

> **Internal planning document only.** This file lives strictly outside `src/` and is **never** imported into application bundles, public navigation, search indexes, sitemaps, terminal article listings, or RSS feeds.

Candidate future bilingual technical article topics to be authored personally by Ali Adem Karakaş before publication in `src/lib/content/sections.ts`:

1. Preventing Look-Ahead Bias in Financial Machine Learning
2. Building a Reliable Financial Data Pipeline
3. Building a GPT Model from Scratch
4. Testing Temporal Data Integrity
5. Understanding Causal Self-Attention
6. Fixing Git Diff Path Parsing in an Open Source Project
7. Designing a Layered REST API
8. Multi-Tenant Architecture in Logistics Software

## Publication Rules

- Never fabricate or publish AI-generated articles as personally authored by Ali Adem Karakaş.
- Until an article is authored and explicitly approved, `/notes/` and `/tr/notes/` must display the concise localized empty state.
- When publishing an approved article, add a validated `NoteEntry` to `PORTFOLIO_SECTIONS.notes` in `src/lib/content/sections.ts` with EN/TR Markdown, verified references, publication date, and tags.
