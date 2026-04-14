import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db, STATUS_LABELS, type Entry, type EntryStatus } from '@/db/database';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Film, Tv, Star, Eye, Clock, CheckCircle2, Pause, XCircle, CalendarClock, TrendingUp, ChevronRight, Layers } from 'lucide-react';
import { format, differenceInDays, isFuture } from 'date-fns';
import { cn } from '@/lib/utils';

const statusIcons: Record<EntryStatus, React.ElementType> = {
  plan_to_watch: Clock,
  watching: Eye,
  completed: CheckCircle2,
  dropped: XCircle,
  on_hold: Pause,
};

const statusColors: Record<EntryStatus, string> = {
  plan_to_watch: 'text-info bg-info/10',
  watching: 'text-emerald-500 bg-emerald-500/10',
  completed: 'text-primary bg-primary/10',
  dropped: 'text-destructive bg-destructive/10',
  on_hold: 'text-amber-500 bg-amber-500/10',
};

export default function Dashboard() {
  const entries = useLiveQuery(() => db.entries.toArray()) ?? [];
  const navigate = useNavigate();

  const totalMovies = entries.filter((e) => e.type === 'movie').length;
  const totalSeries = entries.filter((e) => e.type === 'series').length;
  const watching = entries.filter((e) => e.status === 'watching');
  const completed = entries.filter((e) => e.status === 'completed').length;
  const rated = entries.filter((e) => e.rating > 0);
  const avgRating = rated.length
    ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1)
    : '—';

  // Status breakdown counts
  const statusCounts = Object.keys(STATUS_LABELS).reduce((acc, key) => {
    acc[key as EntryStatus] = entries.filter((e) => e.status === key).length;
    return acc;
  }, {} as Record<EntryStatus, number>);

  // Platform distribution
  const platformMap = new Map<string, number>();
  entries.forEach((e) => {
    if (e.platform) platformMap.set(e.platform, (platformMap.get(e.platform) || 0) + 1);
  });
  const platforms = [...platformMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxPlatformCount = platforms.length ? platforms[0][1] : 1;

  // Upcoming releases
  const upcoming = entries
    .filter((e) => e.nextReleaseDate && isFuture(new Date(e.nextReleaseDate)))
    .sort((a, b) => new Date(a.nextReleaseDate!).getTime() - new Date(b.nextReleaseDate!).getTime())
    .slice(0, 4);

  // Continue watching (series with progress)
  const continueWatching = watching
    .filter((e) => e.type === 'series' && e.currentSeason)
    .slice(0, 4);

  // Recently completed
  const recentlyCompleted = entries
    .filter((e) => e.status === 'completed')
    .sort((a, b) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime())
    .slice(0, 4);

  // Top rated
  const topRated = [...entries]
    .filter((e) => e.rating > 0)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 4);

  const stats = [
    { label: 'Movies', value: totalMovies, icon: Film, color: 'text-blue-500 bg-blue-500/10' },
    { label: 'Series', value: totalSeries, icon: Tv, color: 'text-violet-500 bg-violet-500/10' },
    { label: 'Avg Rating', value: avgRating, icon: Star, color: 'text-amber-500 bg-amber-500/10' },
    { label: 'Completed', value: completed, icon: CheckCircle2, color: 'text-primary bg-primary/10' },
  ];

  return (
    <div className="px-4 pb-24 pt-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">SeriesTracker</h1>
        <p className="text-muted-foreground text-sm">Your entertainment hub</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <Card key={s.label} className="border-0 shadow-sm">
            <CardContent className="flex items-center gap-3 p-4">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
                <s.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold leading-none">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Status Breakdown */}
      {entries.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Status Overview</h2>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-3">
              {(Object.entries(STATUS_LABELS) as [EntryStatus, string][]).map(([key, label]) => {
                const count = statusCounts[key];
                const Icon = statusIcons[key];
                const pct = entries.length ? (count / entries.length) * 100 : 0;
                return (
                  <div key={key} className="flex items-center gap-3">
                    <div className={cn('flex h-7 w-7 items-center justify-center rounded-lg shrink-0', statusColors[key])}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium">{label}</span>
                        <span className="text-muted-foreground">{count}</span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Continue Watching */}
      {continueWatching.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Continue Watching</h2>
            <button onClick={() => navigate('/list')} className="text-xs text-primary font-medium flex items-center gap-0.5">
              See all <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-2">
            {continueWatching.map((entry) => {
              const progress = entry.totalSeasons && entry.currentSeason
                ? (entry.currentSeason / entry.totalSeasons) * 100
                : 0;
              return (
                <Card
                  key={entry.id}
                  className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform"
                  onClick={() => navigate(`/edit/${entry.id}`)}
                >
                  <CardContent className="p-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500">
                        <Tv className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Season {entry.currentSeason} · Episode {entry.currentEpisode || '?'}
                        </p>
                        {entry.totalSeasons && (
                          <div className="flex items-center gap-2 mt-1.5">
                            <Progress value={progress} className="h-1.5 flex-1" />
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {entry.currentSeason}/{entry.totalSeasons}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Upcoming Releases */}
      {upcoming.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Upcoming Releases</h2>
          <div className="space-y-2">
            {upcoming.map((entry) => {
              const daysLeft = differenceInDays(new Date(entry.nextReleaseDate!), new Date());
              return (
                <Card
                  key={entry.id}
                  className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform"
                  onClick={() => navigate(`/edit/${entry.id}`)}
                >
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <CalendarClock className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(entry.nextReleaseDate!), 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0 bg-primary/10 text-primary border-primary/20 text-[10px]">
                      {daysLeft === 0 ? 'Today!' : daysLeft === 1 ? 'Tomorrow' : `${daysLeft}d`}
                    </Badge>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Rated */}
      {topRated.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Top Rated</h2>
          <div className="grid grid-cols-2 gap-2">
            {topRated.map((entry, i) => (
              <Card
                key={entry.id}
                className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform"
                onClick={() => navigate(`/edit/${entry.id}`)}
              >
                <CardContent className="p-3">
                  <div className="flex items-center gap-1 text-amber-500 mb-1.5">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span className="text-sm font-bold">{entry.rating}</span>
                  </div>
                  <p className="text-xs font-semibold truncate">{entry.title}</p>
                  <p className="text-[10px] text-muted-foreground capitalize">{entry.type}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Platform Distribution */}
      {platforms.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">By Platform</h2>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-3">
              {platforms.map(([name, count]) => (
                <div key={name} className="flex items-center gap-3">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-secondary-foreground shrink-0">
                    <Layers className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium truncate">{name}</span>
                      <span className="text-muted-foreground shrink-0">{count}</span>
                    </div>
                    <Progress value={(count / maxPlatformCount) * 100} className="h-1.5" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recently Completed */}
      {recentlyCompleted.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Recently Completed</h2>
          <div className="space-y-2">
            {recentlyCompleted.map((entry) => (
              <Card
                key={entry.id}
                className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform"
                onClick={() => navigate(`/edit/${entry.id}`)}
              >
                <CardContent className="flex items-center justify-between p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      entry.type === 'movie' ? 'bg-blue-500/10 text-blue-500' : 'bg-violet-500/10 text-violet-500'
                    )}>
                      {entry.type === 'movie' ? <Film className="h-4 w-4" /> : <Tv className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{entry.title}</p>
                      <p className="text-[10px] text-muted-foreground capitalize">{entry.type}</p>
                    </div>
                  </div>
                  {entry.rating > 0 && (
                    <div className="flex items-center gap-1 text-amber-500 shrink-0">
                      <Star className="h-3 w-3 fill-current" />
                      <span className="text-xs font-semibold">{entry.rating}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {entries.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
            <Film className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-lg font-semibold mb-1">No entries yet</h2>
          <p className="text-sm text-muted-foreground">Tap the + button to add your first movie or series</p>
        </div>
      )}
    </div>
  );
}
