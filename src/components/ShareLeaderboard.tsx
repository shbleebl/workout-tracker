import { useEffect, useState } from 'react';
import { saveFile } from '../lib/backup';
import type { Leaderboard } from '../lib/leaderboard';
import { makeLeaderboardPicture } from '../lib/leaderboardPicture';
import { Sheet } from './Sheet';

/** Shows the picture first, so the trainer sees exactly what will be sent, then shares it. */
export function ShareLeaderboard({ board, month, finished, onClose }: { board: Leaderboard; month: string; finished: boolean; onClose: () => void }) {
  // Kept as it was when opened: the picture shown is always the picture sent.
  const [snapshot] = useState({ board, month, finished });
  const [picture, setPicture] = useState<{ url: string; bytes: Uint8Array } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let url = '';
    let closed = false;
    makeLeaderboardPicture(snapshot.board, snapshot.month, snapshot.finished)
      .then(async (blob) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (closed) return;
        url = URL.createObjectURL(blob);
        setPicture({ url, bytes });
      })
      .catch((e: Error) => !closed && setError(e.message));
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [snapshot]);

  return (
    <Sheet
      title="Share picture"
      onCancel={onClose}
      onSubmit={async () => {
        if (picture && (await saveFile(picture.bytes, `leaderboard-${snapshot.month}.png`, 'image/png'))) onClose();
      }}
    >
      <p className="muted hint">Anyone you send this to can see these names and results.</p>
      {error && <p className="error">{error}</p>}
      <div className="lb-picture">{picture && <img src={picture.url} alt="The leaderboard as a picture" />}</div>
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!picture}>
          Share
        </button>
      </div>
    </Sheet>
  );
}
