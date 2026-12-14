import { useEffect, useState } from 'react';
import { formatBytes, getStorageInfo, type StorageInfo } from '../lib/storage';

export function StorageMeter() {
  const [info, setInfo] = useState<StorageInfo | null>(null);

  useEffect(() => {
    getStorageInfo().then(setInfo);
  }, []);

  if (!info) return <p className="muted">Checking storage…</p>;
  if (info.usedBytes === null) return <p className="muted">This browser can't report storage use.</p>;

  const pct = info.quotaBytes ? Math.min(100, (info.usedBytes / info.quotaBytes) * 100) : 0;
  return (
    <div className="storage-meter">
      <div className="storage-numbers">
        <strong>{formatBytes(info.usedBytes)}</strong> used
        {info.quotaBytes !== null && <> of about {formatBytes(info.quotaBytes)} available</>}
      </div>
      <div className="bar" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="bar-fill" style={{ width: `${Math.max(pct, 0.5)}%` }} />
      </div>
      <p className="muted">
        {info.persisted
          ? 'Protected: the iPad will not clear this data to free up space.'
          : 'Not yet protected from automatic clearing. Add the app to the Home Screen to protect it.'}
      </p>
    </div>
  );
}
