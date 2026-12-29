import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Session, SessionEntry, SetLog } from '../db/db';
import { exerciseHistory, formatHistoryDate } from '../lib/history';
import { getClient } from '../db/clients';
import { ClientCalendar } from '../components/ClientCalendar';
import { SinceLastTime } from '../components/SinceLastTime';
import { NoteAlerts } from '../components/NoteAlerts';
import { ExerciseNotesSheet } from '../components/ExerciseNotesSheet';
import {
  addExerciseToSession,
  addExerciseToSessionSuperset,
  addSupersetToSession,
  removeSupersetFromSession,
  roundsOf,
  updateSessionSuperset,
  addRound,
  addSet,
  deleteSession,
  finishSession,
  getSession,
  listSessions,
  progress,
  removeRound,
  removeSet,
  setEntryNotes,
  setSessionNotes,
  setSessionTodoText,
  updateSet,
} from '../db/sessions';
import { defaultExercise, defaultSuperset, exerciseNamesForClient, weightLabelsForClient } from '../db/programs';
import { SupersetForm } from '../components/SupersetForm';
import { ExerciseForm, NEW_SUPERSET } from '../components/ExerciseForm';
import { RestBar } from '../components/RestBar';
import { Segments } from '../components/Segments';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { formatDuration, parseDuration, typeLabels } from '../lib/format';
import { navigate, sessionBack } from '../lib/route';
import { nextSet } from '../lib/nextSet';
import { useWakeLock } from '../lib/wakeLock';

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** A text box that saves when you leave it (used for typed weights like "Red band"). */
function LabelInput({ value, label, onSave }: { value: string; label: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="set-label-input"
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() !== value && onSave(draft.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

/** The −/+ controls for one set, depending on the exercise type. */
function SetFields({ entry, set, name, onChange }: { entry: SessionEntry; set: SetLog; name: string; onChange: (p: Partial<SetLog>) => void }) {
  const reps = (
    <Stepper label={`${name} reps`} hideLabel unit="reps" value={set.reps} step={1} inputMode="numeric" onChange={(reps) => onChange({ reps })} />
  );
  switch (entry.type) {
    case 'weight':
      return (
        <>
          {entry.weightMode === 'lb' ? (
            <Stepper label={`${name} weight`} hideLabel unit="lb" value={set.weightLb} step={5} onChange={(weightLb) => onChange({ weightLb })} />
          ) : (
            <LabelInput label={`${name} weight`} value={set.weightLabel} onSave={(weightLabel) => onChange({ weightLabel })} />
          )}
          {reps}
        </>
      );
    case 'bodyweight':
      return reps;
    case 'time':
      return (
        <Stepper
          label={`${name} time`}
          hideLabel
          unit="min:sec"
          value={set.seconds}
          step={15}
          format={formatDuration}
          parse={parseDuration}
          inputMode="text"
          onChange={(seconds) => onChange({ seconds })}
        />
      );
    case 'distance':
      return (
        <Stepper
          label={`${name} distance`}
          hideLabel
          unit={entry.distanceUnit}
          value={set.distance}
          step={entry.distanceUnit === 'mi' ? 0.25 : 100}
          onChange={(distance) => onChange({ distance })}
        />
      );
  }
}

function SetRow({
  tag,
  name,
  entry,
  set,
  next,
  onChange,
  onDone,
}: {
  tag: string;
  name: string;
  entry: SessionEntry;
  set: SetLog;
  /** The one to do next, pointed out on screen. */
  next: boolean;
  onChange: (p: Partial<SetLog>) => void;
  onDone: () => void;
}) {
  return (
    <div className={`set-row ${set.done ? 'set-done' : ''} ${next ? 'set-next' : ''}`} aria-current={next ? 'step' : undefined}>
      <span className="set-tag">{tag}</span>
      <div className="set-fields">
        <SetFields entry={entry} set={set} name={name} onChange={onChange} />
      </div>
      <button
        className="done-btn"
        aria-label={`${name} done`}
        aria-pressed={set.done}
        onClick={onDone}
      >
        ✓
      </button>
    </div>
  );
}

/** The last three sessions of an exercise, shown beside it while logging. */
function History({ entry, sessions, before, label }: { entry: SessionEntry; sessions: Session[]; before: number; label?: string }) {
  const items = exerciseHistory(entry, sessions, before);
  return (
    <div className="history" aria-label={`${entry.name} history`}>
      {label && <span className="history-name">{label}</span>}
      {items.length === 0 ? (
        <span className="muted history-empty">No history yet</span>
      ) : (
        items.map((h) => (
          <span key={h.sessionId} className="history-item">
            <span className="history-date">{formatHistoryDate(h.date)}</span>
            <span className="history-sets">{h.summary}</span>
          </span>
        ))
      )}
    </div>
  );
}

/** An exercise's notes; tap to edit. Shows "+ Notes" when there are none. */
function NotesButton({ entry, showName, onClick }: { entry: SessionEntry; showName?: boolean; onClick: () => void }) {
  return (
    <button className="notes-btn" aria-label={`Edit ${entry.name} notes`} onClick={onClick}>
      {(showName || entry.notes) && (
        <span className="exercise-notes">{showName ? `${entry.name}: ${entry.notes}` : entry.notes}</span>
      )}
      <span className="notes-edit">{entry.notes ? 'Edit' : '+ Notes'}</span>
    </button>
  );
}

function ExerciseHeader({ entry, num, onEditNotes }: { entry: SessionEntry; num: number; onEditNotes: () => void }) {
  return (
    <div className="session-ex-header">
      <span className="list-title">
        <span className="exercise-num inline-num">{num}</span> {entry.name}
      </span>
      <span className="list-sub">
        {typeLabels[entry.type]}
        {!entry.groupId && entry.restSeconds > 0 ? ` · rest ${formatDuration(entry.restSeconds)}` : ''}
      </span>
      <NotesButton entry={entry} onClick={onEditNotes} />
    </div>
  );
}

/** Set when the session is one person's tab inside a group session. */
export interface GroupMode {
  /** The group screen owns the one rest timer; tell it the suggested rest. */
  onRest: (seconds: number) => void;
  /** Gives the group screen a way to save anything still being typed. */
  onRegisterFlush: (flush: () => Promise<void>) => void;
  /** After this person was removed from the group session. */
  onRemoved: () => void;
}

export function SessionScreen({ clientId, sessionId, group }: { clientId: string; sessionId: string; group?: GroupMode }) {
  const session = useLiveQuery(async () => (await getSession(sessionId)) ?? null, [sessionId]);
  const client = useLiveQuery(() => getClient(clientId), [clientId]);
  const allSessions = useLiveQuery(() => listSessions(clientId), [clientId]) ?? [];
  const suggestions = useLiveQuery(() => exerciseNamesForClient(clientId), [clientId]) ?? [];
  const labelSuggestions = useLiveQuery(() => weightLabelsForClient(clientId), [clientId]) ?? [];
  const [restSuggestion, setRestSuggestion] = useState({ seconds: 0, key: 0 });
  const [dialog, setDialog] = useState<
    | 'add'
    | 'delete'
    | 'addSuperset'
    | 'calendar'
    | { kind: 'addToSuperset' | 'editSuperset' | 'removeSuperset'; groupId: string }
    | null
  >(null);
  const [notesFor, setNotesFor] = useState<number | null>(null); // entry whose notes are being edited
  const [notes, setNotes] = useState<string | null>(null);
  const [todoText, setTodoText] = useState<string | null>(null);
  useWakeLock(!group && !!session && session.finishedAt === null);

  // Anything typed but not yet saved (saved on a short delay while typing).
  const pending = useRef<{ notes: string | null; todo: string | null }>({ notes: null, todo: null });
  pending.current = { notes, todo: todoText };
  const flush = useCallback(async () => {
    const { notes: n, todo } = pending.current;
    if (n !== null) await setSessionNotes(sessionId, n);
    if (todo !== null) await setSessionTodoText(sessionId, todo);
  }, [sessionId]);
  // Save when leaving (e.g. switching to another person's tab).
  useEffect(() => () => void flush(), [flush]);
  useEffect(() => group?.onRegisterFlush(flush), [group, flush]);

  // A group member's session opened on its own goes to the group screen while it's under way.
  useEffect(() => {
    if (!group && session?.groupSessionId && session.finishedAt === null) {
      navigate({ name: 'group', id: session.groupSessionId, clientId: session.clientId });
    }
  }, [group, session]);

  // Save the notes shortly after typing stops.
  useEffect(() => {
    if (notes === null) return;
    const t = setTimeout(() => void setSessionNotes(sessionId, notes), 500);
    return () => clearTimeout(t);
  }, [notes, sessionId]);
  useEffect(() => {
    if (todoText === null) return;
    const t = setTimeout(() => void setSessionTodoText(sessionId, todoText), 500);
    return () => clearTimeout(t);
  }, [todoText, sessionId]);

  const toClient = () => navigate({ name: 'client', id: clientId });
  const fromToday = sessionBack() === 'today';
  const back = (
    <button className="btn btn-back" onClick={fromToday ? () => navigate({ name: 'today' }) : toClient}>
      ‹ {fromToday ? 'Today' : (client?.name ?? 'Client')}
    </button>
  );

  if (session === undefined) return null;
  if (session === null) {
    return (
      <section>
        {back}
        <p className="muted empty">This session no longer exists.</p>
      </section>
    );
  }

  const { done, total } = progress(session);
  const finished = session.finishedAt !== null;
  const upNext = finished ? null : nextSet(session.entries);

  async function finish() {
    // Save anything typed in the last half second before finishing.
    await flush();
    await finishSession(sessionId);
    if (!group) toClient();
  }
  const suggestRest = (seconds: number) =>
    group ? group.onRest(seconds) : setRestSuggestion((r) => ({ seconds, key: r.key + 1 }));
  const date = new Date(session.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  function toggleDone(entryIndex: number, setIndex: number) {
    const entry = session!.entries[entryIndex];
    const nowDone = !entry.sets[setIndex].done;
    void updateSet(sessionId, entryIndex, setIndex, { done: nowDone });
    if (!nowDone) return;
    // Suggest a rest time: the exercise's default, or for a superset, its rest
    // after the last exercise of the round (no rest between its exercises).
    if (entry.groupId) {
      const members = session!.entries.map((e, i) => ({ e, i })).filter(({ e }) => e.groupId === entry.groupId);
      if (members[members.length - 1].i === entryIndex) {
        suggestRest(session!.supersets.find((s) => s.id === entry.groupId)?.restSeconds ?? 0);
      }
    } else {
      suggestRest(entry.restSeconds);
    }
  }

  // Group the entries: a regular exercise on its own, or a superset's run of entries.
  const blocks: { groupId: string | null; indexes: number[] }[] = [];
  session.entries.forEach((e, i) => {
    const last = blocks[blocks.length - 1];
    if (e.groupId && last?.groupId === e.groupId) last.indexes.push(i);
    else blocks.push({ groupId: e.groupId, indexes: [i] });
  });
  // Supersets added during the session that don't have exercises yet.
  for (const sup of session.supersets) {
    if (!session.entries.some((e) => e.groupId === sup.id)) blocks.push({ groupId: sup.id, indexes: [] });
  }

  return (
    <section className="session">
      {!group && back}
      <div className="screen-header">
        <div>
          {group ? (
            <h2 className="member-title">
              {client?.name ?? 'Client'} <span className="muted member-program">· {session.programName}</span>
            </h2>
          ) : (
            <h1>{session.programName}</h1>
          )}
          <p className="muted session-sub">
            {!group && `${date} · `}
            {done} of {total} sets done
            {session.finishedAt !== null && ' · Finished'}
          </p>
        </div>
        <div className="header-actions">
          <button className="btn" onClick={() => setDialog('calendar')}>
            Calendar
          </button>
          <button className="btn btn-danger-outline" onClick={() => setDialog('delete')}>
            {group ? 'Remove' : 'Delete'}
          </button>
          {group ? (
            !finished && (
              <button className="btn" onClick={finish}>
                Finish {client?.name.split(' ')[0] ?? 'this person'} only
              </button>
            )
          ) : !finished ? (
            <button className="btn btn-primary" onClick={finish}>
              Finish session
            </button>
          ) : (
            <button className="btn btn-primary" onClick={toClient}>
              Done
            </button>
          )}
        </div>
      </div>

      <Segments filled={done} total={total} />

      {!finished && <NoteAlerts sessions={allSessions} />}
      {!finished && <SinceLastTime session={session} sessions={allSessions} />}

      {session.entries.length === 0 && <p className="muted empty">This program has no exercises. Add one below.</p>}

      {blocks.map((block, b) => {
        const num = b + 1;
        if (!block.groupId) {
          const i = block.indexes[0];
          const entry = session.entries[i];
          return (
            <div key={`e${i}`} className="card session-card">
              <div className="session-card-top">
                <ExerciseHeader entry={entry} num={num} onEditNotes={() => setNotesFor(i)} />
                <History entry={entry} sessions={allSessions} before={session.startedAt} />
              </div>
              {entry.sets.map((set, si) => (
                <SetRow
                  key={si}
                  tag={`Set ${si + 1}`}
                  name={`${entry.name} set ${si + 1}`}
                  entry={entry}
                  set={set}
                  next={upNext?.entry === i && upNext.set === si}
                  onChange={(p) => void updateSet(sessionId, i, si, p)}
                  onDone={() => toggleDone(i, si)}
                />
              ))}
              <div className="card-footer">
                <button className="btn" onClick={() => removeSet(sessionId, i)} disabled={entry.sets.length <= 1}>
                  − Set
                </button>
                <button className="btn" onClick={() => addSet(sessionId, i)}>
                  + Set
                </button>
              </div>
            </div>
          );
        }

        const members = block.indexes.map((i) => ({ i, entry: session.entries[i] }));
        const groupId = block.groupId;
        const rounds = roundsOf(session, groupId);
        const rest = session.supersets.find((s) => s.id === block.groupId)?.restSeconds ?? 0;
        return (
          <div key={`g${block.groupId}`} className="card session-card session-superset">
            <div className="session-ex-header">
              <span className="list-title">
                <span className="exercise-num inline-num">{num}</span> Superset
              </span>
              <span className="list-sub">
                {members.length ? `${members.map((m) => m.entry.name).join(' → ')} · ` : ''}
                {rounds} round{rounds === 1 ? '' : 's'}
                {rest > 0 ? ` · rest ${formatDuration(rest)} after each round` : ''}
              </span>
              {members.map((m) => (
                <NotesButton key={m.i} entry={m.entry} showName onClick={() => setNotesFor(m.i)} />
              ))}
            </div>
            {members.length > 0 && (
              <div className="history-group">
                {members.map(({ i, entry }, j) => (
                  <History
                    key={i}
                    entry={entry}
                    sessions={allSessions}
                    before={session.startedAt}
                    label={`${num}${letters[j] ?? ''} ${entry.name}`}
                  />
                ))}
              </div>
            )}
            {members.length === 0 && <p className="muted">No exercises yet. Tap “Add to superset”.</p>}
            {members.length > 0 && Array.from({ length: rounds }, (_, r) => (
              <div key={r} className="round">
                <div className="round-label">Round {r + 1}</div>
                {members.map(({ i, entry }, j) =>
                  entry.sets[r] ? (
                    <SetRow
                      key={i}
                      tag={`${num}${letters[j] ?? ''} ${entry.name}`}
                      name={`${entry.name} round ${r + 1}`}
                      entry={entry}
                      set={entry.sets[r]}
                      next={upNext?.entry === i && upNext.set === r}
                      onChange={(p) => void updateSet(sessionId, i, r, p)}
                      onDone={() => toggleDone(i, r)}
                    />
                  ) : null,
                )}
              </div>
            ))}
            <div className="card-footer">
              <button className="btn btn-add-inside-session push-left" onClick={() => setDialog({ kind: 'addToSuperset', groupId })}>
                + Add to superset
              </button>
              <button className="btn" onClick={() => setDialog({ kind: 'editSuperset', groupId })}>
                Rounds &amp; rest
              </button>
              <button className="btn" onClick={() => removeRound(sessionId, groupId)} disabled={rounds <= 1}>
                − Round
              </button>
              <button className="btn" onClick={() => addRound(sessionId, groupId)}>
                + Round
              </button>
            </div>
          </div>
        );
      })}

      <div className="add-row">
        <button className="btn" onClick={() => setDialog('add')}>
          + Add exercise
        </button>
        <button className="btn" onClick={() => setDialog('addSuperset')}>
          + Add superset
        </button>
      </div>

      <label className="field session-notes">
        <span>Session notes</span>
        <textarea
          rows={3}
          value={notes ?? session.notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="How did it go? Anything to remember next time?"
        />
      </label>
      {!finished && (
        <p className="muted field-help">Shows as an alert on the client’s page and in their next session, until you delete or keep it.</p>
      )}

      <label className="field">
        <span>To do</span>
        <textarea
          rows={3}
          value={todoText ?? session.todoText ?? ''}
          onChange={(e) => setTodoText(e.target.value)}
          readOnly={finished}
          placeholder="One item per line, e.g. Order a heavier band"
        />
      </label>
      <p className="muted field-help">
        {finished
          ? 'These were added to the To Do tab when the session finished.'
          : 'Each line is added to the To Do tab when you finish the session.'}
      </p>

      {!group &&
        (!finished ? (
          <button className="btn btn-primary btn-block btn-finish" onClick={finish}>
            Finish session
          </button>
        ) : (
          <button className="btn btn-primary btn-block btn-finish" onClick={toClient}>
            Done
          </button>
        ))}

      {!group && <RestBar sessionId={sessionId} suggested={restSuggestion} />}

      {notesFor !== null && session.entries[notesFor] && (
        <ExerciseNotesSheet
          name={session.entries[notesFor].name}
          initial={session.entries[notesFor].notes}
          savesToProgram={allSessions.find((x) => x.programId === session.programId)?.id === sessionId}
          onCancel={() => setNotesFor(null)}
          onSave={async (text) => {
            await setEntryNotes(sessionId, notesFor, text);
            setNotesFor(null);
          }}
        />
      )}
      {dialog === 'calendar' && (
        <Sheet title={`${client?.name ?? 'Client'}’s calendar`} wide onCancel={() => setDialog(null)}>
          <ClientCalendar clientId={clientId} sessions={allSessions} />
          <div className="sheet-actions">
            <button type="button" className="btn btn-primary" onClick={() => setDialog(null)}>
              Close
            </button>
          </div>
        </Sheet>
      )}
      {dialog === 'add' && (
        <ExerciseForm
          title="Add exercise to session"
          nameSuggestions={suggestions}
          weightLabelSuggestions={labelSuggestions}
          supersetTarget={{ id: NEW_SUPERSET, hint: '' }}
          lockSuperset
          onCancel={() => setDialog(null)}
          onSave={async (input) => {
            await addExerciseToSession(sessionId, input);
            setDialog(null);
          }}
        />
      )}
      {dialog === 'addSuperset' && (
        <SupersetForm
          title="Add superset"
          initial={defaultSuperset}
          onCancel={() => setDialog(null)}
          onSave={async (input) => {
            const groupId = await addSupersetToSession(sessionId, input);
            // Go straight on to its first exercise.
            setDialog({ kind: 'addToSuperset', groupId });
          }}
        />
      )}
      {typeof dialog === 'object' && dialog?.kind === 'addToSuperset' && (
        <ExerciseForm
          title="Add to superset"
          initial={{ ...defaultExercise, groupId: dialog.groupId }}
          nameSuggestions={suggestions}
          weightLabelSuggestions={labelSuggestions}
          supersetTarget={{ id: dialog.groupId, hint: '' }}
          lockSuperset
          onCancel={() => setDialog(null)}
          onSave={async (input) => {
            await addExerciseToSessionSuperset(sessionId, dialog.groupId, input);
            setDialog(null);
          }}
        />
      )}
      {typeof dialog === 'object' && dialog?.kind === 'editSuperset' && (
        <SupersetForm
          title="Superset"
          initial={{
            rounds: roundsOf(session, dialog.groupId),
            restSeconds: session.supersets.find((s) => s.id === dialog.groupId)?.restSeconds ?? 0,
          }}
          onCancel={() => setDialog(null)}
          onDelete={() => setDialog({ kind: 'removeSuperset', groupId: dialog.groupId })}
          onSave={async (input) => {
            await updateSessionSuperset(sessionId, dialog.groupId, input);
            setDialog(null);
          }}
        />
      )}
      {typeof dialog === 'object' && dialog?.kind === 'removeSuperset' && (
        <ConfirmSheet
          title="Remove superset?"
          message="This superset and everything logged in it will be removed from this session. The program keeps it."
          confirmLabel="Remove superset"
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            await removeSupersetFromSession(sessionId, dialog.groupId);
            setDialog(null);
          }}
        />
      )}
      {dialog === 'delete' &&
        (group ? (
          <ConfirmSheet
            title={`Remove ${client?.name ?? 'this person'}?`}
            message={`${client?.name ?? 'Their'}’s log from this session will be deleted. To keep what they did, use “Finish ${client?.name.split(' ')[0] ?? 'them'} only” instead.`}
            confirmLabel="Remove and delete log"
            onCancel={() => setDialog(null)}
            onConfirm={async () => {
              await deleteSession(sessionId);
              group.onRemoved();
            }}
          />
        ) : (
          <ConfirmSheet
            title="Delete session?"
            message={`This ${session.programName} session from ${date} will be deleted. This can't be undone.`}
            confirmLabel="Delete session"
            onCancel={() => setDialog(null)}
            onConfirm={async () => {
              await deleteSession(sessionId);
              toClient();
            }}
          />
        ))}
    </section>
  );
}
