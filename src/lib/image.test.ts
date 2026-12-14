import { fitWithin } from './image';

it('shrinks the longest side to the limit and keeps the shape', () => {
  expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
  expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
  expect(fitWithin(1600, 400, 400)).toEqual({ width: 400, height: 100 });
});

it('never enlarges a small photo', () => {
  expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
});
