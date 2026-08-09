import { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(null);

const VARIANT_CLASSES = {
  info: 'border-border bg-surface text-text',
  success: 'border-status-success/30 bg-status-success/10 text-status-success',
  danger: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
  warning: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
};

let idCounter = 0;

/**
 * App-wide toast notifications (PRD-SaaS-Project-Management.md §11:
 * "toast notification untuk aksi"), used for task created / moved-failed /
 * archived / etc. Distinct from <Alert> (src/components/ui/Alert.jsx), which
 * is a persistent inline banner for form-level feedback.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    clearTimeout(timers.current[id]);
    delete timers.current[id];
  }, []);

  const showToast = useCallback(
    (message, { variant = 'info', duration = 4000 } = {}) => {
      const id = (idCounter += 1);
      setToasts((prev) => [...prev, { id, message, variant }]);
      timers.current[id] = setTimeout(() => dismissToast(id), duration);
      return id;
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:right-4 sm:left-auto sm:items-end sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto w-full max-w-sm rounded-md border px-4 py-3 text-sm shadow-lg ${VARIANT_CLASSES[toast.variant] || VARIANT_CLASSES.info}`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a <ToastProvider>');
  }
  return ctx;
}
