import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from './App';
import { db } from './db/db';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], updateServiceWorker: () => {} }),
}));

beforeEach(async () => {
  window.location.hash = '';
  sessionStorage.clear();
  await Promise.all([db.clients.clear(), db.programs.clear(), db.exercises.clear(), db.supersets.clear(), db.sessions.clear(), db.todos.clear(), db.dayClients.clear(), db.photos.clear(), db.groups.clear(), db.homework.clear()]);
});

it('switches between the main screens', async () => {
  render(<App />);
  expect(await screen.findByText(/No clients on today’s list yet/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Clients' }));
  expect(await screen.findByRole('heading', { name: 'Clients' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(await screen.findByRole('heading', { name: 'Storage on this iPad' })).toBeInTheDocument();
});

it('adds, edits, archives and restores a client', async () => {
  window.location.hash = '#/clients';
  render(<App />);

  // Add
  fireEvent.click(await screen.findByRole('button', { name: '+ Add client' }));
  let dialog = screen.getByRole('dialog', { name: 'Add client' });
  fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Pat Placeholder' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

  // Lands on the new client's page
  expect(await screen.findByRole('heading', { name: 'Pat Placeholder' })).toBeInTheDocument();

  // Edit
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  dialog = screen.getByRole('dialog', { name: 'Edit client' });
  fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Pat Example' } });
  fireEvent.change(within(dialog).getByLabelText('Notes (optional)'), { target: { value: 'Left shoulder' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('heading', { name: 'Pat Example' })).toBeInTheDocument();
  expect(screen.getByText('Left shoulder')).toBeInTheDocument();

  // Archive, then it disappears from the active list
  fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
  expect(await screen.findByText(/This client is archived/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '‹ Clients' }));
  expect(await screen.findByText(/No clients yet/)).toBeInTheDocument();

  // Find it under Archived and restore it
  fireEvent.click(await screen.findByRole('button', { name: 'Archived (1)' }));
  fireEvent.click(await screen.findByRole('button', { name: /Pat Example/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Restore' }));
  fireEvent.click(screen.getByRole('button', { name: '‹ Clients' }));
  expect(await screen.findByRole('button', { name: /Pat Example/ })).toBeInTheDocument();
});

it('will not save a client without a name', async () => {
  window.location.hash = '#/clients';
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '+ Add client' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Enter a name.')).toBeInTheDocument();
  expect(await db.clients.count()).toBe(0);
});

it('builds a program with exercises of different types', async () => {
  window.location.hash = '#/clients';
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '+ Add client' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Casey Test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  // New program opens straight away
  fireEvent.click(await screen.findByRole('button', { name: '+ New program' }));
  fireEvent.change(screen.getByLabelText('Program name'), { target: { value: 'Day A' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('heading', { name: 'Day A' })).toBeInTheDocument();

  // Weight exercise: 3 x 10, 135 lb via typing, then +5
  fireEvent.click(screen.getByRole('button', { name: '+ Add exercise' }));
  let dialog = screen.getByRole('dialog', { name: 'Add exercise' });
  fireEvent.change(within(dialog).getByLabelText('Exercise'), { target: { value: 'Back squat' } });
  const weight = within(dialog).getByLabelText(/^Weight \(lb\)/);
  fireEvent.focus(weight);
  fireEvent.change(weight, { target: { value: '135' } });
  fireEvent.blur(weight);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Increase Weight' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/3 × 10 @ 140 lb/)).toBeInTheDocument();

  // Weight exercise with a typed band instead of pounds
  fireEvent.click(screen.getByRole('button', { name: '+ Add exercise' }));
  dialog = screen.getByRole('dialog', { name: 'Add exercise' });
  fireEvent.change(within(dialog).getByLabelText('Exercise'), { target: { value: 'Band row' } });
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Other' }));
  fireEvent.change(within(dialog).getByLabelText('Weight'), { target: { value: 'Red band' } });
  fireEvent.change(within(dialog).getByLabelText('Notes (optional)'), { target: { value: 'Anchor at door height' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/3 × 10 @ Red band/)).toBeInTheDocument();
  expect(screen.getByText('Anchor at door height')).toBeInTheDocument();

  // Distance exercise in meters
  fireEvent.click(screen.getByRole('button', { name: '+ Add exercise' }));
  dialog = screen.getByRole('dialog', { name: 'Add exercise' });
  fireEvent.change(within(dialog).getByLabelText('Exercise'), { target: { value: 'Row' } });
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Distance' }));
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Meters' }));
  const dist = within(dialog).getByLabelText(/^Distance \(m\)/);
  fireEvent.focus(dist);
  fireEvent.change(dist, { target: { value: '500' } });
  fireEvent.blur(dist);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/3 × 500 m/)).toBeInTheDocument();

  // Reorder: move Row above Back squat
  fireEvent.click(screen.getByRole('button', { name: 'Move Row up' }));
  await waitFor(() => {
    const names = screen.getAllByRole('button', { name: /^Edit / }).map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Edit Back squat', 'Edit Row', 'Edit Band row']);
  });

  // Back on the client page the program shows its count
  fireEvent.click(screen.getByRole('button', { name: '‹ Casey Test' }));
  expect(await screen.findByText('3 exercises')).toBeInTheDocument();
});

it('builds a superset and sets a default rest', async () => {
  window.location.hash = '#/clients';
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '+ Add client' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Riley Mock' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  fireEvent.click(await screen.findByRole('button', { name: '+ New program' }));
  fireEvent.change(screen.getByLabelText('Program name'), { target: { value: 'Circuit' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  // Regular exercise with a 1:30 default rest
  fireEvent.click(await screen.findByRole('button', { name: '+ Add exercise' }));
  let dialog = screen.getByRole('dialog', { name: 'Add exercise' });
  fireEvent.change(within(dialog).getByLabelText('Exercise'), { target: { value: 'Deadlift' } });
  const rest = within(dialog).getByLabelText(/^Default rest/);
  expect(rest).toHaveValue('Off');
  fireEvent.focus(rest);
  fireEvent.change(rest, { target: { value: '1:30' } });
  fireEvent.blur(rest);
  // "+ Add exercise" only adds regular exercises: no Superset switch
  expect(within(dialog).queryByRole('radio', { name: 'Superset' })).toBeNull();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/rest 1:30/)).toBeInTheDocument();

  // Superset: 3 rounds, 1:00 rest by default
  fireEvent.click(screen.getByRole('button', { name: '+ Add superset' }));
  dialog = await screen.findByRole('dialog', { name: 'Superset' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('3 rounds · rest 1:00 after each round')).toBeInTheDocument();

  for (const name of ['Push-up', 'Air squat']) {
    fireEvent.click(screen.getByRole('button', { name: '+ Add to superset' }));
    dialog = screen.getByRole('dialog', { name: 'Add to superset' });
    // Sets, rest and the Regular/Superset switch are hidden inside a superset
    expect(within(dialog).queryByLabelText('Sets')).toBeNull();
    expect(within(dialog).queryByRole('radio', { name: 'Regular exercise' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Bodyweight' }));
    fireEvent.change(within(dialog).getByLabelText('Exercise'), { target: { value: name } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await screen.findByRole('button', { name: `Edit ${name}` });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); // closed before the next one opens
  }
  expect(screen.getByText('2A')).toBeInTheDocument();
  expect(screen.getByText('2B')).toBeInTheDocument();
  expect(screen.getAllByText(/^10 reps · Bodyweight/)).toHaveLength(2);
});

it('has one Superset choice that joins the nearest superset or makes one', async () => {
  window.location.hash = '#/clients';
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '+ Add client' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sam Fake' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  fireEvent.click(await screen.findByRole('button', { name: '+ New program' }));
  fireEvent.change(screen.getByLabelText('Program name'), { target: { value: 'Day B' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  async function addRegular(name: string) {
    fireEvent.click(await screen.findByRole('button', { name: '+ Add exercise' }));
    const d = screen.getByRole('dialog', { name: 'Add exercise' });
    fireEvent.change(within(d).getByLabelText('Exercise'), { target: { value: name } });
    fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
    await screen.findByRole('button', { name: `Edit ${name}` });
  }
  await addRegular('Row');
  await addRegular('Press');

  // No supersets yet: choosing Superset makes one in Row's place
  fireEvent.click(screen.getByRole('button', { name: 'Edit Row' }));
  let d = screen.getByRole('dialog', { name: 'Edit exercise' });
  const radios = within(d).getAllByRole('radio').map((r) => r.textContent);
  expect(radios.filter((t) => t?.startsWith('Superset'))).toEqual(['Superset']);
  fireEvent.click(within(d).getByRole('radio', { name: 'Superset' }));
  expect(within(d).getByText(/Makes a new superset/)).toBeInTheDocument();
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('1A')).toBeInTheDocument();

  // Press is offered the superset above it first (any superset can be picked)
  fireEvent.click(screen.getByRole('button', { name: 'Edit Press' }));
  d = screen.getByRole('dialog', { name: 'Edit exercise' });
  fireEvent.click(within(d).getByRole('radio', { name: 'Superset' }));
  expect(within(d).getByRole('radio', { name: /^Superset 1/ })).toBeChecked();
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('1B')).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^Edit superset/ })).toHaveLength(1);
});

it('logs a session: start, adjust, tick, rest, finish', async () => {
  // Made-up client with one program, set up directly in the database
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const c = await addClient({ name: 'Jamie Placeholder' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Bench press', sets: 2, reps: 8, weightLb: 135, restSeconds: 120 });

  window.location.hash = `#/clients/${c.id}`;
  render(<App />);
  // One program: Start goes straight into the session
  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  expect(await screen.findByRole('heading', { name: 'Day A' })).toBeInTheDocument();
  expect(screen.getByText(/0 of 2 sets done/)).toBeInTheDocument();

  // +5 lb on set 1, then tick it
  fireEvent.click(screen.getByRole('button', { name: 'Increase Bench press set 1 weight' }));
  await waitFor(() => expect(screen.getByLabelText('Bench press set 1 weight')).toHaveValue('140'));
  fireEvent.click(screen.getByRole('button', { name: 'Bench press set 1 done' }));
  expect(await screen.findByText(/1 of 2 sets done/)).toBeInTheDocument();
  // The rest timer offers the exercise's 2:00 default, without starting
  expect(screen.getByRole('button', { name: 'Rest 2:00' })).toBeInTheDocument();
  expect(screen.queryByRole('timer')).toBeNull();

  fireEvent.click(screen.getAllByRole('button', { name: 'Finish session' })[0]);
  expect(await screen.findByText(/Day A · 1 of 2 sets/)).toBeInTheDocument();

  // Next time it starts from 140, and last time's ticked set shows as history
  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  await waitFor(() => expect(screen.getByLabelText('Bench press set 1 weight')).toHaveValue('140'));
  await waitFor(() => expect(screen.getByLabelText('Bench press history')).toHaveTextContent('140×8'));
});

it('to-dos from a finished session show on the To Do tab with a count badge', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const c = await addClient({ name: 'Morgan Example' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Row' });

  window.location.hash = `#/clients/${c.id}`;
  render(<App />);
  expect(screen.queryByLabelText(/to do$/)).toBeNull(); // no badge at 0

  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  fireEvent.change(await screen.findByLabelText('To do'), { target: { value: 'Order heavier band\nCheck knee next week' } });
  // The bottom Finish button works too (there is one at the top and one at the bottom)
  const finishButtons = screen.getAllByRole('button', { name: 'Finish session' });
  expect(finishButtons).toHaveLength(2);
  fireEvent.click(finishButtons[1]);

  expect(await screen.findByLabelText('2 to do')).toHaveTextContent('2');
  fireEvent.click(screen.getByRole('button', { name: /^To Do/ }));
  expect(await screen.findByText('Order heavier band')).toBeInTheDocument();
  expect(screen.getAllByText(/Morgan Example · Created /)).toHaveLength(2);

  fireEvent.click(screen.getByRole('button', { name: 'Mark “Order heavier band” done' }));
  expect(await screen.findByLabelText('1 to do')).toHaveTextContent('1');
  fireEvent.click(screen.getByRole('button', { name: 'Mark “Check knee next week” done' }));
  await waitFor(() => expect(screen.queryByLabelText(/to do$/)).toBeNull());
  expect(screen.getByText(/Nothing to do/)).toBeInTheDocument();
});

it('adds a superset during a session', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const c = await addClient({ name: 'Avery Sample' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Deadlift' });

  window.location.hash = `#/clients/${c.id}`;
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  fireEvent.click(await screen.findByRole('button', { name: '+ Add superset' }));
  let d = screen.getByRole('dialog', { name: 'Add superset' });
  fireEvent.click(within(d).getByRole('button', { name: 'Decrease Rounds' })); // 3 -> 2
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));

  // Goes straight to adding its first exercise
  d = await screen.findByRole('dialog', { name: 'Add to superset' });
  fireEvent.change(within(d).getByLabelText('Exercise'), { target: { value: 'Push-up' } });
  fireEvent.click(within(d).getByRole('radio', { name: 'Bodyweight' }));
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));

  expect(await screen.findByText('Round 2')).toBeInTheDocument();
  expect(screen.getByLabelText('Push-up history')).toHaveTextContent('No history yet');
  expect(screen.queryByText('Round 3')).toBeNull();
  expect(screen.getByRole('button', { name: 'Push-up round 2 done' })).toBeInTheDocument();
  expect(screen.getByText(/0 of 5 sets done/)).toBeInTheDocument(); // 3 deadlift + 2 rounds
});

it('plans today and tomorrow, and starts a session from the Today list', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const a = await addClient({ name: 'Riley Placeholder' });
  await addClient({ name: 'Casey Testperson' });
  const p = await createProgram(a.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Plank', type: 'time' });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '+ Add client' }));
  const d = await screen.findByRole('dialog', { name: 'Add client' });
  fireEvent.click(await within(d).findByRole('button', { name: /Riley Placeholder/ }));
  fireEvent.click(await within(d).findByRole('button', { name: /Casey Testperson/ }));
  await waitFor(() => expect(within(d).getAllByText('✓ On the list')).toHaveLength(2));
  fireEvent.click(within(d).getByRole('button', { name: 'Done' }));

  // Type times; the next client's start defaults to the previous finish
  fireEvent.change(await screen.findByLabelText('Riley Placeholder start time'), { target: { value: '09:00' } });
  fireEvent.change(screen.getByLabelText('Riley Placeholder finish time'), { target: { value: '10:00' } });
  await waitFor(() => expect(screen.getByLabelText('Riley Placeholder finish time')).toHaveValue('10:00'));

  // Reorder
  fireEvent.click(screen.getByRole('button', { name: 'Move Casey Testperson up' }));
  await waitFor(() =>
    expect(screen.getAllByRole('button', { name: /Move .* down/ })[0]).toHaveAccessibleName('Move Casey Testperson down'),
  );

  // Tomorrow has its own list
  fireEvent.click(screen.getByRole('radio', { name: 'Tomorrow' }));
  expect(await screen.findByText(/Nothing planned for tomorrow yet/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: 'Today' }));

  // Remove one, then start a session for the other (one program, so it starts straight away)
  fireEvent.click(await screen.findByRole('button', { name: 'Remove Casey Testperson from the list' }));
  await waitFor(() => expect(screen.queryByText('Casey Testperson')).toBeNull());
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
  expect(await screen.findByRole('heading', { name: 'Day A' })).toBeInTheDocument();
});

it('shows, edits and deletes client photos', async () => {
  const { addClient } = await import('./db/clients');
  const { addPhoto } = await import('./db/photos');
  const c = await addClient({ name: 'Jamie Placeholder' });
  const blob = new Blob(['placeholder'], { type: 'image/jpeg' });
  await addPhoto(c.id, { blob, thumb: blob, width: 10, height: 10, date: '2026-10-01', note: 'Front' });
  await addPhoto(c.id, { blob, thumb: blob, width: 10, height: 10, date: '2026-12-01', note: '' });

  window.location.hash = `#/clients/${c.id}`;
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Photos (2)' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Take photo' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Choose from library' })).toBeInTheDocument();

  // Newest first; open it and step to the older one
  const thumbs = screen.getAllByRole('button', { name: /^Photo from / });
  expect(thumbs[0]).toHaveAccessibleName(/Dec 1, 2026/);
  fireEvent.click(thumbs[0]);
  const viewer = screen.getByRole('dialog', { name: 'Photo' });
  expect(within(viewer).getByText(/1 of 2/)).toBeInTheDocument();
  fireEvent.click(within(viewer).getByRole('button', { name: 'Older photo' }));
  expect(within(viewer).getByText('Front')).toBeInTheDocument();

  // Edit the note
  fireEvent.click(within(viewer).getByRole('button', { name: 'Edit' }));
  const edit = screen.getByRole('dialog', { name: 'Edit photo' });
  fireEvent.change(within(edit).getByLabelText('Note (optional)'), { target: { value: 'Front, relaxed' } });
  fireEvent.click(within(edit).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit photo' })).toBeNull());
  await waitFor(() => expect(viewer.querySelector('.viewer-note')).toHaveTextContent('Front, relaxed'));

  // Delete it (after confirming)
  fireEvent.click(within(viewer).getByRole('button', { name: 'Delete' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
  expect(await screen.findByRole('heading', { name: 'Photos (1)' })).toBeInTheDocument();
});

it('chooses dark mode in Settings', async () => {
  localStorage.clear();
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  const group = await screen.findByRole('radiogroup', { name: 'Appearance' });
  expect(within(group).getByRole('radio', { name: 'Light' })).toBeChecked();
  fireEvent.click(within(group).getByRole('radio', { name: 'Dark' }));
  expect(within(group).getByRole('radio', { name: 'Dark' })).toBeChecked();
  expect(document.documentElement.dataset.theme).toBe('dark');
  fireEvent.click(within(group).getByRole('radio', { name: 'Light' }));
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('backup import asks before replacing, and reports bad files', async () => {
  const { strToU8, zipSync } = await import('fflate');
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(await screen.findByText('No backup made on this iPad yet.')).toBeInTheDocument();
  const input = screen.getByLabelText('Backup file');

  // Not a backup
  fireEvent.change(input, { target: { files: [new File([new Uint8Array([1, 2])], 'x.zip')] } });
  expect(await screen.findByRole('alert')).toHaveTextContent(/isn’t a backup/);

  // A real (made-up) backup: one client
  const data = {
    format: 'workout-tracker-backup',
    version: 1,
    dbVersion: 1,
    exportedAt: new Date(2026, 11, 1, 9, 0).getTime(),
    tables: { clients: [{ id: 'c1', name: 'Quinn Sample', notes: '', archived: 0, createdAt: 1, updatedAt: 1 }], photos: [] },
  };
  const zipped = zipSync({ 'data.json': strToU8(JSON.stringify(data)) });
  fireEvent.change(input, { target: { files: [new File([zipped], 'backup.zip')] } });
  const confirm = await screen.findByRole('dialog', { name: 'Replace everything with this backup?' });
  expect(confirm).toHaveTextContent('1 client, 0 sessions, 0 photos');
  fireEvent.click(within(confirm).getByRole('button', { name: 'Replace with backup' }));
  expect(await screen.findByRole('status')).toHaveTextContent(/Restored the backup/);
  fireEvent.click(screen.getByRole('button', { name: 'Clients' }));
  expect(await screen.findByText('Quinn Sample')).toBeInTheDocument();
});

it('adds a to-do straight on the To Do tab, with or without a client', async () => {
  const { addClient } = await import('./db/clients');
  await addClient({ name: 'Drew Placeholder' });
  window.location.hash = '#/todo';
  render(<App />);
  const box = await screen.findByLabelText('New to-do');
  expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();

  fireEvent.change(box, { target: { value: 'Order resistance bands' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(await screen.findByText('Order resistance bands')).toBeInTheDocument();
  await waitFor(() => expect(box).toHaveValue('')); // cleared, ready for the next one
  expect(await screen.findByLabelText('1 to do')).toBeInTheDocument();

  await waitFor(() => expect(screen.getByRole('option', { name: 'Drew Placeholder' })).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Client (optional)'), { target: { value: screen.getByRole<HTMLOptionElement>('option', { name: 'Drew Placeholder' }).value } });
  fireEvent.change(box, { target: { value: 'Send new program' } });
  fireEvent.submit(box.closest('form')!); // pressing Return adds it too
  expect(await screen.findByText(/Drew Placeholder · Created /)).toBeInTheDocument();
  expect(await screen.findByLabelText('2 to do')).toBeInTheDocument();
});

it('moves an edited regular exercise into any superset, not just the nearest', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, addSuperset, defaultExercise, listProgramItems } = await import('./db/programs');
  const c = await addClient({ name: 'Sam Placeholder' });
  const p = await createProgram(c.id, 'Day A');
  const s1 = await addSuperset(p.id);
  await addExercise(p.id, { ...defaultExercise, name: 'Push-up', type: 'bodyweight', groupId: s1.id });
  const s2 = await addSuperset(p.id);
  await addExercise(p.id, { ...defaultExercise, name: 'Lunge', type: 'bodyweight', groupId: s2.id });
  await addExercise(p.id, { ...defaultExercise, name: 'Plank', type: 'time' });

  window.location.hash = `#/clients/${c.id}/programs/${p.id}`;
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Plank' }));
  const d = screen.getByRole('dialog', { name: 'Edit exercise' });
  fireEvent.click(within(d).getByRole('radio', { name: 'Superset' }));

  const which = within(d).getByRole('radiogroup', { name: 'Which superset' });
  expect(within(which).getAllByRole('radio').map((r) => r.textContent)).toEqual([
    'Superset 1Push-up',
    'Superset 2Lunge',
    'New supersetMade in this exercise’s place',
  ]);
  expect(within(which).getByRole('radio', { name: /Superset 2/ })).toBeChecked(); // nearest above by default
  fireEvent.click(within(which).getByRole('radio', { name: /Superset 1/ }));
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));

  await waitFor(async () => {
    const items = await listProgramItems(p.id);
    expect(items.map((i) => (i.kind === 'superset' ? i.exercises.map((e) => e.name) : i.exercise.name))).toEqual([
      ['Push-up', 'Plank'],
      ['Lunge'],
    ]);
  });
});

it('makes a saved group, puts it on Today, and changes who is in for the day', async () => {
  const { addClient } = await import('./db/clients');
  for (const n of ['Avery Sample', 'Blake Sample', 'Cameron Sample', 'Devon Sample']) await addClient({ name: n });
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: '+ Add group' }));
  let d = await screen.findByRole('dialog', { name: 'Add group' });
  expect(await within(d).findByText(/No saved groups yet/)).toBeInTheDocument();
  fireEvent.click(within(d).getByRole('button', { name: '+ New group' }));

  d = await screen.findByRole('dialog', { name: 'New group' });
  fireEvent.change(within(d).getByLabelText('Group name'), { target: { value: 'Weekend group' } });
  for (const n of ['Avery Sample', 'Blake Sample', 'Cameron Sample', 'Devon Sample']) fireEvent.click(await within(d).findByRole('checkbox', { name: new RegExp(n) }));
  expect(within(d).getByText('4 selected')).toBeInTheDocument();
  fireEvent.click(within(d).getByRole('button', { name: 'Save and add' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  // On the Today list as one row
  expect(await screen.findByText('4 people · Avery Sample, Blake Sample, Cameron Sample +1')).toBeInTheDocument();
  expect(screen.getByLabelText('Weekend group start time')).toBeInTheDocument();

  // Devon is away today: change it for today only
  fireEvent.click(screen.getByRole('button', { name: 'Change who’s in Weekend group' }));
  d = await screen.findByRole('dialog', { name: 'Who’s in Weekend group' });
  fireEvent.click(await within(d).findByRole('checkbox', { name: /Devon Sample/ }));
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('3 people · Avery Sample, Blake Sample, Cameron Sample')).toBeInTheDocument();

  // The saved group still has all four, and shows as already on the list
  fireEvent.click(screen.getByRole('button', { name: '+ Add group' }));
  d = await screen.findByRole('dialog', { name: 'Add group' });
  expect(await within(d).findByText(/✓ On the list · 4 people/)).toBeInTheDocument();
  expect(within(d).getByRole('button', { name: 'Add Weekend group to Today' })).toBeDisabled();

  // Plan it for tomorrow too, in one tap
  fireEvent.click(within(d).getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Tomorrow' }));
  fireEvent.click(await screen.findByRole('button', { name: '+ Add group' }));
  d = await screen.findByRole('dialog', { name: 'Add group' });
  fireEvent.click(await within(d).findByRole('button', { name: 'Add Weekend group to Tomorrow' }));
  // The window lists the same people, so wait for it to close before looking at the list
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(await screen.findByText('4 people · Avery Sample, Blake Sample, Cameron Sample +1')).toBeInTheDocument();
});

it('runs a group session: a program per person, name tabs, one finish', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const { createGroup } = await import('./db/groups');
  const { addGroupToDay, dateKey } = await import('./db/today');
  const people: { id: string }[] = [];
  for (const n of ['Alex Sample', 'Blair Sample', 'Casey Sample']) {
    const c = await addClient({ name: n });
    const a = await createProgram(c.id, 'Day A');
    await addExercise(a.id, { ...defaultExercise, name: 'Goblet squat', sets: 1, weightLb: 30 });
    const b = await createProgram(c.id, 'Day B');
    await db.programs.update(b.id, { createdAt: a.createdAt + 1 }); // never tied, so Day A is first
    await addExercise(b.id, { ...defaultExercise, name: 'Deadlift', sets: 1, weightLb: 95 });
    people.push(c);
  }
  const g = await createGroup({ name: 'Weekend group', clientIds: people.map((p) => p.id) });
  await addGroupToDay(dateKey(), g.id);

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
  const d = await screen.findByRole('dialog', { name: 'Start Weekend group' });
  // Blair does Day B today; Casey isn't here
  await waitFor(() => expect(within(d).getByLabelText('Blair Sample program')).toBeInTheDocument());
  const blairProgram = within(d).getByLabelText<HTMLSelectElement>('Blair Sample program');
  fireEvent.change(blairProgram, { target: { value: within(blairProgram).getByRole<HTMLOptionElement>('option', { name: 'Day B' }).value } });
  await waitFor(() => expect(within(d).getByRole('checkbox', { name: 'Casey Sample is here' })).toBeChecked());
  fireEvent.click(within(d).getByRole('checkbox', { name: 'Casey Sample is here' }));
  fireEvent.click(within(d).getByRole('button', { name: 'Start session (2 people)' }));

  // Group screen: Alex's tab first
  expect(await screen.findByRole('heading', { name: 'Weekend group' })).toBeInTheDocument();
  const tabs = await screen.findAllByRole('tab');
  expect(tabs.map((t) => t.textContent)).toEqual(['Alex Sample0/1', 'Blair Sample0/1']);
  expect(await screen.findByLabelText('Goblet squat set 1 weight', {}, { timeout: 3000 })).toHaveValue('30');

  // Switch to Blair and log her deadlift at 100
  fireEvent.click(screen.getByRole('tab', { name: /Blair Sample/ }));
  const weight = await screen.findByLabelText('Deadlift set 1 weight', {}, { timeout: 3000 });
  expect(weight).toHaveValue('95');
  fireEvent.click(screen.getByRole('button', { name: /Increase Deadlift set 1 weight/ }));
  await waitFor(() => expect(screen.getByLabelText('Deadlift set 1 weight')).toHaveValue('100'));
  fireEvent.click(screen.getByRole('button', { name: 'Deadlift set 1 done' }));
  await waitFor(() => expect(screen.getByRole('tab', { name: /Blair Sample/ })).toHaveTextContent('✓ Blair Sample1/1'));

  // Back on Alex: his own log is unchanged
  fireEvent.click(screen.getByRole('tab', { name: /Alex Sample/ }));
  expect(await screen.findByLabelText('Goblet squat set 1 weight', {}, { timeout: 3000 })).toHaveValue('30');

  // One finish for everyone
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish group session' })[1]);
  expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();
  const sessions = await db.sessions.toArray();
  expect(sessions).toHaveLength(2);
  expect(sessions.every((s) => s.finishedAt !== null && s.groupName === 'Weekend group')).toBe(true);
  const blair = sessions.find((s) => s.clientId === people[1].id)!;
  expect(blair.programName).toBe('Day B');
  expect(blair.entries[0].sets[0]).toMatchObject({ weightLb: 100, done: true });
});

it('edits a to-do on the To Do tab: words, client, and delete', async () => {
  const { addClient } = await import('./db/clients');
  const { addTodo } = await import('./db/todos');
  const c = await addClient({ name: 'Alex Sample' });
  await addTodo('Order bands');
  window.location.hash = '#/todo';
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit “Order bands”' }));
  const d = await screen.findByRole('dialog', { name: 'Edit to-do' });
  fireEvent.change(within(d).getByLabelText('To-do'), { target: { value: 'Order heavier bands' } });
  await waitFor(() => expect(within(d).getByRole('option', { name: 'Alex Sample' })).toBeInTheDocument());
  fireEvent.change(within(d).getByLabelText('Client (optional)'), { target: { value: c.id } });
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const row = await screen.findByRole('button', { name: 'Edit “Order heavier bands”' });
  expect(row).toHaveTextContent('Alex Sample');
  expect((await db.todos.toArray())[0]).toMatchObject({ text: 'Order heavier bands', clientId: c.id });

  fireEvent.click(row);
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit to-do' })).getByRole('button', { name: 'Delete to-do' }));
  await waitFor(async () => expect(await db.todos.count()).toBe(0));
});

it('shares programs from a client page and imports them on another', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const alex = await addClient({ name: 'Alex Sample' });
  const a = await createProgram(alex.id, 'Day A');
  await addExercise(a.id, { ...defaultExercise, name: 'Goblet squat', weightLb: 35, notes: 'Heels on plates' });
  const b = await createProgram(alex.id, 'Day B');
  await addExercise(b.id, { ...defaultExercise, name: 'Deadlift', weightLb: 95 });
  const blair = await addClient({ name: 'Blair Sample' });

  // The share sheet isn't available in the test browser, so the text is copied
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  window.location.hash = `#/clients/${alex.id}`;
  render(<App />);
  const shareBtn = await screen.findByRole('button', { name: 'Share' });
  await waitFor(() => expect(shareBtn).toBeEnabled()); // once the programs have loaded
  fireEvent.click(shareBtn);
  const d = await screen.findByRole('dialog', { name: 'Share programs' });
  fireEvent.click(within(d).getByRole('checkbox', { name: /Day B/ })); // only Day A
  expect(within(d).getByRole('radio', { name: /The client/ })).toBeChecked();
  fireEvent.click(within(d).getByRole('button', { name: 'Share 1 program' }));
  expect(await within(d).findByText('Copied. Paste it into a text message.')).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith('Day A\n1. Goblet squat: 3 × 10 @ 35 lb\n   Heels on plates');
  fireEvent.click(within(d).getByRole('button', { name: 'Cancel' }));

  // Import a file on Blair's page
  const { collectPrograms, makeShareFile } = await import('./lib/share');
  const text = makeShareFile(await collectPrograms([a.id, b.id]));
  window.location.hash = `#/clients/${blair.id}`;
  await screen.findByRole('heading', { name: 'Blair Sample' });
  fireEvent.change(screen.getByLabelText('Programs file'), {
    target: { files: [new File([text], 'Day A + Day B.workout.json', { type: 'application/json' })] },
  });
  const imp = await screen.findByRole('dialog', { name: 'Import programs' });
  expect(within(imp).getByText('Day B')).toBeInTheDocument();
  fireEvent.click(within(imp).getByRole('button', { name: 'Add 2 programs' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Added 2 programs.');
  expect(await screen.findByRole('button', { name: /Day B/ })).toBeInTheDocument();
  expect((await db.programs.where('clientId').equals(blair.id).toArray()).map((p) => p.name).sort()).toEqual(['Day A', 'Day B']);
});

it('deletes an archived client for good after a confirm', async () => {
  const { addClient, setArchived } = await import('./db/clients');
  const { createProgram } = await import('./db/programs');
  const c = await addClient({ name: 'Alex Sample' });
  await createProgram(c.id, 'Day A');
  await addClient({ name: 'Blair Sample' });
  window.location.hash = `#/clients/${c.id}`;
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Alex Sample' })).toBeInTheDocument();
  // Not offered until the client is archived
  expect(screen.queryByRole('button', { name: 'Delete client' })).toBeNull();
  await setArchived(c.id, true);
  fireEvent.click(await screen.findByRole('button', { name: 'Delete client' }));
  const d = await screen.findByRole('dialog', { name: 'Delete Alex Sample?' });
  await waitFor(() => expect(d).toHaveTextContent('1 program, 0 sessions, 0 photos, 0 to-dos and 0 homework items'));
  fireEvent.click(within(d).getByRole('button', { name: 'Delete forever' }));
  expect(await screen.findByRole('heading', { name: 'Clients' })).toBeInTheDocument();
  expect((await db.clients.toArray()).map((x) => x.name)).toEqual(['Blair Sample']);
  expect(await db.programs.count()).toBe(0);
});

it('edits exercise notes during a session, for regular and superset exercises', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, addSuperset, defaultExercise } = await import('./db/programs');
  const { startSession } = await import('./db/sessions');
  const c = await addClient({ name: 'Alex Sample' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Leg press', notes: 'Seat 4' });
  const sup = await addSuperset(p.id);
  await addExercise(p.id, { ...defaultExercise, name: 'Row', groupId: sup.id });
  const s = await startSession(c.id, p.id);
  window.location.hash = `#/clients/${c.id}/sessions/${s.id}`;
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: 'Edit Leg press notes' }));
  let d = await screen.findByRole('dialog', { name: 'Leg press notes' });
  expect(within(d).getByLabelText('Notes')).toHaveValue('Seat 4');
  fireEvent.change(within(d).getByLabelText('Notes'), { target: { value: 'Seat 6, arms 2' } });
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Seat 6, arms 2')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  // No notes yet: "+ Notes" adds some
  const row = screen.getByRole('button', { name: 'Edit Row notes' });
  expect(row).toHaveTextContent('Row: + Notes');
  fireEvent.click(row);
  d = await screen.findByRole('dialog', { name: 'Row notes' });
  fireEvent.change(within(d).getByLabelText('Notes'), { target: { value: 'Seat 3' } });
  fireEvent.click(within(d).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Row: Seat 3')).toBeInTheDocument();
  const saved = await db.exercises.toArray();
  expect(Object.fromEntries(saved.map((e) => [e.name, e.notes]))).toEqual({ 'Leg press': 'Seat 6, arms 2', Row: 'Seat 3' });
});

it('back returns to Today for a client or session opened from Today, else to where it was opened', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram, addExercise, defaultExercise } = await import('./db/programs');
  const { addToDay, dateKey } = await import('./db/today');
  const c = await addClient({ name: 'Alex Sample' });
  const p = await createProgram(c.id, 'Day A');
  await addExercise(p.id, { ...defaultExercise, name: 'Squat' });
  await addToDay(dateKey(), c.id);
  render(<App />);

  // Today → client → back
  fireEvent.click(await screen.findByRole('button', { name: /^Alex Sample/ }));
  fireEvent.click(await screen.findByRole('button', { name: '‹ Today' }));
  expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();

  // Today → session → back
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled()); // once programs load
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  expect(await screen.findByRole('heading', { name: 'Day A' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '‹ Today' }));
  expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();

  // Today → client → session → back to the client → back to Today
  fireEvent.click(await screen.findByRole('button', { name: /^Alex Sample/ }));
  await screen.findByRole('heading', { name: 'Alex Sample' }); // Today has a Resume button too
  fireEvent.click(await screen.findByRole('button', { name: 'Resume' }));
  fireEvent.click(await screen.findByRole('button', { name: '‹ Alex Sample' }));
  expect(await screen.findByRole('heading', { name: 'Alex Sample' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '‹ Today' })).toBeInTheDocument();

  // Clients → client → back
  fireEvent.click(screen.getByRole('button', { name: 'Clients' }));
  fireEvent.click(await screen.findByRole('button', { name: /^Alex Sample/ }));
  fireEvent.click(await screen.findByRole('button', { name: '‹ Clients' }));
  expect(await screen.findByRole('heading', { name: 'Clients' })).toBeInTheDocument();
});

it('Today works out breaks from the times, and shows now and next', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 10, 20) });
  try {
    const { addClient } = await import('./db/clients');
    const { addToDay, setTimes, dateKey } = await import('./db/today');
    for (const [name, start, end] of [
      ['Alex Sample', '09:00', '10:00'],
      ['Blair Sample', '10:00', '11:00'],
      ['Casey Sample', '12:30', '13:30'],
    ]) {
      const c = await addClient({ name });
      await setTimes((await addToDay(dateKey(), c.id)).id, { start, end });
    }
    render(<App />);
    const now = await screen.findByRole('region', { name: 'Now' });
    await waitFor(() => expect(now).toHaveTextContent('Blair Sample'));
    expect(now).toHaveTextContent('40 min left');
    expect(screen.getByRole('region', { name: 'Next break' })).toHaveTextContent('1 h 30 min');
    expect(screen.getByText(/^Break,/)).toHaveTextContent(/11:00.*12:30/);

    // Typing a new finish time changes the break straight away
    fireEvent.change(screen.getByLabelText('Blair Sample finish time'), { target: { value: '12:00' } });
    await waitFor(() => expect(screen.getByRole('region', { name: 'Now' })).toHaveTextContent('1 h 40 min left'));
    expect(screen.getByRole('region', { name: 'Next break' })).toHaveTextContent(/12:00 PM30 min/);
    // A finish before the start is pointed out, and the break before it still shows
    fireEvent.change(screen.getByLabelText('Casey Sample finish time'), { target: { value: '01:30' } });
    expect(await screen.findByText(/Finish is before start/)).toBeInTheDocument();
    expect(screen.getByText(/^Break,/)).toHaveTextContent(/12:00.*12:30/);
    // Back to back: no break left
    fireEvent.change(screen.getByLabelText('Casey Sample start time'), { target: { value: '12:00' } });
    await waitFor(() => expect(screen.queryByText(/^Break,/)).toBeNull());
    expect(screen.getByRole('region', { name: 'Next break' })).toHaveTextContent('No more breaks');
  } finally {
    vi.useRealTimers();
  }
});

it('session notes come back as an alert on the client page and in the next session', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram } = await import('./db/programs');
  const c = await addClient({ name: 'Alex Sample' });
  await createProgram(c.id, 'Day A');
  window.location.hash = `#/clients/${c.id}`;
  render(<App />);

  async function startFromClient() {
    const start = await screen.findByRole('button', { name: 'Start session' });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    await screen.findByRole('heading', { name: 'Day A' });
  }
  await startFromClient();
  fireEvent.change(screen.getByLabelText('Session notes'), { target: { value: 'Sore shoulder' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Finish session' })[0]);

  // On the client's page, then still there in the next session
  expect(await screen.findByRole('region', { name: 'Note from last time' })).toHaveTextContent('Sore shoulder');
  await startFromClient();
  const alert = await screen.findByRole('region', { name: 'Note from last time' });
  fireEvent.click(within(alert).getByRole('button', { name: 'Keep in client notes' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Note from last time' })).toBeNull());
  expect((await db.clients.get(c.id))?.notes).toBe('Sore shoulder');
});

it('shows completed sessions on the client calendar, on their page and during a session', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram } = await import('./db/programs');
  const { finishSession, startSession } = await import('./db/sessions');
  const c = await addClient({ name: 'Alex Sample' });
  const p = await createProgram(c.id, 'Day A');
  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 10, 9);
  const past = await startSession(c.id, p.id);
  await finishSession(past.id);
  await db.sessions.update(past.id, { startedAt: lastMonth.getTime() });
  const active = await startSession(c.id, p.id);

  // During a session: look back a month without leaving the workout
  window.location.hash = `#/clients/${c.id}/sessions/${active.id}`;
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Calendar' }));
  const sheet = screen.getByRole('dialog', { name: 'Alex Sample’s calendar' });
  expect(within(sheet).getByText(/0 sessions/)).toBeInTheDocument(); // the one in progress isn't counted
  fireEvent.click(within(sheet).getByRole('button', { name: 'Previous month' }));
  fireEvent.click(await within(sheet).findByRole('button', { name: /10, 1 session$/ }));
  expect(within(sheet).getByText('Day A')).toBeInTheDocument();
  expect(within(sheet).queryByRole('button', { name: /Day A/ })).toBeNull();
  fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));

  // On the client's page a session opens
  window.location.hash = `#/clients/${c.id}`;
  await screen.findByRole('heading', { name: 'Calendar' });
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  fireEvent.click(await screen.findByRole('button', { name: /10, 1 session$/ }));
  fireEvent.click(document.querySelector('button.cal-session')!);
  await waitFor(() => expect(window.location.hash).toBe(`#/clients/${c.id}/sessions/${past.id}`));
});

it('adds homework on the calendar and ticks it off at the next session', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram } = await import('./db/programs');
  const { startSession } = await import('./db/sessions');
  const { addDays, dateKey } = await import('./db/today');
  const c = await addClient({ name: 'Alex Sample' });
  const p = await createProgram(c.id, 'Day A');
  window.location.hash = `#/clients/${c.id}`;
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: '+ Homework' }));
  let sheet = screen.getByRole('dialog', { name: 'Add homework' });
  fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  expect(await within(sheet).findByRole('alert')).toHaveTextContent('Type what to do');
  // Food fills itself in: every day
  fireEvent.click(within(sheet).getByRole('radio', { name: 'Food' }));
  fireEvent.change(within(sheet).getByLabelText('First day'), { target: { value: addDays(dateKey(), -2) } });
  fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(await screen.findByRole('button', { name: 'Track food done' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Track food done' })).toHaveAttribute('aria-pressed', 'true'));

  // The two days before today are asked about in the session
  const s = await startSession(c.id, p.id);
  window.location.hash = `#/clients/${c.id}/sessions/${s.id}`;
  const card = await screen.findByRole('region', { name: 'Since last time' });
  expect(card).toHaveTextContent('0 of 2 homework done');
  fireEvent.click(within(card).getByRole('button', { name: 'All done' }));
  await waitFor(() => expect(card).toHaveTextContent('2 of 2 homework done'));
  expect((await db.homework.toArray())[0].doneDates).toHaveLength(3);

  // Homework can also be added from the calendar during the session, without closing it
  fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
  const calendar = screen.getByRole('dialog', { name: 'Alex Sample’s calendar' });
  fireEvent.click(within(calendar).getByRole('button', { name: '+ Something extra' }));
  sheet = screen.getByRole('dialog', { name: 'Something extra they did' });
  fireEvent.change(within(sheet).getByLabelText('What they did'), { target: { value: 'Bike ride' } });
  fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  expect(await within(calendar).findByRole('button', { name: 'Edit Bike ride' })).toHaveTextContent('Extra');
});

it('puts a client on the leaderboard with a nickname', async () => {
  const { addClient } = await import('./db/clients');
  const { createProgram } = await import('./db/programs');
  const { finishSession, startSession } = await import('./db/sessions');
  const c = await addClient({ name: 'Alex Sample' });
  const p = await createProgram(c.id, 'Day A');
  await finishSession((await startSession(c.id, p.id)).id);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Leaderboard' }));
  expect(await screen.findByText(/No one is on the leaderboard yet/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Choose clients' }));
  const sheet = screen.getByRole('dialog');
  fireEvent.click(await within(sheet).findByRole('checkbox', { name: /Alex Sample/ }));
  const nickname = await within(sheet).findByLabelText('Nickname for Alex Sample');
  fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Overall' })).toHaveTextContent('Alex S.3 points'));
  expect(nickname).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Who’s in (1)' }));
  fireEvent.change(await screen.findByLabelText('Nickname for Alex Sample'), { target: { value: 'Tiger' } });
  await waitFor(() => expect(screen.getByRole('region', { name: 'Most sessions' })).toHaveTextContent('1. Tiger1 session'));
});
