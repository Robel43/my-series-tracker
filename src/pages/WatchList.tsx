import { useNavigate } from 'react-router-dom';
import { useWatchListFilters } from '@/hooks/useWatchListFilters';
import { STATUS_LABELS, type EntryStatus } from '@/db/database';
import { quickStatusChange, incrementEpisode } from '@/services/entriesService';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Film, Tv, Star, Calendar, CheckCircle2, Play, SkipForward } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const statusColors: Record<EntryStatus, string> = {
  plan_to_watch: 'bg-info/15 text-info border-info/20',
  watching: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20',
  completed: 'bg-primary/15 text-primary border-primary/20',
  dropped: 'bg-destructive/15 text-destructive border-destructive/20',
  on_hold: 'bg-amber-500/15 text-amber-600 border-amber-500/20',
};

export default function WatchList() {
  const navigate = useNavigate();
  const {
    search, setSearch,
    typeFilter, setTypeFilter,
    statusFilter, setStatusFilter,
    platformFilter, setPlatformFilter,
    sort, setSort,
    entries,
    filtered,
    platforms,
  } = useWatchListFilters();

  const handleQuickComplete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    await quickStatusChange(id, 'completed');
    toast.success('Marked as completed');
  };

  const handleQuickWatch = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    await quickStatusChange(id, 'watching');
    toast.success('Moved to watching');
  };

  const handleIncrementEp = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    const result = await incrementEpisode(id);
    if (result.completed) {
      toast.success('Series completed! 🎉');
    } else if (result.seasonChanged) {
      toast.success('Next season started');
    } else {
      toast.success('+1 episode');
    }
  };

  return (
    <div className="px-4 pb-24 pt-6">
      <h1 className="text-2xl font-bold mb-4">Watch List</h1>

      {/* Search — now searches notes too */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search titles & notes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 bg-card border-0 shadow-sm"
        />
      </div>

      {/* Type filter chips */}
      <div className="flex gap-2 mb-3 overflow-x-auto">
        {(['all', 'movie', 'series'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
              typeFilter === t ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
            )}
          >
            {t === 'all' ? 'All' : t === 'movie' ? 'Movies' : 'Series'}
          </button>
        ))}
      </div>

      {/* Filters row */}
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
        <Select value={platformFilter} onValueChange={setPlatformFilter}>
          <SelectTrigger className="h-8 text-xs bg-card border-0 shadow-sm flex-1">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Platforms</SelectItem>
            {platforms.map((p) => (
              <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as any)}>
          <SelectTrigger className="h-8 text-xs bg-card border-0 shadow-sm flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="oldest">Oldest</SelectItem>
            <SelectItem value="highest_rated">Top Rated</SelectItem>
            <SelectItem value="title_az">A → Z</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Results count */}
      {entries.length > 0 && (
        <p className="text-[10px] text-muted-foreground mb-2">{filtered.length} of {entries.length} entries</p>
      )}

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
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {entry.rating > 0 && (
                    <div className="flex items-center gap-1 text-amber-500">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      <span className="text-xs font-bold">{entry.rating}</span>
                    </div>
                  )}
                  {/* Quick actions */}
                  <div className="flex items-center gap-1">
                    {entry.status === 'plan_to_watch' && (
                      <button
                        onClick={(e) => handleQuickWatch(e, entry.id!)}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors"
                        title="Start watching"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                    )}
                    {entry.status === 'watching' && entry.type === 'series' && (
                      <button
                        onClick={(e) => handleIncrementEp(e, entry.id!)}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 transition-colors"
                        title="Next episode"
                      >
                        <SkipForward className="h-3 w-3" />
                      </button>
                    )}
                    {entry.status !== 'completed' && (
                      <button
                        onClick={(e) => handleQuickComplete(e, entry.id!)}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                        title="Mark completed"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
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
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 mb-4">
            <Film className="h-8 w-8 text-primary" />
          </div>
          <p className="text-sm font-medium mb-1">Your watch list is empty</p>
          <p className="text-xs text-muted-foreground mb-4">Add a movie or series to get started</p>
          <button
            onClick={() => navigate('/add')}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md active:scale-95 transition-transform"
          >
            Add your first title
          </button>
        </div>
      )}
    </div>
  );
}
