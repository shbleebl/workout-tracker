import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { listPrograms } from '../db/programs';
import { activeSession } from '../db/sessions';
import { defaultProgramFor, startGroupSession, type GroupPick } from '../db/groupSessions';
import { Sheet } from './Sheet';

interface Person {
  clientId: string;
  name: string;
  programs: { id: string; name: string }[];
  busy: boolean; // already has a session in progress
  defaultProgram: string | null;
}

async function loadPeople(clientIds: string[]): Promise<Person[]> {
  return Promise.all(
    clientIds.map(async (clientId) => {
      const [client, programs, active, defaultProgram] = await Promise.all([
        db.clients.get(clientId),
        listPrograms(clientId),
        activeSession(clientId),
        defaultProgramFor(clientId),
      ]);
      return {
        clientId,
        name: client?.name ?? 'Unknown client',
        programs: programs.map((p) => ({ id: p.id, name: p.name })),
        busy: !!active,
        defaultProgram,
      };
    }),
  );
}

/** Pick who's here and each person's program, then start the group session. */
export function StartGroupSheet({
  name,
  clientIds,
  onStarted,
  onCancel,
}: {
  name: string;
  clientIds: string[];
  onStarted: (groupSessionId: string) => void;
  onCancel: () => void;
}) {
  const people = useLiveQuery(() => loadPeople(clientIds), [clientIds.join()]);
  // clientId -> chosen programId ('' = not coming)
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  // Once loaded: everyone who can train is ticked, on their usual program.
  useEffect(() => {
    if (!people) return;
    setPicks((current) => {
      if (Object.keys(current).length) return current;
      return Object.fromEntries(people.map((p) => [p.clientId, !p.busy && p.defaultProgram ? p.defaultProgram : '']));
    });
  }, [people]);

  const chosen: GroupPick[] = (people ?? []).filter((p) => picks[p.clientId]).map((p) => ({ clientId: p.clientId, programId: picks[p.clientId] }));
  const lastProgram: Record<string, string> = {};
  for (const p of people ?? []) if (p.defaultProgram) lastProgram[p.clientId] = p.defaultProgram;

  return (
    <Sheet
      title={`Start ${name}`}
      wide
      onCancel={onCancel}
      onSubmit={async () => {
        setError('');
        setStarting(true);
        try {
          onStarted(await startGroupSession(name, chosen));
        } catch (e) {
          setError((e as Error).message);
          setStarting(false);
        }
      }}
    >
      <p className="muted hint">Untick anyone who isn’t here. Each person logs their own program.</p>
      <ul className="list start-group-list">
        {people?.map((p) => {
          const on = !!picks[p.clientId];
          const blocked = p.busy || p.programs.length === 0;
          return (
            <li key={p.clientId} className="start-person">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={`${p.name} is here`}
                disabled={blocked}
                className={`pick-box-btn ${on ? 'picked' : ''}`}
                onClick={() => setPicks((x) => ({ ...x, [p.clientId]: on ? '' : (lastProgram[p.clientId] ?? p.programs[0].id) }))}
              >
                <span className="pick-box" aria-hidden>
                  {on ? '✓' : ''}
                </span>
              </button>
              <span className="start-person-name">
                <span className="list-title">{p.name}</span>
                {p.busy && <span className="list-sub">Already has a session in progress</span>}
                {!p.busy && p.programs.length === 0 && <span className="list-sub">No programs yet: add one on their page</span>}
              </span>
              {!blocked && (
                <select
                  className="program-select"
                  aria-label={`${p.name} program`}
                  value={picks[p.clientId] || lastProgram[p.clientId] || p.programs[0].id}
                  onChange={(e) => setPicks((x) => ({ ...x, [p.clientId]: e.target.value }))}
                >
                  {p.programs.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={chosen.length === 0 || starting}>
          {chosen.length === 0 ? 'Start session' : `Start session (${chosen.length} ${chosen.length === 1 ? 'person' : 'people'})`}
        </button>
      </div>
    </Sheet>
  );
}
