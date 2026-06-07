import { useNavigate, useParams } from 'react-router-dom';
import { useEntryForm, type EntryFormData } from '@/hooks/useEntryForm';
import { STATUS_LABELS, type EntryType, type EntryStatus } from '@/db/database';
import { addPlatform } from '@/services/platformsService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { CalendarIcon, Trash2, Save, ArrowLeft, Plus, FolderHeart } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useState, useMemo } from 'react';
import { Controller } from 'react-hook-form';
import { TagInput } from '@/components/TagInput';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import { RatingDisplay } from '@/components/RatingDisplay';
import { CoverArtPicker } from '@/components/CoverArtPicker';
import { ColorTagPicker } from '@/components/ColorTagPicker';
import { Switch } from '@/components/ui/switch';
import { Star } from 'lucide-react';

export default function AddEditEntry() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [newPlatform, setNewPlatform] = useState('');
  const [platformDialogOpen, setPlatformDialogOpen] = useState(false);

  const { isEdit, form, errors, platforms, handleSave, handleDelete, watch, setValue } = useEntryForm(id);

  const type = watch('type');
  const rating = watch('rating');
  const nextReleaseDate = watch('nextReleaseDate');
  const coverArt = watch('coverArt');
  const colorTag = watch('colorTag');
  const pinned = watch('pinned');
  const collectionIds = watch('collectionIds') ?? [];
  const collections = useLiveQuery(() => db.collections.toArray()) ?? [];

  // Suggest tags already used elsewhere in the app for autocomplete chips.
  const allEntries = useLiveQuery(() => db.entries.toArray()) ?? [];
  const tagSuggestions = useMemo(() => {
    const set = new Set<string>();
    allEntries.forEach((e) => (e.tags ?? []).forEach((t) => set.add(t)));
    return [...set].sort();
  }, [allEntries]);

  const onSubmit = async (data: EntryFormData) => {
    const success = await handleSave(data);
    if (success) navigate(-1);
  };

  const onDelete = async () => {
    const success = await handleDelete();
    if (success) navigate(-1);
  };

  const handleAddPlatform = async () => {
    if (!newPlatform.trim()) return;
    try {
      await addPlatform(newPlatform.trim());
      setValue('platform', newPlatform.trim());
      setNewPlatform('');
      setPlatformDialogOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to add platform');
    }
  };

  const fieldError = (name: string) => {
    const err = (errors as any)[name];
    return err?.message as string | undefined;
  };

  return (
    <div className="px-4 pb-24 pt-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-muted-foreground">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold">{isEdit ? 'Edit Entry' : 'Add New'}</h1>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)}>
        {/* Type Toggle */}
        {!isEdit && (
          <div className="flex rounded-xl bg-secondary p-1 mb-4">
            {(['movie', 'series'] as EntryType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setValue('type', t)}
                className={cn(
                  'flex-1 rounded-lg py-2.5 text-sm font-medium transition-all',
                  type === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                )}
              >
                {t === 'movie' ? 'Movie' : 'Series'}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {/* Cover art */}
          <div className="space-y-1.5">
            <Label>Cover Art</Label>
            <CoverArtPicker
              value={coverArt}
              onChange={(v) => setValue('coverArt', v, { shouldDirty: true })}
            />
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <Label>Title</Label>
            <Input
              {...form.register('title')}
              placeholder="Enter title"
              className={cn('bg-card border-0 shadow-sm', fieldError('title') && 'ring-2 ring-destructive')}
            />
            {fieldError('title') && <p className="text-xs text-destructive">{fieldError('title')}</p>}
          </div>

          {/* Status */}
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="bg-card border-0 shadow-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {/* Platform */}
          <div className="space-y-1.5">
            <Label>Platform</Label>
            <div className="flex gap-2">
              <Controller
                control={form.control}
                name="platform"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="bg-card border-0 shadow-sm flex-1">
                      <SelectValue placeholder="Select platform" />
                    </SelectTrigger>
                    <SelectContent>
                      {platforms.map((p) => (
                        <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <Dialog open={platformDialogOpen} onOpenChange={setPlatformDialogOpen}>
                <DialogTrigger asChild>
                  <Button type="button" variant="outline" size="icon" className="shrink-0 bg-card border-0 shadow-sm">
                    <Plus className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add Platform</DialogTitle>
                  </DialogHeader>
                  <div className="flex gap-2">
                    <Input value={newPlatform} onChange={(e) => setNewPlatform(e.target.value)} placeholder="Platform name" />
                    <Button type="button" onClick={handleAddPlatform}>Add</Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {/* Rating */}
          <div className="space-y-1.5">
            <Label className="flex items-center justify-between">
              Rating
              <RatingDisplay value={rating} size="md" showMax />
            </Label>
            <Controller
              control={form.control}
              name="rating"
              render={({ field }) => (
                <Slider value={[field.value]} onValueChange={(v) => field.onChange(v[0])} max={10} step={1} className="py-2" />
              )}
            />
          </div>

          {/* Series-specific */}
          {type === 'series' && (
            <Card className="border-0 shadow-sm">
              <CardContent className="p-4 space-y-3">
                <p className="text-sm font-semibold text-primary">Series Details</p>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Seasons</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min="0"
                      {...form.register('totalSeasons', { setValueAs: v => v === '' ? null : Number(v) })}
                      className={cn('bg-secondary/50 border-0', fieldError('totalSeasons') && 'ring-2 ring-destructive')}
                    />
                    {fieldError('totalSeasons') && <p className="text-[10px] text-destructive">{fieldError('totalSeasons')}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Current S.</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min="0"
                      {...form.register('currentSeason', { setValueAs: v => v === '' ? null : Number(v) })}
                      className={cn('bg-secondary/50 border-0', fieldError('currentSeason') && 'ring-2 ring-destructive')}
                    />
                    {fieldError('currentSeason') && <p className="text-[10px] text-destructive">{fieldError('currentSeason')}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Current Ep.</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min="0"
                      {...form.register('currentEpisode', { setValueAs: v => v === '' ? null : Number(v) })}
                      className={cn('bg-secondary/50 border-0', fieldError('currentEpisode') && 'ring-2 ring-destructive')}
                    />
                    {fieldError('currentEpisode') && <p className="text-[10px] text-destructive">{fieldError('currentEpisode')}</p>}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Episodes per Season (optional)</Label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min="0"
                    placeholder="e.g. 10"
                    {...form.register('episodesPerSeason', { setValueAs: v => v === '' ? null : Number(v) })}
                    className={cn('bg-secondary/50 border-0', fieldError('episodesPerSeason') && 'ring-2 ring-destructive')}
                  />
                  <p className="text-[10px] text-muted-foreground">Lets the “+1 Episode” quick action roll over seasons automatically.</p>
                  {fieldError('episodesPerSeason') && <p className="text-[10px] text-destructive">{fieldError('episodesPerSeason')}</p>}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Next Release Date</Label>
                  <Controller
                    control={form.control}
                    name="nextReleaseDate"
                    render={({ field }) => (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button type="button" variant="outline" className={cn('w-full justify-start text-left font-normal bg-secondary/50 border-0', !field.value && 'text-muted-foreground')}>
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? format(field.value, 'PPP') : 'Select next release date'}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value ?? undefined}
                            onSelect={(d) => field.onChange(d ?? null)}
                            initialFocus
                            className="p-3 pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                    )}
                  />
                </div>
                {/* Per-series custom weekly reminder */}
                <div className="space-y-1">
                  <Label className="text-xs">Weekly reminder (optional)</Label>
                  <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                    <Controller
                      control={form.control}
                      name="reminderWeekday"
                      render={({ field }) => (
                        <Select
                          value={field.value == null ? 'off' : String(field.value)}
                          onValueChange={(v) => field.onChange(v === 'off' ? null : Number(v))}
                        >
                          <SelectTrigger className="h-9 text-xs bg-secondary/50 border-0">
                            <SelectValue placeholder="Off" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="off">Off</SelectItem>
                            <SelectItem value="0">Every Sunday</SelectItem>
                            <SelectItem value="1">Every Monday</SelectItem>
                            <SelectItem value="2">Every Tuesday</SelectItem>
                            <SelectItem value="3">Every Wednesday</SelectItem>
                            <SelectItem value="4">Every Thursday</SelectItem>
                            <SelectItem value="5">Every Friday</SelectItem>
                            <SelectItem value="6">Every Saturday</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <Controller
                      control={form.control}
                      name="reminderHour"
                      render={({ field }) => (
                        <Select
                          value={String(field.value ?? 19)}
                          onValueChange={(v) => field.onChange(Number(v))}
                          disabled={watch('reminderWeekday') == null}
                        >
                          <SelectTrigger className="h-9 w-[88px] text-xs bg-secondary/50 border-0">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 24 }, (_, h) => (
                              <SelectItem key={h} value={String(h)}>
                                {h.toString().padStart(2, '0')}:00
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">e.g. "Remind me about this every Friday at 19:00"</p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea
              {...form.register('notes')}
              placeholder="Your thoughts..."
              className={cn('bg-card border-0 shadow-sm min-h-[72px]', fieldError('notes') && 'ring-2 ring-destructive')}
            />
            {fieldError('notes') && <p className="text-xs text-destructive">{fieldError('notes')}</p>}
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <Label>Tags</Label>
            <Controller
              control={form.control}
              name="tags"
              render={({ field }) => (
                <TagInput
                  value={field.value ?? []}
                  onChange={field.onChange}
                  suggestions={tagSuggestions}
                />
              )}
            />
          </div>

          {/* Color tag */}
          <div className="space-y-1.5">
            <Label>Color Tag</Label>
            <ColorTagPicker
              value={colorTag}
              onChange={(k) => setValue('colorTag', k, { shouldDirty: true })}
            />
          </div>

          {/* Collections */}
          {collections.length > 0 && (
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <FolderHeart className="h-3.5 w-3.5" /> Collections
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {collections.map((c) => {
                  const active = collectionIds.includes(c.id!);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? collectionIds.filter((x: number) => x !== c.id)
                          : [...collectionIds, c.id!];
                        setValue('collectionIds', next, { shouldDirty: true });
                      }}
                      className={cn(
                        'rounded-full px-3 py-1 text-[11px] font-medium transition-colors inline-flex items-center gap-1',
                        active
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-secondary text-muted-foreground'
                      )}
                    >
                      {c.icon && <span>{c.icon}</span>}
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pinned */}
          <Card className="border-0 shadow-sm">
            <CardContent className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <Star className={cn('h-5 w-5', pinned ? 'text-amber-500 fill-current' : 'text-muted-foreground')} />
                <div>
                  <Label className="text-sm font-medium">Pin to favourites</Label>
                  <p className="text-[11px] text-muted-foreground">Show in the pinned row on Dashboard</p>
                </div>
              </div>
              <Switch
                checked={!!pinned}
                onCheckedChange={(v) => setValue('pinned', v, { shouldDirty: true })}
              />
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            {isEdit && (
              <Button type="button" variant="destructive" onClick={onDelete} className="flex-1">
                <Trash2 className="h-4 w-4 mr-1" /> Move to Trash
              </Button>
            )}
            <Button type="submit" className="flex-1">
              <Save className="h-4 w-4 mr-1" /> {isEdit ? 'Update' : 'Save'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
