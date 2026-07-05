import { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Entry, type EntryStatus } from '@/db/database';
import { isFuture } from 'date-fns';
import { fuzzySearchEntries } from '@/lib/fuzzy';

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
  const [tagFilter, setTagFilter] = useState<string>(() => {
    if (typeof window === 'undefined') return 'all';
    const params = new URLSearchParams(window.location.search);
    return params.get('tag') || 'all';
  });
  // 'all' | numeric collection id stringified
  const [collectionFilter, setCollectionFilter] = useState<string>('all');

  // Sync tag filter from ?tag= query param when it changes (deep-link from
  // dashboard tag analytics chips).
  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('tag');
      if (t) setTagFilter(t);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const allEntriesRaw = useLiveQuery(() => db.entries.toArray());
  const isLoading = allEntriesRaw === undefined;
  const allEntries = allEntriesRaw ?? [];
  // Trash items never appear in the watch list.
  const entries = useMemo(() => allEntries.filter(e => !e.deletedAt), [allEntries]);
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];
  const collections = useLiveQuery(() => db.collections.toArray()) ?? [];

  // All unique tags currently in use, sorted alphabetically.
  const allTags = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => (e.tags ?? []).forEach((t) => set.add(t)));
    return [...set].sort();
  }, [entries]);

  const filtered = useMemo(() => {
    // Apply non-search filters first, then fuzzy-rank with Fuse.js so that
    // typos still find results while remaining fully offline.
    const prefiltered = entries
      .filter(e => {
        if (typeFilter !== 'all' && e.type !== typeFilter) return false;
        if (statusFilter !== 'all' && e.status !== statusFilter) return false;
        if (platformFilter !== 'all' && e.platform !== platformFilter) return false;
        if (tagFilter !== 'all') {
          const tags = e.tags ?? [];
          if (!tags.includes(tagFilter)) return false;
        }
        if (collectionFilter !== 'all') {
          const ids = e.collectionIds ?? [];
          if (!ids.includes(Number(collectionFilter))) return false;
        }
        if (quickFilter === 'unfinished') {
          if (e.status === 'completed' || e.status === 'dropped') return false;
        } else if (quickFilter === 'watching') {
          if (e.status !== 'watching') return false;
        } else if (quickFilter === 'upcoming') {
          if (!e.nextReleaseDate || !isFuture(new Date(e.nextReleaseDate))) return false;
        }
        return true;
      });

    const searched = search.trim()
      ? fuzzySearchEntries(prefiltered, search)
      : prefiltered;

    // If the user is actively searching, Fuse's relevance order beats the
    // sort dropdown. Otherwise honor the user's chosen sort.
    if (search.trim()) return searched;

    return [...searched].sort((a, b) => {
        if (sort === 'newest') return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
        if (sort === 'oldest') return new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime();
        if (sort === 'title_az') return a.title.localeCompare(b.title);
        return b.rating - a.rating;
      });
  }, [entries, search, typeFilter, statusFilter, platformFilter, sort, quickFilter, tagFilter, collectionFilter]);

  return {
    search, setSearch,
    typeFilter, setTypeFilter,
    statusFilter, setStatusFilter,
    platformFilter, setPlatformFilter,
    sort, setSort,
    quickFilter, setQuickFilter,
    tagFilter, setTagFilter,
    collectionFilter, setCollectionFilter,
    allTags,
    entries,
    filtered,
    platforms,
    collections,
    isLoading,
  };
}
