import { z } from 'zod';
import { db, type Entry, type Platform } from '@/db/database';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

// ─── Schema for validation ────────────────────────────

const entrySchema = z.object({
  title: z.string().min(1),
  type: z.enum(['movie', 'series']),
  status: z.enum(['plan_to_watch', 'watching', 'completed', 'dropped', 'on_hold']),
  platform: z.string().default(''),
  rating: z.number().min(0).max(10).default(0),
  notes: z.string().default(''),
  dateAdded: z.string().or(z.date()),
  updatedAt: z.string().or(z.date()).optional(),
  completedAt: z.string().or(z.date()).nullable().optional(),
  totalSeasons: z.number().min(0).nullable().optional(),
  currentSeason: z.number().min(0).nullable().optional(),
  currentEpisode: z.number().min(0).nullable().optional(),
  episodesPerSeason: z.number().min(0).nullable().optional(),
  nextReleaseDate: z.string().or(z.date()).nullable().optional(),
  tags: z.array(z.string()).optional(),
  coverArt: z.string().optional(),
  colorTag: z.string().optional(),
  pinned: z.boolean().optional(),
  deletedAt: z.string().or(z.date()).nullable().optional(),
});

const exportSchema = z.object({
  version: z.number(),
  exportedAt: z.string(),
  entries: z.array(entrySchema),
  platforms: z.array(z.object({ name: z.string().min(1) })),
});

type ExportData = z.infer<typeof exportSchema>;
export type ParsedImport = ExportData;

// ─── Export ───────────────────────────────────────────

export async function exportData(): Promise<string> {
  const entries = await db.entries.toArray();
  const platforms = await db.platforms.toArray();

  const data: ExportData = {
    version: 5,
    exportedAt: new Date().toISOString(),
    entries: entries.map(({ id, notificationId, ...rest }) => ({
      ...rest,
      tags: rest.tags ?? [],
      pinned: !!rest.pinned,
      dateAdded: rest.dateAdded instanceof Date ? rest.dateAdded.toISOString() : String(rest.dateAdded),
      updatedAt: rest.updatedAt instanceof Date ? rest.updatedAt.toISOString() : String(rest.updatedAt || ''),
      completedAt: rest.completedAt instanceof Date ? rest.completedAt.toISOString() : rest.completedAt ? String(rest.completedAt) : null,
      nextReleaseDate: rest.nextReleaseDate instanceof Date ? rest.nextReleaseDate.toISOString() : rest.nextReleaseDate ? String(rest.nextReleaseDate) : null,
      deletedAt: rest.deletedAt instanceof Date ? rest.deletedAt.toISOString() : rest.deletedAt ? String(rest.deletedAt) : null,
    })),
    platforms: platforms.map(({ id, ...rest }) => rest),
  };

  return JSON.stringify(data, null, 2);
}

// ─── Import ──────────────────────────────────────────

export type ImportMode = 'replace' | 'merge';

export interface ImportResult {
  entriesImported: number;
  platformsImported: number;
  errors: string[];
}

// ─── Preview / crash-safe import ───────────────────────

export interface ImportPreview {
  parsed: ParsedImport;
  // Number of entries that match an existing entry by (title + type), case-insensitive.
  duplicateEntries: number;
  newEntries: number;
  // Platforms in the import file that do not yet exist locally (case-insensitive).
  newPlatforms: number;
  existingPlatforms: number;
  // Totals already on the device — useful for context in the diff UI.
  existingEntryCount: number;
  existingPlatformCount: number;
  exportedAt: string;
  version: number;
  warnings: string[];
}

export async function previewImport(jsonString: string): Promise<ImportPreview> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('Invalid JSON file');
  }
  const result = exportSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      'Invalid backup format: ' + result.error.issues.slice(0, 3).map(i => i.message).join('; ')
    );
  }
  const data = result.data;

  const [existingEntries, existingPlatforms] = await Promise.all([
    db.entries.toArray(),
    db.platforms.toArray(),
  ]);
  const existingKey = new Set(
    existingEntries.map(e => `${e.title.toLowerCase()}::${e.type}`)
  );
  const existingPlatformNames = new Set(
    existingPlatforms.map(p => p.name.toLowerCase())
  );

  let duplicateEntries = 0;
  for (const e of data.entries) {
    if (existingKey.has(`${e.title.toLowerCase()}::${e.type}`)) duplicateEntries++;
  }
  let newPlatforms = 0;
  for (const p of data.platforms) {
    if (!existingPlatformNames.has(p.name.toLowerCase())) newPlatforms++;
  }

  const warnings: string[] = [];
  if (data.version > 6) {
    warnings.push(`Backup is from a newer app version (v${data.version}) — some fields may be ignored.`);
  }

  return {
    parsed: data,
    duplicateEntries,
    newEntries: data.entries.length - duplicateEntries,
    newPlatforms,
    existingPlatforms: data.platforms.length - newPlatforms,
    existingEntryCount: existingEntries.length,
    existingPlatformCount: existingPlatforms.length,
    exportedAt: data.exportedAt,
    version: data.version,
    warnings,
  };
}

/**
 * Crash-safe apply: runs the entire import inside a single Dexie transaction
 * so a mid-import failure rolls back cleanly (no half-imported data, no lost
 * existing data on `replace` mode).
 */
export async function applyImport(parsed: ParsedImport, mode: ImportMode): Promise<ImportResult> {
  const errors: string[] = [];
  let entriesImported = 0;
  let platformsImported = 0;

  await db.transaction('rw', db.entries, db.platforms, async () => {
    if (mode === 'replace') {
      await db.entries.clear();
      await db.platforms.clear();
    }

    const existingPlatformNames = new Set(
      (await db.platforms.toArray()).map(p => p.name.toLowerCase())
    );
    for (const platform of parsed.platforms) {
      if (!existingPlatformNames.has(platform.name.toLowerCase())) {
        await db.platforms.add({ name: platform.name } as Platform);
        existingPlatformNames.add(platform.name.toLowerCase());
        platformsImported++;
      }
    }

    const existingKey = new Set(
      (await db.entries.toArray()).map(e => `${e.title.toLowerCase()}::${e.type}`)
    );

    for (const entry of parsed.entries) {
      const key = `${entry.title.toLowerCase()}::${entry.type}`;
      if (mode === 'merge' && existingKey.has(key)) {
        errors.push(`Skipped duplicate: "${entry.title}"`);
        continue;
      }
      const entryData: Omit<Entry, 'id'> = {
        title: entry.title,
        type: entry.type,
        status: entry.status,
        platform: entry.platform,
        rating: entry.rating,
        notes: entry.notes,
        dateAdded: new Date(entry.dateAdded),
        updatedAt: entry.updatedAt ? new Date(entry.updatedAt) : new Date(),
        completedAt: entry.completedAt ? new Date(entry.completedAt) : undefined,
        totalSeasons: entry.totalSeasons ?? undefined,
        currentSeason: entry.currentSeason ?? undefined,
        currentEpisode: entry.currentEpisode ?? undefined,
        episodesPerSeason: entry.episodesPerSeason ?? undefined,
        nextReleaseDate: entry.nextReleaseDate ? new Date(entry.nextReleaseDate) : undefined,
        tags: Array.isArray(entry.tags) ? entry.tags : [],
        coverArt: entry.coverArt,
        colorTag: entry.colorTag,
        pinned: !!entry.pinned,
        deletedAt: entry.deletedAt ? new Date(entry.deletedAt) : undefined,
      };
      await db.entries.add(entryData as Entry);
      existingKey.add(key);
      entriesImported++;
    }
  });

  return { entriesImported, platformsImported, errors };
}

export async function importData(jsonString: string, mode: ImportMode): Promise<ImportResult> {
  const errors: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('Invalid JSON file');
  }

  const result = exportSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error('Invalid data format: ' + result.error.issues.map(i => i.message).join(', '));
  }

  const data = result.data;

  if (mode === 'replace') {
    await db.entries.clear();
    await db.platforms.clear();
  }

  // Import platforms
  let platformsImported = 0;
  for (const platform of data.platforms) {
    try {
      const existing = await db.platforms.where('name').equalsIgnoreCase(platform.name).first();
      if (!existing) {
        await db.platforms.add({ name: platform.name });
        platformsImported++;
      }
    } catch (err) {
      errors.push(`Platform "${platform.name}": ${err}`);
    }
  }

  // Import entries
  let entriesImported = 0;
  for (const entry of data.entries) {
    try {
      const entryData: Omit<Entry, 'id'> = {
        title: entry.title,
        type: entry.type,
        status: entry.status,
        platform: entry.platform,
        rating: entry.rating,
        notes: entry.notes,
        dateAdded: new Date(entry.dateAdded),
        updatedAt: entry.updatedAt ? new Date(entry.updatedAt) : new Date(),
        completedAt: entry.completedAt ? new Date(entry.completedAt) : undefined,
        totalSeasons: entry.totalSeasons ?? undefined,
        currentSeason: entry.currentSeason ?? undefined,
        currentEpisode: entry.currentEpisode ?? undefined,
        episodesPerSeason: entry.episodesPerSeason ?? undefined,
        nextReleaseDate: entry.nextReleaseDate ? new Date(entry.nextReleaseDate) : undefined,
        tags: Array.isArray(entry.tags) ? entry.tags : [],
        coverArt: entry.coverArt,
        colorTag: entry.colorTag,
        pinned: !!entry.pinned,
        deletedAt: entry.deletedAt ? new Date(entry.deletedAt) : undefined,
      };

      if (mode === 'merge') {
        // Skip if exact title + type combo exists
        const existing = await db.entries
          .filter(e => e.title.toLowerCase() === entry.title.toLowerCase() && e.type === entry.type)
          .first();
        if (existing) {
          errors.push(`Skipped duplicate: "${entry.title}"`);
          continue;
        }
      }

      await db.entries.add(entryData as Entry);
      entriesImported++;
    } catch (err) {
      errors.push(`Entry "${entry.title}": ${err}`);
    }
  }

  return { entriesImported, platformsImported, errors };
}

export function downloadJson(data: string, filename: string): void {
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Save JSON backup. On native (Capacitor) writes the file to the app's
 * Documents directory and opens the system share sheet so the user can
 * save it to their Files app / Drive / send anywhere. On the web it falls
 * back to a regular browser download.
 */
export async function saveJsonBackup(data: string, filename: string): Promise<'shared' | 'downloaded'> {
  if (Capacitor.isNativePlatform()) {
    const write = await Filesystem.writeFile({
      path: filename,
      data,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    try {
      await Share.share({
        title: 'SeriesTracker Backup',
        text: filename,
        url: write.uri,
        dialogTitle: 'Save or share backup',
      });
    } catch {
      // user cancelled share — file is still saved to Documents
    }
    return 'shared';
  }
  downloadJson(data, filename);
  return 'downloaded';
}

// ─── Native backup file management ──────────────────────────

export interface BackupFileInfo {
  name: string;
  uri: string;
  size: number;
  mtime: number; // ms epoch
}

export function isNativeBackupSupported(): boolean {
  return Capacitor.isNativePlatform();
}

const BACKUP_PREFIX = 'seriestracker-backup-';

export async function listBackupFiles(): Promise<BackupFileInfo[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    const res = await Filesystem.readdir({ path: '', directory: Directory.Documents });
    return res.files
      .filter((f: any) => f.type === 'file' && f.name.startsWith(BACKUP_PREFIX) && f.name.endsWith('.json'))
      .map((f: any) => ({
        name: f.name,
        uri: f.uri,
        size: typeof f.size === 'number' ? f.size : 0,
        mtime: typeof f.mtime === 'number' ? f.mtime : 0,
      }))
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 10);
  } catch {
    return [];
  }
}

export async function getBackupsDirectoryUri(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await Filesystem.getUri({ path: '', directory: Directory.Documents });
    return res.uri;
  } catch {
    return null;
  }
}

export async function shareBackupFile(file: BackupFileInfo): Promise<void> {
  await Share.share({
    title: 'SeriesTracker Backup',
    text: file.name,
    url: file.uri,
    dialogTitle: 'Open or share backup',
  });
}

export async function deleteBackupFile(name: string): Promise<void> {
  await Filesystem.deleteFile({ path: name, directory: Directory.Documents });
}

export async function readBackupFile(name: string): Promise<string> {
  const res = await Filesystem.readFile({
    path: name,
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
  });
  return typeof res.data === 'string' ? res.data : '';
}

export function triggerFileInput(onLoad: (content: string) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const text = await file.text();
    onLoad(text);
  };
  input.click();
}
