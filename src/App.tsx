import { useLiveQuery } from 'dexie-react-hooks';
import { TodayScreen } from './screens/TodayScreen';
import { TodoScreen } from './screens/TodoScreen';
import { countOpenTodos } from './db/todos';
import { ClientsScreen } from './screens/ClientsScreen';
import { ClientScreen } from './screens/ClientScreen';
import { ProgramScreen } from './screens/ProgramScreen';
import { SessionScreen } from './screens/SessionScreen';
import { GroupSessionScreen } from './screens/GroupSessionScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { NavIcon, type NavIconName } from './components/NavIcon';
import { UpdateBanner } from './components/UpdateBanner';
import { navigate, useRoute, type Route } from './lib/route';

const tabs: { label: string; route: Route; matches: Route['name'][] }[] = [
  { label: 'Today', route: { name: 'today' }, matches: ['today', 'group'] },
  { label: 'Clients', route: { name: 'clients' }, matches: ['clients', 'client', 'program', 'session'] },
  { label: 'To Do', route: { name: 'todo' }, matches: ['todo'] },
  { label: 'Leaderboard', route: { name: 'leaderboard' }, matches: ['leaderboard'] },
  { label: 'Settings', route: { name: 'settings' }, matches: ['settings'] },
];

function CurrentScreen({ route }: { route: Route }) {
  switch (route.name) {
    case 'clients':
      return <ClientsScreen />;
    case 'client':
      return <ClientScreen key={route.id} id={route.id} />;
    case 'program':
      return <ProgramScreen key={route.programId} clientId={route.clientId} programId={route.programId} />;
    case 'group':
      return <GroupSessionScreen key={route.id} id={route.id} clientId={route.clientId} />;
    case 'session':
      return <SessionScreen key={route.sessionId} clientId={route.clientId} sessionId={route.sessionId} />;
    case 'todo':
      return <TodoScreen />;
    case 'leaderboard':
      return <LeaderboardScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <TodayScreen />;
  }
}

export function App() {
  const route = useRoute();
  const openTodos = useLiveQuery(countOpenTodos, []) ?? 0;

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        {tabs.map((t) => {
          const active = t.matches.includes(route.name);
          return (
            <button
              key={t.label}
              className={`nav-btn ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(t.route)}
            >
              <NavIcon name={t.route.name as NavIconName} />
              {t.label}
              {t.route.name === 'todo' && openTodos > 0 && (
                <span className="badge" aria-label={`${openTodos} to do`}>
                  {openTodos}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <main className="content">
        <UpdateBanner />
        <CurrentScreen route={route} />
      </main>
    </div>
  );
}
