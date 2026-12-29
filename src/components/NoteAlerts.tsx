import type { Session } from '../db/db';
import { hasNoteAlert, keepNoteAlert, removeNoteAlert } from '../db/sessions';
import { formatHistoryDate } from '../lib/history';

/** Notes from past sessions, shown until each is deleted or kept in the client's notes. */
export function NoteAlerts({ sessions }: { sessions: Session[] }) {
  return sessions.filter(hasNoteAlert).map((s) => (
    <section key={s.id} className="note-alert" aria-label="Note from last time">
      <div className="note-alert-text">
        <strong>
          Note from {formatHistoryDate(s.startedAt)} · {s.programName}
        </strong>
        <p className="notes">{s.notes.trim()}</p>
      </div>
      <div className="note-alert-actions">
        <button className="btn" onClick={() => removeNoteAlert(s.id)}>
          Delete alert
        </button>
        <button className="btn btn-primary" onClick={() => keepNoteAlert(s.id)}>
          Keep in client notes
        </button>
      </div>
    </section>
  ));
}
