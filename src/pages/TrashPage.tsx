import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, STATUS_LABELS } from '@/db/database';
import {
  restoreEntry, permanentlyDeleteEntry, emptyTrash, TRASH_RETENTION_DAYS,
} from '@/services/entriesService';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArrowLeft, Film, Tv, RotateCcw, Trash2, Trash } from 'lucide-react';
import { differenceInDays } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function TrashPage() {
  const navigate = useNavigate();
  const trash = useLiveQuery(async () => {
    const all = await db.entries.toArray();
    return all
      .filter(e => !!e.deletedAt)
      .sort((a, b) => new Date(b.deletedAt!).getTime() - new Date(a.deletedAt!).getTime());
  }) ?? [];

  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [permTarget, setPermTarget] = useState<{ id: number; title: string } | null>(null);

  const handleRestore = async (id: number, title: string) => {
    await restoreEntry(id);
    toast.success(`Restored "${title}"`);
  };

  const handlePermDelete = async () => {
    if (!permTarget) return;
    await permanentlyDeleteEntry(permTarget.id);
    toast.success('Permanently deleted');
    setPermTarget(null);
  };

  const handleEmptyTrash = async () => {
    const n = await emptyTrash();
    setConfirmEmpty(false);
    toast.success(n ? `Emptied — ${n} item${n === 1 ? '' : 's'} removed` : 'Trash already empty');
  };

  return (
    <div className="px-4 pb-24 pt-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-muted-foreground">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold flex-1">Trash</h1>
        {trash.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmEmpty(true)}
            className="gap-1.5"
          >
            <Trash className="h-3.5 w-3.5" /> Empty
          </Button>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground mb-4">
        Items are kept for {TRASH_RETENTION_DAYS} days, then permanently deleted automatically.
      </p>

      {trash.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary/60 mb-4">
            <Trash2 className="h-7 w-7 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium mb-1">Trash is empty</p>
          <p className="text-xs text-muted-foreground">Deleted entries will appear here</p>
        </div>
      ) : (
        <div className="space-y-2">
          {trash.map((entry) => {
            const deletedAt = new Date(entry.deletedAt!);
            const daysLeft = Math.max(0, TRASH_RETENTION_DAYS - differenceInDays(new Date(), deletedAt));
            const urgent = daysLeft <= 3;
            return (
              <Card key={entry.id} className="border-0 shadow-sm">
                <CardContent className="flex items-center gap-3 p-3">
                  {entry.coverArt ? (
                    <img
                      src={entry.coverArt}
                      alt={entry.title}
                      className="h-12 w-9 shrink-0 rounded-lg object-cover bg-secondary opacity-80"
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
                    <p className="text-sm font-semibold truncate">{entry.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {STATUS_LABELS[entry.status]} · deleted {deletedAt.toLocaleDateString()}
                    </p>
                    <p className={cn('text-[10px] font-medium mt-0.5', urgent ? 'text-destructive' : 'text-muted-foreground')}>
                      {daysLeft === 0 ? 'Deletes today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleRestore(entry.id!, entry.title)}
                      title="Restore"
                      className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setPermTarget({ id: entry.id!, title: entry.title })}
                      title="Delete forever"
                      className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AlertDialog open={confirmEmpty} onOpenChange={setConfirmEmpty}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty trash?</AlertDialogTitle>
            <AlertDialogDescription>
              All {trash.length} item{trash.length === 1 ? '' : 's'} will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleEmptyTrash}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Empty Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!permTarget} onOpenChange={(o) => !o && setPermTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete forever?</AlertDialogTitle>
            <AlertDialogDescription>
              "{permTarget?.title}" will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePermDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
