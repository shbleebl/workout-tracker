import { TodayScreen } from './screens/TodayScreen';
import { ClientsScreen } from './screens/ClientsScreen';
import { ClientScreen } from './screens/ClientScreen';
import { ProgramScreen } from './screens/ProgramScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { UpdateBanner } from './components/UpdateBanner';
import { navigate, useRoute, type Route } from './lib/route';

const tabs: { label: string; route: Route; matches: Route['name'][] }[] = [
  { label: 'Today', route: { name: 'today' }, matches: ['today'] },
  { label: 'Clients', route: { name: 'clients' }, matches: ['clients', 'client', 'program'] },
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
    case 'settings':
      return <SettingsScreen />;
    default:
      return <TodayScreen />;
  }
}

export function App() {
  const route = useRoute();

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
              {t.label}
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
