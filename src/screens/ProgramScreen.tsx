import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ProgramExercise } from '../db/db';
import { getClient } from '../db/clients';
import {
  addExercise,
  deleteExercise,
  deleteProgram,
  exerciseNamesForClient,
  weightLabelsForClient,
  getProgram,
  listExercises,
  moveExercise,
  renameProgram,
  updateExercise,
} from '../db/programs';
import { ExerciseForm } from '../components/ExerciseForm';
import { ConfirmSheet, NameSheet } from '../components/Sheet';
import { formatTarget, typeLabels } from '../lib/format';
import { navigate } from '../lib/route';

type Dialog =
  | { kind: 'rename' }
  | { kind: 'deleteProgram' }
  | { kind: 'addExercise' }
  | { kind: 'editExercise'; exercise: ProgramExercise }
  | { kind: 'deleteExercise'; exercise: ProgramExercise };

export function ProgramScreen({ clientId, programId }: { clientId: string; programId: string }) {
  const client = useLiveQuery(() => getClient(clientId), [clientId]);
  const program = useLiveQuery(async () => (await getProgram(programId)) ?? null, [programId]);
  const exercises = useLiveQuery(() => listExercises(programId), [programId]);
  const suggestions = useLiveQuery(() => exerciseNamesForClient(clientId), [clientId]) ?? [];
  const labelSuggestions = useLiveQuery(() => weightLabelsForClient(clientId), [clientId]) ?? [];
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  const back = (
    <button className="btn btn-back" onClick={() => navigate({ name: 'client', id: clientId })}>
      ‹ {client?.name ?? 'Client'}
    </button>
  );

  if (program === undefined || exercises === undefined) return null;
  if (program === null) {
    return (
      <section>
        {back}
        <p className="muted empty">This program no longer exists.</p>
      </section>
    );
  }

  return (
    <section>
      {back}
      <div className="screen-header">
        <h1>{program.name}</h1>
        <div className="header-actions">
          <button className="btn" onClick={() => setDialog({ kind: 'rename' })}>
            Rename
          </button>
          <button className="btn btn-danger-outline" onClick={() => setDialog({ kind: 'deleteProgram' })}>
            Delete program
          </button>
        </div>
      </div>

      {exercises.length === 0 ? (
        <p className="muted empty">No exercises yet. Tap “Add exercise” to build this program.</p>
      ) : (
        <ol className="list exercise-list">
          {exercises.map((ex, i) => (
            <li key={ex.id} className="exercise-row">
              <button
                className="exercise-main"
                onClick={() => setDialog({ kind: 'editExercise', exercise: ex })}
                aria-label={`Edit ${ex.name}`}
              >
                <span className="exercise-num">{i + 1}</span>
                <span className="exercise-text">
                  <span className="list-title">{ex.name}</span>
                  <span className="list-sub">
                    {formatTarget(ex)} · {typeLabels[ex.type]}
                  </span>
                  {ex.notes && <span className="exercise-notes">{ex.notes}</span>}
                </span>
              </button>
              <div className="move-btns">
                <button
                  className="btn move-btn"
                  aria-label={`Move ${ex.name} up`}
                  disabled={i === 0}
                  onClick={() => moveExercise(ex.id, -1)}
                >
                  ↑
                </button>
                <button
                  className="btn move-btn"
                  aria-label={`Move ${ex.name} down`}
                  disabled={i === exercises.length - 1}
                  onClick={() => moveExercise(ex.id, 1)}
                >
                  ↓
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <button className="btn btn-primary btn-block" onClick={() => setDialog({ kind: 'addExercise' })}>
        + Add exercise
      </button>

      {dialog?.kind === 'rename' && (
        <NameSheet
          title="Rename program"
          label="Program name"
          initial={program.name}
          onCancel={close}
          onSave={async (name) => {
            await renameProgram(program.id, name);
            close();
          }}
        />
      )}
      {dialog?.kind === 'deleteProgram' && (
        <ConfirmSheet
          title="Delete program?"
          message={`“${program.name}” and its ${exercises.length} exercise${exercises.length === 1 ? '' : 's'} will be deleted. This can't be undone.`}
          confirmLabel="Delete program"
          onCancel={close}
          onConfirm={async () => {
            await deleteProgram(program.id);
            navigate({ name: 'client', id: clientId });
          }}
        />
      )}
      {dialog?.kind === 'addExercise' && (
        <ExerciseForm
          title="Add exercise"
          nameSuggestions={suggestions}
          weightLabelSuggestions={labelSuggestions}
          onCancel={close}
          onSave={async (input) => {
            await addExercise(program.id, input);
            close();
          }}
        />
      )}
      {dialog?.kind === 'editExercise' && (
        <ExerciseForm
          title="Edit exercise"
          initial={dialog.exercise}
          nameSuggestions={suggestions}
          weightLabelSuggestions={labelSuggestions}
          onCancel={close}
          onDelete={() => setDialog({ kind: 'deleteExercise', exercise: dialog.exercise })}
          onSave={async (input) => {
            await updateExercise(dialog.exercise.id, input);
            close();
          }}
        />
      )}
      {dialog?.kind === 'deleteExercise' && (
        <ConfirmSheet
          title="Delete exercise?"
          message={`Remove “${dialog.exercise.name}” from ${program.name}? This can't be undone.`}
          confirmLabel="Delete exercise"
          onCancel={close}
          onConfirm={async () => {
            await deleteExercise(dialog.exercise.id);
            close();
          }}
        />
      )}
    </section>
  );
}
