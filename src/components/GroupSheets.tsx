import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ClientGroup } from '../db/db';
import { createGroup, deleteGroup, listGroups, updateGroup } from '../db/groups';
import { addGroupToDay } from '../db/today';
import { ClientPicker } from './ClientPicker';
import { ConfirmSheet, Sheet } from './Sheet';

/** "Alex, Blair, Casey +4" */
export function peopleSummary(ids: string[], names: Map<string, string> | undefined, show = 3) {
  const list = ids.map((id) => names?.get(id) ?? 'Unknown client');
  return list.length <= show ? list.join(', ') : `${list.slice(0, show).join(', ')} +${list.length - show}`;
}

/** Name and people of a saved group, for making or changing it. */
function GroupForm({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial?: ClientGroup;
  onSave: (v: { name: string; clientIds: string[] }) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [ids, setIds] = useState<string[]>(initial?.clientIds ?? []);
  const [error, setError] = useState('');
  return (
    <Sheet
      title={initial ? 'Edit group' : 'New group'}
      wide
      onCancel={onCancel}
      onSubmit={async () => {
        try {
          await onSave({ name, clientIds: ids });
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      <label className="field">
        <span>Group name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend group, Sam & Riley" autoFocus={!initial} />
      </label>
      <ClientPicker selected={ids} onChange={setIds} />
      {error && <p className="error">{error}</p>}
      <div className="sheet-actions">
        {onDelete && (
          <button type="button" className="btn btn-danger-outline push-left" onClick={onDelete}>
            Delete group
          </button>
        )}
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          {initial ? 'Save' : 'Save and add'}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Lists saved groups: tap one to put it on the day. Also makes, edits and
 * deletes saved groups.
 */
export function AddGroupSheet({
  date,
  dayLabel,
  onList,
  names,
  onClose,
}: {
  date: string;
  dayLabel: string;
  /** Saved groups already on this day's list. */
  onList: Set<string>;
  names: Map<string, string> | undefined;
  onClose: () => void;
}) {
  const groups = useLiveQuery(listGroups, []);
  const [form, setForm] = useState<'new' | ClientGroup | null>(null);
  const [deleting, setDeleting] = useState<ClientGroup | null>(null);

  if (form) {
    return (
      <GroupForm
        initial={form === 'new' ? undefined : form}
        onCancel={() => setForm(null)}
        onDelete={form === 'new' ? undefined : () => (setDeleting(form), setForm(null))}
        onSave={async (v) => {
          if (form === 'new') {
            const g = await createGroup(v);
            await addGroupToDay(date, g.id);
            onClose();
          } else {
            await updateGroup(form.id, v);
            setForm(null);
          }
        }}
      />
    );
  }
  if (deleting) {
    return (
      <ConfirmSheet
        title={`Delete “${deleting.name}”?`}
        message="The saved group is deleted. Clients, their sessions, and any day it's already on stay as they are."
        confirmLabel="Delete group"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          await deleteGroup(deleting.id);
          setDeleting(null);
        }}
      />
    );
  }

  return (
    <Sheet title="Add group" wide onCancel={onClose} onSubmit={onClose}>
      {groups && groups.length === 0 && <p className="muted">No saved groups yet. Make one for clients who train together.</p>}
      <ul className="list pick-list">
        {groups?.map((g) => {
          const added = onList.has(g.id);
          return (
            <li key={g.id} className="group-pick">
              <button
                type="button"
                className="list-row"
                disabled={added}
                aria-label={`Add ${g.name} to ${dayLabel}`}
                onClick={async () => {
                  await addGroupToDay(date, g.id);
                  onClose();
                }}
              >
                <span className="list-title">{g.name}</span>
                <span className="list-sub">
                  {added ? '✓ On the list · ' : ''}
                  {g.clientIds.length} people · {peopleSummary(g.clientIds, names)}
                </span>
              </button>
              <button type="button" className="btn" aria-label={`Edit ${g.name}`} onClick={() => setForm(g)}>
                Edit
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sheet-actions">
        <button type="button" className="btn push-left" onClick={() => setForm('new')}>
          + New group
        </button>
        <button type="submit" className="btn btn-primary">
          Done
        </button>
      </div>
    </Sheet>
  );
}

/** Changes who is in a group row for that day only. */
export function DayPeopleSheet({
  title,
  initial,
  onSave,
  onCancel,
}: {
  title: string;
  initial: string[];
  onSave: (ids: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [ids, setIds] = useState(initial);
  return (
    <Sheet title={title} wide onCancel={onCancel} onSubmit={() => onSave(ids)}>
      <p className="muted hint">Changes who’s in for this day only. The saved group stays the same.</p>
      <ClientPicker selected={ids} onChange={setIds} />
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={ids.length === 0}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
