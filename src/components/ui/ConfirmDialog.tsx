import { useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { Button } from './Button';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  body?: string;
  confirmLabel: string;
  /** Defaults to 取消 / Cancel. */
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, tone = 'primary', onConfirm, onClose }: ConfirmDialogProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      initialFocus={tone === 'danger' ? undefined : confirmRef}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button ref={confirmRef} variant={tone} onClick={confirm} disabled={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body ? <p className="text-sm leading-relaxed text-ink-2">{body}</p> : null}
    </Modal>
  );
}
