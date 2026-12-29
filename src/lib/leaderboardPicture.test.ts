import type { CategoryId, Leaderboard, Place } from './leaderboard';
import { drawLeaderboard, pictureHeight } from './leaderboardPicture';

const place = (name: string, value: number, p: number): Place => ({ clientId: name, name, value, place: p });
const none = Object.fromEntries((['consistent', 'sessions', 'homework', 'food', 'bests', 'streak', 'improved'] as CategoryId[]).map((c) => [c, [] as Place[]])) as Leaderboard['categories'];

/** Stands in for the canvas (tests have none): notes the words drawn. Each character is 10 wide. */
function draw(board: Leaderboard, finished = true) {
  const words: string[] = [];
  const nothing = () => {};
  const ctx = {
    fillText: (t: string) => words.push(t),
    measureText: (t: string) => ({ width: [...t].length * 10 }),
    fillRect: nothing, beginPath: nothing, roundRect: nothing, fill: nothing, stroke: nothing,
    createLinearGradient: () => ({ addColorStop: nothing }), shadowColor: '', shadowBlur: 0, shadowOffsetY: 0,
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 0, textAlign: 'left', textBaseline: 'alphabetic',
  };
  drawLeaderboard(ctx as unknown as Parameters<typeof drawLeaderboard>[0], board, '2026-12', finished);
  return words;
}

it('shows the winner, second and third, and only categories with results', () => {
  const board: Leaderboard = {
    categories: { ...none, sessions: [place('Alex S.', 9, 1), place('Tiger', 1, 2)] },
    overall: [place('Alex S.', 9, 1), place('Tiger', 5, 2), place('Casey S.', 1, 3), place('Devon S.', 1, 4)],
  };
  const words = draw(board);
  expect(words).toEqual(expect.arrayContaining(['December 2026', '🏆 Overall winner', 'Alex S.', '9 points', '2. Tiger', '5 points', '3. Casey S.', '1 point', 'Most sessions', '1. Alex S.', '9 sessions', '1 session']));
  expect(words).not.toContain('Food tracker');
  expect(words.join()).not.toContain('Devon'); // fourth isn't singled out
  expect(draw(board, false)).toEqual(expect.arrayContaining(['December 2026 so far', '🏆 Overall leader']));
});

it('shortens long names and long lists of ties', () => {
  const tied = Array.from({ length: 8 }, (_, i) => place(`Person ${i + 1}`, 4, 1));
  const long = place('A very long nickname that goes on and on and on', 3, 1);
  const board: Leaderboard = { categories: { ...none, sessions: tied, food: [long] }, overall: [long] };
  const words = draw(board);
  expect(words).toContain('and 3 more');
  expect(words).not.toContain('1. Person 6');
  expect(words.some((w) => w.startsWith('1. A very long') && w.endsWith('…'))).toBe(true);
  expect(pictureHeight(board)).toBeGreaterThan(pictureHeight({ ...board, categories: { ...none, food: [long] } }));
});
