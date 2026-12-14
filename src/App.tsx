import { useState } from 'react';
import { TodayScreen } from './screens/TodayScreen';
import { ClientsScreen } from './screens/ClientsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { UpdateBanner } from './components/UpdateBanner';

const tabs = [
  { id: 'today', label: 'Today', Screen: TodayScreen },
  { id: 'clients', label: 'Clients', Screen: ClientsScreen },
  { id: 'settings', label: 'Settings', Screen: SettingsScreen },
] as const;

type TabId = (typeof tabs)[number]['id'];

export function App() {
  const [tab, setTab] = useState<TabId>('today');
  const { Screen } = tabs.find((t) => t.id === tab)!;

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`nav-btn ${t.id === tab ? 'active' : ''}`}
            aria-current={t.id === tab ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <main className="content">
        <UpdateBanner />
        <Screen />
      </main>
    </div>
  );
}
