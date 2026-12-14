import { useRef, useState } from 'react';
import {
  backupFileName,
  collectData,
  lastBackupAt,
  makeBackupZip,
  readBackupZip,
  rememberBackup,
  restoreData,
  saveFile,
  summarize,
  type BackupData,
  type BackupSummary,
} from '../lib/backup';
import { formatBytes } from '../lib/storage';
import { ConfirmSheet } from './Sheet';

const when = (t: number) =>
  new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const describe = (s: BackupSummary) => `${plural(s.clients, 'client')}, ${plural(s.sessions, 'session')}, ${plural(s.photos, 'photo')}`;

export function BackupCard() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'' | 'export' | 'import'>('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [last, setLast] = useState(lastBackupAt);
  const [pending, setPending] = useState<{ data: BackupData; summary: BackupSummary } | null>(null);

  async function exportBackup() {
    setError('');
    setMessage('');
    setBusy('export');
    try {
      const now = Date.now();
      const data = await collectData();
      const bytes = await makeBackupZip(data, now);
      const saved = await saveFile(bytes, backupFileName(now));
      if (saved) {
        rememberBackup(now);
        setLast(now);
        setMessage(`Backup made: ${describe(summarize(data, now))} (${formatBytes(bytes.length)}).`);
      }
    } catch {
      setError('The backup couldn’t be made. Try again.');
    } finally {
      setBusy('');
    }
  }

  async function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    setBusy('import');
    try {
      const { data, exportedAt } = await readBackupZip(new Uint8Array(await file.arrayBuffer()));
      setPending({ data, summary: summarize(data, exportedAt) });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="card">
      <h2>Backup</h2>
      <p className="muted">
        Saves all clients, programs, sessions, to-dos and photos into one .zip file. Keep it in Files or iCloud Drive, off this iPad.
      </p>
      <p className="backup-last">{last ? `Last backup: ${when(last)}` : 'No backup made on this iPad yet.'}</p>
      <div className="add-row">
        <button className="btn btn-primary" disabled={!!busy} onClick={exportBackup}>
          {busy === 'export' ? 'Preparing backup…' : 'Export backup'}
        </button>
        <button className="btn" disabled={!!busy} onClick={() => fileInput.current?.click()}>
          {busy === 'import' ? 'Reading backup…' : 'Import backup'}
        </button>
      </div>
      <input ref={fileInput} type="file" accept=".zip,application/zip" hidden aria-label="Backup file" onChange={picked} />
      {message && (
        <p className="backup-ok" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {pending && (
        <ConfirmSheet
          title="Replace everything with this backup?"
          message={`Backup from ${when(pending.summary.exportedAt)}: ${describe(pending.summary)}. Everything now on this iPad will be replaced by it. If you might need what’s here now, cancel and export a backup first.`}
          confirmLabel="Replace with backup"
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            const { data, summary } = pending;
            setPending(null);
            setBusy('import');
            try {
              await restoreData(data);
              setMessage(`Restored the backup from ${when(summary.exportedAt)}: ${describe(summary)}.`);
            } catch {
              setError('The backup couldn’t be restored. Nothing was changed.');
            } finally {
              setBusy('');
            }
          }}
        />
      )}
    </div>
  );
}
