import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DayClient } from '../db/db';
import { listClients } from '../db/clients';
import { listPrograms } from '../db/programs';
import { activeSession, startSession } from '../db/sessions';
import { addDays, addToDay, clearPastDays, dateKey, listDay, moveInDay, removeFromDay, setTimes } from '../db/today';
import { Sheet } from '../components/Sheet';
import { db } from '../db/db';
import { navigate } from '../lib/route';

/** Today's date key. Changes at midnight (and when the app comes back after being away). */
function useTodayKey() {
  const [key, setKey] = useState(dateKey);
  useEffect(() => {
    const check = () => setKey(dateKey());
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const timer = setTimeout(check, msToMidnight + 1000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [key]);
  // Yesterday's list goes away once the day is over.
  useEffect(() => {
    void clearPastDays(key);
  }, [key]);
  return key;
}

function longDate(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function DayRow({
  item,
  name,
  index,
  count,
  isToday,
}: {
  item: DayClient;
  name: string;
  index: number;
  count: number;
  isToday: boolean;
}) {
  const active = useLiveQuery(async () => (await activeSession(item.clientId)) ?? null, [item.clientId]);
  const programs = useLiveQuery(() => listPrograms(item.clientId), [item.clientId]);
  const [choosing, setChoosing] = useState(false);

  async function start(programId: string) {
    const s = await startSession(item.clientId, programId);
    navigate({ name: 'session', clientId: item.clientId, sessionId: s.id });
  }

  return (
    <li className="day-row">
      <div className="day-move">
        <button className="btn btn-icon" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => moveInDay(item.id, -1)}>
          ▲
        </button>
        <button
          className="btn btn-icon"
          aria-label={`Move ${name} down`}
          disabled={index === count - 1}
          onClick={() => moveInDay(item.id, 1)}
        >
          ▼
        </button>
      </div>
      <button className="day-name" onClick={() => navigate({ name: 'client', id: item.clientId })}>
        <span className="list-title">{name}</span>
        {active && <span className="list-sub day-live">Session in progress</span>}
      </button>
      <div className="day-times">
        <label className="time-field">
          <span>Start</span>
          <input
            type="time"
            aria-label={`${name} start time`}
            value={item.start}
            onChange={(e) => setTimes(item.id, { start: e.target.value })}
          />
        </label>
        <span className="muted" aria-hidden>
          –
        </span>
        <label className="time-field">
          <span>Finish</span>
          <input
            type="time"
            aria-label={`${name} finish time`}
            value={item.end}
            onChange={(e) => setTimes(item.id, { end: e.target.value })}
          />
        </label>
      </div>
      {isToday &&
        (active ? (
          <button
            className="btn btn-primary day-action"
            onClick={() => navigate({ name: 'session', clientId: item.clientId, sessionId: active.id })}
          >
            Resume
          </button>
        ) : (
          <button
            className="btn btn-primary day-action"
            disabled={!programs || programs.length === 0}
            title={programs?.length === 0 ? 'This client has no programs yet' : undefined}
            onClick={() => (programs!.length === 1 ? start(programs![0].id) : setChoosing(true))}
          >
            Start
          </button>
        ))}
      <button className="btn btn-icon btn-remove" aria-label={`Remove ${name} from the list`} onClick={() => removeFromDay(item.id)}>
        ✕
      </button>

      {choosing && programs && (
        <Sheet title={`Start a session for ${name}`} onCancel={() => setChoosing(false)}>
          <ul className="list">
            {programs.map((p) => (
              <li key={p.id}>
                <button type="button" className="list-row" onClick={() => start(p.id)}>
                  <span className="list-title">{p.name}</span>
                  <span className="list-sub">
                    {p.exerciseCount} exercise{p.exerciseCount === 1 ? '' : 's'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setChoosing(false)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}
    </li>
  );
}

function AddClientSheet({ date, onlist, onClose }: { date: string; onlist: Set<string>; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const clients = useLiveQuery(() => listClients({ archived: false, search }), [search]);
  return (
    <Sheet title="Add client" onCancel={onClose} onSubmit={onClose}>
      <input
        className="search"
        type="search"
        placeholder="Search clients"
        aria-label="Search clients"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {clients && clients.length === 0 && (
        <p className="muted">{search ? 'No matching clients.' : 'No clients yet. Add them on the Clients tab.'}</p>
      )}
      <ul className="list pick-list">
        {clients?.map((c) => {
          const added = onlist.has(c.id);
          return (
            <li key={c.id}>
              <button type="button" className="list-row" disabled={added} onClick={() => addToDay(date, c.id)}>
                <span className="list-title">{c.name}</span>
                <span className="list-sub">{added ? '✓ On the list' : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sheet-actions">
        <button type="submit" className="btn btn-primary">
          Done
        </button>
      </div>
    </Sheet>
  );
}

export function TodayScreen() {
  const today = useTodayKey();
  const [which, setWhich] = useState<'today' | 'tomorrow'>('today');
  const date = which === 'today' ? today : addDays(today, 1);
  const list = useLiveQuery(() => listDay(date), [date]);
  const names = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c.name])), []);
  const [adding, setAdding] = useState(false);

  return (
    <section>
      <div className="screen-header">
        <div>
          <h1>{which === 'today' ? 'Today' : 'Tomorrow'}</h1>
          <p className="muted day-date">{longDate(date)}</p>
        </div>
        <div className="segmented day-switch" role="radiogroup" aria-label="Day">
          {(['today', 'tomorrow'] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={which === w}
              className={which === w ? 'selected' : ''}
              onClick={() => setWhich(w)}
            >
              {w === 'today' ? 'Today' : 'Tomorrow'}
            </button>
          ))}
        </div>
      </div>

      {list && list.length === 0 && (
        <p className="muted empty">
          {which === 'today' ? 'No clients on today’s list yet.' : 'Nothing planned for tomorrow yet.'}
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="list day-list">
          {list.map((item, i) => (
            <DayRow
              key={item.id}
              item={item}
              index={i}
              count={list.length}
              name={names?.get(item.clientId) ?? 'Unknown client'}
              isToday={which === 'today'}
            />
          ))}
        </ul>
      )}

      <button className="btn btn-primary btn-block btn-start" onClick={() => setAdding(true)}>
        + Add client
      </button>

      {adding && list && (
        <AddClientSheet date={date} onlist={new Set(list.map((x) => x.clientId))} onClose={() => setAdding(false)} />
      )}
    </section>
  );
}
