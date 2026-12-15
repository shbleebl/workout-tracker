import { db } from './db';

/** To-dos still to do, oldest first. */
export async function listOpenTodos() {
  return db.todos.where('done').equals(0).sortBy('createdAt');
}

/** Recently completed to-dos, newest first. */
export async function listDoneTodos(limit = 20) {
  const done = await db.todos.where('done').equals(1).toArray();
  return done.sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)).slice(0, limit);
}

export function countOpenTodos() {
  return db.todos.where('done').equals(0).count();
}

export async function setTodoDone(id: string, done: boolean) {
  await db.todos.update(id, { done: done ? 1 : 0, doneAt: done ? Date.now() : null });
}

export async function deleteTodo(id: string) {
  await db.todos.delete(id);
}

/** Changes a to-do's text and/or client. */
export async function updateTodo(id: string, change: { text: string; clientId: string | null }) {
  const t = change.text.trim();
  if (!t) throw new Error('Type the to-do first');
  await db.todos.update(id, { text: t, clientId: change.clientId });
}

/** Adds a to-do typed on the To Do tab (not from a session). Client is optional. */
export async function addTodo(text: string, clientId: string | null = null) {
  const t = text.trim();
  if (!t) throw new Error('Type the to-do first');
  const todo = { id: crypto.randomUUID(), text: t, clientId, sessionId: null, done: 0 as const, createdAt: Date.now(), doneAt: null };
  await db.todos.add(todo);
  return todo;
}
