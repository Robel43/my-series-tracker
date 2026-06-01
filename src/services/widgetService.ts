import { registerPlugin, Capacitor } from '@capacitor/core';
import { db, type Entry } from '@/db/database';

// Bridge to the native Android App Widget. The plugin implementation lives in
// `android-widget/` and must be copied into the project's `android/` folder
// after running `npx cap add android`. On web/iOS this is a no-op.
export interface UpNextWidgetPlugin {
  updateData(opts: { items: UpNextItem[] }): Promise<void>;
}

export interface UpNextItem {
  id: number;
  title: string;
  subtitle: string;
  color: string; // hex like "#7c3aed" or empty for default accent
}

const UpNextWidget = registerPlugin<UpNextWidgetPlugin>('UpNextWidget');

function isAndroidNative() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

// Compute the next "Up Next" items: currently-watching series (showing season +
// episode), plus behind-on series. Capped at 5 for the widget layout.
function computeUpNext(entries: Entry[]): UpNextItem[] {
  const live = entries.filter(e => !e.deletedAt);
  const now = new Date();

  const watching = live
    .filter(e => e.status === 'watching' && e.type === 'series')
    .sort((a, b) => new Date(b.updatedAt || b.dateAdded).getTime() - new Date(a.updatedAt || a.dateAdded).getTime());

  const items: UpNextItem[] = [];
  for (const e of watching) {
    const cs = e.currentSeason || 1;
    const ce = e.currentEpisode || 0;
    const updated = new Date(e.updatedAt || e.dateAdded);
    const newEpOut =
      e.nextReleaseDate && new Date(e.nextReleaseDate) < now && new Date(e.nextReleaseDate) > updated;
    const subtitle = newEpOut
      ? 'New episode out'
      : ce
        ? `S${cs} · E${ce}`
        : `Season ${cs}`;
    items.push({
      id: e.id!,
      title: e.title,
      subtitle,
      color: e.colorTag ? '' : '',
    });
    if (items.length >= 5) break;
  }

  // Fill remaining slots with plan-to-watch movies if room left.
  if (items.length < 5) {
    const plan = live
      .filter(e => e.status === 'plan_to_watch')
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))
      .slice(0, 5 - items.length);
    for (const e of plan) {
      items.push({
        id: e.id!,
        title: e.title,
        subtitle: e.type === 'movie' ? 'Movie · Watchlist' : 'Series · Watchlist',
        color: '',
      });
    }
  }

  return items;
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null;

// Debounced — multiple rapid writes (e.g. bulk import) trigger one update.
export function refreshWidget(): void {
  if (!isAndroidNative()) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    try {
      const all = await db.entries.toArray();
      const items = computeUpNext(all);
      await UpNextWidget.updateData({ items });
    } catch {
      // Plugin may not be installed yet — silently ignore on web/dev.
    }
  }, 250);
}