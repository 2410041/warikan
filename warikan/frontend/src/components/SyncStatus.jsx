import { useTripStore } from '../hooks/useTripStore';
import { shortDateTime } from '../utils/format';

export default function SyncStatus() {
  const { syncState, lastSyncedAt, refresh } = useTripStore();

  const label = {
    syncing: '同期中…',
    ok: '同期完了',
    error: '同期エラー',
  }[syncState];

  return (
    <div className={`sync-status sync-${syncState}`}>
      <span className="sync-dot" aria-hidden="true" />
      <span>{label}</span>
      {lastSyncedAt && (
        <span className="sync-time">
          {shortDateTime(
            `${lastSyncedAt.getFullYear()}-${String(lastSyncedAt.getMonth() + 1).padStart(2, '0')}-${String(lastSyncedAt.getDate()).padStart(2, '0')} ${lastSyncedAt.toTimeString().slice(0, 8)}`
          )}
        </span>
      )}
      {syncState === 'error' && (
        <button type="button" className="sync-retry" onClick={refresh}>
          再試行
        </button>
      )}
    </div>
  );
}
