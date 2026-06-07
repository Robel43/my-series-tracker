import { useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type EntryType, type EntryStatus } from '@/db/database';
import { createEntry, updateEntry, deleteEntry } from '@/services/entriesService';
import { scheduleReleaseReminder, cancelEntryReminders, scheduleEntryWeeklyReminder } from '@/services/notificationsService';
import { z } from 'zod';
import { toast } from 'sonner';

// ─── Validation schema ─────────────────────────────────

export const entryFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title too long'),
  type: z.enum(['movie', 'series']),
  status: z.enum(['plan_to_watch', 'watching', 'completed', 'dropped', 'on_hold']),
  platform: z.string().default(''),
  rating: z.number().min(0, 'Rating must be 0–10').max(10, 'Rating must be 0–10'),
  notes: z.string().max(2000, 'Notes too long').default(''),
  totalSeasons: z.coerce.number().int().min(0, 'Cannot be negative').max(100).nullable().optional(),
  currentSeason: z.coerce.number().int().min(0, 'Cannot be negative').max(100).nullable().optional(),
  currentEpisode: z.coerce.number().int().min(0, 'Cannot be negative').max(9999).nullable().optional(),
  episodesPerSeason: z.coerce.number().int().min(0, 'Cannot be negative').max(9999).nullable().optional(),
  nextReleaseDate: z.date().nullable().optional(),
  reminderWeekday: z.coerce.number().int().min(0).max(6).nullable().optional(),
  reminderHour: z.coerce.number().int().min(0).max(23).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  coverArt: z.string().optional(),
  colorTag: z.string().optional(),
  pinned: z.boolean().default(false),
  collectionIds: z.array(z.number().int().nonnegative()).default([]),
}).refine(data => {
  if (data.type === 'series' && data.totalSeasons != null && data.currentSeason != null && data.totalSeasons > 0) {
    return data.currentSeason <= data.totalSeasons;
  }
  return true;
}, { message: 'Current season cannot exceed total seasons', path: ['currentSeason'] });

export type EntryFormData = z.infer<typeof entryFormSchema>;

const defaultValues: EntryFormData = {
  title: '',
  type: 'movie',
  status: 'plan_to_watch',
  platform: '',
  rating: 0,
  notes: '',
  totalSeasons: null,
  currentSeason: null,
  currentEpisode: null,
  episodesPerSeason: null,
  nextReleaseDate: null,
  reminderWeekday: null,
  reminderHour: null,
  tags: [],
  coverArt: undefined,
  colorTag: 'none',
  pinned: false,
  collectionIds: [],
};

export function useEntryForm(editId?: string) {
  const isEdit = !!editId;
  const existingEntry = useLiveQuery(
    () => (editId ? db.entries.get(Number(editId)) : undefined),
    [editId]
  );
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];

  const form = useForm<EntryFormData>({
    resolver: zodResolver(entryFormSchema),
    defaultValues,
    mode: 'onSubmit',
  });

  const { reset, watch, setValue, formState: { errors } } = form;

  // Populate form when editing
  useEffect(() => {
    if (existingEntry) {
      reset({
        title: existingEntry.title,
        type: existingEntry.type,
        status: existingEntry.status,
        platform: existingEntry.platform,
        rating: existingEntry.rating,
        notes: existingEntry.notes,
        totalSeasons: existingEntry.totalSeasons ?? null,
        currentSeason: existingEntry.currentSeason ?? null,
        currentEpisode: existingEntry.currentEpisode ?? null,
        episodesPerSeason: existingEntry.episodesPerSeason ?? null,
        nextReleaseDate: existingEntry.nextReleaseDate ? new Date(existingEntry.nextReleaseDate) : null,
        reminderWeekday: existingEntry.reminderWeekday ?? null,
        reminderHour: existingEntry.reminderHour ?? null,
        tags: existingEntry.tags ?? [],
        coverArt: existingEntry.coverArt,
        colorTag: existingEntry.colorTag || 'none',
        pinned: !!existingEntry.pinned,
        collectionIds: existingEntry.collectionIds ?? [],
      });
    }
  }, [existingEntry, reset]);

  const handleSave = useCallback(async (data: EntryFormData): Promise<boolean> => {
    const entryData = {
      title: data.title.trim(),
      type: data.type,
      status: data.status,
      platform: data.platform,
      rating: data.rating,
      notes: data.notes,
      tags: (data.tags ?? []).map((t) => t.trim()).filter(Boolean),
      coverArt: data.coverArt || undefined,
      colorTag: data.colorTag && data.colorTag !== 'none' ? data.colorTag : undefined,
      pinned: !!data.pinned,
      collectionIds: data.collectionIds ?? [],
      ...(data.type === 'series' && {
        totalSeasons: data.totalSeasons ?? undefined,
        currentSeason: data.currentSeason ?? undefined,
        currentEpisode: data.currentEpisode ?? undefined,
        episodesPerSeason: data.episodesPerSeason ?? undefined,
        nextReleaseDate: data.nextReleaseDate ?? undefined,
        reminderWeekday: data.reminderWeekday ?? undefined,
        reminderHour: data.reminderHour ?? undefined,
      }),
    };

    try {
      if (isEdit) {
        await updateEntry(Number(editId), entryData);
        const updated = await db.entries.get(Number(editId));
        if (updated?.nextReleaseDate) {
          await scheduleReleaseReminder(updated);
        } else if (existingEntry?.id) {
          await cancelEntryReminders(existingEntry.id);
        }
        if (updated) await scheduleEntryWeeklyReminder(updated);
        toast.success('Entry updated');
      } else {
        const newId = await createEntry(entryData as any);
        const created = await db.entries.get(newId);
        if (created?.nextReleaseDate) {
          await scheduleReleaseReminder(created);
        }
        if (created) await scheduleEntryWeeklyReminder(created);
        toast.success('Entry added');
      }
      return true;
    } catch (err) {
      toast.error('Failed to save entry');
      return false;
    }
  }, [isEdit, editId, existingEntry]);

  const handleDelete = useCallback(async (): Promise<boolean> => {
    if (!isEdit) return false;
    try {
      if (existingEntry?.id) await cancelEntryReminders(existingEntry.id);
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
    form,
    errors,
    handleSave,
    handleDelete,
    // Convenience accessors for the template
    watch,
    setValue,
  };
}
