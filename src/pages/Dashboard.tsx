import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db, STATUS_LABELS, type EntryStatus } from '@/db/database';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Film, Tv, Star, Eye, Clock, CheckCircle2, Pause, XCircle,
  CalendarClock, ChevronRight, Layers, Sparkles, TrendingUp,
  Clapperboard, Monitor
} from 'lucide-react';
import { format, differenceInDays, isFuture } from 'date-fns';
import { cn } from '@/lib/utils';

type StatusFilterType = 'all' | 'movie' | 'series';

const statusIcons: Record<EntryStatus, React.ElementType> = {
  plan_to_watch: Clock,
  watching: Eye,
  completed: CheckCircle2,
  dropped: XCircle,
  on_hold: Pause,
};

const statusBarColors: Record<EntryStatus, string> = {
  plan_to_watch: '[&>div]:bg-info',
  watching: '[&>div]:bg-emerald-500',
  completed: '[&>div]:bg-primary',
  dropped: '[&>div]:bg-destructive',
  on_hold: '[&>div]:bg-amber-500',
};

const statusIconColors: Record<EntryStatus, string> = {
  plan_to_watch: 'text-info bg-info/10',
  watching: 'text-emerald-500 bg-emerald-500/10',
  completed: 'text-primary bg-primary/10',
  dropped: 'text-destructive bg-destructive/10',
  on_hold: 'text-amber-500 bg-amber-500/10',
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const entries = useLiveQuery(() => db.entries.toArray()) ?? [];
  const navigate = useNavigate();
  const [statusView, setStatusView] = useState<StatusFilterType>('all');

  const totalMovies = entries.filter((e) => e.type === 'movie').length;
  const totalSeries = entries.filter((e) => e.type === 'series').length;
  const watching = entries.filter((e) => e.status === 'watching');
  const completed = entries.filter((e) => e.status === 'completed').length;
  const rated = entries.filter((e) => e.rating > 0);
  const avgRating = rated.length
    ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1)
    : '—';

  // Filtered entries for status breakdown
  const statusEntries = statusView === 'all'
    ? entries
    : entries.filter((e) => e.type === statusView);

  const statusCounts = Object.keys(STATUS_LABELS).reduce((acc, key) => {
    acc[key as EntryStatus] = statusEntries.filter((e) => e.status === key).length;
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

  // Continue watching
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
    { label: 'Movies', value: totalMovies, icon: Clapperboard, gradient: 'from-blue-500/20 to-blue-600/5', iconColor: 'text-blue-500' },
    { label: 'Series', value: totalSeries, icon: Monitor, gradient: 'from-violet-500/20 to-violet-600/5', iconColor: 'text-violet-500' },
    { label: 'Avg Rating', value: avgRating, icon: Star, gradient: 'from-amber-500/20 to-amber-600/5', iconColor: 'text-amber-500' },
    { label: 'Completed', value: completed, icon: CheckCircle2, gradient: 'from-primary/20 to-primary/5', iconColor: 'text-primary' },
  ];

  const statusFilterOptions: { key: StatusFilterType; label: string; icon: React.ElementType }[] = [
    { key: 'all', label: 'All', icon: Layers },
    { key: 'movie', label: 'Movies', icon: Film },
    { key: 'series', label: 'Series', icon: Tv },
  ];

  return (
    <div className="px-4 pb-24 pt-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{getGreeting()} 👋</p>
          <h1 className="text-2xl font-bold tracking-tight">SeriesTracker</h1>
        </div>
        {entries.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-semibold text-primary">{entries.length} titles</span>
          </div>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <Card key={s.label} className="border-0 shadow-sm overflow-hidden relative">
            <div className={`absolute inset-0 bg-gradient-to-br ${s.gradient} pointer-events-none`} />
            <CardContent className="flex items-center gap-3 p-4 relative">
              <div className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-card/80 backdrop-blur-sm shadow-sm ${s.iconColor}`}>
                <s.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold leading-none tracking-tight">{s.value}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 font-medium">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Status Breakdown with Filter */}
      {entries.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Status Overview</h2>
          </div>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-4">
              {/* Toggle buttons */}
              <div className="flex bg-secondary/60 rounded-xl p-1 gap-1">
                {statusFilterOptions.map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setStatusView(opt.key)}
                    className={cn(
                      'flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-all duration-200',
                      statusView === opt.key
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <opt.icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Status bars */}
              <div className="space-y-3">
                {(Object.entries(STATUS_LABELS) as [EntryStatus, string][]).map(([key, label]) => {
                  const count = statusCounts[key];
                  const total = statusEntries.length;
                  const pct = total ? (count / total) * 100 : 0;
                  const Icon = statusIcons[key];
                  return (
                    <div key={key} className="flex items-center gap-3">
                      <div className={cn('flex h-7 w-7 items-center justify-center rounded-lg shrink-0', statusIconColors[key])}>
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium">{label}</span>
                          <span className="text-muted-foreground tabular-nums">{count}</span>
                        </div>
                        <Progress value={pct} className={cn('h-1.5 bg-secondary/50', statusBarColors[key])} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Summary pill */}
              {statusEntries.length > 0 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <span className="text-[10px] text-muted-foreground">
                    {statusView === 'all' ? 'Total' : statusView === 'movie' ? 'Movies' : 'Series'}:{' '}
                    <span className="font-semibold text-foreground">{statusEntries.length}</span> titles
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Continue Watching */}
      {continueWatching.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Continue Watching</h2>
            <button onClick={() => navigate('/list')} className="text-xs text-primary font-medium flex items-center gap-0.5 hover:underline">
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
                            <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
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
              const isUrgent = daysLeft <= 3;
              return (
                <Card
                  key={entry.id}
                  className={cn(
                    'border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform',
                    isUrgent && 'ring-1 ring-primary/20'
                  )}
                  onClick={() => navigate(`/edit/${entry.id}`)}
                >
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                        isUrgent ? 'bg-primary/15 text-primary' : 'bg-primary/10 text-primary'
                      )}>
                        <CalendarClock className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(entry.nextReleaseDate!), 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        'shrink-0 text-[10px] font-semibold',
                        isUrgent
                          ? 'bg-primary/15 text-primary border-primary/30'
                          : 'bg-secondary text-secondary-foreground border-transparent'
                      )}
                    >
                      {daysLeft === 0 ? '🔥 Today!' : daysLeft === 1 ? 'Tomorrow' : `${daysLeft} days`}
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
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Top Rated</h2>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {topRated.map((entry, i) => (
              <Card
                key={entry.id}
                className={cn(
                  'border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform overflow-hidden relative',
                  i === 0 && 'ring-1 ring-amber-500/20'
                )}
                onClick={() => navigate(`/edit/${entry.id}`)}
              >
                {i === 0 && <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 to-transparent pointer-events-none" />}
                <CardContent className="p-3 relative">
                  <div className="flex items-center gap-1.5 text-amber-500 mb-2">
                    <Star className="h-4 w-4 fill-current" />
                    <span className="text-base font-bold tabular-nums">{entry.rating}</span>
                    {i === 0 && <span className="text-[9px] font-semibold ml-auto bg-amber-500/15 px-1.5 py-0.5 rounded-full">BEST</span>}
                  </div>
                  <p className="text-xs font-semibold truncate">{entry.title}</p>
                  <div className="flex items-center gap-1 mt-1">
                    {entry.type === 'movie' ? (
                      <Film className="h-3 w-3 text-muted-foreground" />
                    ) : (
                      <Tv className="h-3 w-3 text-muted-foreground" />
                    )}
                    <p className="text-[10px] text-muted-foreground capitalize">{entry.type}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Platform Distribution - Pie Chart */}
      {platforms.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">By Platform</h2>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                {/* Pie chart */}
                <div className="shrink-0">
                  <svg viewBox="0 0 100 100" className="h-28 w-28">
                    {(() => {
                      const total = platforms.reduce((s, [, c]) => s + c, 0);
                      const pieColors = [
                        'hsl(var(--primary))',
                        'hsl(210 80% 55%)',
                        'hsl(280 60% 55%)',
                        'hsl(45 90% 55%)',
                        'hsl(160 60% 45%)',
                      ];
                      let cumAngle = -90;
                      return platforms.map(([name, count], i) => {
                        const pct = count / total;
                        const angle = pct * 360;
                        const startAngle = cumAngle;
                        cumAngle += angle;
                        const startRad = (startAngle * Math.PI) / 180;
                        const endRad = ((startAngle + angle) * Math.PI) / 180;
                        const largeArc = angle > 180 ? 1 : 0;
                        const x1 = 50 + 40 * Math.cos(startRad);
                        const y1 = 50 + 40 * Math.sin(startRad);
                        const x2 = 50 + 40 * Math.cos(endRad);
                        const y2 = 50 + 40 * Math.sin(endRad);
                        if (platforms.length === 1) {
                          return <circle key={name} cx="50" cy="50" r="40" fill={pieColors[0]} />;
                        }
                        return (
                          <path
                            key={name}
                            d={`M50,50 L${x1},${y1} A40,40 0 ${largeArc},1 ${x2},${y2} Z`}
                            fill={pieColors[i % pieColors.length]}
                            stroke="hsl(var(--card))"
                            strokeWidth="1.5"
                          />
                        );
                      });
                    })()}
                    <circle cx="50" cy="50" r="22" fill="hsl(var(--card))" />
                    <text x="50" y="48" textAnchor="middle" className="fill-foreground text-[11px] font-bold">{platforms.reduce((s, [, c]) => s + c, 0)}</text>
                    <text x="50" y="58" textAnchor="middle" className="fill-muted-foreground text-[7px]">total</text>
                  </svg>
                </div>
                {/* Legend */}
                <div className="flex-1 space-y-2">
                  {platforms.map(([name, count], i) => {
                    const pieColors = [
                      'hsl(var(--primary))',
                      'hsl(210 80% 55%)',
                      'hsl(280 60% 55%)',
                      'hsl(45 90% 55%)',
                      'hsl(160 60% 45%)',
                    ];
                    return (
                      <div key={name} className="flex items-center gap-2">
                        <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: pieColors[i % pieColors.length] }} />
                        <span className="text-xs font-medium truncate flex-1">{name}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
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
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-primary/20 to-primary/5 mb-5 shadow-sm">
            <Film className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-lg font-semibold mb-1">No entries yet</h2>
          <p className="text-sm text-muted-foreground max-w-[240px]">
            Tap the <span className="inline-flex items-center text-primary font-semibold">+</span> button to add your first movie or series
          </p>
        </div>
      )}
    </div>
  );
}
