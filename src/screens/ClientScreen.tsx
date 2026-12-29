import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getClient, setArchived, updateClient } from '../db/clients';
import { DeleteClientSheet } from '../components/DeleteClientSheet';
import { createProgram, listPrograms } from '../db/programs';
import { ImportProgramsButton, ShareProgramsSheet } from '../components/ProgramSharing';
import { LeaderboardSwitch } from '../components/LeaderboardMembers';
import { SnapshotSheet } from '../components/SnapshotSheet';
import { NoteAlerts } from '../components/NoteAlerts';
import { ClientForm } from '../components/ClientForm';
import { ClientCalendar } from '../components/ClientCalendar';
import { ClientPhotos } from '../components/ClientPhotos';
import { NameSheet, Sheet } from '../components/Sheet';
import { listSessions, progress, startSession } from '../db/sessions';
import { clientBack, navigate, sessionRoute } from '../lib/route';

export function ClientScreen({ id }: { id: string }) {
  // null = looked it up and it doesn't exist; undefined = still loading
  const client = useLiveQuery(async () => (await getClient(id)) ?? null, [id]);
  const programs = useLiveQuery(() => listPrograms(id), [id]);
  const [editing, setEditing] = useState(false);
  const [creatingProgram, setCreatingProgram] = useState(false);
  const [choosingProgram, setChoosingProgram] = useState(false);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const sessions = useLiveQuery(() => listSessions(id), [id]);

  if (client === undefined) return null;

  const back = (
    <button className="btn btn-back" onClick={() => navigate({ name: clientBack() })}>
      ‹ {clientBack() === 'today' ? 'Today' : 'Clients'}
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
  const active = sessions?.find((s) => s.finishedAt === null);
  const past = (sessions ?? []).filter((s) => s.finishedAt !== null);
  const shownPast = showAllSessions ? past : past.slice(0, 5);

  async function start(programId: string) {
    const s = await startSession(client!.id, programId);
    setChoosingProgram(false);
    navigate({ name: 'session', clientId: client!.id, sessionId: s.id });
  }
  const openSession = (sessionId: string) => navigate({ name: 'session', clientId: client.id, sessionId });
  const shortDate = (t: number) =>
    new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <section>
      {back}
      {archived && (
        <div className="notice">
          <span>This client is archived and hidden from the client list.</span>
          <button className="btn btn-danger-outline" onClick={() => setDeleting(true)}>
            Delete client
          </button>
          <button className="btn btn-primary" onClick={() => setArchived(client.id, false)}>
            Restore
          </button>
        </div>
      )}
      {deleting && (
        <DeleteClientSheet
          client={client}
          onCancel={() => setDeleting(false)}
          onDeleted={() => navigate({ name: 'clients' })}
        />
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

      <NoteAlerts sessions={sessions ?? []} />

      {active ? (
        <div className="notice notice-session">
          <span>
            <strong>Session in progress:</strong> {active.groupName ? `${active.groupName} · ` : ''}
            {active.programName}, started{' '}
            {new Date(active.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
          </span>
          <button className="btn btn-primary" onClick={() => navigate(sessionRoute(active))}>
            Resume
          </button>
        </div>
      ) : (
        programs && (
          <button
            className="btn btn-primary btn-block btn-start"
            disabled={programs.length === 0}
            onClick={() => (programs.length === 1 ? start(programs[0].id) : setChoosingProgram(true))}
          >
            {programs.length === 0 ? 'Add a program to start a session' : 'Start session'}
          </button>
        )
      )}

      {client.notes && (
        <div className="card">
          <h2>Notes</h2>
          <p className="notes">{client.notes}</p>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2>Programs</h2>
          <div className="header-actions">
            <ImportProgramsButton clientId={client.id} clientName={client.name} />
            <button className="btn" disabled={!programs?.length} onClick={() => setSharing(true)}>
              Share
            </button>
            <button className="btn btn-primary" onClick={() => setCreatingProgram(true)}>
              + New program
            </button>
          </div>
        </div>
        {sharing && programs && <ShareProgramsSheet programs={programs} onClose={() => setSharing(false)} />}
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

      <div className="card">
        <div className="card-header">
          <h2>Calendar</h2>
          <button className="btn" onClick={() => setSnapshotting(true)}>
            Monthly snapshot
          </button>
        </div>
        {snapshotting && <SnapshotSheet client={client} onClose={() => setSnapshotting(false)} />}
        <ClientCalendar key={client.id} clientId={client.id} sessions={past} onOpen={openSession} />
      </div>

      <div className="card">
        <h2>Past sessions</h2>
        {past.length === 0 ? (
          <p className="muted">No sessions yet.</p>
        ) : (
          <ul className="list">
            {shownPast.map((s) => {
              const p = progress(s);
              return (
                <li key={s.id}>
                  <button className="list-row" onClick={() => openSession(s.id)}>
                    <span className="list-title">{shortDate(s.startedAt)}</span>
                    <span className="list-sub">
                      {s.groupName ? `${s.groupName} · ` : ''}
                      {s.programName} · {p.done} of {p.total} sets
                      {s.notes ? ` · ${s.notes}` : ''}
                    </span>
                    <span className="chevron" aria-hidden>
                      ›
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {past.length > 5 && (
          <button className="btn btn-block" onClick={() => setShowAllSessions(!showAllSessions)}>
            {showAllSessions ? 'Show fewer' : `Show all ${past.length} sessions`}
          </button>
        )}
      </div>

      <div className="card">
        <h2>Leaderboard</h2>
        <LeaderboardSwitch client={client} label="On the leaderboard" />
      </div>

      <ClientPhotos clientId={client.id} />

      {choosingProgram && programs && (
        <Sheet title="Start session" onCancel={() => setChoosingProgram(false)}>
          <p className="muted hint">Which program?</p>
          <div className="choice-list">
            {programs.map((p) => (
              <button key={p.id} type="button" className="btn choice-btn" onClick={() => start(p.id)}>
                <span className="list-title">{p.name}</span>
                <span className="list-sub">
                  {p.exerciseCount} exercise{p.exerciseCount === 1 ? '' : 's'}
                </span>
              </button>
            ))}
          </div>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setChoosingProgram(false)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}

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
