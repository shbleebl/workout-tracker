import { db } from './db';
import { addClient } from './clients';
import { addExercise, createProgram, defaultExercise } from './programs';
import { finishSession, setSessionTodoText, startSession } from './sessions';
import {
  activeGroupSessionFor,
  addToGroupSession,
  defaultProgramFor,
  finishGroupSession,
  listGroupMembers,
  startGroupSession,
} from './groupSessions';

beforeEach(() => Promise.all(['clients', 'programs', 'exercises', 'supersets', 'sessions', 'todos'].map((t) => db.table(t).clear())));

async function person(name: string, programs: string[]) {
  const c = await addClient({ name });
  const ps = [];
  for (const p of programs) {
    const prog = await createProgram(c.id, p);
    await addExercise(prog.id, { ...defaultExercise, name: `${p} squat` });
    ps.push(prog);
  }
  return { c, ps };
}

it('suggests the program a client did most recently', async () => {
  const { c, ps } = await person('Alex Sample', ['Day A', 'Day B']);
  expect(await defaultProgramFor(c.id)).toBe(ps[0].id);
  const s = await startSession(c.id, ps[1].id);
  await finishSession(s.id);
  expect(await defaultProgramFor(c.id)).toBe(ps[1].id);
  const none = await addClient({ name: 'No Programs' });
  expect(await defaultProgramFor(none.id)).toBeNull();
});

it('starts one linked session per person, each on their own program', async () => {
  const a = await person('Alex Sample', ['Day A', 'Day B']);
  const b = await person('Blair Sample', ['Legs']);
  const id = await startGroupSession('Weekend group', [
    { clientId: a.c.id, programId: a.ps[1].id },
    { clientId: b.c.id, programId: b.ps[0].id },
  ]);
  const members = await listGroupMembers(id);
  expect(members.map((m) => [m.clientId, m.programName, m.groupName, m.groupPosition])).toEqual([
    [a.c.id, 'Day B', 'Weekend group', 0],
    [b.c.id, 'Legs', 'Weekend group', 1],
  ]);
  expect(members[0].entries[0].name).toBe('Day B squat');
  expect(await activeGroupSessionFor([b.c.id])).toBe(id);

  // A late arrival joins at the end
  const c = await person('Casey Sample', ['Day A']);
  await addToGroupSession(id, { clientId: c.c.id, programId: c.ps[0].id });
  expect((await listGroupMembers(id)).map((m) => m.groupPosition)).toEqual([0, 1, 2]);
});

it('will not start someone who already has a session going', async () => {
  const a = await person('Alex Sample', ['Day A']);
  const b = await person('Blair Sample', ['Day A']);
  await startSession(b.c.id, b.ps[0].id);
  await expect(
    startGroupSession('Pair', [
      { clientId: a.c.id, programId: a.ps[0].id },
      { clientId: b.c.id, programId: b.ps[0].id },
    ]),
  ).rejects.toThrow(/Blair Sample already has a session/);
  expect(await db.sessions.count()).toBe(1); // nobody was started
});

it('finishing the group finishes everyone and sends each person’s to-dos to the To Do tab', async () => {
  const a = await person('Alex Sample', ['Day A']);
  const b = await person('Blair Sample', ['Day A']);
  const id = await startGroupSession('Pair', [
    { clientId: a.c.id, programId: a.ps[0].id },
    { clientId: b.c.id, programId: b.ps[0].id },
  ]);
  const [ma, mb] = await listGroupMembers(id);
  await setSessionTodoText(ma.id, 'Bring Alex a lighter band');
  await finishSession(mb.id); // Blair left early
  await finishGroupSession(id);
  expect((await listGroupMembers(id)).every((m) => m.finishedAt !== null)).toBe(true);
  expect((await db.todos.toArray()).map((t) => [t.text, t.clientId])).toEqual([['Bring Alex a lighter band', a.c.id]]);
  expect(await activeGroupSessionFor([a.c.id, b.c.id])).toBeNull();
});
