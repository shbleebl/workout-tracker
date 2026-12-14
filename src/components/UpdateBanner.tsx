import { useRegisterSW } from 'virtual:pwa-register/react';

// Shows a bar when a new version of the app has been downloaded, so an update
// never reloads the page in the middle of a session.
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="status">
      <span>A new version of the app is ready.</span>
      <button className="btn btn-primary" onClick={() => updateServiceWorker(true)}>
        Update now
      </button>
      <button className="btn" onClick={() => setNeedRefresh(false)}>
        Later
      </button>
    </div>
  );
}
