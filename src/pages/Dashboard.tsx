import { useState, useMemo, useEffect, Fragment, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDashboardData, type StatusFilterType } from '@/hooks/useDashboardData';
import { STATUS_LABELS, type EntryStatus } from '@/db/database';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Film, Tv, Star, Eye, Clock, CheckCircle2, Pause, XCircle,
  CalendarClock, ChevronRight, Layers, Sparkles, TrendingUp,
  Clapperboard, Monitor, Target, Play, AlertCircle, Shuffle, RefreshCw, Pin, Hourglass, Tag
} from 'lucide-react';
import { getEntryColorHsl } from '@/db/database';
import { differenceInDays } from 'date-fns';
import { friendlyDate } from '@/lib/friendlyDate';
import { cn } from '@/lib/utils';
import { RatingDisplay } from '@/components/RatingDisplay';
import { getUserName } from '@/lib/userProfile';
import { useDashboardLayout, type DashboardSectionId } from '@/hooks/useDashboardLayout';
import { ActivitySection } from '@/components/ActivitySection';
import { EmptyState } from '@/components/EmptyState';
import { DashboardSkeleton } from '@/components/Skeletons';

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

const PIE_COLORS = [
  'hsl(var(--primary))',
  'hsl(210 80% 55%)',
  'hsl(280 60% 55%)',
  'hsl(45 90% 55%)',
  'hsl(160 60% 45%)',
  'hsl(0 70% 55%)',
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [statusView, setStatusView] = useState<StatusFilterType>('all');
  const data = useDashboardData(statusView);
  const userName = getUserName();
  const { layout } = useDashboardLayout();

  type SurpriseReason = 'plan' | 'new_ep' | 'season_left' | 'more_seasons';
  const surpriseCandidates = useMemo(() => {
    const now = new Date();
    const out: { entry: typeof data.entries[number]; reason: SurpriseReason }[] = [];
    for (const e of data.entries) {
      if (e.status === 'completed' || e.status === 'dropped') continue;
      if (e.status === 'plan_to_watch') {
        out.push({ entry: e, reason: 'plan' });
        continue;
      }
      if (e.type === 'series' && e.status === 'watching') {
        const updated = new Date(e.updatedAt || e.dateAdded);
        const newEpOut =
          e.nextReleaseDate &&
          new Date(e.nextReleaseDate) < now &&
          new Date(e.nextReleaseDate) > updated;
        if (newEpOut) { out.push({ entry: e, reason: 'new_ep' }); continue; }
        const cs = e.currentSeason || 1;
        const ce = e.currentEpisode || 0;
        if (e.episodesPerSeason && ce < e.episodesPerSeason) {
          out.push({ entry: e, reason: 'season_left' }); continue;
        }
        if (e.totalSeasons && cs < e.totalSeasons) {
          out.push({ entry: e, reason: 'more_seasons' }); continue;
        }
      }
    }
    return out;
  }, [data.entries]);

  const [surpriseIdx, setSurpriseIdx] = useState(() => Math.floor(Math.random() * Math.max(1, 1)));

  useEffect(() => {
    if (surpriseCandidates.length === 0) return;
    setSurpriseIdx(Math.floor(Math.random() * surpriseCandidates.length));
  }, [surpriseCandidates.length]);

  const currentSurprise = surpriseCandidates[surpriseIdx % Math.max(1, surpriseCandidates.length)];

  const reRollSurprise = () => {
    if (surpriseCandidates.length <= 1) return;
    let next = surpriseIdx;
    while (next === surpriseIdx) next = Math.floor(Math.random() * surpriseCandidates.length);
    setSurpriseIdx(next);
  };

  const openSurprise = () => {
    if (currentSurprise?.entry?.id != null) navigate(`/edit/${currentSurprise.entry.id}`);
  };

  const reasonLabel = (r: SurpriseReason, e: typeof data.entries[number]) => {
    if (r === 'plan') return 'From your watchlist';
    if (r === 'new_ep') return 'New episode out';
    if (r === 'season_left') return `Behind on Season ${e.currentSeason || 1}`;
    return `Season ${(e.currentSeason || 1) + 1} ready`;
  };

  const stats = useMemo(() => [
    { label: 'Movies', value: data.totalMovies, icon: Clapperboard, gradient: 'from-blue-500/20 to-blue-600/5', iconColor: 'text-blue-500' },
    { label: 'Series', value: data.totalSeries, icon: Monitor, gradient: 'from-violet-500/20 to-violet-600/5', iconColor: 'text-violet-500' },
    { label: 'Avg Rating', value: data.avgRating, icon: Star, gradient: 'from-amber-500/20 to-amber-600/5', iconColor: 'text-amber-500' },
    { label: 'Completed', value: data.totalCompleted, icon: CheckCircle2, gradient: 'from-primary/20 to-primary/5', iconColor: 'text-primary' },
    { label: 'Completion', value: data.completionRate, icon: Target, gradient: 'from-emerald-500/20 to-emerald-600/5', iconColor: 'text-emerald-500' },
  ], [data.totalMovies, data.totalSeries, data.avgRating, data.totalCompleted, data.completionRate]);

  // First-paint skeleton while Dexie hydrates. Placed after all hooks to keep
  // hook order stable across renders.
  if (data.isLoading) {
    return <DashboardSkeleton />;
  }

  const statusFilterOptions: { key: StatusFilterType; label: string; icon: React.ElementType }[] = [
    { key: 'all', label: 'All', icon: Layers },
    { key: 'movie', label: 'Movies', icon: Film },
    { key: 'series', label: 'Series', icon: Tv },
  ];

  // ── Section node map ──
  // Each entry returns either ReactNode JSX or null (if the section is empty
  // for the current data). The layout array (from useDashboardLayout) drives
  // both the order and which sections are rendered.
  const sectionNodes: Record<DashboardSectionId, ReactNode> = {
    stats: (
      <div className="grid grid-cols-2 gap-3">
        {stats.map((s, i) => (
          <Card
            key={s.label}
            className={cn(
              'border-0 shadow-sm overflow-hidden relative',
              i === stats.length - 1 && stats.length % 2 === 1 && 'col-span-2'
            )}
          >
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
    ),

    pinned: data.pinned.length > 0 ? (
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Pin className="h-3.5 w-3.5 text-amber-500" /> Pinned
          </h2>
          <span className="text-[10px] text-muted-foreground tabular-nums">{data.pinned.length}</span>
        </div>
        <div className="-mx-4 px-4 overflow-x-auto">
          <div className="flex gap-2 pb-1">
            {data.pinned.map((entry) => {
              const color = getEntryColorHsl(entry.colorTag);
              return (
                <button
                  key={entry.id}
                  onClick={() => navigate(`/edit/${entry.id}`)}
                  className="shrink-0 w-28 text-left rounded-xl bg-card shadow-sm overflow-hidden active:scale-[0.97] transition-transform border-l-4"
                  style={{ borderLeftColor: color ? `hsl(${color})` : 'transparent' }}
                >
                  <div className="relative aspect-[2/3] bg-secondary/60">
                    {entry.coverArt ? (
                      <img src={entry.coverArt} alt={entry.title} className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                        {entry.type === 'movie' ? <Film className="h-7 w-7" /> : <Tv className="h-7 w-7" />}
                      </div>
                    )}
                    <div className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/95 text-white shadow">
                      <Star className="h-3 w-3 fill-current" />
                    </div>
                  </div>
                  <div className="p-2">
                    <p className="text-[11px] font-semibold truncate">{entry.title}</p>
                    {entry.rating > 0 && (
                      <p className="text-[10px] text-muted-foreground">★ {entry.rating}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    ) : null,

    status: data.entries.length > 0 ? (
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Status Overview</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-4">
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
            <div className="space-y-3">
              {(Object.entries(STATUS_LABELS) as [EntryStatus, string][]).map(([key, label]) => {
                const count = data.statusCounts[key];
                const pct = data.statusTotal ? (count / data.statusTotal) * 100 : 0;
                const Icon = statusIcons[key];
                return (
                  <div key={key} className="flex items-center gap-3">
                    <div className={cn('flex h-7 w-7 items-center justify-center rounded-lg shrink-0', statusIconColors[key])}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between text-xs mb-1">
                        <span className={cn('font-medium', key === 'watching' && 'text-emerald-600 dark:text-emerald-400')}>{label}</span>
                        <span className="text-muted-foreground tabular-nums">{count}</span>
                      </div>
                      <Progress value={pct} className={cn('h-1.5 bg-secondary/50 progress-animated', statusBarColors[key])} />
                    </div>
                  </div>
                );
              })}
            </div>
            {data.statusTotal > 0 && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <span className="text-[10px] text-muted-foreground">
                  {statusView === 'all' ? 'Total' : statusView === 'movie' ? 'Movies' : 'Series'}:{' '}
                  <span className="font-semibold text-foreground">{data.statusTotal}</span> titles
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    ) : null,

    activity: data.entries.length > 0 ? (
      <ActivitySection entries={data.entries} />
    ) : null,

    continueWatching: data.entries.length > 0 ? (
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Continue Watching</h2>
          {data.continueWatching.length > 0 && (
            <button onClick={() => navigate('/list')} className="text-xs text-primary font-medium flex items-center gap-0.5 hover:underline">
              See all <ChevronRight className="h-3 w-3" />
            </button>
          )}
        </div>
        {data.continueWatching.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="flex flex-col items-center text-center p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary/70 mb-2">
                <Play className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="text-xs font-medium">Nothing in Continue Watching</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Set a series to "Watching" to see it here</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {data.continueWatching.map((entry) => {
              const eps = entry.episodesPerSeason;
              const total = entry.totalSeasons;
              const cs = entry.currentSeason || 1;
              const ce = entry.currentEpisode || 0;
              let progress = 0;
              let progressLabel = '';
              if (total && eps) {
                const watched = (cs - 1) * eps + ce;
                const grand = total * eps;
                progress = grand ? Math.min(100, (watched / grand) * 100) : 0;
                progressLabel = `${watched}/${grand} ep`;
              } else if (total) {
                progress = (cs / total) * 100;
                progressLabel = `S${cs}/${total}`;
              }
              return (
                <Card key={entry.id} className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform" onClick={() => navigate(`/edit/${entry.id}`)}>
                  <CardContent className="p-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500">
                        <Tv className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Season {cs} · Episode {ce || '?'}
                          {progress > 0 && <span className="ml-1 text-primary font-medium">· {Math.round(progress)}%</span>}
                        </p>
                        {total && (
                          <div className="flex items-center gap-2 mt-1.5">
                            <Progress value={progress} className="h-1.5 flex-1 progress-animated" />
                            <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                              {progressLabel}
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
        )}
      </div>
    ) : null,

    catchUp: data.behindOn.length > 0 ? (
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Catch Up</h2>
          <AlertCircle className="h-4 w-4 text-amber-500" />
        </div>
        <div className="space-y-2">
          {data.behindOn.map((entry) => {
            const updated = new Date(entry.updatedAt || entry.dateAdded);
            const daysSince = differenceInDays(new Date(), updated);
            const newEpOut =
              entry.nextReleaseDate &&
              new Date(entry.nextReleaseDate) < new Date() &&
              new Date(entry.nextReleaseDate) > updated;
            return (
              <Card
                key={entry.id}
                className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform ring-1 ring-amber-500/20"
                onClick={() => navigate(`/edit/${entry.id}`)}
              >
                <CardContent className="flex items-center gap-3 p-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                    <Tv className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{entry.title}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {newEpOut ? 'New episode likely out — tap to update' : `Not updated in ${daysSince} days`}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30">
                    {newEpOut ? 'New ep' : 'Stale'}
                  </Badge>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    ) : null,

    surprise: currentSurprise ? (
      <div>
        <Card className="border-0 shadow-sm overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-primary/5 to-transparent pointer-events-none" />
          <CardContent className="p-4 relative space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-sm">
                <Shuffle className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-primary">Surprise Me</p>
                <p className="text-sm font-semibold truncate">{currentSurprise.entry.title}</p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline" className="text-[10px] font-semibold bg-primary/10 text-primary border-primary/20">
                {reasonLabel(currentSurprise.reason, currentSurprise.entry)}
              </Badge>
              <div className="flex items-center gap-1.5">
                {surpriseCandidates.length > 1 && (
                  <button
                    onClick={reRollSurprise}
                    aria-label="Pick another"
                    className="flex items-center gap-1 rounded-full bg-secondary/70 hover:bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Re-roll
                  </button>
                )}
                <button
                  onClick={openSurprise}
                  className="flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-3 py-1 text-[11px] font-semibold hover:bg-primary/90 transition-colors"
                >
                  Open
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    ) : null,

    staleSuggestions: data.staleSuggestions.length > 0 ? (
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Forgotten Series</h2>
          <Hourglass className="h-4 w-4 text-muted-foreground" />
        </div>
        <p className="text-[11px] text-muted-foreground mb-2 -mt-1">
          You haven't touched {data.staleSuggestions.length === 1 ? 'this series' : `these ${data.staleSuggestions.length} series`} in 60+ days
        </p>
        <div className="space-y-2">
          {data.staleSuggestions.map((entry) => {
            const updated = new Date(entry.updatedAt || entry.dateAdded);
            const daysSince = differenceInDays(new Date(), updated);
            return (
              <Card
                key={entry.id}
                className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform"
                onClick={() => navigate(`/edit/${entry.id}`)}
              >
                <CardContent className="flex items-center gap-3 p-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                    <Hourglass className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{entry.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Last touched {daysSince} days ago{entry.currentSeason ? ` · S${entry.currentSeason}` : ''}{entry.currentEpisode ? ` E${entry.currentEpisode}` : ''}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px] font-semibold bg-muted/60 border-transparent">
                    {entry.status === 'on_hold' ? 'On hold' : 'Stale'}
                  </Badge>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    ) : null,

    upcoming: data.entries.length > 0 ? (
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Upcoming Releases</h2>
        {data.upcoming.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="flex flex-col items-center text-center p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary/70 mb-2">
                <CalendarClock className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="text-xs font-medium">No upcoming releases</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Add a Next Release Date to a series to track it here</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {data.upcoming.map((entry) => {
              const daysLeft = differenceInDays(new Date(entry.nextReleaseDate!), new Date());
              const isUrgent = daysLeft <= 3;
              return (
                <Card
                  key={entry.id}
                  className={cn('border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform', isUrgent && 'ring-1 ring-primary/20')}
                  onClick={() => navigate(`/edit/${entry.id}`)}
                >
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', isUrgent ? 'bg-primary/15 text-primary' : 'bg-primary/10 text-primary')}>
                        <CalendarClock className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{entry.title}</p>
                        <p className="text-xs text-muted-foreground">{friendlyDate(entry.nextReleaseDate!)}</p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        'shrink-0 text-[10px] font-semibold',
                        isUrgent ? 'bg-primary/15 text-primary border-primary/30' : 'bg-secondary text-secondary-foreground border-transparent'
                      )}
                    >
                      {daysLeft === 0 ? '🔥 Today!' : daysLeft === 1 ? 'Tomorrow' : `${daysLeft} days`}
                    </Badge>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    ) : null,

    topRated: data.topRated.length > 0 ? (
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Top Rated</h2>
          <Sparkles className="h-4 w-4 text-amber-500" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          {data.topRated.map((entry, i) => (
            <Card
              key={entry.id}
              className={cn('border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform overflow-hidden relative', i === 0 && 'ring-1 ring-amber-500/20')}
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
                  {entry.type === 'movie' ? <Film className="h-3 w-3 text-muted-foreground" /> : <Tv className="h-3 w-3 text-muted-foreground" />}
                  <p className="text-[10px] text-muted-foreground capitalize">{entry.type}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    ) : null,

    platforms: data.platformCounts.length > 0 ? (
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">By Platform</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <div className="shrink-0">
                <svg viewBox="0 0 100 100" className="h-28 w-28">
                  {(() => {
                    const total = data.platformCounts.reduce((s, [, c]) => s + c, 0);
                    let cumAngle = -90;
                    return data.platformCounts.map(([name, count], i) => {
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
                      if (data.platformCounts.length === 1) {
                        return <circle key={name} cx="50" cy="50" r="40" fill={PIE_COLORS[0]} />;
                      }
                      return (
                        <path key={name} d={`M50,50 L${x1},${y1} A40,40 0 ${largeArc},1 ${x2},${y2} Z`} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="hsl(var(--card))" strokeWidth="1.5" />
                      );
                    });
                  })()}
                  <circle cx="50" cy="50" r="22" fill="hsl(var(--card))" />
                  <text x="50" y="48" textAnchor="middle" className="fill-foreground text-[11px] font-bold">{data.platformCounts.reduce((s, [, c]) => s + c, 0)}</text>
                  <text x="50" y="58" textAnchor="middle" className="fill-muted-foreground text-[7px]">total</text>
                </svg>
              </div>
              <div className="flex-1 space-y-2">
                {data.platformCounts.map(([name, count], i) => (
                  <div key={name} className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="text-xs font-medium truncate flex-1">{name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    ) : null,

    tagAnalytics: data.tagCounts.length > 0 ? (
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Your Taste</h2>
          <Tag className="h-4 w-4 text-primary" />
        </div>
        {data.topTag && (
          <p className="text-[11px] text-muted-foreground mb-2 -mt-1">
            You watch a lot of <span className="font-semibold text-foreground">{data.topTag}</span>
          </p>
        )}
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-wrap gap-1.5">
              {(() => {
                const max = data.tagCounts[0]?.[1] || 1;
                return data.tagCounts.map(([name, count]) => {
                  const scale = 0.75 + (count / max) * 0.45; // 0.75x → 1.2x
                  return (
                    <button
                      key={name}
                      onClick={() => navigate(`/list?tag=${encodeURIComponent(name)}`)}
                      className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-1 hover:bg-primary/15 active:scale-95 transition-all"
                      style={{ fontSize: `${scale * 0.75}rem` }}
                    >
                      <span className="font-semibold">{name}</span>
                      <span className="text-primary/70 tabular-nums">·{count}</span>
                    </button>
                  );
                });
              })()}
            </div>
          </CardContent>
        </Card>
      </div>
    ) : null,

    recentlyCompleted: data.recentlyCompleted.length > 0 ? (
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Recently Completed</h2>
        <div className="space-y-2">
          {data.recentlyCompleted.map((entry) => (
            <Card key={entry.id} className="border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform" onClick={() => navigate(`/edit/${entry.id}`)}>
              <CardContent className="flex items-center justify-between p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', entry.type === 'movie' ? 'bg-blue-500/10 text-blue-500' : 'bg-violet-500/10 text-violet-500')}>
                    {entry.type === 'movie' ? <Film className="h-4 w-4" /> : <Tv className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{entry.title}</p>
                    <p className="text-[10px] text-muted-foreground capitalize">{entry.type}</p>
                  </div>
                </div>
                <RatingDisplay value={entry.rating} size="sm" className="shrink-0" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    ) : null,
  };

  return (
    <div className="px-4 pb-24 pt-4 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {getGreeting()}{userName ? `, ${userName}` : ''} 👋
          </p>
          <h1 className="text-2xl font-bold tracking-tight">SeriesTracker</h1>
        </div>
        {data.entries.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-semibold text-primary">{data.entries.length} titles</span>
          </div>
        )}
      </div>

      {/* Sections — order + visibility driven by useDashboardLayout */}
      {layout
        .filter(s => s.visible)
        .map(s => (
          <Fragment key={s.id}>{sectionNodes[s.id]}</Fragment>
        ))}

      {/* Empty State */}
      {data.entries.length === 0 && (
        <EmptyState
          illustration="sparkle"
          title="Your dashboard is ready"
          description="Start tracking the movies and series you watch — your stats, streaks, and suggestions will appear here."
          action={
            <button
              onClick={() => navigate('/add')}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md active:scale-95 transition-transform"
            >
              Add your first title
            </button>
          }
        />
      )}
    </div>
  );
}
