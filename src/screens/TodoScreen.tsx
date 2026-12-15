import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Todo } from '../db/db';
import { addTodo, deleteTodo, listDoneTodos, listOpenTodos, setTodoDone, updateTodo } from '../db/todos';
import { Sheet } from '../components/Sheet';
import { listClients } from '../db/clients';

function formatCreated(t: number) {
  const d = new Date(t);
  const date = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time}`;
}

function ClientSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const clients = useLiveQuery(() => listClients({ archived: false }), []);
  // Keep an archived client selectable if the to-do already belongs to one.
  const archived = useLiveQuery(async () => (value && !clients?.some((c) => c.id === value) ? await db.clients.get(value) : undefined), [value, clients]);
  return (
    <select className="new-todo-client" aria-label="Client (optional)" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">No client</option>
      {clients?.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
      {archived && <option value={archived.id}>{archived.name} (archived)</option>}
    </select>
  );
}

/** Change a to-do's words or client, or delete it. */
function EditTodo({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const [text, setText] = useState(todo.text);
  const [clientId, setClientId] = useState(todo.clientId ?? '');
  return (
    <Sheet
      title="Edit to-do"
      wide
      onCancel={onClose}
      onSubmit={async () => {
        if (!text.trim()) return;
        await updateTodo(todo.id, { text, clientId: clientId || null });
        onClose();
      }}
    >
      <label className="field">
        <span>To-do</span>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </label>
      <label className="field">
        <span>Client</span>
        <ClientSelect value={clientId} onChange={setClientId} />
      </label>
      <div className="sheet-actions">
        <button
          type="button"
          className="btn btn-danger-outline push-left"
          onClick={async () => {
            await deleteTodo(todo.id);
            onClose();
          }}
        >
          Delete to-do
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!text.trim()}>
          Save
        </button>
      </div>
    </Sheet>
  );
}

function TodoRow({ todo, clientName }: { todo: Todo; clientName?: string }) {
  const done = todo.done === 1;
  const [editing, setEditing] = useState(false);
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
      <button className="todo-edit-btn exercise-text" aria-label={`Edit “${todo.text}”`} onClick={() => setEditing(true)}>
        <span className="list-title todo-text">{todo.text}</span>
        <span className="list-sub">
          {clientName ? `${clientName} · ` : ''}Created {formatCreated(todo.createdAt)}
        </span>
      </button>
      {done && (
        <button className="btn btn-danger-outline" onClick={() => deleteTodo(todo.id)}>
          Delete
        </button>
      )}
      {editing && <EditTodo todo={todo} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** Type a to-do straight onto the list. Stays open for typing several in a row. */
function NewTodo() {
  const [text, setText] = useState('');
  const [clientId, setClientId] = useState('');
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
      <ClientSelect value={clientId} onChange={setClientId} />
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
