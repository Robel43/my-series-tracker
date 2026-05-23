import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Entry, type EntryStatus } from '@/db/database';
import { isFuture } from 'date-fns';

export type TypeFilter = 'all' | 'movie' | 'series';
export type SortOption = 'newest' | 'oldest' | 'highest_rated' | 'title_az';
export type QuickFilter = 'all' | 'unfinished' | 'watching' | 'upcoming';

export function useWatchListFilters() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const allEntries = useLiveQuery(() => db.entries.toArray()) ?? [];
  // Trash items never appear in the watch list.
  const entries = useMemo(() => allEntries.filter(e => !e.deletedAt), [allEntries]);
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];

  // All unique tags currently in use, sorted alphabetically.
  const allTags = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => (e.tags ?? []).forEach((t) => set.add(t)));
    return [...set].sort();
  }, [entries]);

  const filtered = useMemo(() => {
    const searchLower = search.toLowerCase();
    return entries
      .filter(e => {
        if (search && !e.title.toLowerCase().includes(searchLower) && !e.notes.toLowerCase().includes(searchLower)) return false;
        if (typeFilter !== 'all' && e.type !== typeFilter) return false;
        if (statusFilter !== 'all' && e.status !== statusFilter) return false;
        if (platformFilter !== 'all' && e.platform !== platformFilter) return false;
        if (tagFilter !== 'all') {
          const tags = e.tags ?? [];
          if (!tags.includes(tagFilter)) return false;
        }
        if (quickFilter === 'unfinished') {
          if (e.status === 'completed' || e.status === 'dropped') return false;
        } else if (quickFilter === 'watching') {
          if (e.status !== 'watching') return false;
        } else if (quickFilter === 'upcoming') {
          if (!e.nextReleaseDate || !isFuture(new Date(e.nextReleaseDate))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'newest') return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
        if (sort === 'oldest') return new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime();
        if (sort === 'title_az') return a.title.localeCompare(b.title);
        return b.rating - a.rating;
      });
  }, [entries, search, typeFilter, statusFilter, platformFilter, sort, quickFilter, tagFilter]);

  return {
    search, setSearch,
    typeFilter, setTypeFilter,
    statusFilter, setStatusFilter,
    platformFilter, setPlatformFilter,
    sort, setSort,
    quickFilter, setQuickFilter,
    tagFilter, setTagFilter,
    allTags,
    entries,
    filtered,
    platforms,
  };
}
