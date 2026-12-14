import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Todo } from '../db/db';
import { addTodo, deleteTodo, listDoneTodos, listOpenTodos, setTodoDone } from '../db/todos';
import { listClients } from '../db/clients';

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

/** Type a to-do straight onto the list. Stays open for typing several in a row. */
function NewTodo() {
  const [text, setText] = useState('');
  const [clientId, setClientId] = useState('');
  const clients = useLiveQuery(() => listClients({ archived: false }), []);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="card new-todo"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        await addTodo(text, clientId || null);
        setText('');
        input.current?.focus();
      }}
    >
      <input
        ref={input}
        className="search new-todo-text"
        aria-label="New to-do"
        placeholder="New to-do, e.g. Order resistance bands"
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="done"
      />
      <select className="new-todo-client" aria-label="Client (optional)" value={clientId} onChange={(e) => setClientId(e.target.value)}>
        <option value="">No client</option>
        {clients?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
        Add
      </button>
    </form>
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

      <NewTodo />

      {open.length === 0 ? (
        <p className="muted empty">Nothing to do. Add one above, or type it in a session’s “To do” box and it appears here when the session is finished.</p>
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
