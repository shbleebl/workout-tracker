import { StorageMeter } from '../components/StorageMeter';
import { useTheme, type Theme } from '../lib/theme';

const themes: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match iPad' },
];

export function SettingsScreen() {
  const [theme, setTheme] = useTheme();
  return (
    <section>
      <h1>Settings</h1>
      <div className="card">
        <h2>Appearance</h2>
        <div className="segmented" role="radiogroup" aria-label="Appearance">
          {themes.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={theme === t.value}
              className={theme === t.value ? 'selected' : ''}
              onClick={() => setTheme(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="muted field-help">
          {theme === 'system'
            ? 'Follows the iPad’s own Light or Dark setting (Settings › Display & Brightness).'
            : 'Saved on this iPad.'}
        </p>
      </div>
      <div className="card">
        <h2>Storage on this iPad</h2>
        <StorageMeter />
      </div>
      <div className="card">
        <h2>Backup</h2>
        <p className="muted">Export and import come in the last build step.</p>
      </div>
    </section>
  );
}
