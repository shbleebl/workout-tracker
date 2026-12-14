import { fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], updateServiceWorker: () => {} }),
}));

it('switches between the main screens', async () => {
  render(<App />);
  expect(screen.getByText(/Today's clients/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Clients' }));
  expect(screen.getByRole('heading', { name: 'Clients' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(screen.getByRole('heading', { name: 'Storage on this iPad' })).toBeInTheDocument();
});
