import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Session, SessionEntry, SetLog } from '../db/db';
import { exerciseHistory, formatHistoryDate } from '../lib/history';
import { getClient } from '../db/clients';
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
  setSessionNotes,
  setSessionTodoText,
  updateSet,
} from '../db/sessions';
import { defaultExercise, defaultSuperset, exerciseNamesForClient, weightLabelsForClient } from '../db/programs';
import { SupersetForm } from '../components/SupersetForm';
import { ExerciseForm, NEW_SUPERSET } from '../components/ExerciseForm';
import { RestBar } from '../components/RestBar';
import { ConfirmSheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { formatDuration, parseDuration, typeLabels } from '../lib/format';
import { navigate } from '../lib/route';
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
  onChange,
  onDone,
}: {
  tag: string;
  name: string;
  entry: SessionEntry;
  set: SetLog;
  onChange: (p: Partial<SetLog>) => void;
  onDone: () => void;
}) {
  return (
    <div className={`set-row ${set.done ? 'set-done' : ''}`}>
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

function ExerciseHeader({ entry, num }: { entry: SessionEntry; num: number }) {
  return (
    <div className="session-ex-header">
      <span className="list-title">
        <span className="exercise-num inline-num">{num}</span> {entry.name}
      </span>
      <span className="list-sub">
        {typeLabels[entry.type]}
        {!entry.groupId && entry.restSeconds > 0 ? ` · rest ${formatDuration(entry.restSeconds)}` : ''}
      </span>
      {entry.notes && <span className="exercise-notes">{entry.notes}</span>}
    </div>
  );
}

export function SessionScreen({ clientId, sessionId }: { clientId: string; sessionId: string }) {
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
    | { kind: 'addToSuperset' | 'editSuperset' | 'removeSuperset'; groupId: string }
    | null
  >(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [todoText, setTodoText] = useState<string | null>(null);
  useWakeLock(!!session && session.finishedAt === null);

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
  const back = (
    <button className="btn btn-back" onClick={toClient}>
      ‹ {client?.name ?? 'Client'}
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

  async function finish() {
    // Save anything typed in the last half second before finishing.
    if (notes !== null) await setSessionNotes(sessionId, notes);
    if (todoText !== null) await setSessionTodoText(sessionId, todoText);
    await finishSession(sessionId);
    toClient();
  }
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
        const rest = session!.supersets.find((s) => s.id === entry.groupId)?.restSeconds ?? 0;
        setRestSuggestion((r) => ({ seconds: rest, key: r.key + 1 }));
      }
    } else {
      setRestSuggestion((r) => ({ seconds: entry.restSeconds, key: r.key + 1 }));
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
      {back}
      <div className="screen-header">
        <div>
          <h1>{session.programName}</h1>
          <p className="muted session-sub">
            {date} · {done} of {total} sets done
            {session.finishedAt !== null && ' · Finished'}
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-danger-outline" onClick={() => setDialog('delete')}>
            Delete
          </button>
          {!finished ? (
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

      {session.entries.length === 0 && <p className="muted empty">This program has no exercises. Add one below.</p>}

      {blocks.map((block, b) => {
        const num = b + 1;
        if (!block.groupId) {
          const i = block.indexes[0];
          const entry = session.entries[i];
          return (
            <div key={`e${i}`} className="card session-card">
              <div className="session-card-top">
                <ExerciseHeader entry={entry} num={num} />
                <History entry={entry} sessions={allSessions} before={session.startedAt} />
              </div>
              {entry.sets.map((set, si) => (
                <SetRow
                  key={si}
                  tag={`Set ${si + 1}`}
                  name={`${entry.name} set ${si + 1}`}
                  entry={entry}
                  set={set}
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
              {members
                .filter((m) => m.entry.notes)
                .map((m) => (
                  <span key={m.i} className="exercise-notes">
                    {m.entry.name}: {m.entry.notes}
                  </span>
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

      {!finished ? (
        <button className="btn btn-primary btn-block btn-finish" onClick={finish}>
          Finish session
        </button>
      ) : (
        <button className="btn btn-primary btn-block btn-finish" onClick={toClient}>
          Done
        </button>
      )}

      <RestBar sessionId={sessionId} suggested={restSuggestion} />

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
      {dialog === 'delete' && (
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
      )}
    </section>
  );
}
