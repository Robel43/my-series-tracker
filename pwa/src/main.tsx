import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, importLegacyBackup, exportFoundation, getOriginalBackup } from './db.mjs';
import { inspectLegacyBackup, MIGRATION_LIMIT } from './migration.mjs';
import { registerOfflineWorker } from './sw';
import './utility.css';

type Plan = Awaited<ReturnType<typeof inspectLegacyBackup>>;
const download = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function App() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [offline, setOffline] = useState('Checking offline capability…');
  const [update, setUpdate] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const migration = useLiveQuery(() => db.table('migrations').toArray(), []);
  const count = useLiveQuery(() => db.table('entries').count(), []);
  useEffect(() => { void registerOfflineWorker(action => setUpdate(() => action), setOffline); }, []);
  async function choose(file?: File) {
    if (!file || locked.current) return;
    locked.current = true; setBusy(true); setError(''); setStatus(''); setPlan(null);
    try {
      if (file.size > MIGRATION_LIMIT) throw new Error('This backup is too large for the migration utility.');
      const original = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
      setPlan(await inspectLegacyBackup(original));
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to read backup'); }
    finally { locked.current = false; setBusy(false); if (fileInput.current) fileInput.current.value = ''; }
  }
  async function confirm() {
    if (!plan || locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const result = await importLegacyBackup(db, plan.originalText);
      setStatus(result.alreadyImported ? 'This exact backup was already imported. No duplicates added.' : 'Migration completed. All ' + result.summary.entries + ' source entries retained. Your original backup is also stored here.');
      setPlan(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed; existing data was not replaced.'); }
    finally { locked.current = false; setBusy(false); }
  }
  async function exportFile(original: boolean) {
    try {
      const value = original ? await getOriginalBackup() : await exportFoundation();
      if (!value) { setError('No original backup has been imported.'); return; }
      download(value, original ? 'seriestracker-original-backup.json' : 'seriestracker-foundation-backup.json');
    } catch { setError('Could not export. Keep your original file safe.'); }
  }
  return <main>
    <header><h1>SeriesTracker</h1><p>Phase 1 · Data migration utility</p></header>
    <p>Private local storage. This is a technical preview, not the approved app design. Your installed Android app is not changed.</p>
    <section aria-labelledby="storage"><h2 id="storage">Local library</h2>
      <p data-testid="entry-count">{count === undefined ? 'Loading…' : count + ' titles stored'}</p>
      <p role="status">{offline}</p>
      {update && <button disabled={busy} onClick={update}>Apply available update</button>}
      {migration && migration.length > 0 && <><p>Original migration file retained.</p><button onClick={() => exportFile(true)}>Download original backup</button><button onClick={() => exportFile(false)}>Export foundation data</button></>}
    </section>
    <section aria-labelledby="migrate"><h2 id="migrate">Import existing library</h2>
      <p>Select your existing JSON backup. Review the counts before importing. Import is enabled only in an empty foundation library; no destructive replace or merge.</p>
      <label htmlFor="backup-file">Choose JSON backup</label>
      <input ref={fileInput} type="file" id="backup-file" accept=".json,application/json" disabled={busy} onChange={e => void choose(e.target.files?.[0])}/>
      {plan && <div data-testid="import-preview">
        <h3>Migration preview</h3>
        <dl><dt>Backup version</dt><dd>{plan.summary.version}</dd><dt>Titles</dt><dd>{plan.summary.entries}</dd><dt>Movies</dt><dd>{plan.summary.movies}</dd><dt>Series</dt><dd>{plan.summary.series}</dd><dt>Platforms</dt><dd>{plan.summary.platforms}</dd><dt>Collections</dt><dd>{plan.summary.collections}</dd><dt>Weekly reminders</dt><dd>{plan.summary.reminderEntries}</dd></dl>
        {plan.warnings.length > 0 && <ul>{plan.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>}
        <p>Episode progress is preserved as recorded; individual watch dates are not invented.</p>
        <button onClick={confirm} disabled={busy}>Confirm migration</button><button onClick={() => setPlan(null)} disabled={busy}>Cancel</button>
      </div>}
    </section>
    {status && <p data-testid="migration-status" role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
    <footer><small>Keep an independent JSON backup. Never clear site data to update the PWA.</small></footer>
  </main>;
}
function start() {
  const el = document.getElementById('root');
  if (el) createRoot(el).render(<App />);
}
start();
