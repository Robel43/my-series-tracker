import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Entry, getEntryColorHsl } from '@/db/database';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Search, Film, Tv, Star, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { RatingDisplay } from '@/components/RatingDisplay';
import { cn } from '@/lib/utils';

export default function CompletedPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'series'>('all');
  const [sort, setSort] = useState<'newest' | 'highest_rated' | 'title_az'>('newest');
  const [showFilters, setShowFilters] = useState(false);

  const allEntries = useLiveQuery(() => db.entries.toArray()) ?? [];

  const entries = useMemo(() => {
    const searchLower = search.toLowerCase();
    return allEntries
      .filter((e) => {
        if (e.deletedAt) return false;
        if (e.status !== 'completed') return false;
        if (typeFilter !== 'all' && e.type !== typeFilter) return false;
        if (search && !e.title.toLowerCase().includes(searchLower)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sort === 'newest') {
          const aDate = new Date(a.completedAt || a.dateAdded).getTime();
          const bDate = new Date(b.completedAt || b.dateAdded).getTime();
          return bDate - aDate;
        }
        if (sort === 'highest_rated') return b.rating - a.rating;
        return a.title.localeCompare(b.title);
      });
  }, [allEntries, search, typeFilter, sort]);

  return (
    <div className="px-4 pb-24 pt-4">
      <h1 className="text-2xl font-bold tracking-tight mb-3">Completed</h1>

      {/* Search */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search completed titles..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 bg-card border-0 shadow-sm"
        />
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={cn(
            'absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center rounded-lg transition-colors',
            showFilters ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="flex flex-col gap-2 mb-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="flex gap-2">
            {(['all', 'movie', 'series'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={cn(
                  'flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  typeFilter === t
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-card text-muted-foreground border border-border/60'
                )}
              >
                {t === 'all' ? 'All' : t === 'movie' ? 'Movies' : 'Series'}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {([
              { key: 'newest', label: 'Recently Completed' },
              { key: 'highest_rated', label: 'Top Rated' },
              { key: 'title_az', label: 'A → Z' },
            ] as const).map((s) => (
              <button
                key={s.key}
                onClick={() => setSort(s.key)}
                className={cn(
                  'flex-1 rounded-lg px-2 py-2 text-[11px] font-medium transition-colors',
                  sort === s.key
                    ? 'bg-secondary text-secondary-foreground ring-1 ring-primary/30'
                    : 'bg-secondary/40 text-muted-foreground'
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results count */}
      {entries.length > 0 && (
        <p className="text-[10px] text-muted-foreground mb-3">
          {entries.length} completed {entries.length === 1 ? 'title' : 'titles'}
        </p>
      )}

      {/* Grid */}
      {entries.length > 0 ? (
        <div className="grid grid-cols-3 gap-3">
          {entries.map((entry) => (
            <CompletedCard key={entry.id} entry={entry} onClick={() => navigate(`/edit/${entry.id}`)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 mb-4">
            <CheckCircle2 className="h-8 w-8 text-primary" />
          </div>
          <p className="text-sm font-medium mb-1">Nothing completed yet</p>
          <p className="text-xs text-muted-foreground mb-4">
            Finished a movie or series? Mark it as completed to see it here.
          </p>
          <button
            onClick={() => navigate('/list')}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md active:scale-95 transition-transform"
          >
            Go to Watch List
          </button>
        </div>
      )}
    </div>
  );
}

function CompletedCard({ entry, onClick }: { entry: Entry; onClick: () => void }) {
  const color = getEntryColorHsl(entry.colorTag);

  return (
    <Card
      onClick={onClick}
      className="border-0 shadow-sm cursor-pointer active:scale-[0.97] transition-transform overflow-hidden border-l-2"
      style={{ borderLeftColor: color ? `hsl(${color})` : 'transparent' }}
    >
      {/* Thumbnail */}
      <div className="relative aspect-[2/3] bg-secondary/60">
        {entry.coverArt ? (
          <img
            src={entry.coverArt}
            alt={entry.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            {entry.type === 'movie' ? <Film className="h-8 w-8" /> : <Tv className="h-8 w-8" />}
          </div>
        )}
        {/* Type badge */}
        <div className="absolute top-1.5 left-1.5">
          <span className="inline-flex items-center rounded-md bg-black/60 backdrop-blur-sm px-1.5 py-0.5 text-[9px] font-medium text-white">
            {entry.type === 'movie' ? 'Movie' : 'Series'}
          </span>
        </div>
        {/* Rating overlay */}
        {entry.rating > 0 && (
          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded-md bg-black/60 backdrop-blur-sm px-1.5 py-0.5">
            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
            <span className="text-[10px] font-bold text-white">{entry.rating}</span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-2">
        <p className="text-[11px] font-semibold leading-snug line-clamp-2">{entry.title}</p>
        {entry.platform && (
          <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{entry.platform}</p>
        )}
      </div>
    </Card>
  );
}
