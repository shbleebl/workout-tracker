import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getClient, setArchived, updateClient } from '../db/clients';
import { createProgram, listPrograms } from '../db/programs';
import { ClientForm } from '../components/ClientForm';
import { NameSheet } from '../components/Sheet';
import { navigate } from '../lib/route';

export function ClientScreen({ id }: { id: string }) {
  // null = looked it up and it doesn't exist; undefined = still loading
  const client = useLiveQuery(async () => (await getClient(id)) ?? null, [id]);
  const programs = useLiveQuery(() => listPrograms(id), [id]);
  const [editing, setEditing] = useState(false);
  const [creatingProgram, setCreatingProgram] = useState(false);

  if (client === undefined) return null;

  const back = (
    <button className="btn btn-back" onClick={() => navigate({ name: 'clients' })}>
      ‹ Clients
    </button>
  );

  if (client === null) {
    return (
      <section>
        {back}
        <p className="muted empty">This client no longer exists.</p>
      </section>
    );
  }

  const archived = client.archived === 1;

  return (
    <section>
      {back}
      {archived && (
        <div className="notice">
          <span>This client is archived and hidden from the client list.</span>
          <button className="btn btn-primary" onClick={() => setArchived(client.id, false)}>
            Restore
          </button>
        </div>
      )}
      <div className="screen-header">
        <h1>{client.name}</h1>
        <div className="header-actions">
          <button className="btn" onClick={() => setEditing(true)}>
            Edit
          </button>
          {!archived && (
            <button className="btn" onClick={() => setArchived(client.id, true)}>
              Archive
            </button>
          )}
        </div>
      </div>

      {client.notes && (
        <div className="card">
          <h2>Notes</h2>
          <p className="notes">{client.notes}</p>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2>Programs</h2>
          <button className="btn btn-primary" onClick={() => setCreatingProgram(true)}>
            + New program
          </button>
        </div>
        {programs && programs.length === 0 && <p className="muted">No programs yet.</p>}
        {programs && programs.length > 0 && (
          <ul className="list">
            {programs.map((p) => (
              <li key={p.id}>
                <button
                  className="list-row"
                  onClick={() => navigate({ name: 'program', clientId: client.id, programId: p.id })}
                >
                  <span className="list-title">{p.name}</span>
                  <span className="list-sub">
                    {p.exerciseCount} exercise{p.exerciseCount === 1 ? '' : 's'}
                  </span>
                  <span className="chevron" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {creatingProgram && (
        <NameSheet
          title="New program"
          label="Program name"
          placeholder="e.g. Day A, Upper body"
          onCancel={() => setCreatingProgram(false)}
          onSave={async (name) => {
            const p = await createProgram(client.id, name);
            setCreatingProgram(false);
            navigate({ name: 'program', clientId: client.id, programId: p.id });
          }}
        />
      )}

      {editing && (
        <ClientForm
          title="Edit client"
          initial={client}
          onCancel={() => setEditing(false)}
          onSave={async (input) => {
            await updateClient(client.id, input);
            setEditing(false);
          }}
        />
      )}
    </section>
  );
}
