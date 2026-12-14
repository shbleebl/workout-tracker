import { useState } from 'react';
import type { SupersetInput } from '../db/programs';
import { formatDuration, parseDuration } from '../lib/format';
import { Sheet } from './Sheet';
import { Stepper } from './Stepper';

const formatRest = (s: number) => (s > 0 ? formatDuration(s) : 'Off');
const parseRest = (text: string) => (/^(off|none|-|)$/i.test(text.trim()) ? 0 : parseDuration(text));

/** Edit a superset's rounds and rest after each round. */
export function SupersetForm({
  title,
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  title: string;
  initial: SupersetInput;
  onSave: (input: SupersetInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Sheet title={title} onCancel={onCancel} onSubmit={() => onSave(value)} wide>
      <p className="muted hint">Do each exercise once, back to back, then rest. Repeat for the number of rounds.</p>
      <div className="stepper-grid">
        <Stepper
          label="Rounds"
          value={value.rounds}
          step={1}
          min={1}
          inputMode="numeric"
          onChange={(rounds) => setValue((v) => ({ ...v, rounds }))}
        />
        <Stepper
          label="Rest after each round"
          value={value.restSeconds}
          step={15}
          format={formatRest}
          parse={parseRest}
          inputMode="text"
          suffix="min:sec"
          onChange={(restSeconds) => setValue((v) => ({ ...v, restSeconds }))}
        />
      </div>
      <div className="sheet-actions">
        {onDelete && (
          <button type="button" className="btn btn-danger-outline push-left" onClick={onDelete}>
            Delete superset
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
