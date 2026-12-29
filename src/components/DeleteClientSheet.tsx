import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import type { Client } from '../db/db';
import { clientDataCounts, deleteClient } from '../db/clients';
import { lastBackupAt } from '../lib/backup';
import { Sheet } from './Sheet';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Confirms deleting an archived client for good, saying exactly what goes with them. */
export function DeleteClientSheet({ client, onCancel, onDeleted }: { client: Client; onCancel: () => void; onDeleted: () => void }) {
  const counts = useLiveQuery(() => clientDataCounts(client.id), [client.id]);
  const [error, setError] = useState('');
  const backup = lastBackupAt();
  const parts = counts
    ? [
        plural(counts.programs, 'program'),
        plural(counts.sessions, 'session'),
        plural(counts.photos, 'photo'),
        plural(counts.todos, 'to-do'),
        plural(counts.homework, 'homework item'),
      ]
    : [];

  return (
    <Sheet
      title={`Delete ${client.name}?`}
      onCancel={onCancel}
      onSubmit={async () => {
        try {
          await deleteClient(client.id);
          onDeleted();
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      <p>
        {client.name} and everything of theirs will be deleted from this iPad
        {counts ? <>: {parts.slice(0, -1).join(', ')} and {parts[parts.length - 1]}.</> : '.'} They are also taken off day
        lists and saved groups.
      </p>
      <p>
        <strong>This can’t be undone.</strong>{' '}
        {backup
          ? `A backup made before now (last: ${new Date(backup).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}) still has them.`
          : 'To keep a copy, export a backup in Settings first.'}
      </p>
      {error && <p className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onCancel} autoFocus>
          Cancel
        </button>
        <button type="submit" className="btn btn-danger" disabled={!counts}>
          Delete forever
        </button>
      </div>
    </Sheet>
  );
}
