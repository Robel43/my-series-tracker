import { useNavigate, useLocation } from 'react-router-dom';
import { useWatchListFilters } from '@/hooks/useWatchListFilters';
import { STATUS_LABELS, type EntryStatus } from '@/db/database';
import {
  quickStatusChange, incrementEpisode, deleteEntry, togglePinned,
  bulkUpdateStatus, bulkUpdatePlatform, bulkSoftDelete,
} from '@/services/entriesService';
import { cancelEntryReminders } from '@/services/notificationsService';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Search, Film, Tv, Star, Calendar, CheckCircle2, Play, SkipForward, MoreVertical,
  Pause, Trash2, Pencil, Tag, Pin, FolderHeart, Shuffle, X, CheckSquare,
} from 'lucide-react';
import { getEntryColorHsl } from '@/db/database';
import { friendlyDate } from '@/lib/friendlyDate';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { RatingDisplay } from '@/components/RatingDisplay';
import { useState, useEffect, useRef } from 'react';
import { SwipeableRow } from '@/components/SwipeableRow';
import { EmptyState } from '@/components/EmptyState';
import { WatchListSkeleton } from '@/components/Skeletons';

const statusColors: Record<EntryStatus, string> = {
  plan_to_watch: 'bg-info/15 text-info border-info/20',
  watching: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20',
  completed: 'bg-primary/15 text-primary border-primary/20',
  dropped: 'bg-destructive/15 text-destructive border-destructive/20',
  on_hold: 'bg-amber-500/15 text-amber-600 border-amber-500/20',
};

const QUICK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unfinished', label: 'Unfinished' },
  { key: 'watching', label: 'Watching' },
  { key: 'upcoming', label: 'Upcoming' },
] as const;

export default function WatchList() {
  const navigate = useNavigate();
  const location = useLocation();
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string } | null>(null);

  // ── Multi-select / bulk actions ────────────────────
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkStatusOpen, setBulkStatusOpen] = useState(false);
  const [bulkPlatformOpen, setBulkPlatformOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkStatusValue, setBulkStatusValue] = useState<EntryStatus>('watching');
  const [bulkPlatformValue, setBulkPlatformValue] = useState<string>('');
  const longPressTimer = useRef<number | null>(null);

  const {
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
  } = useWatchListFilters();

  // Hydrate tag filter from ?tag= on route change (dashboard deep-link).
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const t = params.get('tag');
    if (t && t !== tagFilter) setTagFilter(t);
     
  }, [location.search]);

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  const toggleSelect = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const startLongPress = (id: number) => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = window.setTimeout(() => {
      setSelectMode(true);
      setSelected(new Set([id]));
    }, 450);
  };
  const cancelLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleCardClick = (id: number) => {
    if (selectMode) {
      toggleSelect(id);
    } else {
      navigate(`/edit/${id}`);
    }
  };

  const selectedIds = () => Array.from(selected);

  const applyBulkStatus = async () => {
    const ids = selectedIds();
    await bulkUpdateStatus(ids, bulkStatusValue);
    toast.success(`Updated ${ids.length} ${ids.length === 1 ? 'entry' : 'entries'}`);
    setBulkStatusOpen(false);
    exitSelectMode();
  };

  const applyBulkPlatform = async () => {
    const ids = selectedIds();
    if (!bulkPlatformValue) return;
    await bulkUpdatePlatform(ids, bulkPlatformValue);
    toast.success(`Moved ${ids.length} to ${bulkPlatformValue}`);
    setBulkPlatformOpen(false);
    exitSelectMode();
  };

  const applyBulkDelete = async () => {
    const ids = selectedIds();
    await bulkSoftDelete(ids);
    toast.success(`Moved ${ids.length} to Trash`);
    setBulkDeleteOpen(false);
    exitSelectMode();
  };

  // Floating "Random from Plan-to-Watch" shortcut. Picks a random
  // plan_to_watch entry from the *unfiltered* library so the shortcut is
  // always meaningful even when filters are active.
  const planToWatch = entries.filter(e => e.status === 'plan_to_watch');
  const handleRandomPlan = () => {
    if (planToWatch.length === 0) {
      toast.info('Nothing in Plan to Watch yet');
      return;
    }
    const pick = planToWatch[Math.floor(Math.random() * planToWatch.length)];
    toast.success(`Tonight: ${pick.title}`);
    navigate(`/edit/${pick.id}`);
  };

  const handleQuickComplete = async (id: number) => {
    await quickStatusChange(id, 'completed');
    toast.success('Marked as completed');
  };

  const handleQuickWatch = async (id: number) => {
    await quickStatusChange(id, 'watching');
    toast.success('Moved to watching');
  };

  const handleQuickHold = async (id: number) => {
    await quickStatusChange(id, 'on_hold');
    toast.success('Moved to on hold');
  };

  const handleIncrementEp = async (id: number) => {
    const result = await incrementEpisode(id);
    if (result.completed) toast.success('Series completed! 🎉');
    else if (result.seasonChanged) toast.success('Next season started');
    else toast.success('+1 episode');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await cancelEntryReminders(deleteTarget.id);
    await deleteEntry(deleteTarget.id);
    setDeleteTarget(null);
    toast.success('Moved to Trash', { description: 'Restore from Settings → Trash within 30 days' });
  };

  const handleTogglePin = async (id: number) => {
    const next = await togglePinned(id);
    toast.success(next ? 'Pinned to favourites' : 'Unpinned');
  };

  return (
    <div className="px-4 pb-24 pt-4">
      {selectMode && (
        <div className="sticky top-0 z-20 -mx-4 mb-3 px-4 py-2.5 bg-primary text-primary-foreground shadow-md flex items-center gap-2">
          <button
            onClick={exitSelectMode}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-primary-foreground/10"
            aria-label="Cancel selection"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold flex-1">
            {selected.size} selected
          </span>
          <button
            onClick={() => setBulkStatusOpen(true)}
            disabled={selected.size === 0}
            className="rounded-md px-2.5 py-1 text-xs font-medium bg-primary-foreground/15 hover:bg-primary-foreground/25 disabled:opacity-50"
          >
            Status
          </button>
          <button
            onClick={() => setBulkPlatformOpen(true)}
            disabled={selected.size === 0}
            className="rounded-md px-2.5 py-1 text-xs font-medium bg-primary-foreground/15 hover:bg-primary-foreground/25 disabled:opacity-50"
          >
            Platform
          </button>
          <button
            onClick={() => setBulkDeleteOpen(true)}
            disabled={selected.size === 0}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/90 hover:bg-destructive disabled:opacity-50"
            aria-label="Delete selected"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}

      <h1 className="text-2xl font-bold tracking-tight mb-3">Watch List</h1>

      {/* Search */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search titles & notes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 bg-card border-0 shadow-sm"
        />
      </div>

      {/* Quick filter chips */}
      <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
        {QUICK_FILTERS.map((q) => (
          <button
            key={q.key}
            onClick={() => setQuickFilter(q.key)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
              quickFilter === q.key
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-card text-muted-foreground border border-border/60'
            )}
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* Type filter chips */}
      <div className="flex gap-2 mb-3 overflow-x-auto">
        {(['all', 'movie', 'series'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
              typeFilter === t ? 'bg-secondary text-secondary-foreground ring-1 ring-primary/30' : 'bg-secondary/60 text-muted-foreground'
            )}
          >
            {t === 'all' ? 'All Types' : t === 'movie' ? 'Movies' : 'Series'}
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

      {/* Tag filter chips (only shown when entries actually have tags) */}
      {allTags.length > 0 && (
        <div className="flex gap-2 mb-4 overflow-x-auto pb-1 -mx-1 px-1">
          <button
            onClick={() => setTagFilter('all')}
            className={cn(
              'rounded-full px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1',
              tagFilter === 'all'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-card text-muted-foreground border border-border/60'
            )}
          >
            <Tag className="h-3 w-3" /> All tags
          </button>
          {allTags.map((t) => (
            <button
              key={t}
              onClick={() => setTagFilter(t)}
              className={cn(
                'rounded-full px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap',
                tagFilter === t
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-card text-muted-foreground border border-border/60'
              )}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {/* Collection filter chips (only when collections exist) */}
      {collections.length > 0 && (
        <div className="flex gap-2 mb-4 overflow-x-auto pb-1 -mx-1 px-1">
          <button
            onClick={() => setCollectionFilter('all')}
            className={cn(
              'rounded-full px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1',
              collectionFilter === 'all'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-card text-muted-foreground border border-border/60'
            )}
          >
            <FolderHeart className="h-3 w-3" /> All collections
          </button>
          {collections.map((c) => (
            <button
              key={c.id}
              onClick={() => setCollectionFilter(String(c.id))}
              className={cn(
                'rounded-full px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1',
                collectionFilter === String(c.id)
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-card text-muted-foreground border border-border/60'
              )}
            >
              {c.icon && <span>{c.icon}</span>}
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Results count */}
      {entries.length > 0 && (
        <p className="text-[10px] text-muted-foreground mb-2">{filtered.length} of {entries.length} entries</p>
      )}

      {/* List */}
      <div className="space-y-2">
        {filtered.map((entry) => {
          const canSwipeBump = entry.status === 'watching' && entry.type === 'series';
          const isSelected = selected.has(entry.id!);
          const card = (
            <Card
              className={cn(
                'border-0 shadow-sm cursor-pointer active:scale-[0.98] transition-transform overflow-hidden border-l-4',
                isSelected && 'ring-2 ring-primary',
              )}
              onClick={() => handleCardClick(entry.id!)}
              onPointerDown={() => startLongPress(entry.id!)}
              onPointerUp={cancelLongPress}
              onPointerLeave={cancelLongPress}
              onPointerCancel={cancelLongPress}
              style={{
                borderLeftColor: getEntryColorHsl(entry.colorTag)
                  ? `hsl(${getEntryColorHsl(entry.colorTag)})`
                  : 'transparent',
              }}
            >
            <CardContent className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {selectMode && (
                    <div className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 mt-1',
                      isSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-border bg-transparent'
                    )}>
                      {isSelected && <CheckSquare className="h-3 w-3" />}
                    </div>
                  )}
                  {entry.coverArt ? (
                    <img
                      src={entry.coverArt}
                      alt={entry.title}
                      className="h-12 w-9 shrink-0 rounded-lg object-cover bg-secondary"
                    />
                  ) : (
                    <div className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      entry.type === 'movie' ? 'bg-blue-500/10 text-blue-500' : 'bg-violet-500/10 text-violet-500'
                    )}>
                      {entry.type === 'movie' ? <Film className="h-5 w-5" /> : <Tv className="h-5 w-5" />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate flex items-center gap-1">
                      {entry.pinned && <Star className="h-3 w-3 text-amber-500 fill-current shrink-0" />}
                      <span className="truncate">{entry.title}</span>
                    </p>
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
                    {entry.type === 'series' && entry.totalSeasons && entry.episodesPerSeason && (() => {
                      const cs = entry.currentSeason || 1;
                      const ce = entry.currentEpisode || 0;
                      const eps = entry.episodesPerSeason;
                      const total = entry.totalSeasons * eps;
                      const watched = Math.min(total, (cs - 1) * eps + ce);
                      const pct = total > 0 ? (watched / total) * 100 : 0;
                      return (
                        <div className="mt-1.5 flex items-center gap-2">
                          <Progress
                            value={pct}
                            className="h-1 flex-1 bg-secondary/50 [&>div]:bg-primary"
                          />
                          <span className="text-[9px] text-muted-foreground tabular-nums shrink-0">
                            {watched}/{total}
                          </span>
                        </div>
                      );
                    })()}
                    {entry.nextReleaseDate && (
                      <div className="flex items-center gap-1 mt-1 text-[10px] text-primary">
                        <Calendar className="h-3 w-3" />
                        {friendlyDate(entry.nextReleaseDate)}
                      </div>
                    )}
                    {entry.tags && entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {entry.tags.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-secondary/70 text-muted-foreground px-1.5 py-0 text-[9px] font-medium"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <RatingDisplay value={entry.rating} size="md" />
                  <div className="flex items-center gap-1">
                    {/* Inline shortcut: +1 ep for series watching */}
                    {entry.status === 'watching' && entry.type === 'series' && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleIncrementEp(entry.id!); }}
                        className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 transition-colors"
                        title="+1 Episode"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {/* Compact action menu */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          onClick={(e) => e.stopPropagation()}
                          className="flex h-7 w-7 items-center justify-center rounded-md bg-secondary/60 text-muted-foreground hover:bg-secondary transition-colors"
                          title="More actions"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenuItem onSelect={() => navigate(`/edit/${entry.id}`)}>
                          <Pencil className="h-4 w-4 mr-2" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleTogglePin(entry.id!)}>
                          <Pin className="h-4 w-4 mr-2" /> {entry.pinned ? 'Unpin' : 'Pin to favourites'}
                        </DropdownMenuItem>
                        {entry.type === 'series' && entry.status === 'watching' && (
                          <DropdownMenuItem onSelect={() => handleIncrementEp(entry.id!)}>
                            <SkipForward className="h-4 w-4 mr-2" /> +1 Episode
                          </DropdownMenuItem>
                        )}
                        {entry.status !== 'watching' && (
                          <DropdownMenuItem onSelect={() => handleQuickWatch(entry.id!)}>
                            <Play className="h-4 w-4 mr-2" /> Continue Watching
                          </DropdownMenuItem>
                        )}
                        {entry.status !== 'completed' && (
                          <DropdownMenuItem onSelect={() => handleQuickComplete(entry.id!)}>
                            <CheckCircle2 className="h-4 w-4 mr-2" /> Mark Completed
                          </DropdownMenuItem>
                        )}
                        {entry.status !== 'on_hold' && (
                          <DropdownMenuItem onSelect={() => handleQuickHold(entry.id!)}>
                            <Pause className="h-4 w-4 mr-2" /> Move to On Hold
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => setDeleteTarget({ id: entry.id!, title: entry.title })}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> Move to Trash
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>
            </CardContent>
            </Card>
          );
          return (
            <SwipeableRow
              key={entry.id}
              disabled={!canSwipeBump || selectMode}
              onSwipeRight={canSwipeBump && !selectMode ? () => handleIncrementEp(entry.id!) : undefined}
              rightAction={canSwipeBump ? (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold shadow-md">
                  <SkipForward className="h-3.5 w-3.5" /> +1 ep
                </div>
              ) : undefined}
            >
              {card}
            </SwipeableRow>
          );
        })}
      </div>

      {isLoading && entries.length === 0 && <WatchListSkeleton />}
      {!isLoading && filtered.length === 0 && entries.length > 0 && (
        <EmptyState
          illustration="search"
          title="No matching entries"
          description="Try adjusting your filters or clearing the search."
          action={
            <button
              onClick={() => {
                setSearch('');
                setTypeFilter('all');
                setStatusFilter('all');
                setPlatformFilter('all');
                setQuickFilter('all');
                setTagFilter('all');
              }}
              className="text-xs text-primary font-medium hover:underline"
            >
              Clear filters
            </button>
          }
        />
      )}
      {!isLoading && entries.length === 0 && (
        <EmptyState
          illustration="library"
          title="No shows yet"
          description="Track every movie and series you watch. Tap + below to add your first title."
          action={
            <button
              onClick={() => navigate('/add')}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md active:scale-95 transition-transform"
            >
              Add your first title
            </button>
          }
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteTarget?.title}" will be moved to the Trash. You can restore it
              from Settings → Trash within 30 days, after which it is permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Move to Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {planToWatch.length > 0 && (
        <button
          onClick={handleRandomPlan}
          aria-label="Pick a random title from Plan to Watch"
          className={cn(
            'fixed bottom-20 right-4 z-30 flex items-center gap-2 rounded-full bg-primary text-primary-foreground pl-3.5 pr-4 py-3 shadow-lg shadow-primary/30 active:scale-95 transition-transform',
            selectMode && 'hidden'
          )}
        >
          <Shuffle className="h-4 w-4" />
          <span className="text-xs font-semibold">Surprise me</span>
        </button>
      )}

      {/* Bulk: status */}
      <Dialog open={bulkStatusOpen} onOpenChange={setBulkStatusOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Change status</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Set the status for {selected.size} selected {selected.size === 1 ? 'entry' : 'entries'}.
            </p>
            <Select value={bulkStatusValue} onValueChange={(v) => setBulkStatusValue(v as EntryStatus)}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setBulkStatusOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={applyBulkStatus}>Apply</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk: platform */}
      <Dialog open={bulkPlatformOpen} onOpenChange={setBulkPlatformOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Change platform</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Move {selected.size} selected {selected.size === 1 ? 'entry' : 'entries'} to a platform.
            </p>
            <Select value={bulkPlatformValue} onValueChange={setBulkPlatformValue}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="Select platform" />
              </SelectTrigger>
              <SelectContent>
                {platforms.map((p) => (
                  <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setBulkPlatformOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={applyBulkPlatform} disabled={!bulkPlatformValue}>Apply</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk: delete */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move {selected.size} to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              Selected {selected.size === 1 ? 'entry' : 'entries'} will move to the Trash.
              You can restore them from Settings → Trash within 30 days.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={applyBulkDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Move to Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
