import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DayClient } from '../db/db';
import { listClients } from '../db/clients';
import { listPrograms } from '../db/programs';
import { activeSession, startSession } from '../db/sessions';
import { addDays, addToDay, clearPastDays, dateKey, isGroupRow, listDay, moveInDay, removeFromDay, setDayPeople, setTimes } from '../db/today';
import { Sheet } from '../components/Sheet';
import { AddGroupSheet, DayPeopleSheet, peopleSummary } from '../components/GroupSheets';
import { db } from '../db/db';
import { navigate, sessionRoute } from '../lib/route';
import { StartGroupSheet } from '../components/StartGroupSheet';
import { activeGroupSessionFor } from '../db/groupSessions';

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

function MoveButtons({ item, name, index, count }: { item: DayClient; name: string; index: number; count: number }) {
  return (
    <div className="day-move">
      <button className="btn btn-icon" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => moveInDay(item.id, -1)}>
        ▲
      </button>
      <button className="btn btn-icon" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => moveInDay(item.id, 1)}>
        ▼
      </button>
    </div>
  );
}

function TimeFields({ item, name }: { item: DayClient; name: string }) {
  return (
    <div className="day-times">
      <label className="time-field">
        <span>Start</span>
        <input type="time" aria-label={`${name} start time`} value={item.start} onChange={(e) => setTimes(item.id, { start: e.target.value })} />
      </label>
      <span className="muted" aria-hidden>
        –
      </span>
      <label className="time-field">
        <span>Finish</span>
        <input type="time" aria-label={`${name} finish time`} value={item.end} onChange={(e) => setTimes(item.id, { end: e.target.value })} />
      </label>
    </div>
  );
}

const RemoveButton = ({ item, name }: { item: DayClient; name: string }) => (
  <button className="btn btn-icon btn-remove" aria-label={`Remove ${name} from the list`} onClick={() => removeFromDay(item.id)}>
    ✕
  </button>
);

/** A group training together: one row, one time, one Start for everyone. */
function GroupRow({
  item,
  names,
  index,
  count,
  isToday,
}: {
  item: DayClient;
  names: Map<string, string> | undefined;
  index: number;
  count: number;
  isToday: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [starting, setStarting] = useState(false);
  const running = useLiveQuery(async () => (await activeGroupSessionFor(item.clientIds)) ?? null, [item.clientIds.join()]);
  const name = item.name || 'Group';
  return (
    <li className="day-row day-group">
      <MoveButtons item={item} name={name} index={index} count={count} />
      <button className="day-name" aria-label={`Change who’s in ${name}`} onClick={() => setEditing(true)}>
        <span className="list-title">
          <span className="group-tag">Group</span> {name}
        </span>
        <span className="list-sub">
          {item.clientIds.length} {item.clientIds.length === 1 ? 'person' : 'people'} · {peopleSummary(item.clientIds, names)}
        </span>
      </button>
      <TimeFields item={item} name={name} />
      {isToday &&
        (running ? (
          <button className="btn btn-primary day-action" onClick={() => navigate({ name: 'group', id: running })}>
            Resume
          </button>
        ) : (
          <button className="btn btn-primary day-action" disabled={item.clientIds.length === 0} onClick={() => setStarting(true)}>
            Start
          </button>
        ))}
      <RemoveButton item={item} name={name} />
      {starting && (
        <StartGroupSheet
          name={name}
          clientIds={item.clientIds}
          onCancel={() => setStarting(false)}
          onStarted={(id) => navigate({ name: 'group', id })}
        />
      )}
      {editing && (
        <DayPeopleSheet
          title={`Who’s in ${name}`}
          initial={item.clientIds}
          onCancel={() => setEditing(false)}
          onSave={async (ids) => {
            await setDayPeople(item.id, ids);
            setEditing(false);
          }}
        />
      )}
    </li>
  );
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
  const clientId = item.clientIds[0];
  const active = useLiveQuery(async () => (await activeSession(clientId)) ?? null, [clientId]);
  const programs = useLiveQuery(() => listPrograms(clientId), [clientId]);
  const [choosing, setChoosing] = useState(false);

  async function start(programId: string) {
    const s = await startSession(clientId, programId);
    navigate({ name: 'session', clientId: clientId, sessionId: s.id });
  }

  return (
    <li className="day-row">
      <MoveButtons item={item} name={name} index={index} count={count} />
      <button className="day-name" onClick={() => navigate({ name: 'client', id: clientId })}>
        <span className="list-title">{name}</span>
        {active && <span className="list-sub day-live">Session in progress</span>}
      </button>
      <TimeFields item={item} name={name} />
      {isToday &&
        (active ? (
          <button
            className="btn btn-primary day-action"
            onClick={() => navigate(sessionRoute(active))}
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
      <RemoveButton item={item} name={name} />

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
  const [adding, setAdding] = useState<'client' | 'group' | null>(null);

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
          {list.map((item, i) =>
            isGroupRow(item) ? (
              <GroupRow key={item.id} item={item} names={names} index={i} count={list.length} isToday={which === 'today'} />
            ) : (
              <DayRow
                key={item.id}
                item={item}
                index={i}
                count={list.length}
                name={names?.get(item.clientIds[0]) ?? 'Unknown client'}
                isToday={which === 'today'}
              />
            ),
          )}
        </ul>
      )}

      <div className="add-row day-add">
        <button className="btn btn-primary" onClick={() => setAdding('client')}>
          + Add client
        </button>
        <button className="btn btn-primary" onClick={() => setAdding('group')}>
          + Add group
        </button>
      </div>

      {adding === 'client' && list && (
        <AddClientSheet
          date={date}
          onlist={new Set(list.filter((x) => !isGroupRow(x)).map((x) => x.clientIds[0]))}
          onClose={() => setAdding(null)}
        />
      )}
      {adding === 'group' && list && (
        <AddGroupSheet
          date={date}
          dayLabel={which === 'today' ? 'Today' : 'Tomorrow'}
          onList={new Set(list.flatMap((x) => (x.groupId ? [x.groupId] : [])))}
          names={names}
          onClose={() => setAdding(null)}
        />
      )}
    </section>
  );
}
