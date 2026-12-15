import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ProgramExercise, Superset } from '../db/db';
import { getClient } from '../db/clients';
import {
  addExercise,
  addSuperset,
  defaultExercise,
  deleteExercise,
  deleteProgram,
  deleteSuperset,
  exerciseNamesForClient,
  getProgram,
  listProgramItems,
  moveExercise,
  moveItem,
  renameProgram,
  updateExercise,
  updateSuperset,
  weightLabelsForClient,
  type ExerciseInput,
  type ProgramItem,
} from '../db/programs';
import { ExerciseForm, NEW_SUPERSET } from '../components/ExerciseForm';
import { SupersetForm } from '../components/SupersetForm';
import { ConfirmSheet, NameSheet, Sheet } from '../components/Sheet';
import { formatDuration, formatTarget, typeLabels } from '../lib/format';
import { navigate } from '../lib/route';

type Dialog =
  | { kind: 'rename' }
  | { kind: 'deleteProgram' }
  | { kind: 'addExercise'; groupId: string | null }
  | { kind: 'editExercise'; exercise: ProgramExercise }
  | { kind: 'deleteExercise'; exercise: ProgramExercise }
  | { kind: 'editSuperset'; superset: Superset }
  | { kind: 'deleteSuperset'; superset: Superset; count: number };

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function MoveButtons({ label, first, last, onMove }: { label: string; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  return (
    <div className="move-btns">
      <button className="btn move-btn" aria-label={`Move ${label} up`} disabled={first} onClick={() => onMove(-1)}>
        ↑
      </button>
      <button className="btn move-btn" aria-label={`Move ${label} down`} disabled={last} onClick={() => onMove(1)}>
        ↓
      </button>
    </div>
  );
}

function ExerciseText({ ex, inSuperset }: { ex: ProgramExercise; inSuperset: boolean }) {
  const rest = !inSuperset && ex.restSeconds > 0 ? ` · rest ${formatDuration(ex.restSeconds)}` : '';
  return (
    <span className="exercise-text">
      <span className="list-title">{ex.name}</span>
      <span className="list-sub">
        {formatTarget(ex, { withSets: !inSuperset })} · {typeLabels[ex.type]}
        {rest}
      </span>
      {ex.notes && <span className="exercise-notes">{ex.notes}</span>}
    </span>
  );
}

export function ProgramScreen({ clientId, programId }: { clientId: string; programId: string }) {
  const client = useLiveQuery(() => getClient(clientId), [clientId]);
  const program = useLiveQuery(async () => (await getProgram(programId)) ?? null, [programId]);
  const items = useLiveQuery(() => listProgramItems(programId), [programId]);
  const suggestions = useLiveQuery(() => exerciseNamesForClient(clientId), [clientId]) ?? [];
  const labelSuggestions = useLiveQuery(() => weightLabelsForClient(clientId), [clientId]) ?? [];
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  const back = (
    <button className="btn btn-back" onClick={() => navigate({ name: 'client', id: clientId })}>
      ‹ {client?.name ?? 'Client'}
    </button>
  );

  if (program === undefined || items === undefined) return null;
  if (program === null) {
    return (
      <section>
        {back}
        <p className="muted empty">This program no longer exists.</p>
      </section>
    );
  }

  const exerciseCount = items.reduce((n, i) => n + (i.kind === 'exercise' ? 1 : i.exercises.length), 0);
  const newSupersetHint = 'Makes a new superset (3 rounds, 1:00 rest) with this exercise in it.';

  /**
   * Where "Superset" puts an existing exercise when editing it. Already in
   * one: stays there. A regular exercise joins the nearest superset above it
   * (or else below it). With no supersets, a new one is made in its place.
   * (Adding never shows the switch: "+ Add exercise" adds a regular exercise,
   * "+ Add to superset" adds to that superset.)
   */
  function supersetTargetFor(exercise: ProgramExercise) {
    if (exercise.groupId) return { id: exercise.groupId, hint: '' };
    const supersets = items!.map((it, i) => ({ it, i })).filter(({ it }) => it.kind === 'superset');
    if (supersets.length === 0) return { id: NEW_SUPERSET, hint: newSupersetHint };
    const at = items!.findIndex((it) => it.id === exercise.id);
    const above = supersets.filter(({ i }) => i < at).pop();
    const target = above ?? supersets.find(({ i }) => i > at)!;
    return { id: target.it.id, hint: `Joins the superset ${above ? 'above' : 'below'} it (${target.i + 1}).` };
  }

  /** Every superset in the program, numbered as on this page, plus "New superset". */
  function supersetChoicesFor() {
    const choices = items!.flatMap((it, i) =>
      it.kind === 'superset'
        ? [
            {
              id: it.id,
              label: `Superset ${i + 1}`,
              detail: it.exercises.length ? it.exercises.map((e) => e.name).join(' → ') : 'No exercises yet',
            },
          ]
        : [],
    );
    return [...choices, { id: NEW_SUPERSET, label: 'New superset', detail: 'Made in this exercise’s place' }];
  }

  /** Makes the new superset first if "Superset" was picked with none to join. */
  async function resolveGroup(input: ExerciseInput, atItemId: string): Promise<ExerciseInput> {
    if (input.groupId !== NEW_SUPERSET) return input;
    const s = await addSuperset(programId, undefined, atItemId);
    return { ...input, groupId: s.id };
  }

  function renderItem(item: ProgramItem, i: number) {
    const num = i + 1;
    const moveProps = { first: i === 0, last: i === items!.length - 1, onMove: (d: -1 | 1) => moveItem(programId, item.id, d) };

    if (item.kind === 'exercise') {
      const ex = item.exercise;
      return (
        <li key={item.id} className="exercise-row">
          <button className="exercise-main" onClick={() => setDialog({ kind: 'editExercise', exercise: ex })} aria-label={`Edit ${ex.name}`}>
            <span className="exercise-num">{num}</span>
            <ExerciseText ex={ex} inSuperset={false} />
          </button>
          <MoveButtons label={ex.name} {...moveProps} />
        </li>
      );
    }

    const { superset, exercises } = item;
    const rest = superset.restSeconds > 0 ? `rest ${formatDuration(superset.restSeconds)} after each round` : 'no rest';
    return (
      <li key={item.id} className="superset">
        <div className="superset-header">
          <button
            className="exercise-main"
            onClick={() => setDialog({ kind: 'editSuperset', superset })}
            aria-label={`Edit superset ${num}`}
          >
            <span className="exercise-num">{num}</span>
            <span className="exercise-text">
              <span className="list-title">Superset</span>
              <span className="list-sub">
                {superset.rounds} round{superset.rounds === 1 ? '' : 's'} · {rest}
              </span>
            </span>
          </button>
          <MoveButtons label={`superset ${num}`} {...moveProps} />
        </div>
        <ol className="superset-list">
          {exercises.map((ex, j) => (
            <li key={ex.id} className="exercise-row">
              <button className="exercise-main" onClick={() => setDialog({ kind: 'editExercise', exercise: ex })} aria-label={`Edit ${ex.name}`}>
                <span className="exercise-num exercise-num-sub">
                  {num}
                  {letters[j] ?? ''}
                </span>
                <ExerciseText ex={ex} inSuperset />
              </button>
              <MoveButtons
                label={ex.name}
                first={j === 0}
                last={j === exercises.length - 1}
                onMove={(d) => moveExercise(ex.id, d)}
              />
            </li>
          ))}
        </ol>
        <button className="btn btn-add-inside" onClick={() => setDialog({ kind: 'addExercise', groupId: superset.id })}>
          + Add to superset
        </button>
      </li>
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

      {items.length === 0 ? (
        <p className="muted empty">No exercises yet. Tap “Add exercise” to build this program.</p>
      ) : (
        <ol className="list exercise-list">{items.map(renderItem)}</ol>
      )}

      <div className="add-row">
        <button className="btn btn-primary" onClick={() => setDialog({ kind: 'addExercise', groupId: null })}>
          + Add exercise
        </button>
        <button
          className="btn"
          onClick={async () => {
            const s = await addSuperset(programId);
            setDialog({ kind: 'editSuperset', superset: s });
          }}
        >
          + Add superset
        </button>
      </div>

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
          message={`“${program.name}” and its ${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'} will be deleted. This can't be undone.`}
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
          title={dialog.groupId ? 'Add to superset' : 'Add exercise'}
          initial={{ ...defaultExercise, groupId: dialog.groupId }}
          nameSuggestions={suggestions}
          weightLabelSuggestions={labelSuggestions}
          supersetTarget={{ id: dialog.groupId ?? NEW_SUPERSET, hint: '' }}
          lockSuperset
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
          supersetTarget={supersetTargetFor(dialog.exercise)}
          supersetChoices={supersetChoicesFor()}
          onCancel={close}
          onDelete={() => setDialog({ kind: 'deleteExercise', exercise: dialog.exercise })}
          onSave={async (input) => {
            await updateExercise(dialog.exercise.id, await resolveGroup(input, dialog.exercise.id));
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
      {dialog?.kind === 'editSuperset' && (
        <SupersetForm
          title="Superset"
          initial={dialog.superset}
          onCancel={close}
          onDelete={() => {
            const item = items.find((it) => it.id === dialog.superset.id);
            const count = item?.kind === 'superset' ? item.exercises.length : 0;
            if (count === 0) {
              void deleteSuperset(dialog.superset.id, false).then(close);
            } else {
              setDialog({ kind: 'deleteSuperset', superset: dialog.superset, count });
            }
          }}
          onSave={async (input) => {
            await updateSuperset(dialog.superset.id, input);
            close();
          }}
        />
      )}
      {dialog?.kind === 'deleteSuperset' && (
        <Sheet title="Delete superset?" onCancel={close}>
          <p>
            This superset has {dialog.count} exercise{dialog.count === 1 ? '' : 's'}. Keep them as regular exercises, or delete them
            too?
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn push-left" onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                await deleteSuperset(dialog.superset.id, true);
                close();
              }}
            >
              Keep exercises
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={async () => {
                await deleteSuperset(dialog.superset.id, false);
                close();
              }}
            >
              Delete all
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
