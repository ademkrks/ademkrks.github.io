<script lang="ts">
  import { page } from '$app/state';
  import type { ArchitectureDiagram, ArchitectureNode } from '#lib/content/projects.ts';
  import { getDictionary } from '#lib/i18n/dictionary.ts';
  import { detectRouteLocale } from '#lib/i18n/locale.ts';

  interface Props {
    diagram: ArchitectureDiagram;
  }

  let { diagram }: Props = $props();
  let selectedId = $state<string>('');

  const locale = $derived(detectRouteLocale(page.url.pathname));
  const dict = $derived(getDictionary(locale));

  const effectiveSelectedId = $derived(
    diagram.nodes.some((n) => n.id === selectedId) ? selectedId : (diagram.nodes[0]?.id ?? '')
  );

  const selectedNode = $derived(
    diagram.nodes.find((n) => n.id === effectiveSelectedId) ?? diagram.nodes[0]
  );

  const nodeMap = $derived(new Map(diagram.nodes.map((node) => [node.id, node])));
  const connectedNodes = $derived(
    (selectedNode?.connections ?? [])
      .map((id) => nodeMap.get(id))
      .filter((n): n is ArchitectureNode => Boolean(n))
  );

  function edgePath(fromId: string, toId: string): string {
    const a = nodeMap.get(fromId);
    const b = nodeMap.get(toId);
    if (!a || !b) return '';

    const aCenterX = a.x + a.width / 2;
    const aCenterY = a.y + a.height / 2;
    const bCenterX = b.x + b.width / 2;
    const bCenterY = b.y + b.height / 2;

    if (Math.abs(aCenterY - bCenterY) < 20) {
      // Horizontal flow
      const x1 = a.x + a.width;
      const y1 = aCenterY;
      const x2 = b.x;
      const y2 = bCenterY;
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }

    if (Math.abs(aCenterX - bCenterX) < 30) {
      // Vertical flow
      const x1 = aCenterX;
      const y1 = aCenterY < bCenterY ? a.y + a.height : a.y;
      const x2 = bCenterX;
      const y2 = aCenterY < bCenterY ? b.y : b.y + b.height;
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }

    // Orthogonal elbow connector offset slightly from center to avoid colliding with vertical sibling edges
    const startX = a.x + a.width;
    const startY = aCenterY;
    const endX = b.x + Math.round(b.width * 0.3);
    const endY = aCenterY > bCenterY ? b.y + b.height : b.y;
    return `M ${startX} ${startY} L ${endX} ${startY} L ${endX} ${endY}`;
  }

  function handleNodeKeydown(event: KeyboardEvent, index: number, node: ArchitectureNode): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectedId = node.id;
      return;
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = diagram.nodes[(index + 1) % diagram.nodes.length];
      if (next) selectedId = next.id;
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = diagram.nodes[(index - 1 + diagram.nodes.length) % diagram.nodes.length];
      if (prev) selectedId = prev.id;
    }
  }
</script>

<div class="arch-wrapper" data-testid="architecture-diagram">
  <div class="arch-meta">
    <p class="arch-scope">{diagram.scopeNote[locale]}</p>
    <p class="arch-hint">{dict.diagram.instructions}</p>
  </div>

  <div class="svg-frame">
    <svg
      viewBox={`0 0 ${diagram.viewBoxWidth} ${diagram.viewBoxHeight}`}
      class="arch-svg"
      role="group"
      aria-label={diagram.title[locale]}
    >
      <defs>
        <marker
          id="tui-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" class="arrow-head" />
        </marker>
      </defs>

      {#each diagram.edges as edge (`${edge.from}-${edge.to}`)}
        <path
          d={edgePath(edge.from, edge.to)}
          class="edge-line"
          fill="none"
          marker-end="url(#tui-arrow)"
        />
      {/each}

      {#each diagram.nodes as node, idx (node.id)}
        <g
          class={[
            'arch-node',
            `arch-node--${node.status}`,
            node.id === effectiveSelectedId && 'arch-node--selected'
          ]}
          role="button"
          tabindex="0"
          aria-pressed={node.id === effectiveSelectedId}
          aria-label={`${node.name[locale]} — ${dict.diagram.nodeStatus[node.status]}`}
          onclick={() => (selectedId = node.id)}
          onkeydown={(e) => handleNodeKeydown(e, idx, node)}
          data-testid={`arch-node-${node.id}`}
        >
          <rect x={node.x} y={node.y} width={node.width} height={node.height} class="node-box" />
          <text x={node.x + 10} y={node.y + 24} class="node-title">
            {node.name[locale]}
          </text>
          <text x={node.x + 10} y={node.y + 42} class="node-tech">
            {node.technology}
          </text>
          <text x={node.x + 10} y={node.y + 58} class="node-status">
            [{dict.diagram.nodeStatus[node.status]}]
          </text>
        </g>
      {/each}
    </svg>
  </div>

  {#if selectedNode}
    <div class="node-inspector" aria-live="polite" data-testid="arch-node-inspector">
      <div class="inspector-head">
        <span class="inspector-title">{selectedNode.name[locale]}</span>
        <span class={['status-pill', `status-pill--${selectedNode.status}`]}>
          [{dict.diagram.nodeStatus[selectedNode.status]}]
        </span>
      </div>

      <dl class="inspector-dl">
        <div class="inspector-row">
          <dt>{dict.diagram.roleLabel}</dt>
          <dd>{selectedNode.role[locale]}</dd>
        </div>
        <div class="inspector-row">
          <dt>{dict.diagram.technologyLabel}</dt>
          <dd>{selectedNode.technology}</dd>
        </div>
        <div class="inspector-row">
          <dt>{dict.diagram.rationaleLabel}</dt>
          <dd>{selectedNode.rationale[locale]}</dd>
        </div>
        <div class="inspector-row">
          <dt>{dict.diagram.connectionsLabel}</dt>
          <dd>
            {#if connectedNodes.length === 0}
              <span class="muted">{dict.diagram.noConnections}</span>
            {:else}
              <div class="conn-list">
                {#each connectedNodes as targetNode (targetNode.id)}
                  <button
                    type="button"
                    class="conn-btn"
                    onclick={() => (selectedId = targetNode.id)}
                  >
                    -&gt; {targetNode.name[locale]}
                  </button>
                {/each}
              </div>
            {/if}
          </dd>
        </div>
      </dl>
    </div>
  {/if}
</div>

<style>
  .arch-wrapper {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .arch-meta {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .arch-scope {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .arch-hint {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .svg-frame {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.75rem;
    overflow-x: auto;
  }

  .arch-svg {
    width: 100%;
    min-width: 620px;
    height: auto;
    display: block;
  }

  .edge-line {
    stroke: var(--border-primary);
    stroke-width: 1.5;
  }

  .arrow-head {
    fill: var(--border-primary);
  }

  .arch-node {
    cursor: pointer;
    outline: none;
  }

  .node-box {
    fill: var(--bg-panel);
    stroke: var(--border-primary);
    stroke-width: 1.25;
  }

  .arch-node--planned .node-box {
    stroke-dasharray: 5 4;
  }

  .arch-node:hover .node-box {
    fill: var(--bg-hover);
    stroke: var(--accent);
  }

  .arch-node--selected .node-box {
    fill: var(--bg-hover);
    stroke: var(--accent-strong);
    stroke-width: 2;
  }

  .arch-node:focus-visible .node-box {
    stroke: var(--focus-ring);
    stroke-width: 2.5;
  }

  .node-title {
    fill: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 600;
  }

  .node-tech {
    fill: var(--text-secondary);
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .node-status {
    fill: var(--accent);
    font-family: var(--font-mono);
    font-size: 9.5px;
  }

  .arch-node--planned .node-status {
    fill: var(--status-warn);
  }

  .arch-node--implemented .node-status {
    fill: var(--status-ok);
  }

  .node-inspector {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-panel-elevated);
    padding: 0.75rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .inspector-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding-bottom: 0.45rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .inspector-title {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }

  .status-pill {
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .status-pill--implemented {
    color: var(--status-ok);
  }

  .status-pill--in_progress {
    color: var(--accent-strong);
  }

  .status-pill--planned {
    color: var(--status-warn);
  }

  .inspector-dl {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .inspector-row {
    display: grid;
    grid-template-columns: 155px 1fr;
    gap: 0.6rem;
    font-size: var(--text-xs);
  }

  dt {
    color: var(--text-muted);
  }

  dd {
    margin: 0;
    color: var(--text-secondary);
  }

  .muted {
    color: var(--text-muted);
  }

  .conn-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .conn-btn {
    background: var(--bg-panel);
    border: 1px solid var(--border-subtle);
    color: var(--accent-strong);
    font-size: var(--text-xs);
    padding: 0.15rem 0.4rem;
    cursor: pointer;
  }

  .conn-btn:hover {
    border-color: var(--accent);
    background-color: var(--bg-hover);
  }

  @media (max-width: 640px) {
    .inspector-row {
      grid-template-columns: 1fr;
      gap: 0.15rem;
    }
  }
</style>
