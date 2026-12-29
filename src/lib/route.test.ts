import { parseRoute, routeToHash, type Route } from './route';

it('round-trips every route through the URL', () => {
  const routes: Route[] = [
    { name: 'today' },
    { name: 'clients' },
    { name: 'client', id: 'a1b2-c3' },
    { name: 'program', clientId: 'a1b2-c3', programId: 'p-9' },
    { name: 'session', clientId: 'a1b2-c3', sessionId: 's-4' },
    { name: 'todo' },
    { name: 'leaderboard' },
    { name: 'group', id: 'g1' },
    { name: 'group', id: 'g1', clientId: 'c1' },
    { name: 'settings' },
  ];
  for (const r of routes) expect(parseRoute(routeToHash(r))).toEqual(r);
});

it('falls back to Today for unknown or empty addresses', () => {
  expect(parseRoute('')).toEqual({ name: 'today' });
  expect(parseRoute('#/nonsense')).toEqual({ name: 'today' });
});
