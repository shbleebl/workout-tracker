import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Stepper } from './Stepper';

function WeightStepper() {
  const [v, setV] = useState(135);
  return <Stepper label="Weight" value={v} step={5} onChange={setV} />;
}

it('steps by 5 and accepts any typed value', () => {
  render(<WeightStepper />);
  const input = screen.getByLabelText('Weight') as HTMLInputElement;

  fireEvent.click(screen.getByRole('button', { name: 'Increase Weight' }));
  expect(input.value).toBe('140');
  fireEvent.click(screen.getByRole('button', { name: 'Decrease Weight' }));
  fireEvent.click(screen.getByRole('button', { name: 'Decrease Weight' }));
  expect(input.value).toBe('130');

  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '142' } });
  fireEvent.blur(input);
  expect(input.value).toBe('142');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Weight' }));
  expect(input.value).toBe('147');

  // Nonsense is ignored and the old value comes back
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: 'abc' } });
  fireEvent.blur(input);
  expect(input.value).toBe('147');
});

it('never goes below the minimum', () => {
  function Sets() {
    const [v, setV] = useState(1);
    return <Stepper label="Sets" value={v} step={1} min={1} onChange={setV} />;
  }
  render(<Sets />);
  expect(screen.getByRole('button', { name: 'Decrease Sets' })).toBeDisabled();
});
