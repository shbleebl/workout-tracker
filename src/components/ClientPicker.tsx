import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listClients } from '../db/clients';

/** A searchable list of clients with a tick box each. Archived clients are left out. */
export function ClientPicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const [search, setSearch] = useState('');
  const clients = useLiveQuery(() => listClients({ archived: false, search }), [search]);
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="client-picker">
      <input
        className="search"
        type="search"
        placeholder="Search clients"
        aria-label="Search clients"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <p className="muted picker-count">{selected.length} selected</p>
      {clients && clients.length === 0 && <p className="muted">{search ? 'No matching clients.' : 'No clients yet. Add them on the Clients tab.'}</p>}
      <ul className="list pick-list">
        {clients?.map((c) => {
          const on = selected.includes(c.id);
          return (
            <li key={c.id}>
              <button type="button" role="checkbox" aria-checked={on} className={`list-row pick-row ${on ? 'picked' : ''}`} onClick={() => toggle(c.id)}>
                <span className="pick-box" aria-hidden>
                  {on ? '✓' : ''}
                </span>
                <span className="list-title">{c.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
