import { StorageMeter } from '../components/StorageMeter';

export function SettingsScreen() {
  return (
    <section>
      <h1>Settings</h1>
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
