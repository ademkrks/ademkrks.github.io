import rawSnapshot from '#lib/github/snapshot.json';
import {
  GitHubSnapshotSchema,
  computeSnapshotFreshness,
  createEmptySnapshot,
  type GitHubSnapshot,
  type SnapshotFreshness
} from '#lib/github/schema.ts';

function loadValidatedSnapshot(): GitHubSnapshot {
  const parsed = GitHubSnapshotSchema.safeParse(rawSnapshot);
  if (parsed.success) {
    return parsed.data;
  }
  return createEmptySnapshot('ademkrks');
}

export const GITHUB_SNAPSHOT: GitHubSnapshot = loadValidatedSnapshot();

export function getSnapshotFreshness(
  snapshot: GitHubSnapshot = GITHUB_SNAPSHOT,
  nowMs?: number
): SnapshotFreshness {
  return computeSnapshotFreshness(snapshot, nowMs);
}

export function formatIsoDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

export function formatIsoDateTimeUtc(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return `${parsed.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
