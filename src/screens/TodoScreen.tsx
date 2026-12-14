import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Todo } from '../db/db';
import { deleteTodo, listDoneTodos, listOpenTodos, setTodoDone } from '../db/todos';

function formatCreated(t: number) {
  const d = new Date(t);
  const date = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time}`;
}

function TodoRow({ todo, clientName }: { todo: Todo; clientName?: string }) {
  const done = todo.done === 1;
  return (
    <li className={`todo-row ${done ? 'todo-done' : ''}`}>
      <button
        className="done-btn"
        aria-label={done ? `Mark “${todo.text}” not done` : `Mark “${todo.text}” done`}
        aria-pressed={done}
        onClick={() => setTodoDone(todo.id, !done)}
      >
        ✓
      </button>
      <span className="exercise-text">
        <span className="list-title todo-text">{todo.text}</span>
        <span className="list-sub">
          {clientName ? `${clientName} · ` : ''}Created {formatCreated(todo.createdAt)}
        </span>
      </span>
      {done && (
        <button className="btn btn-danger-outline" onClick={() => deleteTodo(todo.id)}>
          Delete
        </button>
      )}
    </li>
  );
}

export function TodoScreen() {
  const open = useLiveQuery(listOpenTodos, []);
  const done = useLiveQuery(() => listDoneTodos(), []) ?? [];
  const clientNames = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c.name])), []);
  const [showDone, setShowDone] = useState(false);

  if (open === undefined) return null;

  return (
    <section>
      <div className="screen-header">
        <h1>To Do</h1>
      </div>

      {open.length === 0 ? (
        <p className="muted empty">Nothing to do. Items typed in a session's “To do” box appear here when the session is finished.</p>
      ) : (
        <ul className="list">
          {open.map((t) => (
            <TodoRow key={t.id} todo={t} clientName={t.clientId ? clientNames?.get(t.clientId) : undefined} />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <>
          <button className="btn btn-block" onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide completed' : `Show completed (${done.length})`}
          </button>
          {showDone && (
            <ul className="list todo-done-list">
              {done.map((t) => (
                <TodoRow key={t.id} todo={t} clientName={t.clientId ? clientNames?.get(t.clientId) : undefined} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
