import { useId, useState } from 'react';
import type { DistanceUnit, ExerciseType, WeightMode } from '../db/db';
import { defaultExercise, type ExerciseInput } from '../db/programs';
import { formatDuration, parseDuration, typeLabels } from '../lib/format';
import { Sheet } from './Sheet';
import { Stepper } from './Stepper';

interface Props {
  title: string;
  initial?: ExerciseInput;
  nameSuggestions: string[];
  weightLabelSuggestions: string[];
  onSave: (input: ExerciseInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}

const weightModes: { value: WeightMode; label: string }[] = [
  { value: 'lb', label: 'Weight in pounds' },
  { value: 'label', label: 'Other' },
];

const types: ExerciseType[] = ['weight', 'bodyweight', 'time', 'distance'];
const units: { value: DistanceUnit; label: string }[] = [
  { value: 'mi', label: 'Miles' },
  { value: 'm', label: 'Meters' },
];

/** Add or edit one exercise: name, type, and the targets for that type. */
export function ExerciseForm({ title, initial, nameSuggestions, weightLabelSuggestions, onSave, onCancel, onDelete }: Props) {
  const [ex, setEx] = useState<ExerciseInput>(initial ?? defaultExercise);
  const [error, setError] = useState('');
  const listId = useId();
  const labelListId = useId();
  const set = <K extends keyof ExerciseInput>(key: K, value: ExerciseInput[K]) => setEx((e) => ({ ...e, [key]: value }));

  async function submit() {
    if (!ex.name.trim()) {
      setError('Enter an exercise name.');
      return;
    }
    try {
      await onSave(ex);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  return (
    <Sheet title={title} onCancel={onCancel} onSubmit={submit} wide>
      <label className="field">
        <span>Exercise</span>
        <input
          autoFocus={!initial}
          value={ex.name}
          onChange={(e) => {
            set('name', e.target.value);
            setError('');
          }}
          list={listId}
          placeholder="e.g. Back squat"
          autoComplete="off"
          autoCapitalize="words"
        />
        <datalist id={listId}>
          {nameSuggestions.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>

      <div className="segmented" role="radiogroup" aria-label="Exercise type">
        {types.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={ex.type === t}
            className={ex.type === t ? 'selected' : ''}
            onClick={() => set('type', t)}
          >
            {typeLabels[t]}
          </button>
        ))}
      </div>

      {ex.type === 'weight' && (
        <div className="segmented" role="radiogroup" aria-label="Weight in">
          {weightModes.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={ex.weightMode === m.value}
              className={ex.weightMode === m.value ? 'selected' : ''}
              onClick={() => set('weightMode', m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      <div className="stepper-grid">
        <Stepper label="Sets" value={ex.sets} step={1} min={1} inputMode="numeric" onChange={(v) => set('sets', v)} />
        {(ex.type === 'weight' || ex.type === 'bodyweight') && (
          <Stepper label="Reps" value={ex.reps} step={1} inputMode="numeric" onChange={(v) => set('reps', v)} />
        )}
        {ex.type === 'weight' && ex.weightMode === 'lb' && (
          <Stepper label="Weight" value={ex.weightLb} step={5} suffix="lb" onChange={(v) => set('weightLb', v)} />
        )}
        {ex.type === 'weight' && ex.weightMode === 'label' && (
          <label className="field field-in-grid">
            <span>Weight</span>
            <input
              value={ex.weightLabel}
              onChange={(e) => {
                set('weightLabel', e.target.value);
                setError('');
              }}
              list={labelListId}
              placeholder="e.g. Red band"
              autoComplete="off"
              autoCapitalize="sentences"
            />
            <datalist id={labelListId}>
              {weightLabelSuggestions.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
        )}
        {ex.type === 'time' && (
          <Stepper
            label="Time"
            value={ex.seconds}
            step={15}
            format={formatDuration}
            parse={parseDuration}
            inputMode="text"
            suffix="min:sec"
            onChange={(v) => set('seconds', v)}
          />
        )}
        {ex.type === 'distance' && (
          <>
            <Stepper
              label="Distance"
              value={ex.distance}
              step={ex.distanceUnit === 'mi' ? 0.25 : 100}
              suffix={ex.distanceUnit}
              onChange={(v) => set('distance', v)}
            />
            <div className="stepper">
              <span className="stepper-label">Unit</span>
              <div className="segmented" role="radiogroup" aria-label="Distance unit">
                {units.map((u) => (
                  <button
                    key={u.value}
                    type="button"
                    role="radio"
                    aria-checked={ex.distanceUnit === u.value}
                    className={ex.distanceUnit === u.value ? 'selected' : ''}
                    onClick={() => set('distanceUnit', u.value)}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <label className="field">
        <span>Notes (optional)</span>
        <textarea
          rows={2}
          value={ex.notes ?? ''}
          onChange={(e) => set('notes', e.target.value)}
          placeholder="e.g. Seat 4, arms on 2, slow on the way down"
        />
      </label>

      {error && <p className="error">{error}</p>}
      <div className="sheet-actions">
        {onDelete && (
          <button type="button" className="btn btn-danger-outline push-left" onClick={onDelete}>
            Delete exercise
          </button>
        )}
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          Save
        </button>
      </div>
    </Sheet>
  );
}
