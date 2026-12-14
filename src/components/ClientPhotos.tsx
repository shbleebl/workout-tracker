import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Photo } from '../db/db';
import { addPhoto, deletePhoto, listPhotos, updatePhoto, type NewPhoto } from '../db/photos';
import { dateKey } from '../db/today';
import { resizeImage } from '../lib/image';
import { ConfirmSheet, Sheet } from './Sheet';

/** An object URL for a Blob, released again when no longer shown. */
function useObjectUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function formatPhotoDate(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function Thumb({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const url = useObjectUrl(photo.thumb);
  return (
    <li>
      <button className="photo-thumb" onClick={onOpen} aria-label={`Photo from ${formatPhotoDate(photo.date)}${photo.note ? `: ${photo.note}` : ''}`}>
        {url && <img src={url} alt="" />}
        <span className="photo-date">{formatPhotoDate(photo.date)}</span>
      </button>
    </li>
  );
}

/** Date and note fields, used when adding and when editing a photo. */
function PhotoDetails({
  title,
  preview,
  initial,
  onSave,
  onCancel,
}: {
  title: string;
  preview?: Blob;
  initial: { date: string; note: string };
  onSave: (v: { date: string; note: string }) => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(initial.date);
  const [note, setNote] = useState(initial.note);
  const url = useObjectUrl(preview);
  return (
    <Sheet title={title} onCancel={onCancel} onSubmit={() => onSave({ date: date || dateKey(), note })}>
      {url && <img className="photo-preview" src={url} alt="New photo preview" />}
      <label className="field">
        <span>Date</span>
        <input type="date" value={date} max={dateKey()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="field">
        <span>Note (optional)</span>
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Front, start of program" />
      </label>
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

function Viewer({ photos, index, onIndex, onClose }: { photos: Photo[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const photo = photos[index];
  const url = useObjectUrl(photo?.blob);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (!photo) return null;
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Photo">
      <div className="viewer-bar">
        <span className="viewer-date">
          {formatPhotoDate(photo.date)}
          <span className="viewer-count">
            {' '}
            · {index + 1} of {photos.length}
          </span>
        </span>
        <div className="header-actions">
          <button className="btn" onClick={() => setEditing(true)}>
            Edit
          </button>
          <button className="btn btn-danger-outline" onClick={() => setDeleting(true)}>
            Delete
          </button>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div className="viewer-main">
        <button className="btn viewer-nav" aria-label="Newer photo" disabled={index === 0} onClick={() => onIndex(index - 1)}>
          ‹
        </button>
        {url && <img className="viewer-img" src={url} alt={photo.note || `Photo from ${formatPhotoDate(photo.date)}`} />}
        <button
          className="btn viewer-nav"
          aria-label="Older photo"
          disabled={index === photos.length - 1}
          onClick={() => onIndex(index + 1)}
        >
          ›
        </button>
      </div>
      {photo.note && <p className="viewer-note">{photo.note}</p>}

      {editing && (
        <PhotoDetails
          title="Edit photo"
          initial={photo}
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            await updatePhoto(photo.id, v);
            setEditing(false);
          }}
        />
      )}
      {deleting && (
        <ConfirmSheet
          title="Delete photo?"
          message="This photo will be removed from the iPad. This can't be undone."
          confirmLabel="Delete photo"
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            await deletePhoto(photo.id);
            setDeleting(false);
            if (photos.length === 1) onClose();
            else if (index === photos.length - 1) onIndex(index - 1);
          }}
        />
      )}
    </div>
  );
}

export function ClientPhotos({ clientId }: { clientId: string }) {
  const photos = useLiveQuery(() => listPhotos(clientId), [clientId]);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Omit<NewPhoto, 'date' | 'note'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<number | null>(null);

  async function picked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same photo can be picked again
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const full = await resizeImage(file, 1600, 0.8);
      const thumb = await resizeImage(full.blob, 400, 0.75);
      setPending({ blob: full.blob, thumb: thumb.blob, width: full.width, height: full.height });
    } catch {
      setError('That photo could not be opened. Try another one.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2>Photos{photos?.length ? ` (${photos.length})` : ''}</h2>
        <div className="header-actions">
          <button className="btn" disabled={busy} onClick={() => library.current?.click()}>
            Choose from library
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={() => camera.current?.click()}>
            Take photo
          </button>
        </div>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Take photo file" onChange={picked} />
      <input ref={library} type="file" accept="image/*" hidden aria-label="Choose photo file" onChange={picked} />

      {busy && <p className="muted">Preparing photo…</p>}
      {error && <p className="error">{error}</p>}
      {photos && photos.length === 0 && !busy && <p className="muted">No photos yet. Photos stay on this iPad.</p>}
      {photos && photos.length > 0 && (
        <ul className="photo-grid">
          {photos.map((p, i) => (
            <Thumb key={p.id} photo={p} onOpen={() => setViewing(i)} />
          ))}
        </ul>
      )}

      {pending && (
        <PhotoDetails
          title="Add photo"
          preview={pending.thumb}
          initial={{ date: dateKey(), note: '' }}
          onCancel={() => setPending(null)}
          onSave={async (v) => {
            await addPhoto(clientId, { ...pending, ...v });
            setPending(null);
          }}
        />
      )}
      {viewing !== null && photos && (
        <Viewer photos={photos} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}
