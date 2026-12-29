import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Client } from '../db/db';
import { addDays, dateKey } from '../db/today';
import { saveFile } from '../lib/backup';
import { addMonths, monthOf, monthTitle } from '../lib/calendar';
import { buildLeaderboard } from '../lib/leaderboard';
import { buildSnapshot, makeSnapshotPicture } from '../lib/snapshot';
import { Sheet } from './Sheet';

/** One client's month as a picture: pick the month, add a message, see it, share it. */
export function SnapshotSheet({ client, onClose }: { client: Client; onClose: () => void }) {
  const today = dateKey();
  // In a month's first week it's usually last month that's being sent.
  const [month, setMonth] = useState(monthOf(addDays(today, -7)));
  const [message, setMessage] = useState('');
  const [showPlaces, setShowPlaces] = useState(false);
  const [picture, setPicture] = useState<{ key: string; url: string; bytes: Uint8Array } | null>(null);
  const [error, setError] = useState('');

  const snapshot = useLiveQuery(async () => {
    const [clients, sessions, homework] = await Promise.all([db.clients.toArray(), db.sessions.toArray(), db.homework.toArray()]);
    const board = client.onLeaderboard ? buildLeaderboard(clients, sessions, homework, month, today) : null;
    return buildSnapshot(client, sessions, homework, month, board, today);
  }, [client, month, today]);

  const loaded = snapshot?.month === month ? snapshot : undefined;
  const nothing = loaded && loaded.numbers.length === 0 && loaded.bests.length === 0;
  // Says exactly what the picture shows, so an out-of-date one is never shared.
  const key = loaded && !nothing ? JSON.stringify([loaded, message.trim(), showPlaces]) : '';

  useEffect(() => {
    if (!key) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const [snap, text, places] = JSON.parse(key);
        const blob = await makeSnapshotPicture(snap, { message: text, showPlaces: places });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (!stale) setPicture({ key, url: URL.createObjectURL(blob), bytes });
      } catch (e) {
        if (!stale) setError((e as Error).message);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key]);
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);

  const ready = picture !== null && picture.key === key;
  return (
    <Sheet
      title={`${client.name}’s monthly snapshot`}
      wide
      onCancel={onClose}
      onSubmit={async () => {
        if (ready && (await saveFile(picture.bytes, `snapshot-${month}.png`, 'image/png'))) onClose();
      }}
    >
      <div className="snap">
        <div className="lb-picture">
          {nothing ? <p className="muted snap-empty">Nothing recorded in {monthTitle(month)}.</p> : picture && key && <img src={picture.url} alt="The snapshot as a picture" />}
        </div>
        <div>
          <div className="cal-header">
            <strong className="cal-month" aria-live="polite">
              {monthTitle(month)}
            </strong>
            <div className="header-actions">
              <button type="button" className="btn btn-icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                ‹
              </button>
              <button type="button" className="btn btn-icon" aria-label="Next month" disabled={month >= monthOf(today)} onClick={() => setMonth(addMonths(month, 1))}>
                ›
              </button>
            </div>
          </div>
          <label className="field">
            <span>Message (optional)</span>
            <textarea rows={4} maxLength={400} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Great month! Let’s aim for 10 sessions next." />
          </label>
          {loaded && loaded.places.length > 0 && (
            <button type="button" role="checkbox" aria-checked={showPlaces} className={`list-row pick-row share-notes ${showPlaces ? 'picked' : ''}`} onClick={() => setShowPlaces(!showPlaces)}>
              <span className="pick-box" aria-hidden>
                {showPlaces ? '✓' : ''}
              </span>
              <span className="list-title">Include leaderboard places</span>
            </button>
          )}
          <p className="muted hint">Never includes notes or photos.</p>
          {error && <p className="error">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!ready}>
              Share
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
