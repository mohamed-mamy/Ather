import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useLocale } from '../../i18n/LocaleContext.jsx';

const ToastContext = createContext(null);
const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info };

export function ToastProvider({ children }) {
  const { t } = useLocale();
  const [toasts, setToasts] = useState([]);
  const counter = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const notify = useCallback(
    (message, variant = 'info', { timeout = variant === 'error' ? 9000 : 5000 } = {}) => {
      counter.current += 1;
      const id = counter.current;
      setToasts((list) => [...list.slice(-3), { id, message, variant }]);
      if (timeout > 0) window.setTimeout(() => dismiss(id), timeout);
      return id;
    },
    [dismiss]
  );
  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="ath-toast-region" role="region" aria-label={t.v2.toast.region}>
        <div aria-live="polite" aria-atomic="false">
          {toasts.map((toast) => {
            const Icon = ICONS[toast.variant] ?? Info;
            return (
              <div key={toast.id} className={`ath-toast ath-toast--${toast.variant}`} role={toast.variant === 'error' ? 'alert' : 'status'}>
                <Icon aria-hidden="true" />
                <span>{toast.message}</span>
                <button type="button" onClick={() => dismiss(toast.id)} aria-label={t.v2.common.dismiss}>
                  <X aria-hidden="true" width={16} height={16} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

/** Returns { notify, dismiss }. Falls back to a no-op outside the provider (e.g. isolated tests). */
export function useToast() {
  return useContext(ToastContext) ?? { notify: () => 0, dismiss: () => {} };
}
