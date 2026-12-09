import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useI18n } from '../../i18n';

interface ToastInput {
  message: string;
  action?: { label: string; onClick: () => void };
  tone?: 'default' | 'error';
  /** Stays (with a close button) until acted on, e.g. "a new version is available". */
  persistent?: boolean;
}

interface ToastItem extends ToastInput {
  id: number;
}

type ShowToast = (toast: ToastInput) => void;

/** Transient toasts beyond this many drop the oldest; persistent ones never count. */
const MAX_TRANSIENT = 3;

const ToastContext = createContext<ShowToast | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((item) => item.id !== id)), []);

  const show = useCallback<ShowToast>(
    (toast) => {
      const id = ++seq.current;
      setToasts((ts) => {
        const next = [...ts, { ...toast, id }];
        const transient = next.filter((item) => !item.persistent);
        const overflow = new Set(transient.slice(0, -MAX_TRANSIENT).map((item) => item.id));
        return next.filter((item) => !overflow.has(item.id));
      });
      if (!toast.persistent) setTimeout(() => dismiss(id), toast.action ? 6000 : 3200);
    },
    [dismiss],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-[max(1rem,env(safe-area-inset-bottom))] md:pl-64"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-lg ${
                toast.tone === 'error'
                  ? 'border-danger/40 bg-surface-3 text-ink'
                  : 'border-line-strong bg-surface-3 text-ink'
              }`}
            >
              <span>{toast.message}</span>
              {toast.action ? (
                <button
                  type="button"
                  className="-my-1 rounded-lg px-2 py-1 font-semibold text-accent transition hover:bg-accent-soft"
                  onClick={() => {
                    toast.action?.onClick();
                    dismiss(toast.id);
                  }}
                >
                  {toast.action.label}
                </button>
              ) : null}
              {toast.persistent ? (
                <button
                  type="button"
                  aria-label={t('common.close')}
                  title={t('common.close')}
                  className="-my-1 -mr-2 grid size-7 shrink-0 place-items-center rounded-lg text-ink-3 transition hover:bg-surface-2 hover:text-ink"
                  onClick={() => dismiss(toast.id)}
                >
                  <X size={16} />
                </button>
              ) : null}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside <ToastProvider>');
  return show;
}
