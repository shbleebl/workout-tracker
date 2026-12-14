import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addClient, countArchived, listClients } from '../db/clients';
import { ClientForm } from '../components/ClientForm';
import { navigate } from '../lib/route';

export function ClientsScreen() {
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);

  // useLiveQuery re-runs the query whenever the data changes, so the list
  // updates by itself after adding, editing or archiving.
  const clients = useLiveQuery(() => listClients({ archived: showArchived, search }), [showArchived, search]);
  const archivedCount = useLiveQuery(countArchived, []) ?? 0;

  return (
    <section>
      <div className="screen-header">
        <h1>{showArchived ? 'Archived clients' : 'Clients'}</h1>
        {!showArchived && (
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            + Add client
          </button>
        )}
      </div>

      <div className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search clients"
        />
        {(showArchived || archivedCount > 0) && (
          <button className="btn" onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Show active' : `Archived (${archivedCount})`}
          </button>
        )}
      </div>

      {clients === undefined ? null : clients.length === 0 ? (
        <p className="muted empty">
          {search
            ? 'No clients match that search.'
            : showArchived
              ? 'No archived clients.'
              : 'No clients yet. Tap “Add client” to add your first one.'}
        </p>
      ) : (
        <ul className="list">
          {clients.map((c) => (
            <li key={c.id}>
              <button className="list-row" onClick={() => navigate({ name: 'client', id: c.id })}>
                <span className="list-title">{c.name}</span>
                {c.notes && <span className="list-sub">{c.notes}</span>}
                <span className="chevron" aria-hidden>
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <ClientForm
          title="Add client"
          onCancel={() => setAdding(false)}
          onSave={async (input) => {
            const c = await addClient(input);
            setAdding(false);
            setSearch('');
            navigate({ name: 'client', id: c.id });
          }}
        />
      )}
    </section>
  );
}
