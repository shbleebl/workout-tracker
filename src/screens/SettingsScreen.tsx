import { StorageMeter } from '../components/StorageMeter';
import { BackupCard } from '../components/BackupCard';
import { SCHEMES, useScheme, useTheme, type Theme } from '../lib/theme';

const themes: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match iPad' },
];

export function SettingsScreen() {
  const [theme, setTheme] = useTheme();
  const [scheme, setScheme] = useScheme();
  return (
    <section>
      <h1>Settings</h1>
      <div className="card">
        <h2>Appearance</h2>
        <div className="schemes" role="radiogroup" aria-label="Colours">
          {SCHEMES.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={scheme === s.id} className="scheme" onClick={() => setScheme(s.id)}>
              {/* data-scheme gives this sample its own scheme's colours */}
              <span className="scheme-look" data-scheme={s.id} aria-hidden="true">
                <span />
                <span />
              </span>
              {s.name}
            </button>
          ))}
        </div>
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
      <BackupCard />
    </section>
  );
}
