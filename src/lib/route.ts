import { useEffect, useState } from 'react';

// A tiny router based on the part of the URL after "#", e.g. #/clients/abc.
// Each screen change is a real browser history entry, so the iPad's
// swipe-from-left-edge "back" gesture works, and reopening the app returns
// to the same screen.

export type Route =
  | { name: 'today' }
  | { name: 'clients' }
  | { name: 'client'; id: string }
  | { name: 'program'; clientId: string; programId: string }
  | { name: 'session'; clientId: string; sessionId: string }
  /** A group session; clientId picks whose tab is showing. */
  | { name: 'group'; id: string; clientId?: string }
  | { name: 'todo' }
  | { name: 'leaderboard' }
  | { name: 'settings' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'clients' && parts[1] && parts[2] === 'sessions' && parts[3])
    return { name: 'session', clientId: decodeURIComponent(parts[1]), sessionId: decodeURIComponent(parts[3]) };
  if (parts[0] === 'clients' && parts[1] && parts[2] === 'programs' && parts[3])
    return { name: 'program', clientId: decodeURIComponent(parts[1]), programId: decodeURIComponent(parts[3]) };
  if (parts[0] === 'clients' && parts[1]) return { name: 'client', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'clients') return { name: 'clients' };
  if (parts[0] === 'group' && parts[1])
    return parts[2]
      ? { name: 'group', id: decodeURIComponent(parts[1]), clientId: decodeURIComponent(parts[2]) }
      : { name: 'group', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'leaderboard') return { name: 'leaderboard' };
  if (parts[0] === 'todo') return { name: 'todo' };
  return { name: 'today' };
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'client':
      return `#/clients/${encodeURIComponent(route.id)}`;
    case 'session':
      return `#/clients/${encodeURIComponent(route.clientId)}/sessions/${encodeURIComponent(route.sessionId)}`;
    case 'program':
      return `#/clients/${encodeURIComponent(route.clientId)}/programs/${encodeURIComponent(route.programId)}`;
    case 'group':
      return `#/group/${encodeURIComponent(route.id)}${route.clientId ? `/${encodeURIComponent(route.clientId)}` : ''}`;
    case 'clients':
      return '#/clients';
    case 'settings':
      return '#/settings';
    case 'leaderboard':
      return '#/leaderboard';
    case 'todo':
      return '#/todo';
    default:
      return '#/';
  }
}

export function navigate(route: Route) {
  window.location.hash = routeToHash(route);
}

// ---- Where the back buttons lead ----
// Clients and sessions can be opened from Today or from Clients, so we remember
// which. Kept in sessionStorage so it survives the reload after "Update now".
const LIST_KEY = 'back-list';
const SESSION_KEY = 'back-session';

/** Notes where the trainer is coming from. Call on every screen change. */
export function rememberOrigin(prev: Route, next: Route) {
  if (next.name === 'today' || next.name === 'clients') sessionStorage.setItem(LIST_KEY, next.name);
  if (next.name === 'session' && (prev.name === 'today' || prev.name === 'client')) sessionStorage.setItem(SESSION_KEY, prev.name);
}

/** The list a client page goes back to: whichever of Today or Clients was open last. */
export const clientBack = (): 'today' | 'clients' => (sessionStorage.getItem(LIST_KEY) === 'today' ? 'today' : 'clients');

/** A session goes back to Today if it was opened straight from there, else to the client. */
export const sessionBack = (): 'today' | 'client' => (sessionStorage.getItem(SESSION_KEY) === 'today' ? 'today' : 'client');

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    let prev = parseRoute(window.location.hash);
    rememberOrigin(prev, prev);
    const onChange = () => {
      const next = parseRoute(window.location.hash);
      rememberOrigin(prev, next);
      prev = next;
      setRoute(next);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Where to open a session: its group's screen while a group is under way, else the session itself. */
export function sessionRoute(s: { id: string; clientId: string; groupSessionId?: string | null; finishedAt: number | null }): Route {
  return s.groupSessionId && s.finishedAt === null
    ? { name: 'group', id: s.groupSessionId, clientId: s.clientId }
    : { name: 'session', clientId: s.clientId, sessionId: s.id };
}
