import { useState, type FormEvent } from 'react';
import type { Client } from '../db/db';
import type { ClientInput } from '../db/clients';

interface Props {
  title: string;
  initial?: Pick<Client, 'name' | 'notes'>;
  onSave: (input: ClientInput) => Promise<void>;
  onCancel: () => void;
}

/** Full-screen-dimming sheet for adding or editing a client. */
export function ClientForm({ title, initial, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a name.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ name, notes });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setSaving(false);
    }
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2>{title}</h2>
        <label className="field">
          <span>Name</span>
          <input
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            autoComplete="off"
            autoCapitalize="words"
          />
        </label>
        <label className="field">
          <span>Notes (optional)</span>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Goals, injuries, anything to remember"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
