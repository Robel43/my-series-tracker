import { LocalNotifications } from '@capacitor/local-notifications';
import { db, type Entry } from '@/db/database';

const STORAGE_KEY = 'st-notifications-enabled';

/** Check if user has enabled notifications in settings (defaults to true). */
export function areNotificationsEnabled(): boolean {
  return localStorage.getItem(STORAGE_KEY) !== 'false';
}

/** Toggle the notifications setting. */
export function setNotificationsEnabled(enabled: boolean): void {
  localStorage.setItem(STORAGE_KEY, String(enabled));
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

/** Generate a deterministic but collision-resistant notification ID. */
function notifId(entryId: number): number {
  // Use a large offset + entry id to avoid any realistic conflict
  return 100_000 + entryId;
}

export async function scheduleReleaseReminder(entry: Entry): Promise<number | null> {
  if (!areNotificationsEnabled()) return null;
  if (!entry.nextReleaseDate || !entry.id) return null;

  const releaseDate = new Date(entry.nextReleaseDate);
  // Schedule 1 day before release
  const reminderDate = new Date(releaseDate);
  reminderDate.setDate(reminderDate.getDate() - 1);
  reminderDate.setHours(10, 0, 0, 0);

  const now = new Date();
  // Don't schedule if the reminder date is in the past
  if (reminderDate <= now) {
    // If release is tomorrow or today, schedule for now + 1 minute
    if (releaseDate > now) {
      reminderDate.setTime(now.getTime() + 60_000);
    } else {
      return null;
    }
  }

  const nId = notifId(entry.id);

  try {
    const granted = await requestPermission();
    if (!granted) return null;

    // Cancel existing notification for this entry
    await cancelReminder(entry.notificationId || nId);

    await LocalNotifications.schedule({
      notifications: [{
        title: '🎬 New Season Coming!',
        body: `${entry.title} releases ${releaseDate.toLocaleDateString()}`,
        id: nId,
        schedule: { at: reminderDate },
        extra: { entryId: entry.id },
      }],
    });

    // Store notification ID
    await db.entries.update(entry.id, { notificationId: nId });
    return nId;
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

  return { scheduled, skipped };
}

export async function initNotifications(): Promise<void> {
  if (!areNotificationsEnabled()) return;
  await requestPermission();
}
