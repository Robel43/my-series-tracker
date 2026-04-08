import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db, STATUS_LABELS, type Entry, type EntryStatus } from '@/db/database';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Film, Tv, Star, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type TypeFilter = 'all' | 'movie' | 'series';
type SortOption = 'newest' | 'oldest' | 'highest_rated';

const statusColors: Record<EntryStatus, string> = {
  plan_to_watch: 'bg-info/15 text-info border-info/20',
  watching: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20',
  completed: 'bg-primary/15 text-primary border-primary/20',
  dropped: 'bg-destructive/15 text-destructive border-destructive/20',
  on_hold: 'bg-amber-500/15 text-amber-600 border-amber-500/20',
};

export default function WatchList() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const navigate = useNavigate();

  const entries = useLiveQuery(() => db.entries.toArray()) ?? [];

  const filtered = entries
    .filter((e) => {
      if (search && !e.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (sort === 'newest') return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
      if (sort === 'oldest') return new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime();
      return b.rating - a.rating;
    });

  return (
    <div className="px-4 pb-24 pt-6">
      <h1 className="text-2xl font-bold mb-4">Watch List</h1>

      {/* Search */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search titles..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 bg-card border-0 shadow-sm"
        />
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3 overflow-x-auto">
        {(['all', 'movie', 'series'] as TypeFilter[]).map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
              typeFilter === t
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-secondary-foreground'
            )}
          >
            {t === 'all' ? 'All' : t === 'movie' ? 'Movies' : 'Series'}
          </button>
        ))}
      </div>

      <div className="flex gap-2 mb-4">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 text-xs bg-card border-0 shadow-sm flex-1">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as SortOption)}>
          <SelectTrigger className="h-8 text-xs bg-card border-0 shadow-sm flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="oldest">Oldest</SelectItem>
            <SelectItem value="highest_rated">Highest Rated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      <div className="space-y-2">
        {filtered.map((entry) => (
          <Card
            key={entry.id}
            className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform"
            onClick={() => navigate(`/edit/${entry.id}`)}
          >
            <CardContent className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  <div className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                    entry.type === 'movie' ? 'bg-blue-500/10 text-blue-500' : 'bg-violet-500/10 text-violet-500'
                  )}>
                    {entry.type === 'movie' ? <Film className="h-5 w-5" /> : <Tv className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{entry.title}</p>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', statusColors[entry.status])}>
                        {STATUS_LABELS[entry.status]}
                      </Badge>
                      {entry.platform && (
                        <span className="text-[10px] text-muted-foreground">{entry.platform}</span>
                      )}
                    </div>
                    {entry.type === 'series' && entry.currentSeason && (
                      <p className="text-[11px] text-muted-foreground mt-1">
                        S{entry.currentSeason}E{entry.currentEpisode || '?'}
                        {entry.totalSeasons && ` / ${entry.totalSeasons} seasons`}
                      </p>
                    )}
                    {entry.nextReleaseDate && (
                      <div className="flex items-center gap-1 mt-1 text-[10px] text-primary">
                        <Calendar className="h-3 w-3" />
                        {format(new Date(entry.nextReleaseDate), 'MMM d, yyyy')}
                      </div>
                    )}
                  </div>
                </div>
                {entry.rating > 0 && (
                  <div className="flex items-center gap-1 text-amber-500 shrink-0">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span className="text-xs font-bold">{entry.rating}</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {filtered.length === 0 && entries.length > 0 && (
        <p className="text-center text-sm text-muted-foreground py-12">No matching entries</p>
      )}
      {entries.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-sm text-muted-foreground">Your watch list is empty</p>
        </div>
      )}
    </div>
  );
}
