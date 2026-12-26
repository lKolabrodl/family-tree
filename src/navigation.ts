import type {Library} from './library.ts';
import {MAX_GENERATIONS} from './tree.ts';

type Defaults = Pick<Library, 'defaultSurnames'>;

export function treeUrl(current: URL, personId?: string): URL {
  const next = new URL(current);
  next.searchParams.delete('card');
  next.searchParams.delete('depth');
  next.hash = personId ?? '';
  return next;
}

export function requestedDepth(url: URL): number {
  const depth = Number(url.searchParams.get('depth'));
  if (Number.isInteger(depth) && depth >= 2 && depth <= MAX_GENERATIONS) return depth;
  return url.hash ? MAX_GENERATIONS : 3;
}

export function initialSelection(archive: Defaults, url: URL): ReadonlySet<number> {
  if (url.hash || url.searchParams.has('depth') || url.searchParams.has('card')) return new Set();
  return archive.defaultSurnames;
}

export function isStartView(archive: Defaults, url: URL, selected: ReadonlySet<number>): boolean {
  if (url.hash || url.searchParams.has('depth')) return false;
  const defaults = archive.defaultSurnames;
  return selected.size === defaults.size && [...selected].every(index => defaults.has(index));
}
