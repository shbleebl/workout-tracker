import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { addToGroupSession, defaultProgramFor, finishGroupSession, listGroupMembers } from '../db/groupSessions';
import { listClients } from '../db/clients';
import { listPrograms } from '../db/programs';
import { activeSession, progress } from '../db/sessions';
import { RestBar } from '../components/RestBar';
import { Sheet } from '../components/Sheet';
import { useWakeLock } from '../lib/wakeLock';
import { navigate } from '../lib/route';
import { SessionScreen, type GroupMode } from './SessionScreen';

/** Adds someone who arrived late: pick the client, then their program. */
function AddPersonSheet({ groupSessionId, exclude, onAdded, onCancel }: { groupSessionId: string; exclude: string[]; onAdded: (clientId: string) => void; onCancel: () => void }) {
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState<string | null>(null);
  const [programId, setProgramId] = useState('');
  const [error, setError] = useState('');
  const clients = useLiveQuery(async () => {
    const list = await listClients({ archived: false, search });
    const out = [];
    for (const c of list) if (!exclude.includes(c.id)) out.push({ ...c, busy: !!(await activeSession(c.id)) });
    return out;
  }, [search, exclude.join()]);
  const programs = useLiveQuery(async () => (clientId ? listPrograms(clientId) : []), [clientId]);
  useEffect(() => {
    if (clientId) void defaultProgramFor(clientId).then((p) => setProgramId(p ?? ''));
  }, [clientId]);
  const picked = clients?.find((c) => c.id === clientId);

  return (
    <Sheet
      title="Add person"
      wide
      onCancel={onCancel}
      onSubmit={async () => {
        if (!clientId || !programId) return;
        try {
          await addToGroupSession(groupSessionId, { clientId, programId });
          onAdded(clientId);
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      {!picked ? (
        <>
          <input className="search" type="search" placeholder="Search clients" aria-label="Search clients" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="list pick-list">
            {clients?.map((c) => (
              <li key={c.id}>
                <button type="button" className="list-row" disabled={c.busy} onClick={() => setClientId(c.id)}>
                  <span className="list-title">{c.name}</span>
                  {c.busy && <span className="list-sub">Already has a session in progress</span>}
                </button>
              </li>
            ))}
          </ul>
          {clients?.length === 0 && <p className="muted">No other clients to add.</p>}
        </>
      ) : (
        <>
          <p className="list-title">{picked.name}</p>
          {programs && programs.length === 0 ? (
            <p className="muted">{picked.name} has no programs yet. Add one on their page first.</p>
          ) : (
            <label className="field">
              <span>Program</span>
              <select className="program-select" value={programId} onChange={(e) => setProgramId(e.target.value)}>
                {programs?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      {error && <p className="error">{error}</p>}
      <div className="sheet-actions">
        {picked && (
          <button type="button" className="btn push-left" onClick={() => setClientId(null)}>
            ‹ Someone else
          </button>
        )}
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!picked || !programId}>
          Add to session
        </button>
      </div>
    </Sheet>
  );
}

export function GroupSessionScreen({ id, clientId }: { id: string; clientId?: string }) {
  const members = useLiveQuery(() => listGroupMembers(id), [id]);
  const names = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c.name])), []);
  const [restSuggestion, setRestSuggestion] = useState({ seconds: 0, key: 0 });
  const [adding, setAdding] = useState(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const stripRef = useRef<HTMLDivElement>(null);

  const allFinished = !!members && members.length > 0 && members.every((m) => m.finishedAt !== null);
  useWakeLock(!!members && !allFinished);

  const current = members?.find((m) => m.clientId === clientId) ?? members?.[0];
  const select = (cid: string) => window.location.replace(`#/group/${encodeURIComponent(id)}/${encodeURIComponent(cid)}`);

  // Keep the selected name visible in the strip.
  useEffect(() => {
    stripRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [current?.id]);

  const group: GroupMode = useMemo(
    () => ({
      onRest: (seconds) => setRestSuggestion((r) => ({ seconds, key: r.key + 1 })),
      onRegisterFlush: (f) => {
        flushRef.current = f;
      },
      onRemoved: () => {},
    }),
    [],
  );

  const finishAll = useCallback(async () => {
    await flushRef.current();
    await finishGroupSession(id);
    navigate({ name: 'today' });
  }, [id]);

  if (members === undefined) return null;
  if (members.length === 0) {
    return (
      <section>
        <button className="btn btn-back" onClick={() => navigate({ name: 'today' })}>
          ‹ Today
        </button>
        <p className="muted empty">This group session has no one in it any more.</p>
      </section>
    );
  }

  const name = members[0].groupName || 'Group';
  const started = new Date(Math.min(...members.map((m) => m.startedAt))).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const finishButton = (block?: boolean) =>
    allFinished ? (
      <button className={`btn btn-primary ${block ? 'btn-block btn-finish' : ''}`} onClick={() => navigate({ name: 'today' })}>
        Done
      </button>
    ) : (
      <button className={`btn btn-primary ${block ? 'btn-block btn-finish' : ''}`} onClick={finishAll}>
        Finish group session
      </button>
    );

  return (
    <section className="session group-session">
      <button className="btn btn-back" onClick={() => navigate({ name: 'today' })}>
        ‹ Today
      </button>
      <div className="screen-header">
        <div>
          <h1>{name}</h1>
          <p className="muted session-sub">
            Started {started} · {members.length} {members.length === 1 ? 'person' : 'people'}
            {allFinished && ' · Finished'}
          </p>
        </div>
        <div className="header-actions">{finishButton()}</div>
      </div>

      <div className="name-strip" role="tablist" aria-label="People" ref={stripRef}>
        {members.map((m) => {
          const p = progress(m);
          const complete = m.finishedAt !== null || (p.total > 0 && p.done === p.total);
          const who = names?.get(m.clientId) ?? 'Client';
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={m.id === current?.id}
              className={`name-tab ${m.id === current?.id ? 'active' : ''} ${complete ? 'complete' : ''}`}
              onClick={() => select(m.clientId)}
            >
              <span className="name-tab-name">
                {complete && '✓ '}
                {who}
              </span>
              <span className="name-tab-progress">{m.finishedAt !== null ? 'Finished' : `${p.done}/${p.total}`}</span>
            </button>
          );
        })}
        {!allFinished && (
          <button className="name-tab name-tab-add" onClick={() => setAdding(true)}>
            + Person
          </button>
        )}
      </div>

      {current && (
        <div role="tabpanel" aria-label={names?.get(current.clientId) ?? 'Client'}>
          <SessionScreen key={current.id} clientId={current.clientId} sessionId={current.id} group={group} />
        </div>
      )}

      {finishButton(true)}

      <RestBar sessionId={id} suggested={restSuggestion} />

      {adding && (
        <AddPersonSheet
          groupSessionId={id}
          exclude={members.map((m) => m.clientId)}
          onCancel={() => setAdding(false)}
          onAdded={(cid) => {
            setAdding(false);
            select(cid);
          }}
        />
      )}
    </section>
  );
}
