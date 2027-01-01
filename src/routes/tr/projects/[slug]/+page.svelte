<script lang="ts">
  import ProjectDetailView from '#lib/components/views/ProjectDetailView.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
</script>

<svelte:head>
  <title>{data.project.name} — ademkrks.dev</title>
  <link rel="canonical" href={`https://ademkrks.dev/tr/projects/${data.project.slug}/`} />
  <link
    rel="alternate"
    hreflang="en"
    href={`https://ademkrks.dev/projects/${data.project.slug}/`}
  />
  <link
    rel="alternate"
    hreflang="tr"
    href={`https://ademkrks.dev/tr/projects/${data.project.slug}/`}
  />
  <link
    rel="alternate"
    hreflang="x-default"
    href={`https://ademkrks.dev/projects/${data.project.slug}/`}
  />
</svelte:head>

<ProjectDetailView project={data.project} overviewHtml={data.overviewHtml} />
