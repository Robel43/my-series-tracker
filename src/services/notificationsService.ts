import { LocalNotifications } from '@capacitor/local-notifications';
import { db, type Entry } from '@/db/database';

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

export async function scheduleReleaseReminder(entry: Entry): Promise<number | null> {
  if (!entry.nextReleaseDate || !entry.id) return null;

  const releaseDate = new Date(entry.nextReleaseDate);
  // Schedule 1 day before release
  const reminderDate = new Date(releaseDate);
  reminderDate.setDate(reminderDate.getDate() - 1);
  reminderDate.setHours(10, 0, 0, 0);

  // Don't schedule if the reminder date is in the past
  if (reminderDate <= new Date()) {
    // If release is tomorrow or today, schedule for now + 1 minute
    const now = new Date();
    if (releaseDate > now) {
      reminderDate.setTime(now.getTime() + 60_000);
    } else {
      return null;
    }
  }

  const notificationId = entry.id + 10000; // Offset to avoid conflicts

  try {
    // Cancel existing notification for this entry
    await cancelReminder(entry.notificationId || notificationId);

    await LocalNotifications.schedule({
      notifications: [{
        title: '🎬 New Season Coming!',
        body: `${entry.title} releases ${releaseDate.toLocaleDateString()}`,
        id: notificationId,
        schedule: { at: reminderDate },
        extra: { entryId: entry.id },
      }],
    });

    // Store notification ID
    await db.entries.update(entry.id, { notificationId });
    return notificationId;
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

export async function initNotifications(): Promise<void> {
  await requestPermission();
}
