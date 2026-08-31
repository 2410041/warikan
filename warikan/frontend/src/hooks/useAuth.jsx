/**
 * アカウント認証(ユーザー名+パスワード)のグローバル状態。
 * ログイン中のユーザー情報と、そのユーザーが参加している旅行一覧を保持する。
 * 実体はサーバー側のPHPセッション(Cookie)。ここではその結果をキャッシュするだけ。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.me();
      setUser(data.user);
      setTrips(data.trips || []);
    } catch {
      setUser(null);
      setTrips([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (payload) => {
    const data = await api.login(payload);
    setUser(data.user);
    setTrips(data.trips || []);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await api.register(payload);
    setUser(data.user);
    setTrips(data.trips || []);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // サーバー側の破棄に失敗してもローカルの状態はログアウト扱いにする
    }
    setUser(null);
    setTrips([]);
  }, []);

  // オブジェクトリテラルをそのままcontext値にすると、これを依存配列に使う側で
  // 毎レンダー再生成扱いになってしまうため(useToastで同種の不具合が発覚した)、安定化する
  const value = useMemo(
    () => ({ user, trips, loading, refresh, login, register, logout }),
    [user, trips, loading, refresh, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
