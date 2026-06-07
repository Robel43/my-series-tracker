import Fuse, { type IFuseOptions } from 'fuse.js';
import type { Entry } from '@/db/database';

// Shared Fuse configuration for the Watch List search box. Tuned to feel
// forgiving of typos while still ranking exact title matches first.
const FUSE_OPTIONS: IFuseOptions<Entry> = {
  includeScore: true,
  threshold: 0.4,
  ignoreLocation: true,
  minMatchCharLength: 2,
  keys: [
    { name: 'title', weight: 0.7 },
    { name: 'notes', weight: 0.2 },
    { name: 'platform', weight: 0.05 },
    { name: 'tags', weight: 0.05 },
  ],
};

export function fuzzySearchEntries(entries: Entry[], query: string): Entry[] {
  const q = query.trim();
  if (!q) return entries;
  const fuse = new Fuse(entries, FUSE_OPTIONS);
  return fuse.search(q).map(r => r.item);
}