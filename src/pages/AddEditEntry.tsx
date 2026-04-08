import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, STATUS_LABELS, type Entry, type EntryType, type EntryStatus } from '@/db/database';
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
import { CalendarIcon, Trash2, Save, ArrowLeft, Plus, Star } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function AddEditEntry() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];
  const existingEntry = useLiveQuery(() => (id ? db.entries.get(Number(id)) : undefined), [id]);

  const [type, setType] = useState<EntryType>('movie');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<EntryStatus>('plan_to_watch');
  const [platform, setPlatform] = useState('');
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState('');
  const [totalSeasons, setTotalSeasons] = useState('');
  const [currentSeason, setCurrentSeason] = useState('');
  const [currentEpisode, setCurrentEpisode] = useState('');
  const [nextReleaseDate, setNextReleaseDate] = useState<Date | undefined>();
  const [newPlatform, setNewPlatform] = useState('');
  const [platformDialogOpen, setPlatformDialogOpen] = useState(false);

  useEffect(() => {
    if (existingEntry) {
      setType(existingEntry.type);
      setTitle(existingEntry.title);
      setStatus(existingEntry.status);
      setPlatform(existingEntry.platform);
      setRating(existingEntry.rating);
      setNotes(existingEntry.notes);
      if (existingEntry.totalSeasons) setTotalSeasons(String(existingEntry.totalSeasons));
      if (existingEntry.currentSeason) setCurrentSeason(String(existingEntry.currentSeason));
      if (existingEntry.currentEpisode) setCurrentEpisode(String(existingEntry.currentEpisode));
      if (existingEntry.nextReleaseDate) setNextReleaseDate(new Date(existingEntry.nextReleaseDate));
    }
  }, [existingEntry]);

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Title is required');
      return;
    }

    const entry: Omit<Entry, 'id'> = {
      title: title.trim(),
      type,
      status,
      platform,
      rating,
      notes,
      dateAdded: isEdit && existingEntry ? existingEntry.dateAdded : new Date(),
      ...(type === 'series' && {
        totalSeasons: totalSeasons ? Number(totalSeasons) : undefined,
        currentSeason: currentSeason ? Number(currentSeason) : undefined,
        currentEpisode: currentEpisode ? Number(currentEpisode) : undefined,
        nextReleaseDate: nextReleaseDate || undefined,
      }),
    };

    if (isEdit) {
      await db.entries.update(Number(id), entry);
      toast.success('Entry updated');
    } else {
      await db.entries.add(entry as Entry);
      toast.success('Entry added');
    }
    navigate(-1);
  };

  const handleDelete = async () => {
    if (isEdit) {
      await db.entries.delete(Number(id));
      toast.success('Entry deleted');
      navigate(-1);
    }
  };

  const handleAddPlatform = async () => {
    if (newPlatform.trim()) {
      await db.platforms.add({ name: newPlatform.trim() });
      setPlatform(newPlatform.trim());
      setNewPlatform('');
      setPlatformDialogOpen(false);
    }
  };

  return (
    <div className="px-4 pb-24 pt-6">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="text-muted-foreground">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold">{isEdit ? 'Edit Entry' : 'Add New'}</h1>
      </div>

      {/* Type Toggle */}
      {!isEdit && (
        <div className="flex rounded-xl bg-secondary p-1 mb-6">
          {(['movie', 'series'] as EntryType[]).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={cn(
                'flex-1 rounded-lg py-2.5 text-sm font-medium transition-all',
                type === t
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground'
              )}
            >
              {t === 'movie' ? 'Movie' : 'Series'}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-5">
        {/* Title */}
        <div className="space-y-2">
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter title" className="bg-card border-0 shadow-sm" />
        </div>

        {/* Status */}
        <div className="space-y-2">
          <Label>Status</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as EntryStatus)}>
            <SelectTrigger className="bg-card border-0 shadow-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Platform */}
        <div className="space-y-2">
          <Label>Platform</Label>
          <div className="flex gap-2">
            <Select value={platform} onValueChange={setPlatform}>
              <SelectTrigger className="bg-card border-0 shadow-sm flex-1">
                <SelectValue placeholder="Select platform" />
              </SelectTrigger>
              <SelectContent>
                {platforms.map((p) => (
                  <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Dialog open={platformDialogOpen} onOpenChange={setPlatformDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="shrink-0 bg-card border-0 shadow-sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Platform</DialogTitle>
                </DialogHeader>
                <div className="flex gap-2">
                  <Input value={newPlatform} onChange={(e) => setNewPlatform(e.target.value)} placeholder="Platform name" />
                  <Button onClick={handleAddPlatform}>Add</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Rating */}
        <div className="space-y-2">
          <Label className="flex items-center justify-between">
            Rating
            <span className="flex items-center gap-1 text-amber-500">
              <Star className="h-3.5 w-3.5 fill-current" />
              <span className="font-bold">{rating}</span>
              <span className="text-muted-foreground font-normal">/10</span>
            </span>
          </Label>
          <Slider value={[rating]} onValueChange={(v) => setRating(v[0])} max={10} step={1} className="py-2" />
        </div>

        {/* Series-specific */}
        {type === 'series' && (
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-4">
              <p className="text-sm font-semibold text-primary">Series Details</p>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Total Seasons</Label>
                  <Input type="number" value={totalSeasons} onChange={(e) => setTotalSeasons(e.target.value)} className="bg-secondary/50 border-0" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Current Season</Label>
                  <Input type="number" value={currentSeason} onChange={(e) => setCurrentSeason(e.target.value)} className="bg-secondary/50 border-0" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Current Episode</Label>
                  <Input type="number" value={currentEpisode} onChange={(e) => setCurrentEpisode(e.target.value)} className="bg-secondary/50 border-0" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Next Season Release</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn('w-full justify-start text-left font-normal bg-secondary/50 border-0', !nextReleaseDate && 'text-muted-foreground')}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {nextReleaseDate ? format(nextReleaseDate, 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={nextReleaseDate} onSelect={setNextReleaseDate} initialFocus className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Notes */}
        <div className="space-y-2">
          <Label>Notes</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Your thoughts..." className="bg-card border-0 shadow-sm min-h-[80px]" />
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          {isEdit && (
            <Button variant="destructive" onClick={handleDelete} className="flex-1">
              <Trash2 className="h-4 w-4 mr-1" /> Delete
            </Button>
          )}
          <Button onClick={handleSave} className="flex-1">
            <Save className="h-4 w-4 mr-1" /> {isEdit ? 'Update' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}
