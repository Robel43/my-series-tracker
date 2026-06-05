import { LocalNotifications } from '@capacitor/local-notifications';
import { db, type Entry } from '@/db/database';
import { differenceInDays } from 'date-fns';
import { getUserName } from '@/lib/userProfile';

const STORAGE_KEY = 'st-notifications-enabled';
const KEY_RELEASE_DAY = 'st-notif-release-day';
const KEY_DAY_BEFORE = 'st-notif-day-before';
const KEY_INACTIVE_DAYS = 'st-notif-inactive-days'; // '' = off, otherwise number
const KEY_WEEKLY_DIGEST = 'st-notif-weekly-digest';
const KEY_WEEKLY_DIGEST_DAY = 'st-notif-weekly-digest-day'; // 0=Sun..6=Sat
const KEY_WEEKLY_DIGEST_HOUR = 'st-notif-weekly-digest-hour'; // 0-23
const KEY_APP_INACTIVE_DAYS = 'st-notif-app-inactive-days'; // 0 = off
const KEY_SOUND = 'st-notif-sound'; // 'true' | 'false', defaults true
const KEY_LAST_ACTIVITY = 'st-last-activity';

const SOUND_CHANNEL_ID = 'st-reminders-sound';
const SILENT_CHANNEL_ID = 'st-reminders-silent';
let channelsInitialized = false;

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
  weeklyDigest: boolean;
  weeklyDigestDay: number; // 0=Sun..6=Sat
  weeklyDigestHour: number; // 0..23
  appInactiveDays: number; // 0 = disabled — "you haven't logged in N days"
  sound: boolean; // play notification sound (default true)
}

export function getReminderPrefs(): ReminderPrefs {
  return {
    releaseDay: localStorage.getItem(KEY_RELEASE_DAY) !== 'false',
    dayBefore: localStorage.getItem(KEY_DAY_BEFORE) !== 'false',
    inactiveDays: Number(localStorage.getItem(KEY_INACTIVE_DAYS) || 0) || 0,
    weeklyDigest: localStorage.getItem(KEY_WEEKLY_DIGEST) === 'true',
    weeklyDigestDay: Number(localStorage.getItem(KEY_WEEKLY_DIGEST_DAY) ?? 0),
    weeklyDigestHour: Number(localStorage.getItem(KEY_WEEKLY_DIGEST_HOUR) ?? 9),
    appInactiveDays: Number(localStorage.getItem(KEY_APP_INACTIVE_DAYS) || 0) || 0,
    sound: localStorage.getItem(KEY_SOUND) !== 'false',
  };
}

export function setReminderPrefs(prefs: Partial<ReminderPrefs>): void {
  if (prefs.releaseDay !== undefined) localStorage.setItem(KEY_RELEASE_DAY, String(prefs.releaseDay));
  if (prefs.dayBefore !== undefined) localStorage.setItem(KEY_DAY_BEFORE, String(prefs.dayBefore));
  if (prefs.inactiveDays !== undefined) localStorage.setItem(KEY_INACTIVE_DAYS, String(prefs.inactiveDays));
  if (prefs.weeklyDigest !== undefined) localStorage.setItem(KEY_WEEKLY_DIGEST, String(prefs.weeklyDigest));
  if (prefs.weeklyDigestDay !== undefined) localStorage.setItem(KEY_WEEKLY_DIGEST_DAY, String(prefs.weeklyDigestDay));
  if (prefs.weeklyDigestHour !== undefined) localStorage.setItem(KEY_WEEKLY_DIGEST_HOUR, String(prefs.weeklyDigestHour));
  if (prefs.appInactiveDays !== undefined) localStorage.setItem(KEY_APP_INACTIVE_DAYS, String(prefs.appInactiveDays));
  if (prefs.sound !== undefined) localStorage.setItem(KEY_SOUND, String(prefs.sound));
}

/** Bump the global "last activity" timestamp. Called on entry create/update. */
export function markUserActivity(): void {
  try { localStorage.setItem(KEY_LAST_ACTIVITY, String(Date.now())); } catch { /* ignore */ }
  // Rebuild the inactivity nudge so it slides forward.
  scheduleAppInactivityNudge().catch(() => {});
}

function getLastActivity(): number {
  const v = Number(localStorage.getItem(KEY_LAST_ACTIVITY) || 0);
  return v > 0 ? v : Date.now();
}

/** Ensure Android notification channels exist (one with sound, one silent). */
async function ensureChannels(): Promise<void> {
  if (channelsInitialized) return;
  channelsInitialized = true;
  try {
    await LocalNotifications.createChannel({
      id: SOUND_CHANNEL_ID,
      name: 'Reminders',
      description: 'Show reminders with sound',
      importance: 4, // HIGH — plays sound & shows heads-up
      sound: 'default',
      vibration: true,
    } as any);
    await LocalNotifications.createChannel({
      id: SILENT_CHANNEL_ID,
      name: 'Reminders (silent)',
      description: 'Show reminders without sound',
      importance: 3, // DEFAULT
      vibration: false,
    } as any);
  } catch { /* not Android or plugin not available */ }
}

/** Common notification attributes for sound/channel routing. */
function soundAttrs(): { sound?: string; channelId?: string } {
  const { sound } = getReminderPrefs();
  return {
    sound: sound ? 'default' : undefined,
    channelId: sound ? SOUND_CHANNEL_ID : SILENT_CHANNEL_ID,
  };
}

export async function requestPermission(): Promise<boolean> {
  try {
    const result = await LocalNotifications.requestPermissions();
    await ensureChannels();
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
const NID_WEEKLY_DIGEST = 400_001;
const NID_ENTRY_WEEKLY = 500_000; // per-entry custom weekly cadence
const NID_APP_INACTIVE = 600_001;
const idDayBefore = (entryId: number) => NID_DAY_BEFORE + entryId;
const idReleaseDay = (entryId: number) => NID_RELEASE_DAY + entryId;
const idInactive = (entryId: number) => NID_INACTIVE + entryId;
const idEntryWeekly = (entryId: number) => NID_ENTRY_WEEKLY + entryId;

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
        ...soundAttrs(),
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
        { id: idEntryWeekly(entryId) },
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
    // Per-entry custom weekly cadence
    if (entry.id && entry.reminderWeekday != null && !entry.deletedAt) {
      const ok = await scheduleEntryWeeklyReminder(entry);
      if (ok) scheduled++;
    }
  }

  // Also refresh inactive reminders.
  await scheduleInactiveReminders();
  // And the weekly catch-up digest.
  await scheduleWeeklyDigest();
  // And the global app-inactivity nudge.
  await scheduleAppInactivityNudge();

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
        ...soundAttrs(),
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
  // Opening the app counts as activity.
  markUserActivity();
  // Best-effort: queue inactivity nudges on app launch.
  scheduleInactiveReminders().catch(() => {});
  // Best-effort: ensure the weekly digest is scheduled.
  scheduleWeeklyDigest().catch(() => {});
  // Best-effort: ensure the app-inactivity nudge is scheduled.
  scheduleAppInactivityNudge().catch(() => {});
}

/**
 * Compute the next occurrence of a given weekday/hour, strictly in the future.
 */
function nextWeekdayAt(dayOfWeek: number, hour: number): Date {
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, 0, 0, 0);
  const diff = (dayOfWeek - now.getDay() + 7) % 7;
  target.setDate(now.getDate() + diff);
  if (target <= now) target.setDate(target.getDate() + 7);
  return target;
}

/**
 * Weekly "Catch up" digest: one recurring notification summarising series the
 * user is behind on. Fires at the configured weekday + hour and repeats weekly.
 * Rebuilds the message each time it's scheduled (so it reflects current state
 * at scheduling time; the next reschedule refreshes it).
 */
export async function scheduleWeeklyDigest(): Promise<boolean> {
  // Always cancel any prior digest so toggling off actually clears it.
  try {
    await LocalNotifications.cancel({ notifications: [{ id: NID_WEEKLY_DIGEST }] });
  } catch { /* ignore */ }

  if (!areNotificationsEnabled()) return false;
  const { weeklyDigest, weeklyDigestDay, weeklyDigestHour } = getReminderPrefs();
  if (!weeklyDigest) return false;

  const granted = await requestPermission();
  if (!granted) return false;

  // Find series the user is behind on (same heuristic as the dashboard).
  const entries = await db.entries.toArray();
  const now = new Date();
  const behind = entries.filter(e => {
    if (e.deletedAt) return false;
    if (e.status !== 'watching') return false;
    if (e.type !== 'series') return false;
    const updated = new Date(e.updatedAt || e.dateAdded);
    const stale = differenceInDays(now, updated) >= 7;
    const releasedSince =
      e.nextReleaseDate &&
      new Date(e.nextReleaseDate) < now &&
      new Date(e.nextReleaseDate) > updated;
    const epsLeft =
      e.episodesPerSeason != null &&
      e.currentEpisode != null &&
      e.currentEpisode < e.episodesPerSeason;
    const seasonsLeft =
      e.totalSeasons != null &&
      e.currentSeason != null &&
      e.currentSeason < e.totalSeasons;
    return stale || releasedSince || epsLeft || seasonsLeft;
  });

  const at = nextWeekdayAt(weeklyDigestDay, weeklyDigestHour);
  const who = getUserName();
  const count = behind.length;

  let title: string;
  let body: string;
  if (count === 0) {
    title = who ? `📺 All caught up, ${who}!` : '📺 All caught up!';
    body = "Nothing to catch up on this week. Time to start something new?";
  } else {
    title = who ? `📺 Catch up, ${who}` : '📺 Weekly catch up';
    const sample = behind.slice(0, 3).map(e => e.title).join(', ');
    const extra = count > 3 ? ` and ${count - 3} more` : '';
    body = `${count} series to catch up on: ${sample}${extra}.`;
  }

  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: NID_WEEKLY_DIGEST,
        title,
        body,
        schedule: { at, repeats: true, every: 'week' },
        extra: { kind: 'weekly_digest' },
        ...soundAttrs(),
      }],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Per-entry weekly reminder ("remind me about this every Friday at 19:00").
 * Always cancels the prior one before scheduling. Returns true if scheduled.
 */
export async function scheduleEntryWeeklyReminder(entry: Entry): Promise<boolean> {
  if (!entry.id) return false;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: idEntryWeekly(entry.id) }] });
  } catch { /* ignore */ }

  if (!areNotificationsEnabled()) return false;
  if (entry.reminderWeekday == null) return false;

  const granted = await requestPermission();
  if (!granted) return false;

  const hour = entry.reminderHour ?? 19;
  const at = nextWeekdayAt(entry.reminderWeekday, hour);
  const who = getUserName();
  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: idEntryWeekly(entry.id),
        title: who ? `📺 Reminder, ${who}` : '📺 Reminder',
        body: `Time for ${entry.title}?`,
        schedule: { at, repeats: true, every: 'week' },
        extra: { entryId: entry.id, kind: 'entry_weekly' },
        ...soundAttrs(),
      }],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Global "you haven't logged anything in N days" nudge. Schedules a single
 * notification at `lastActivity + N days at 10:00`. Called on app start and
 * whenever the user logs activity (which slides it forward).
 */
export async function scheduleAppInactivityNudge(): Promise<boolean> {
  try {
    await LocalNotifications.cancel({ notifications: [{ id: NID_APP_INACTIVE }] });
  } catch { /* ignore */ }

  if (!areNotificationsEnabled()) return false;
  const { appInactiveDays } = getReminderPrefs();
  if (!appInactiveDays || appInactiveDays <= 0) return false;

  const granted = await requestPermission();
  if (!granted) return false;

  const at = new Date(getLastActivity() + appInactiveDays * 86_400_000);
  at.setHours(10, 0, 0, 0);
  if (at.getTime() <= Date.now()) {
    at.setTime(Date.now() + 60_000); // already overdue → fire shortly
  }

  const who = getUserName();
  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: NID_APP_INACTIVE,
        title: who ? `👋 Missed you, ${who}` : '👋 Long time no log',
        body: `You haven't logged anything in ${appInactiveDays}+ days. What have you been watching?`,
        schedule: { at },
        extra: { kind: 'app_inactive' },
        ...soundAttrs(),
      }],
    });
    return true;
  } catch {
    return false;
  }
}
