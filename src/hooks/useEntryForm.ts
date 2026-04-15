import { useState, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Entry, type EntryType, type EntryStatus } from '@/db/database';
import { createEntry, updateEntry, deleteEntry } from '@/services/entriesService';
import { scheduleReleaseReminder, cancelReminder } from '@/services/notificationsService';
import { z } from 'zod';
import { toast } from 'sonner';

// ─── Validation schema ─────────────────────────────────

const entryFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title too long'),
  type: z.enum(['movie', 'series']),
  status: z.enum(['plan_to_watch', 'watching', 'completed', 'dropped', 'on_hold']),
  platform: z.string(),
  rating: z.number().min(0).max(10),
  notes: z.string().max(2000, 'Notes too long'),
  totalSeasons: z.number().min(0, 'Cannot be negative').max(100).nullable().optional(),
  currentSeason: z.number().min(0, 'Cannot be negative').max(100).nullable().optional(),
  currentEpisode: z.number().min(0, 'Cannot be negative').max(9999).nullable().optional(),
  nextReleaseDate: z.date().nullable().optional(),
}).refine(data => {
  if (data.type === 'series' && data.totalSeasons && data.currentSeason) {
    return data.currentSeason <= data.totalSeasons;
  }
  return true;
}, { message: 'Current season cannot exceed total seasons', path: ['currentSeason'] });

export type EntryFormData = z.infer<typeof entryFormSchema>;

export function useEntryForm(editId?: string) {
  const isEdit = !!editId;
  const existingEntry = useLiveQuery(
    () => (editId ? db.entries.get(Number(editId)) : undefined),
    [editId]
  );
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];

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
  const [errors, setErrors] = useState<Record<string, string>>({});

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

  const validate = useCallback((): boolean => {
    const data = {
      title,
      type,
      status,
      platform,
      rating,
      notes,
      totalSeasons: totalSeasons ? Number(totalSeasons) : null,
      currentSeason: currentSeason ? Number(currentSeason) : null,
      currentEpisode: currentEpisode ? Number(currentEpisode) : null,
      nextReleaseDate: nextReleaseDate || null,
    };

    const result = entryFormSchema.safeParse(data);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach(issue => {
        const path = issue.path[0] as string;
        fieldErrors[path] = issue.message;
      });
      setErrors(fieldErrors);
      return false;
    }
    setErrors({});
    return true;
  }, [title, type, status, platform, rating, notes, totalSeasons, currentSeason, currentEpisode, nextReleaseDate]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!validate()) {
      const firstError = Object.values(errors)[0];
      if (firstError) toast.error(firstError);
      else toast.error('Please check the form for errors');
      return false;
    }

    const entryData = {
      title: title.trim(),
      type,
      status,
      platform,
      rating,
      notes,
      ...(type === 'series' && {
        totalSeasons: totalSeasons ? Number(totalSeasons) : undefined,
        currentSeason: currentSeason ? Number(currentSeason) : undefined,
        currentEpisode: currentEpisode ? Number(currentEpisode) : undefined,
        nextReleaseDate: nextReleaseDate || undefined,
      }),
    };

    try {
      if (isEdit) {
        await updateEntry(Number(editId), entryData);
        // Handle notifications
        const updated = await db.entries.get(Number(editId));
        if (updated?.nextReleaseDate) {
          await scheduleReleaseReminder(updated);
        } else if (existingEntry?.notificationId) {
          await cancelReminder(existingEntry.notificationId);
        }
        toast.success('Entry updated');
      } else {
        const newId = await createEntry(entryData as any);
        const created = await db.entries.get(newId);
        if (created?.nextReleaseDate) {
          await scheduleReleaseReminder(created);
        }
        toast.success('Entry added');
      }
      return true;
    } catch (err) {
      toast.error('Failed to save entry');
      return false;
    }
  }, [validate, title, type, status, platform, rating, notes, totalSeasons, currentSeason, currentEpisode, nextReleaseDate, isEdit, editId, existingEntry, errors]);

  const handleDelete = useCallback(async (): Promise<boolean> => {
    if (!isEdit) return false;
    try {
      if (existingEntry?.notificationId) {
        await cancelReminder(existingEntry.notificationId);
      }
      await deleteEntry(Number(editId));
      toast.success('Entry deleted');
      return true;
    } catch {
      toast.error('Failed to delete entry');
      return false;
    }
  }, [isEdit, editId, existingEntry]);

  return {
    isEdit,
    existingEntry,
    platforms,
    type, setType,
    title, setTitle,
    status, setStatus,
    platform, setPlatform,
    rating, setRating,
    notes, setNotes,
    totalSeasons, setTotalSeasons,
    currentSeason, setCurrentSeason,
    currentEpisode, setCurrentEpisode,
    nextReleaseDate, setNextReleaseDate,
    errors,
    handleSave,
    handleDelete,
  };
}
