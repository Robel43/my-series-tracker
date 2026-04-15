import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTheme } from '@/hooks/useTheme';
import { db } from '@/db/database';
import { renamePlatform, deletePlatform } from '@/services/platformsService';
import { exportData, importData, downloadJson, triggerFileInput, type ImportMode } from '@/services/exportImportService';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Sun, Moon, Monitor, Download, Upload, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const platforms = useLiveQuery(() => db.platforms.toArray()) ?? [];
  const [editingPlatform, setEditingPlatform] = useState<{ id: number; name: string } | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const handleExport = async () => {
    try {
      const data = await exportData();
      const date = new Date().toISOString().split('T')[0];
      downloadJson(data, `seriestracker-backup-${date}.json`);
      toast.success('Data exported successfully');
    } catch {
      toast.error('Export failed');
    }
  };

  const handleImport = () => {
    triggerFileInput(async (content) => {
      try {
        const result = await importData(content, importMode);
        toast.success(`Imported ${result.entriesImported} entries, ${result.platformsImported} platforms`);
        if (result.errors.length > 0) {
          toast.warning(`${result.errors.length} items skipped`);
        }
        setImportDialogOpen(false);
      } catch (err: any) {
        toast.error(err.message || 'Import failed');
      }
    });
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

  const handleDeletePlatform = async (id: number, name: string) => {
    if (!confirm(`Delete "${name}"? Entries using it will have their platform cleared.`)) return;
    try {
      await deletePlatform(id);
      toast.success('Platform deleted');
    } catch {
      toast.error('Delete failed');
    }
  };

  return (
    <div className="px-4 pb-24 pt-6 space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* Appearance */}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {theme === 'dark' ? <Moon className="h-5 w-5 text-primary" /> : theme === 'light' ? <Sun className="h-5 w-5 text-primary" /> : <Monitor className="h-5 w-5 text-primary" />}
              <Label className="text-sm font-medium">Appearance</Label>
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
        </CardContent>
      </Card>

      {/* Data Management */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Data Management</h2>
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

      {/* Platform Management */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Platforms</h2>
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
                        onClick={() => handleDeletePlatform(p.id!, p.name)}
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
              <p className="text-xs text-muted-foreground text-center py-2">No platforms</p>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted-foreground text-center mt-8">SeriesTracker v2.0 — 100% Offline</p>
    </div>
  );
}
