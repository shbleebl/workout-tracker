import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from './App';
import { db } from './db/db';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], updateServiceWorker: () => {} }),
}));

beforeEach(async () => {
  window.location.hash = '';
  await Promise.all([db.clients.clear(), db.programs.clear(), db.exercises.clear()]);
});

it('switches between the main screens', async () => {
  render(<App />);
  expect(screen.getByText(/Today's clients/)).toBeInTheDocument();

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
