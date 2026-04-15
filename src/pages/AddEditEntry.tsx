import { useNavigate, useParams } from 'react-router-dom';
import { useEntryForm } from '@/hooks/useEntryForm';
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
import { CalendarIcon, Trash2, Save, ArrowLeft, Plus, Star } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useState } from 'react';

export default function AddEditEntry() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [newPlatform, setNewPlatform] = useState('');
  const [platformDialogOpen, setPlatformDialogOpen] = useState(false);

  const form = useEntryForm(id);

  const onSave = async () => {
    const success = await form.handleSave();
    if (success) navigate(-1);
  };

  const onDelete = async () => {
    const success = await form.handleDelete();
    if (success) navigate(-1);
  };

  const handleAddPlatform = async () => {
    if (!newPlatform.trim()) return;
    try {
      await addPlatform(newPlatform.trim());
      form.setPlatform(newPlatform.trim());
      setNewPlatform('');
      setPlatformDialogOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to add platform');
    }
  };

  return (
    <div className="px-4 pb-24 pt-6">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="text-muted-foreground">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold">{form.isEdit ? 'Edit Entry' : 'Add New'}</h1>
      </div>

      {/* Type Toggle */}
      {!form.isEdit && (
        <div className="flex rounded-xl bg-secondary p-1 mb-6">
          {(['movie', 'series'] as EntryType[]).map((t) => (
            <button
              key={t}
              onClick={() => form.setType(t)}
              className={cn(
                'flex-1 rounded-lg py-2.5 text-sm font-medium transition-all',
                form.type === t ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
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
          <Input value={form.title} onChange={(e) => form.setTitle(e.target.value)} placeholder="Enter title" className={cn('bg-card border-0 shadow-sm', form.errors.title && 'ring-2 ring-destructive')} />
          {form.errors.title && <p className="text-xs text-destructive">{form.errors.title}</p>}
        </div>

        {/* Status */}
        <div className="space-y-2">
          <Label>Status</Label>
          <Select value={form.status} onValueChange={(v) => form.setStatus(v as EntryStatus)}>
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
            <Select value={form.platform} onValueChange={form.setPlatform}>
              <SelectTrigger className="bg-card border-0 shadow-sm flex-1">
                <SelectValue placeholder="Select platform" />
              </SelectTrigger>
              <SelectContent>
                {form.platforms.map((p) => (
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
              <span className="font-bold">{form.rating}</span>
              <span className="text-muted-foreground font-normal">/10</span>
            </span>
          </Label>
          <Slider value={[form.rating]} onValueChange={(v) => form.setRating(v[0])} max={10} step={1} className="py-2" />
        </div>

        {/* Series-specific */}
        {form.type === 'series' && (
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-4">
              <p className="text-sm font-semibold text-primary">Series Details</p>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Total Seasons</Label>
                  <Input type="number" min="0" value={form.totalSeasons} onChange={(e) => form.setTotalSeasons(e.target.value)} className={cn('bg-secondary/50 border-0', form.errors.totalSeasons && 'ring-2 ring-destructive')} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Current Season</Label>
                  <Input type="number" min="0" value={form.currentSeason} onChange={(e) => form.setCurrentSeason(e.target.value)} className={cn('bg-secondary/50 border-0', form.errors.currentSeason && 'ring-2 ring-destructive')} />
                  {form.errors.currentSeason && <p className="text-[10px] text-destructive">{form.errors.currentSeason}</p>}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Current Episode</Label>
                  <Input type="number" min="0" value={form.currentEpisode} onChange={(e) => form.setCurrentEpisode(e.target.value)} className="bg-secondary/50 border-0" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Next Season Release</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn('w-full justify-start text-left font-normal bg-secondary/50 border-0', !form.nextReleaseDate && 'text-muted-foreground')}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {form.nextReleaseDate ? format(form.nextReleaseDate, 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={form.nextReleaseDate} onSelect={form.setNextReleaseDate} initialFocus className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Notes */}
        <div className="space-y-2">
          <Label>Notes</Label>
          <Textarea value={form.notes} onChange={(e) => form.setNotes(e.target.value)} placeholder="Your thoughts..." className={cn('bg-card border-0 shadow-sm min-h-[80px]', form.errors.notes && 'ring-2 ring-destructive')} />
          {form.errors.notes && <p className="text-xs text-destructive">{form.errors.notes}</p>}
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          {form.isEdit && (
            <Button variant="destructive" onClick={onDelete} className="flex-1">
              <Trash2 className="h-4 w-4 mr-1" /> Delete
            </Button>
          )}
          <Button onClick={onSave} className="flex-1">
            <Save className="h-4 w-4 mr-1" /> {form.isEdit ? 'Update' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}
