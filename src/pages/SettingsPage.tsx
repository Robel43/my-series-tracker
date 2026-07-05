import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTheme } from '@/hooks/useTheme';
import { db } from '@/db/database';
import { renamePlatform, deletePlatform, mergePlatforms, countEntriesUsingPlatform } from '@/services/platformsService';
import {
  exportData, importData, saveJsonBackup, triggerFileInput, type ImportMode,
  isNativeBackupSupported, listBackupFiles, shareBackupFile, deleteBackupFile,
  readBackupFile, getBackupsDirectoryUri, type BackupFileInfo,
  previewImport, applyImport, type ImportPreview,
} from '@/services/exportImportService';
import {
  areNotificationsEnabled, setNotificationsEnabled, rescheduleAllReminders,
  getReminderPrefs, setReminderPrefs, scheduleWeeklyDigest,
  scheduleAppInactivityNudge, type ReminderPrefs,
} from '@/services/notificationsService';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Sun, Moon, Monitor, Download, Upload, Pencil, Trash2,
  AlertTriangle, Bell, RefreshCw, Merge, Tv, FolderOpen, Share2, FileJson, UserRound, ChevronRight,
  Palette, LayoutGrid, Smartphone, Check,
  FolderHeart,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { getUserName, setUserName } from '@/lib/userProfile';

export default function SettingsPage() {
  const { theme, setTheme, accent, setAccent, oled, setOled, presets, isDark, customHex, setCustomHex } = useTheme();
  const [customDialogOpen, setCustomDialogOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState(customHex);
  const navigate = useNavigate();
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];
  const trashCount = useLiveQuery(async () =>
    (await db.entries.toArray()).filter(e => !!e.deletedAt).length
  ) ?? 0;
  const [editingPlatform, setEditingPlatform] = useState<{ id: number; name: string } | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [notifEnabled, setNotifEnabled] = useState(areNotificationsEnabled);
  const [rescheduling, setRescheduling] = useState(false);
  const [reminderPrefs, setReminderPrefsState] = useState<ReminderPrefs>(getReminderPrefs);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string; count: number } | null>(null);
  const [reassignTo, setReassignTo] = useState<string>('__clear__');
  const nativeBackups = isNativeBackupSupported();
  const [backupFiles, setBackupFiles] = useState<BackupFileInfo[]>([]);
  const [backupsDir, setBackupsDir] = useState<string | null>(null);
  const [deleteBackup, setDeleteBackup] = useState<BackupFileInfo | null>(null);
  const [userName, setUserNameState] = useState<string>(getUserName);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importApplying, setImportApplying] = useState(false);

  const refreshBackups = useCallback(async () => {
    if (!nativeBackups) return;
    const [files, dir] = await Promise.all([listBackupFiles(), getBackupsDirectoryUri()]);
    setBackupFiles(files);
    setBackupsDir(dir);
  }, [nativeBackups]);

  useEffect(() => { refreshBackups(); }, [refreshBackups]);

  const handleExport = async () => {
    try {
      const data = await exportData();
      const date = new Date().toISOString().split('T')[0];
      const result = await saveJsonBackup(data, `seriestracker-backup-${date}.json`);
      toast.success(
        result === 'shared'
          ? 'Backup saved to Documents — choose where to keep it'
          : 'Data exported successfully'
      );
      refreshBackups();
    } catch (err: any) {
      toast.error(err?.message || 'Export failed');
    }
  };

  const handleOpenBackupsFolder = async () => {
    if (!backupsDir) {
      toast.error('Folder not available');
      return;
    }
    try {
      await navigator.clipboard?.writeText(backupsDir);
      toast.success('Folder path copied', { description: backupsDir });
    } catch {
      toast.info(backupsDir);
    }
  };

  const handleShareBackup = async (file: BackupFileInfo) => {
    try {
      await shareBackupFile(file);
    } catch (err: any) {
      toast.error(err?.message || 'Could not open file');
    }
  };

  const handleRestoreBackup = async (file: BackupFileInfo) => {
    try {
      const content = await readBackupFile(file.name);
      const result = await importData(content, 'merge');
      toast.success(`Restored ${result.entriesImported} entries, ${result.platformsImported} platforms`);
      if (result.errors.length > 0) toast.warning(`${result.errors.length} items skipped`);
    } catch (err: any) {
      toast.error(err?.message || 'Restore failed');
    }
  };

  const confirmDeleteBackup = async () => {
    if (!deleteBackup) return;
    try {
      await deleteBackupFile(deleteBackup.name);
      toast.success(`Deleted ${deleteBackup.name}`);
      setDeleteBackup(null);
      refreshBackups();
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  const handleImport = () => {
    triggerFileInput(async (content) => {
      try {
        const preview = await previewImport(content);
        setImportDialogOpen(false);
        setImportPreview(preview);
      } catch (err: any) {
        toast.error(err.message || 'Import failed');
      }
    });
  };

  const confirmApplyImport = async () => {
    if (!importPreview) return;
    setImportApplying(true);
    try {
      const result = await applyImport(importPreview.parsed, importMode);
      toast.success(
        `Imported ${result.entriesImported} entries, ${result.platformsImported} platforms`
      );
      if (result.errors.length > 0) {
        toast.warning(`${result.errors.length} items skipped`);
      }
      setImportPreview(null);
    } catch (err: any) {
      toast.error(err?.message || 'Import failed — your data was not modified');
    } finally {
      setImportApplying(false);
    }
  };

  const handleRenamePlatform = async () => {
    if (!editingPlatform) return;
    try {
      await renamePlatform(editingPlatform.id, editingPlatform.name);
      setEditingPlatform(null);
      toast.success('Platform renamed');
    } catch (err: any) {
      toast.error(err.message || 'Rename failed');
    }
  };

  const openDeletePlatform = async (id: number, name: string) => {
    const count = await countEntriesUsingPlatform(name);
    setReassignTo('__clear__');
    setDeleteTarget({ id, name, count });
  };

  const confirmDeletePlatform = async () => {
    if (!deleteTarget) return;
    try {
      const target = reassignTo === '__clear__' ? undefined : reassignTo;
      await deletePlatform(deleteTarget.id, target);
      toast.success(
        target
          ? `Deleted "${deleteTarget.name}" — entries moved to "${target}"`
          : `Deleted "${deleteTarget.name}"`
      );
      setDeleteTarget(null);
    } catch {
      toast.error('Delete failed');
    }
  };

  const handleMerge = async () => {
    const src = platforms.find(p => String(p.id) === mergeSource);
    const tgt = platforms.find(p => String(p.id) === mergeTarget);
    if (!src || !tgt || src.id === tgt.id) {
      toast.error('Select two different platforms');
      return;
    }
    try {
      await mergePlatforms(src.id!, tgt.id!);
      toast.success(`Merged "${src.name}" into "${tgt.name}"`);
      setMergeDialogOpen(false);
      setMergeSource('');
      setMergeTarget('');
    } catch {
      toast.error('Merge failed');
    }
  };

  const handleToggleNotifications = (enabled: boolean) => {
    setNotificationsEnabled(enabled);
    setNotifEnabled(enabled);
    toast.success(enabled ? 'Notifications enabled' : 'Notifications disabled');
  };

  const updatePrefs = (patch: Partial<ReminderPrefs>) => {
    const next = { ...reminderPrefs, ...patch };
    setReminderPrefs(patch);
    setReminderPrefsState(next);
    // Weekly digest changes need to (re)schedule the recurring notification.
    if (
      patch.weeklyDigest !== undefined ||
      patch.weeklyDigestDay !== undefined ||
      patch.weeklyDigestHour !== undefined
    ) {
      scheduleWeeklyDigest().catch(() => {});
    }
    if (patch.appInactiveDays !== undefined) {
      scheduleAppInactivityNudge().catch(() => {});
    }
  };

  const handleReschedule = async () => {
    setRescheduling(true);
    try {
      const result = await rescheduleAllReminders();
      toast.success(`Scheduled ${result.scheduled} reminder(s)${result.skipped ? `, ${result.skipped} skipped` : ''}`);
    } catch {
      toast.error('Failed to reschedule');
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <div className="px-4 pb-24 pt-4 space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      {/* ─── Profile ─── */}
      <div>
        <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">Profile</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-3">
              <UserRound className="h-5 w-5 text-primary" />
              <Label className="text-sm font-medium">Your name</Label>
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={userName}
                onChange={(e) => setUserNameState(e.target.value)}
                onBlur={() => { setUserName(userName); }}
                placeholder="Leave blank to skip"
                maxLength={40}
                className="h-9 text-sm"
              />
              <Button
                size="sm"
                onClick={() => { setUserName(userName); toast.success('Name updated'); }}
              >
                Save
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Used to personalize the dashboard greeting and reminders. Stored only on this device.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ─── Appearance ─── */}
      <div>
        <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">Appearance</h2>
        <Card className="border-0 shadow-sm">
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {theme === 'dark' ? <Moon className="h-5 w-5 text-primary" /> : theme === 'light' ? <Sun className="h-5 w-5 text-primary" /> : <Monitor className="h-5 w-5 text-primary" />}
              <Label className="text-sm font-medium">Theme</Label>
            </div>
            <Select value={theme} onValueChange={(v) => setTheme(v as 'light' | 'dark' | 'system')}>
              <SelectTrigger className="w-28 h-8 text-xs bg-secondary border-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">System</SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="h-px bg-border/60" />

          {/* Accent color picker */}
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Palette className="h-5 w-5 text-primary" />
              <Label className="text-sm font-medium">Accent color</Label>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {presets.map((p) => {
                const active = p.key === accent;
                return (
                  <button
                    key={p.key}
                    onClick={() => setAccent(p.key)}
                    aria-label={p.label}
                    title={p.label}
                    className={cn(
                      'relative h-9 w-9 rounded-full shadow-sm ring-offset-2 ring-offset-card transition-all active:scale-95',
                      active ? 'ring-2 ring-foreground' : 'hover:scale-105',
                    )}
                    style={{ backgroundColor: p.swatch }}
                  >
                    {active && (
                      <Check className="absolute inset-0 m-auto h-4 w-4 text-white drop-shadow" />
                    )}
                  </button>
                );
              })}
              {/* Custom color chip */}
              <button
                onClick={() => { setCustomDraft(customHex); setCustomDialogOpen(true); }}
                aria-label="Custom color"
                title="Custom color"
                className={cn(
                  'relative h-9 w-9 rounded-full shadow-sm ring-offset-2 ring-offset-card transition-all active:scale-95',
                  accent === 'custom' ? 'ring-2 ring-foreground' : 'hover:scale-105',
                )}
                style={{
                  background: accent === 'custom'
                    ? customHex
                    : 'conic-gradient(from 0deg, #ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ec4899, #ef4444)',
                }}
              >
                {accent === 'custom' && (
                  <Check className="absolute inset-0 m-auto h-4 w-4 text-white drop-shadow" />
                )}
              </button>
            </div>
            {accent === 'custom' && (
              <p className="text-[10px] text-muted-foreground pl-8">
                Custom accent: <span className="font-mono">{customHex}</span>
                <button
                  onClick={() => { setCustomDraft(customHex); setCustomDialogOpen(true); }}
                  className="ml-2 text-primary font-medium hover:underline"
                >
                  Edit
                </button>
              </p>
            )}
          </div>

          {/* OLED toggle — effective only in dark mode */}
          <div
            className={cn(
              'flex items-center justify-between rounded-lg border border-border/50 bg-secondary/40 p-3 transition-opacity',
              !isDark && 'opacity-50',
            )}
          >
            <div className="flex items-center gap-3">
              <Moon className="h-5 w-5 text-primary" />
              <div>
                <Label className="text-sm font-medium">Pure black (OLED)</Label>
                <p className="text-[11px] text-muted-foreground">
                  Saves battery on AMOLED screens — dark mode only
                </p>
              </div>
            </div>
            <Switch checked={oled} onCheckedChange={setOled} disabled={!isDark} />
          </div>
        </CardContent>
      </Card>
      </div>

      {/* Custom color picker dialog */}
      <Dialog open={customDialogOpen} onOpenChange={setCustomDialogOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Pick a custom accent</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                className="h-12 w-16 rounded-lg border border-border bg-transparent cursor-pointer"
                aria-label="Color picker"
              />
              <Input
                value={customDraft}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (/^#?[0-9a-fA-F]{0,6}$/.test(v)) {
                    setCustomDraft(v.startsWith('#') ? v : `#${v}`);
                  }
                }}
                maxLength={7}
                className="h-9 text-sm font-mono flex-1"
              />
            </div>
            <div
              className="rounded-xl p-4 flex items-center justify-between"
              style={{ backgroundColor: `${customDraft}22` }}
            >
              <span className="text-sm font-semibold" style={{ color: customDraft }}>
                Preview
              </span>
              <button
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-sm"
                style={{ backgroundColor: customDraft }}
              >
                Button
              </button>
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCustomDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setCustomHex(customDraft);
                  setAccent('custom');
                  setCustomDialogOpen(false);
                  toast.success('Custom accent applied');
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Personalization ─── */}
      <div>
        <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">Personalization</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <button
              onClick={() => navigate('/settings/dashboard')}
              className="w-full flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <LayoutGrid className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Customize dashboard</p>
                <p className="text-[11px] text-muted-foreground">Reorder or hide sections</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>

            <div className="h-px bg-border/60" />

            <button
              onClick={() => navigate('/settings/collections')}
              className="w-full flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10 text-violet-500 shrink-0">
                <FolderHeart className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Collections</p>
                <p className="text-[11px] text-muted-foreground">Group titles into custom playlists</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>

            <div className="h-px bg-border/60" />

            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500 shrink-0">
                <Smartphone className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">"Up Next" home-screen widget</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">
                  Android only. After pulling the project, copy <code className="px-1 rounded bg-secondary/70 text-[10px]">android-widget/</code> into your <code className="px-1 rounded bg-secondary/70 text-[10px]">android/</code> folder and run <code className="px-1 rounded bg-secondary/70 text-[10px]">npx cap sync</code>. The widget updates automatically as you watch.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Notifications */}
      <div>
        <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">Notifications</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Bell className="h-5 w-5 text-primary" />
                <div>
                  <Label className="text-sm font-medium">Release Reminders</Label>
                  <p className="text-[11px] text-muted-foreground">Get notified about upcoming releases</p>
                </div>
              </div>
              <Switch checked={notifEnabled} onCheckedChange={handleToggleNotifications} />
            </div>

            {/* Per-reminder options */}
            <div
              className={cn(
                'space-y-3 rounded-lg border border-border/50 bg-secondary/40 p-3 transition-opacity',
                !notifEnabled && 'opacity-40 pointer-events-none',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <Label className="text-sm font-medium">Remind on release day</Label>
                <Switch
                  checked={reminderPrefs.releaseDay}
                  onCheckedChange={(v) => updatePrefs({ releaseDay: v })}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label className="text-sm font-medium">Remind 1 day before release</Label>
                <Switch
                  checked={reminderPrefs.dayBefore}
                  onCheckedChange={(v) => updatePrefs({ dayBefore: v })}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label className="text-sm font-medium flex-1">Inactive watching reminder</Label>
                <Select
                  value={String(reminderPrefs.inactiveDays)}
                  onValueChange={(v) => updatePrefs({ inactiveDays: Number(v) })}
                >
                  <SelectTrigger className="w-32 h-8 text-xs bg-background border-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Off</SelectItem>
                    <SelectItem value="3">After 3 days</SelectItem>
                    <SelectItem value="7">After 7 days</SelectItem>
                    <SelectItem value="14">After 14 days</SelectItem>
                    <SelectItem value="30">After 30 days</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <Label className="text-sm font-medium">Nudge when I'm away</Label>
                  <p className="text-[11px] text-muted-foreground">
                    "You haven't logged anything in N days"
                  </p>
                </div>
                <Select
                  value={String(reminderPrefs.appInactiveDays)}
                  onValueChange={(v) => updatePrefs({ appInactiveDays: Number(v) })}
                >
                  <SelectTrigger className="w-32 h-8 text-xs bg-background border-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Off</SelectItem>
                    <SelectItem value="3">After 3 days</SelectItem>
                    <SelectItem value="7">After 7 days</SelectItem>
                    <SelectItem value="14">After 14 days</SelectItem>
                    <SelectItem value="30">After 30 days</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <Label className="text-sm font-medium">Notification sound</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Play the system default sound on alerts
                  </p>
                </div>
                <Switch
                  checked={reminderPrefs.sound}
                  onCheckedChange={(v) => updatePrefs({ sound: v })}
                />
              </div>

              <div className="h-px bg-border/60 -mx-3" />

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <Label className="text-sm font-medium">Weekly catch-up digest</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Summary of series you're behind on
                  </p>
                </div>
                <Switch
                  checked={reminderPrefs.weeklyDigest}
                  onCheckedChange={(v) => updatePrefs({ weeklyDigest: v })}
                />
              </div>
              <div
                className={cn(
                  'grid grid-cols-2 gap-2 transition-opacity',
                  !reminderPrefs.weeklyDigest && 'opacity-40 pointer-events-none',
                )}
              >
                <Select
                  value={String(reminderPrefs.weeklyDigestDay)}
                  onValueChange={(v) => updatePrefs({ weeklyDigestDay: Number(v) })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background border-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Sunday</SelectItem>
                    <SelectItem value="1">Monday</SelectItem>
                    <SelectItem value="2">Tuesday</SelectItem>
                    <SelectItem value="3">Wednesday</SelectItem>
                    <SelectItem value="4">Thursday</SelectItem>
                    <SelectItem value="5">Friday</SelectItem>
                    <SelectItem value="6">Saturday</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={String(reminderPrefs.weeklyDigestHour)}
                  onValueChange={(v) => updatePrefs({ weeklyDigestHour: Number(v) })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background border-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 24 }, (_, h) => (
                      <SelectItem key={h} value={String(h)}>
                        {h.toString().padStart(2, '0')}:00
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2 bg-card border-0 shadow-sm"
              onClick={handleReschedule}
              disabled={rescheduling || !notifEnabled}
            >
              <RefreshCw className={`h-4 w-4 text-primary ${rescheduling ? 'animate-spin' : ''}`} />
              {rescheduling ? 'Rescheduling...' : 'Rebuild All Reminders'}
            </Button>

            <p className="text-[10px] text-muted-foreground leading-relaxed">
              Notifications work best inside the installed mobile app. On the web they may be unavailable
              or require permission. If permission is denied, reminders will silently skip.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Data Management */}
      <div>
        <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">Data Management</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <Button variant="outline" className="w-full justify-start gap-2 bg-card border-0 shadow-sm" onClick={handleExport}>
              <Download className="h-4 w-4 text-primary" />
              Export Backup (JSON)
            </Button>

            <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full justify-start gap-2 bg-card border-0 shadow-sm">
                  <Upload className="h-4 w-4 text-primary" />
                  Import Backup
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Import Backup</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 text-amber-600 text-xs">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <p><strong>Replace</strong> will delete all existing data first. <strong>Merge</strong> will skip duplicates.</p>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">Import mode</Label>
                    <Select value={importMode} onValueChange={(v) => setImportMode(v as ImportMode)}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="merge">Merge (keep existing)</SelectItem>
                        <SelectItem value="replace">Replace (overwrite all)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={handleImport} className="w-full">
                    <Upload className="h-4 w-4 mr-2" />
                    Choose File & Import
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      </div>

      {/* Trash */}
      <div>
        <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">Library</h2>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-0">
            <button
              onClick={() => navigate('/trash')}
              className="flex w-full items-center gap-3 p-4 text-left hover:bg-secondary/40 transition-colors rounded-lg"
            >
              <Trash2 className="h-5 w-5 text-primary" />
              <div className="flex-1">
                <p className="text-sm font-medium">Trash</p>
                <p className="text-[11px] text-muted-foreground">
                  {trashCount === 0
                    ? 'Empty — deleted entries kept for 30 days'
                    : `${trashCount} item${trashCount === 1 ? '' : 's'} · restore within 30 days`}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Backups (native only) */}
      {nativeBackups && (
        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Recent Backups</h2>
            <button
              onClick={handleOpenBackupsFolder}
              className="text-xs text-primary font-medium flex items-center gap-1 hover:underline disabled:opacity-50"
              disabled={!backupsDir}
            >
              <FolderOpen className="h-3 w-3" /> Folder
            </button>
          </div>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-4 space-y-2">
              {backupFiles.length === 0 ? (
                <div className="flex flex-col items-center text-center py-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary/70 mb-2">
                    <FileJson className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="text-xs font-medium">No backups yet</p>
                  <p className="text-[11px] text-muted-foreground">Tap "Export Backup" above to create one</p>
                </div>
              ) : (
                backupFiles.map((f) => (
                  <div key={f.uri} className="flex items-center justify-between py-1.5 gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate">{f.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {f.mtime ? new Date(f.mtime).toLocaleString() : ''}
                        {f.size ? ` · ${(f.size / 1024).toFixed(1)} KB` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleShareBackup(f)}
                        title="Open / Share"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleRestoreBackup(f)}
                        title="Restore (merge)"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                      >
                        <Upload className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteBackup(f)}
                        title="Delete"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
              {backupsDir && (
                <p className="text-[10px] text-muted-foreground pt-2 border-t border-border/40 break-all">
                  Saved in: {backupsDir}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Platform Management */}
      <div>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Platforms</h2>
          {platforms.length >= 2 && (
            <Dialog open={mergeDialogOpen} onOpenChange={setMergeDialogOpen}>
              <DialogTrigger asChild>
                <button className="text-xs text-primary font-medium flex items-center gap-1 hover:underline">
                  <Merge className="h-3 w-3" /> Merge
                </button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Merge Platforms</DialogTitle>
                </DialogHeader>
                <p className="text-xs text-muted-foreground">Move all entries from one platform to another, then delete the source.</p>
                <div className="space-y-3 mt-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Merge from (will be deleted)</Label>
                    <Select value={mergeSource} onValueChange={setMergeSource}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Select source" />
                      </SelectTrigger>
                      <SelectContent>
                        {platforms.filter(p => String(p.id) !== mergeTarget).map(p => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Merge into (will keep)</Label>
                    <Select value={mergeTarget} onValueChange={setMergeTarget}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Select target" />
                      </SelectTrigger>
                      <SelectContent>
                        {platforms.filter(p => String(p.id) !== mergeSource).map(p => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={handleMerge} className="w-full" disabled={!mergeSource || !mergeTarget}>
                    <Merge className="h-4 w-4 mr-2" /> Merge Platforms
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4 space-y-2">
            {platforms.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-1.5">
                {editingPlatform?.id === p.id ? (
                  <div className="flex gap-2 flex-1">
                    <Input
                      value={editingPlatform.name}
                      onChange={(e) => setEditingPlatform({ ...editingPlatform, name: e.target.value })}
                      className="h-8 text-sm flex-1"
                      autoFocus
                      onKeyDown={(e) => e.key === 'Enter' && handleRenamePlatform()}
                    />
                    <Button size="sm" className="h-8" onClick={handleRenamePlatform}>Save</Button>
                    <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingPlatform(null)}>Cancel</Button>
                  </div>
                ) : (
                  <>
                    <span className="text-sm">{p.name}</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setEditingPlatform({ id: p.id!, name: p.name })}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => openDeletePlatform(p.id!, p.name)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
            {platforms.length === 0 && (
              <div className="flex flex-col items-center text-center py-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary/70 mb-2">
                  <Tv className="h-4 w-4 text-muted-foreground" />
                </div>
                <p className="text-xs font-medium">No platforms yet</p>
                <p className="text-[11px] text-muted-foreground">Add one from the entry form</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Delete platform confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete platform "{deleteTarget?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && deleteTarget.count > 0
                ? `${deleteTarget.count} entr${deleteTarget.count === 1 ? 'y is' : 'ies are'} currently using this platform. Choose what to do with them:`
                : 'No entries are currently linked to this platform.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteTarget && deleteTarget.count > 0 && (
            <div className="space-y-2">
              <Label className="text-xs">Reassign linked entries</Label>
              <Select value={reassignTo} onValueChange={setReassignTo}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__clear__">Clear platform (leave empty)</SelectItem>
                  {platforms
                    .filter((p) => p.id !== deleteTarget.id)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.name}>
                        Move to "{p.name}"
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeletePlatform}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete backup confirmation */}
      <AlertDialog open={!!deleteBackup} onOpenChange={(o) => !o && setDeleteBackup(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this backup?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteBackup?.name} will be permanently removed from your device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteBackup}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <p className="text-xs text-muted-foreground text-center mt-8">SeriesTracker v2.1 — 100% Offline</p>

      {/* ─── Import preview / diff ─── */}
      <AlertDialog open={!!importPreview} onOpenChange={(o) => !o && !importApplying && setImportPreview(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Review import</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left">
                <p className="text-xs text-muted-foreground">
                  Backup from {importPreview ? new Date(importPreview.exportedAt).toLocaleDateString() : ''} · format v{importPreview?.version}
                </p>
                <div className="rounded-lg border border-border/60 bg-secondary/40 p-3 space-y-2 text-sm">
                  <div className="flex justify-between"><span>New entries</span><span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">+{importPreview?.newEntries ?? 0}</span></div>
                  <div className="flex justify-between"><span>Duplicates {importMode === 'merge' ? '(will be skipped)' : '(will be overwritten)'}</span><span className="font-semibold tabular-nums">{importPreview?.duplicateEntries ?? 0}</span></div>
                  <div className="h-px bg-border/60" />
                  <div className="flex justify-between"><span>New platforms</span><span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">+{importPreview?.newPlatforms ?? 0}</span></div>
                  <div className="flex justify-between text-xs text-muted-foreground"><span>Already on this device</span><span className="tabular-nums">{importPreview?.existingEntryCount ?? 0} entries · {importPreview?.existingPlatformCount ?? 0} platforms</span></div>
                </div>
                {importMode === 'replace' && (
                  <p className="text-xs text-destructive font-medium">
                    Replace mode will erase your {importPreview?.existingEntryCount ?? 0} existing entries before importing. This cannot be undone.
                  </p>
                )}
                {importPreview?.warnings.map((w, i) => (
                  <p key={i} className="text-xs text-amber-600 dark:text-amber-400">{w}</p>
                ))}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={importApplying}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmApplyImport(); }}
              disabled={importApplying}
            >
              {importApplying ? 'Importing…' : (importMode === 'replace' ? 'Replace and import' : 'Import')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
