import { db } from './db';
import { addClient, setArchived } from './clients';
import { createGroup, deleteGroup, listGroups, updateGroup } from './groups';
import { addGroupToDay, addToDay, isGroupRow, listDay, setDayPeople } from './today';

beforeEach(() => Promise.all([db.groups.clear(), db.dayClients.clear(), db.clients.clear()]));

it('needs a name and at least two people', async () => {
  await expect(createGroup({ name: ' ', clientIds: ['a', 'b'] })).rejects.toThrow(/name/);
  await expect(createGroup({ name: 'Pair', clientIds: ['a', 'a'] })).rejects.toThrow(/two people/);
  const g = await createGroup({ name: ' Weekend group ', clientIds: ['a', 'b', 'c'] });
  expect(g).toMatchObject({ name: 'Weekend group', clientIds: ['a', 'b', 'c'] });
  await updateGroup(g.id, { name: 'Saturday group', clientIds: ['a', 'b'] });
  expect((await listGroups()).map((x) => x.name)).toEqual(['Saturday group']);
});

it('adds a saved group to a day without archived clients, and day edits leave the saved group alone', async () => {
  const a = await addClient({ name: 'Ari Example' });
  const b = await addClient({ name: 'Bo Example' });
  const c = await addClient({ name: 'Cy Example' });
  await setArchived(c.id, true);
  const g = await createGroup({ name: 'Weekend group', clientIds: [a.id, b.id, c.id] });

  await addToDay('2026-12-19', a.id);
  const row = await addGroupToDay('2026-12-19', g.id);
  expect(row).toMatchObject({ name: 'Weekend group', groupId: g.id, clientIds: [a.id, b.id], position: 1 });
  expect((await listDay('2026-12-19')).map(isGroupRow)).toEqual([false, true]);

  await setDayPeople(row.id, [a.id]);
  expect((await db.dayClients.get(row.id))!.clientIds).toEqual([a.id]);
  expect((await db.groups.get(g.id))!.clientIds).toEqual([a.id, b.id, c.id]);
  expect(isGroupRow({ name: 'Weekend group', clientIds: [a.id] })).toBe(true); // still a group, even with one person

  await deleteGroup(g.id);
  expect(await db.dayClients.count()).toBe(2); // the day's rows stay
});
