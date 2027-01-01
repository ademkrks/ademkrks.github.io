<script lang="ts">
  import NoteDetailView from '#lib/components/views/NoteDetailView.svelte';
  import type { NoteEntry } from '#lib/content/sections.ts';

  interface Props {
    data: {
      note: NoteEntry;
      renderedHtml: string;
    };
  }

  let { data }: Props = $props();
</script>

<NoteDetailView note={data.note} renderedHtml={data.renderedHtml} />
