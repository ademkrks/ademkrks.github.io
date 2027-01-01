import { error } from '@sveltejs/kit';
import { renderSafeMarkdown } from '#lib/content/markdown.server.ts';
import { PORTFOLIO_SECTIONS, getNoteBySlug } from '#lib/content/sections.ts';

export function entries() {
  return PORTFOLIO_SECTIONS.notes.map((n) => ({ slug: n.slug }));
}

export function load({ params }: { params: { slug: string } }) {
  const note = getNoteBySlug(params.slug);
  if (!note) {
    error(404, 'Mühendislik notu bulunamadı');
  }
  return {
    note,
    renderedHtml: renderSafeMarkdown(note.markdown.tr)
  };
}
