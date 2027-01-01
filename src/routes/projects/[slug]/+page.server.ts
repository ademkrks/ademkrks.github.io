import { error } from '@sveltejs/kit';
import { renderSafeMarkdown } from '#lib/content/markdown.server.ts';
import { PROJECTS, getProjectBySlug } from '#lib/content/projects.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => PROJECTS.map((p) => ({ slug: p.slug }));

export const load: PageServerLoad = ({ params }) => {
  const project = getProjectBySlug(params.slug);
  if (!project) {
    error(404, 'Project not found');
  }
  return {
    project,
    overviewHtml: renderSafeMarkdown(project.detailedMarkdown.en)
  };
};
