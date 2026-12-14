import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';
import { db } from './db/db';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], updateServiceWorker: () => {} }),
}));

beforeEach(async () => {
  window.location.hash = '';
  await db.clients.clear();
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
