import { LocalNotifications } from '@capacitor/local-notifications';
import { db, type Entry } from '@/db/database';
import { differenceInDays } from 'date-fns';
import { getUserName } from '@/lib/userProfile';

const STORAGE_KEY = 'st-notifications-enabled';
const KEY_RELEASE_DAY = 'st-notif-release-day';
const KEY_DAY_BEFORE = 'st-notif-day-before';
const KEY_INACTIVE_DAYS = 'st-notif-inactive-days'; // '' = off, otherwise number

/** Check if user has enabled notifications in settings (defaults to true). */
export function areNotificationsEnabled(): boolean {
  return localStorage.getItem(STORAGE_KEY) !== 'false';
}

/** Toggle the notifications setting. */
export function setNotificationsEnabled(enabled: boolean): void {
  localStorage.setItem(STORAGE_KEY, String(enabled));
}

// ─── Per-reminder option helpers ───────────────────────

export interface ReminderPrefs {
  releaseDay: boolean;
  dayBefore: boolean;
  inactiveDays: number; // 0 = disabled
}

export function getReminderPrefs(): ReminderPrefs {
  return {
    releaseDay: localStorage.getItem(KEY_RELEASE_DAY) !== 'false',
    dayBefore: localStorage.getItem(KEY_DAY_BEFORE) !== 'false',
    inactiveDays: Number(localStorage.getItem(KEY_INACTIVE_DAYS) || 0) || 0,
  };
}

export function setReminderPrefs(prefs: Partial<ReminderPrefs>): void {
  if (prefs.releaseDay !== undefined) localStorage.setItem(KEY_RELEASE_DAY, String(prefs.releaseDay));
  if (prefs.dayBefore !== undefined) localStorage.setItem(KEY_DAY_BEFORE, String(prefs.dayBefore));
  if (prefs.inactiveDays !== undefined) localStorage.setItem(KEY_INACTIVE_DAYS, String(prefs.inactiveDays));
}

export async function requestPermission(): Promise<boolean> {
  try {
    const result = await LocalNotifications.requestPermissions();
    return result.display === 'granted';
  } catch {
    // Web fallback — notifications not available
    console.warn('Local notifications not available (web environment)');
    return false;
  }
}

/**
 * Generate deterministic notification IDs. We support multiple reminders
 * per entry by namespacing on offset:
 *   100_000 + id  → "day before" reminder
 *   200_000 + id  → "release day" reminder
 *   300_000 + id  → "inactive" reminder
 */
const NID_DAY_BEFORE = 100_000;
const NID_RELEASE_DAY = 200_000;
const NID_INACTIVE = 300_000;
const idDayBefore = (entryId: number) => NID_DAY_BEFORE + entryId;
const idReleaseDay = (entryId: number) => NID_RELEASE_DAY + entryId;
const idInactive = (entryId: number) => NID_INACTIVE + entryId;

export async function scheduleReleaseReminder(entry: Entry): Promise<number | null> {
  if (!areNotificationsEnabled()) return null;
  if (!entry.nextReleaseDate || !entry.id) return null;

  const prefs = getReminderPrefs();
  const releaseDate = new Date(entry.nextReleaseDate);
  const now = new Date();

  try {
    const granted = await requestPermission();
    if (!granted) return null;

    // Always cancel previous reminders for this entry first.
    await cancelEntryReminders(entry.id);

    const toSchedule: { id: number; at: Date; title: string; body: string }[] = [];

    if (prefs.dayBefore) {
      const d = new Date(releaseDate);
      d.setDate(d.getDate() - 1);
      d.setHours(10, 0, 0, 0);
      if (d > now) {
        const who = getUserName();
        toSchedule.push({
          id: idDayBefore(entry.id),
          at: d,
          title: who ? `🎬 Heads up, ${who}` : '🎬 Releases Tomorrow',
          body: `${entry.title} releases ${releaseDate.toLocaleDateString()}`,
        });
      }
    }

    if (prefs.releaseDay) {
      const d = new Date(releaseDate);
      d.setHours(9, 0, 0, 0);
      if (d > now) {
        const who = getUserName();
        toSchedule.push({
          id: idReleaseDay(entry.id),
          at: d,
          title: who ? `🎉 ${who}, it's out today!` : '🎉 Out Today!',
          body: `${entry.title} is out today.`,
        });
      }
    }

    if (toSchedule.length === 0) return null;

    await LocalNotifications.schedule({
      notifications: toSchedule.map(n => ({
        title: n.title,
        body: n.body,
        id: n.id,
        schedule: { at: n.at },
        extra: { entryId: entry.id },
      })),
    });

    // Store the primary id for back-reference (day-before preferred).
    const primary = toSchedule[0].id;
    await db.entries.update(entry.id, { notificationId: primary });
    return primary;
  } catch (err) {
    console.warn('Failed to schedule notification:', err);
    return null;
  }
}

export async function cancelReminder(notificationId?: number): Promise<void> {
  if (!notificationId) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
  } catch {
    // Silently fail on web
  }
}

/** Cancel every reminder kind for a given entry. */
export async function cancelEntryReminders(entryId: number): Promise<void> {
  try {
    await LocalNotifications.cancel({
      notifications: [
        { id: idDayBefore(entryId) },
        { id: idReleaseDay(entryId) },
        { id: idInactive(entryId) },
      ],
    });
  } catch {
    // ignore
  }
}

/** Rebuild/reschedule all reminders for entries with a future nextReleaseDate. */
export async function rescheduleAllReminders(): Promise<{ scheduled: number; skipped: number }> {
  const entries = await db.entries.toArray();
  let scheduled = 0;
  let skipped = 0;

  for (const entry of entries) {
    if (entry.nextReleaseDate && new Date(entry.nextReleaseDate) > new Date()) {
      const result = await scheduleReleaseReminder(entry);
      if (result) scheduled++;
      else skipped++;
    }
  }

  // Also refresh inactive reminders.
  await scheduleInactiveReminders();

  return { scheduled, skipped };
}

/**
 * Inactivity reminder: for every "watching" series whose updatedAt is older
 * than the configured threshold, fire a single nudge ~now+1min on supported
 * devices. Cheap and bounded — we only schedule one per qualifying entry.
 */
export async function scheduleInactiveReminders(): Promise<number> {
  if (!areNotificationsEnabled()) return 0;
  const { inactiveDays } = getReminderPrefs();
  if (!inactiveDays || inactiveDays <= 0) return 0;

  const granted = await requestPermission();
  if (!granted) return 0;

  const entries = await db.entries.toArray();
  const now = new Date();
  const stale = entries.filter(e =>
    e.status === 'watching' &&
    e.id != null &&
    differenceInDays(now, new Date(e.updatedAt || e.dateAdded)) >= inactiveDays
  );

  if (!stale.length) return 0;

  // Fire 1 minute from now so the user actually sees it.
  const at = new Date(now.getTime() + 60_000);
  const who = getUserName();
  try {
    await LocalNotifications.schedule({
      notifications: stale.map(e => ({
        title: who ? `👀 Still watching, ${who}?` : '👀 Still watching?',
        body: `You haven't updated "${e.title}" in ${inactiveDays}+ days.`,
        id: idInactive(e.id!),
        schedule: { at },
        extra: { entryId: e.id, kind: 'inactive' },
      })),
    });
    return stale.length;
  } catch {
    return 0;
  }
}

export async function initNotifications(): Promise<void> {
  if (!areNotificationsEnabled()) return;
  await requestPermission();
  // Best-effort: queue inactivity nudges on app launch.
  scheduleInactiveReminders().catch(() => {});
}
