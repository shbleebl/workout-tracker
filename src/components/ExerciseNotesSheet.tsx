import { useState } from 'react';
import { Sheet } from './Sheet';

/** Edits one exercise's notes (seat height, arm settings…) during a session. */
export function ExerciseNotesSheet({
  name,
  initial,
  savesToProgram,
  onSave,
  onCancel,
}: {
  name: string;
  initial: string;
  savesToProgram: boolean;
  onSave: (notes: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <Sheet title={`${name} notes`} wide onCancel={onCancel} onSubmit={() => void onSave(text)}>
      <label className="field">
        <span>Notes</span>
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Seat 4, arms 2"
          autoFocus
          // Start typing at the end of what's already there.
          onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        />
      </label>
      <p className="muted field-help">
        {savesToProgram ? 'Also saved to the program, so it’s here next time.' : 'Changes this older session only, not the program.'}
      </p>
      <div className="sheet-actions">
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
