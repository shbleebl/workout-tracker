import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Client } from '../db/db';
import { setLeaderboard } from '../db/clients';
import { boardName } from '../lib/leaderboard';
import { Sheet } from './Sheet';

/** One client's switch, and the name the board shows for them. Saves straight away. */
export function LeaderboardSwitch({ client, label }: { client: Client; label: string }) {
  const [nickname, setNickname] = useState(client.nickname ?? '');
  const on = client.onLeaderboard === true;
  return (
    <div className="lb-member">
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        className={`list-row pick-row ${on ? 'picked' : ''}`}
        onClick={() => setLeaderboard(client.id, { onLeaderboard: !on })}
      >
        <span className="pick-box" aria-hidden>
          {on ? '✓' : ''}
        </span>
        <span className="list-title">{label}</span>
      </button>
      {on && (
        <input
          className="lb-nickname"
          aria-label={`Nickname for ${client.name}`}
          value={nickname}
          placeholder={boardName({ name: client.name })}
          autoComplete="off"
          onChange={(e) => {
            setNickname(e.target.value);
            void setLeaderboard(client.id, { nickname: e.target.value });
          }}
        />
      )}
    </div>
  );
}

/** Picks who is on the leaderboard. */
export function LeaderboardMembers({ onClose }: { onClose: () => void }) {
  const clients = useLiveQuery(async () =>
    (await db.clients.toArray())
      .filter((c) => c.archived === 0 || c.onLeaderboard)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
  );
  return (
    <Sheet title="Who’s on the leaderboard" wide onCancel={onClose} onSubmit={onClose}>
      <p className="muted hint">Check with each client first. The box on the right is the name others will see: type a nickname, or leave it as shown.</p>
      {clients?.length === 0 && <p className="muted">No clients yet.</p>}
      <div className="lb-members">
        {clients?.map((c) => (
          <LeaderboardSwitch key={c.id} client={c} label={c.archived ? `${c.name} (archived)` : c.name} />
        ))}
      </div>
      <div className="sheet-actions">
        <button type="submit" className="btn btn-primary">
          Done
        </button>
      </div>
    </Sheet>
  );
}
