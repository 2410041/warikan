import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);
// useToast()がProviderの外で呼ばれた場合の唯一のフォールバック(呼び出しごとに新しいオブジェクトを作らない)
const NOOP_TOAST = { show: () => {} };

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    clearTimeout(timers.current[id]);
    delete timers.current[id];
  }, []);

  const show = useCallback((message, type = 'info', duration = 3000) => {
    const id = nextId++;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    timers.current[id] = setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  // showは安定しているが{show}のオブジェクトリテラルは毎レンダー新規になるため、
  // これをそのままcontext値にするとuseCallback/useEffectの依存配列に入れた側で
  // 無限に再生成が起きてしまう(トースト表示のたびにポーリングがリセットされるバグの原因だった)。
  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-container" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`} onClick={() => dismiss(t.id)}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  return ctx || NOOP_TOAST;
}
