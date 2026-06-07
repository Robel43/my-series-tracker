import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ENTRY_COLORS, getEntryColorHsl } from '@/db/database';
import {
  createCollection, deleteCollection, updateCollection, countEntriesInCollection,
} from '@/services/collectionsService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArrowLeft, Plus, Pencil, Trash2, FolderHeart } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const ICON_CHOICES = ['📺', '🎬', '🍿', '❤️', '⭐', '🔥', '🎉', '😴', '👻', '🚀'];

export default function CollectionsPage() {
  const navigate = useNavigate();
  const collections = useLiveQuery(() => db.collections.toArray()) ?? [];
  const entries = useLiveQuery(() => db.entries.toArray()) ?? [];

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<{ id?: number; name: string; color: string; icon: string }>({
    name: '', color: 'none', icon: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string; count: number } | null>(null);

  const counts = new Map<number, number>();
  entries.forEach(e => (e.collectionIds ?? []).forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1)));

  const startCreate = () => {
    setEditing({ name: '', color: 'none', icon: '' });
    setOpen(true);
  };
  const startEdit = (c: { id?: number; name: string; color?: string; icon?: string }) => {
    setEditing({ id: c.id, name: c.name, color: c.color || 'none', icon: c.icon || '' });
    setOpen(true);
  };

  const save = async () => {
    const name = editing.name.trim();
    if (!name) { toast.error('Name is required'); return; }
    try {
      if (editing.id) {
        await updateCollection(editing.id, { name, color: editing.color, icon: editing.icon || undefined });
        toast.success('Collection updated');
      } else {
        await createCollection({ name, color: editing.color, icon: editing.icon });
        toast.success('Collection created');
      }
      setOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save');
    }
  };

  const askDelete = async (id: number, name: string) => {
    const count = await countEntriesInCollection(id);
    setDeleteTarget({ id, name, count });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteCollection(deleteTarget.id);
    toast.success('Collection deleted');
    setDeleteTarget(null);
  };

  return (
    <div className="px-4 pb-24 pt-4 safe-top">
      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={() => navigate(-1)}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-card shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <h1 className="text-2xl font-bold tracking-tight">Collections</h1>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Group titles however you like — "Comfort rewatches", "Watch with friends", anything. Add or remove from any entry.
      </p>

      <Button onClick={startCreate} className="w-full mb-4">
        <Plus className="h-4 w-4 mr-2" /> New collection
      </Button>

      <div className="space-y-2">
        {collections.length === 0 && (
          <Card className="border-0 shadow-sm">
            <CardContent className="p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mx-auto mb-3">
                <FolderHeart className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium mb-1">No collections yet</p>
              <p className="text-xs text-muted-foreground">Create one to start organizing your library.</p>
            </CardContent>
          </Card>
        )}
        {collections.map(c => {
          const hsl = getEntryColorHsl(c.color);
          return (
            <Card key={c.id} className="border-0 shadow-sm border-l-4"
                  style={{ borderLeftColor: hsl ? `hsl(${hsl})` : 'transparent' }}>
              <CardContent className="p-3 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-lg">
                  {c.icon || <FolderHeart className="h-5 w-5 text-muted-foreground" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{c.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {counts.get(c.id!) ?? 0} {(counts.get(c.id!) ?? 0) === 1 ? 'entry' : 'entries'}
                  </p>
                </div>
                <button
                  onClick={() => startEdit(c)}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-secondary/60 text-muted-foreground hover:bg-secondary"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => askDelete(c.id!, c.name)}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-destructive/10 text-destructive hover:bg-destructive/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing.id ? 'Edit collection' : 'New collection'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                autoFocus
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. Comfort rewatches"
                maxLength={60}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Icon</Label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing({ ...editing, icon: '' })}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-lg text-xs',
                    editing.icon === '' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
                  )}
                >
                  None
                </button>
                {ICON_CHOICES.map(ic => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setEditing({ ...editing, icon: ic })}
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-lg text-lg',
                      editing.icon === ic ? 'ring-2 ring-primary bg-primary/10' : 'bg-secondary'
                    )}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Color accent</Label>
              <div className="flex flex-wrap gap-1.5">
                {ENTRY_COLORS.map(c => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setEditing({ ...editing, color: c.key })}
                    className={cn(
                      'h-7 w-7 rounded-full border-2 transition-transform',
                      editing.color === c.key ? 'border-foreground scale-110' : 'border-transparent'
                    )}
                    style={{ background: c.key === 'none' ? 'transparent' : `hsl(${c.hsl})`, outline: c.key === 'none' ? '1px dashed hsl(var(--border))' : undefined }}
                    title={c.label}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing.id ? 'Save' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleteTarget?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && deleteTarget.count > 0
                ? `This collection is used by ${deleteTarget.count} ${deleteTarget.count === 1 ? 'entry' : 'entries'}. The entries stay in your library — only the collection is removed.`
                : 'This collection will be removed. Your entries are not affected.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}