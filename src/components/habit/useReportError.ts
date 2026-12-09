import { useCallback } from 'react';
import { DomainError } from '../../domain/errors';
import { useI18n, type MessageKey } from '../../i18n';
import { useToast } from '../ui/Toast';

/** Turn any thrown error into a friendly toast; rule violations are explained by code. */
export function useReportError(): (error: unknown) => void {
  const { t } = useI18n();
  const toast = useToast();
  return useCallback(
    (error: unknown) => {
      if (error instanceof DomainError) {
        toast({ message: t(`error.${error.code}` as MessageKey, error.detail), tone: 'error' });
        return;
      }
      console.error(error);
      toast({ message: t('common.error'), tone: 'error' });
    },
    [t, toast],
  );
}
