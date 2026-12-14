import { db } from './db';
import { addClient, countArchived, getClient, listClients, setArchived, updateClient } from './clients';

// Made-up test clients only.
beforeEach(async () => {
  await db.clients.clear();
});

it('adds a client with cleaned-up fields', async () => {
  const c = await addClient({ name: '  Test   Person  ', notes: ' sore knee ' });
  expect(c.name).toBe('Test Person');
  expect(c.notes).toBe('sore knee');
  expect(c.archived).toBe(0);
  expect(await getClient(c.id)).toEqual(c);
});

it('rejects a blank name', async () => {
  await expect(addClient({ name: '   ' })).rejects.toThrow('required');
  await expect(db.clients.count()).resolves.toBe(0);
});

it('edits a client', async () => {
  const c = await addClient({ name: 'Alex Sample' });
  await updateClient(c.id, { name: 'Alex Example', notes: 'prefers mornings' });
  const updated = await getClient(c.id);
  expect(updated?.name).toBe('Alex Example');
  expect(updated?.notes).toBe('prefers mornings');
  await expect(updateClient('missing-id', { name: 'X' })).rejects.toThrow('not found');
});

it('lists active clients by name, with search, and archives/restores', async () => {
  const zed = await addClient({ name: 'Zed Placeholder' });
  await addClient({ name: 'amy demo' });
  await addClient({ name: 'Ben Fictional' });

  expect((await listClients({ archived: false })).map((c) => c.name)).toEqual([
    'amy demo',
    'Ben Fictional',
    'Zed Placeholder',
  ]);
  expect((await listClients({ archived: false, search: 'FIC' })).map((c) => c.name)).toEqual(['Ben Fictional']);

  await setArchived(zed.id, true);
  expect((await listClients({ archived: false })).map((c) => c.name)).toEqual(['amy demo', 'Ben Fictional']);
  expect((await listClients({ archived: true })).map((c) => c.name)).toEqual(['Zed Placeholder']);
  expect(await countArchived()).toBe(1);

  await setArchived(zed.id, false);
  expect(await countArchived()).toBe(0);
});
