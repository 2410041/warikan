/**
 * 旅行内データのストア + ポーリング同期
 *  - 4秒ごとに GET /api/sync を呼び、updated_at差分をマージする
 *  - タブ非表示中は停止、復帰時に即時同期
 *  - 同期状態(syncing/ok/error)と最終同期時刻を保持
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

const TripStoreContext = createContext(null);

const POLL_INTERVAL_MS = 4000; // 3〜5秒指定の中間

export function TripStoreProvider({ tripId, children }) {
  const navigate = useNavigate();
  const toast = useToast();
  const auth = useAuth();
  const [trip, setTrip] = useState(null);
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [syncState, setSyncState] = useState('syncing'); // syncing | ok | error
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [initialLoaded, setInitialLoaded] = useState(false);

  const sinceRef = useRef(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const mergeById = useCallback((prev, incoming, { dropDeleted = true } = {}) => {
    if (!incoming || incoming.length === 0) return prev;
    const map = new Map(prev.map((item) => [Number(item.id), item]));
    for (const item of incoming) {
      const id = Number(item.id);
      if (dropDeleted && item.deleted_at != null) {
        map.delete(id); // 論理削除(deleted_at)された行はストアから除去
      } else {
        map.set(id, item);
      }
    }
    return [...map.values()].sort((a, b) => Number(a.id) - Number(b.id));
  }, []);

  const doSync = useCallback(async ({ full = false } = {}) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSyncState((s) => (s === 'error' ? 'syncing' : s));
    try {
      const since = full ? null : sinceRef.current;
      const data = await api.sync(tripId, since);
      if (!mountedRef.current) return;

      if (data.full) {
        if (data.trip) setTrip(data.trip);
        setMembers(data.members || []);
        setExpenses((data.expenses || []).filter((e) => e.deleted_at == null));
        setSettlements(data.settlements || []);
      } else {
        if (data.trip) setTrip(data.trip);
        if (data.members?.length) setMembers((prev) => mergeById(prev, data.members));
        if (data.expenses?.length) setExpenses((prev) => mergeById(prev, data.expenses));
        if (data.settlements?.length) {
          setSettlements((prev) => mergeById(prev, data.settlements));
        }
      }
      sinceRef.current = data.server_time;
      setSyncState('ok');
      setLastSyncedAt(new Date());
      setInitialLoaded(true);
    } catch (e) {
      if (!mountedRef.current) return;
      if (e.status === 401) {
        // アカウントのログイン状態自体が切れている
        toast.show('ログインが切れました。もう一度ログインしてください。', 'error');
        await auth.refresh();
        navigate('/login', { replace: true });
        return;
      }
      if (e.status === 403) {
        // ログインはしているが、この旅行のメンバーではない
        toast.show('この旅行のメンバーではありません。', 'error');
        navigate('/trips', { replace: true });
        return;
      }
      setSyncState('error');
    } finally {
      busyRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, mergeById, navigate, toast]);

  // ポーリング
  useEffect(() => {
    mountedRef.current = true;
    sinceRef.current = null;
    setInitialLoaded(false);
    setTrip(null);
    setMembers([]);
    setExpenses([]);
    setSettlements([]);

    doSync({ full: true });

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') doSync();
    }, POLL_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') doSync();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      mountedRef.current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [tripId, doSync]);

  const refresh = useCallback(() => doSync(), [doSync]);
  const refreshFull = useCallback(() => doSync({ full: true }), [doSync]);

  const memberMap = useMemo(() => {
    const map = {};
    for (const m of members) map[m.id] = m;
    return map;
  }, [members]);

  // ログイン中アカウントがこの旅行で使っているメンバー(自分)
  const myTripEntry = auth.trips.find((t) => Number(t.id) === Number(tripId));
  const me = myTripEntry ? memberMap[myTripEntry.member.id] || myTripEntry.member : null;

  const value = useMemo(() => ({
    tripId,
    trip,
    members,
    memberMap,
    expenses,
    settlements,
    setSettlements,
    syncState,
    lastSyncedAt,
    initialLoaded,
    refresh,
    refreshFull,
    me,
  }), [tripId, trip, members, memberMap, expenses, settlements,
       syncState, lastSyncedAt, initialLoaded, refresh, refreshFull, me]);

  return <TripStoreContext.Provider value={value}>{children}</TripStoreContext.Provider>;
}

export function useTripStore() {
  const ctx = useContext(TripStoreContext);
  if (!ctx) throw new Error('useTripStore must be used within TripStoreProvider');
  return ctx;
}
