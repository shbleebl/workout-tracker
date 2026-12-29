import { useRef, useState } from 'react';
import type { ProgramSummary } from '../db/programs';
import { saveFile } from '../lib/backup';
import {
  collectPrograms,
  exerciseCount,
  importPrograms,
  makeShareFile,
  programsAsText,
  readShareFile,
  shareFileName,
  shareText,
  type SharedFile,
} from '../lib/share';
import { Sheet } from './Sheet';

type Audience = 'client' | 'trainer';

/** Tick programs, choose who they're for, then hand them to the share sheet. */
export function ShareProgramsSheet({ programs, onClose }: { programs: ProgramSummary[]; onClose: () => void }) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(programs.map((p) => p.id)));
  const [audience, setAudience] = useState<Audience>('client');
  const [notes, setNotes] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const chosen = programs.filter((p) => picked.has(p.id));

  async function share() {
    setBusy(true);
    setMessage('');
    try {
      const shared = await collectPrograms(chosen.map((p) => p.id));
      if (audience === 'client') {
        const result = await shareText(programsAsText(shared, { notes }), chosen.map((p) => p.name).join(' + '));
        if (result === 'copied') setMessage('Copied. Paste it into a text message.');
        else if (result === 'shared') onClose();
      } else {
        const bytes = new TextEncoder().encode(makeShareFile(shared));
        if (await saveFile(bytes, shareFileName(chosen.map((p) => p.name)), 'application/json')) onClose();
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Sheet title="Share programs" wide onCancel={onClose} onSubmit={share}>
      <p className="muted hint">Sends the weights and reps from each program’s most recent session.</p>
      <ul className="list share-programs">
        {programs.map((p) => {
          const on = picked.has(p.id);
          return (
            <li key={p.id}>
              <button type="button" role="checkbox" aria-checked={on} className={`list-row pick-row ${on ? 'picked' : ''}`} onClick={() => toggle(p.id)}>
                <span className="pick-box" aria-hidden>
                  {on ? '✓' : ''}
                </span>
                <span className="list-title">{p.name}</span>
                <span className="list-sub">
                  {p.exerciseCount} exercise{p.exerciseCount === 1 ? '' : 's'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="share-audience" role="radiogroup" aria-label="Share with">
        {(
          [
            ['client', 'The client', 'As a text message'],
            ['trainer', 'Another trainer', 'As a file for this app'],
          ] as const
        ).map(([value, label, detail]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={audience === value}
            className={`btn choice-btn ${audience === value ? 'choice-selected' : ''}`}
            onClick={() => setAudience(value)}
          >
            <span className="list-title">{label}</span>
            <span className="list-sub">{detail}</span>
          </button>
        ))}
      </div>

      {audience === 'client' ? (
        <button type="button" role="checkbox" aria-checked={notes} className={`list-row pick-row share-notes ${notes ? 'picked' : ''}`} onClick={() => setNotes(!notes)}>
          <span className="pick-box" aria-hidden>
            {notes ? '✓' : ''}
          </span>
          <span className="list-title">Include exercise notes</span>
          <span className="list-sub">e.g. machine settings</span>
        </button>
      ) : (
        <p className="muted hint">
          Exercise notes are included. They save the file, then tap Import on a client’s page in their app. Sessions, photos and the client’s name are not included.
        </p>
      )}

      {message && <p className="share-message">{message}</p>}
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={chosen.length === 0 || busy}>
          {chosen.length === 0 ? 'Share' : `Share ${chosen.length} ${chosen.length === 1 ? 'program' : 'programs'}`}
        </button>
      </div>
    </Sheet>
  );
}

/** The Import button: pick a shared file, see what's in it, add it to this client. */
export function ImportProgramsButton({ clientId, clientName }: { clientId: string; clientName: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<SharedFile | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ''; // so the same file can be picked again
    if (!f) return;
    setDone('');
    try {
      setError('');
      setFile(readShareFile(await f.text()));
    } catch (err) {
      setFile(null);
      setError((err as Error).message);
    }
  }
  const close = () => {
    setFile(null);
    setError('');
  };
  const n = file?.programs.length ?? 0;

  return (
    <>
      <button className="btn" onClick={() => input.current?.click()}>
        Import
      </button>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Programs file" onChange={picked} />
      {(file || error) && (
        <Sheet
          title="Import programs"
          wide
          onCancel={close}
          onSubmit={async () => {
            if (!file) return;
            try {
              await importPrograms(clientId, file.programs);
              setDone(`Added ${n} ${n === 1 ? 'program' : 'programs'}.`);
              close();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          {file ? (
            <>
              <p className="muted hint">
                These will be added to {clientName}’s programs. Nothing they already have is changed.
              </p>
              <ul className="list">
                {file.programs.map((p, i) => (
                  <li key={i} className="import-row">
                    <span className="list-title">{p.name}</span>
                    <span className="list-sub">
                      {exerciseCount(p)} exercise{exerciseCount(p) === 1 ? '' : 's'}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {error && <p className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={close}>
              {file ? 'Cancel' : 'Close'}
            </button>
            {file && (
              <button type="submit" className="btn btn-primary">
                Add {n} {n === 1 ? 'program' : 'programs'}
              </button>
            )}
          </div>
        </Sheet>
      )}
      {done && (
        <span className="import-done" role="status">
          {done}
        </span>
      )}
    </>
  );
}
