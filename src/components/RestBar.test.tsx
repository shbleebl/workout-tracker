import { act, fireEvent, render, screen } from '@testing-library/react';
import { RestBar } from './RestBar';

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

it('only starts when Rest is tapped, counts down and rings', () => {
  const { rerender } = render(<RestBar sessionId="s1" suggested={{ seconds: 0, key: 0 }} />);
  expect(screen.getByRole('button', { name: 'Rest 1:30' })).toBeInTheDocument();

  // Ticking a set offers the exercise's default rest, but doesn't start it
  rerender(<RestBar sessionId="s1" suggested={{ seconds: 45, key: 1 }} />);
  expect(screen.getByRole('button', { name: 'Rest 0:45' })).toBeInTheDocument();
  expect(screen.queryByRole('timer')).toBeNull();

  // A preset changes the time
  fireEvent.click(screen.getByRole('button', { name: '1:00' }));
  fireEvent.click(screen.getByRole('button', { name: 'Rest 1:00' }));
  expect(screen.getByRole('timer')).toHaveTextContent('1:00');

  act(() => vi.advanceTimersByTime(20_000));
  expect(screen.getByRole('timer')).toHaveTextContent('0:40');
  fireEvent.click(screen.getByRole('button', { name: '+15s' }));
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByRole('timer')).toHaveTextContent('0:55');

  act(() => vi.advanceTimersByTime(56_000));
  expect(screen.getByRole('alert')).toHaveTextContent('Rest over');
  fireEvent.click(screen.getByRole('button', { name: 'OK' }));
  expect(screen.getByRole('button', { name: /^Rest / })).toBeInTheDocument();
});

it('Stop ends the rest early', () => {
  render(<RestBar sessionId="s2" suggested={{ seconds: 0, key: 0 }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Rest 1:30' }));
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(screen.queryByRole('timer')).toBeNull();
});
