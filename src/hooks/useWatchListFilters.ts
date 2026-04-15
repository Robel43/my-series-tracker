import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Entry, type EntryStatus } from '@/db/database';

export type TypeFilter = 'all' | 'movie' | 'series';
export type SortOption = 'newest' | 'oldest' | 'highest_rated' | 'title_az';

export function useWatchListFilters() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortOption>('newest');

  const entries = useLiveQuery(() => db.entries.toArray()) ?? [];
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];

  const filtered = useMemo(() => {
    const searchLower = search.toLowerCase();
    return entries
      .filter(e => {
        if (search && !e.title.toLowerCase().includes(searchLower) && !e.notes.toLowerCase().includes(searchLower)) return false;
        if (typeFilter !== 'all' && e.type !== typeFilter) return false;
        if (statusFilter !== 'all' && e.status !== statusFilter) return false;
        if (platformFilter !== 'all' && e.platform !== platformFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sort === 'newest') return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
        if (sort === 'oldest') return new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime();
        if (sort === 'title_az') return a.title.localeCompare(b.title);
        return b.rating - a.rating;
      });
  }, [entries, search, typeFilter, statusFilter, platformFilter, sort]);

  return {
    search, setSearch,
    typeFilter, setTypeFilter,
    statusFilter, setStatusFilter,
    platformFilter, setPlatformFilter,
    sort, setSort,
    entries,
    filtered,
    platforms,
  };
}
