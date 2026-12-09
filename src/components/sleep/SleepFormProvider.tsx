import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { DateStr } from '../../lib/dates';
import { SleepFormModal } from './SleepFormModal';

export interface SleepFormRequest {
  night: DateStr;
  afterCheckIn?: boolean;
  nightEditable?: boolean;
}

type OpenSleepForm = (request: SleepFormRequest) => void;

const SleepFormContext = createContext<OpenSleepForm | null>(null);

/** One sleep form for the whole app, so any screen (or a habit's check) can open it. */
export function SleepFormProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<(SleepFormRequest & { key: number }) | null>(null);
  const open = useCallback<OpenSleepForm>((r) => setRequest({ ...r, key: Date.now() }), []);
  return (
    <SleepFormContext value={open}>
      {children}
      {request ? (
        <SleepFormModal
          key={request.key}
          night={request.night}
          afterCheckIn={request.afterCheckIn ?? false}
          nightEditable={request.nightEditable ?? false}
          onClose={() => setRequest(null)}
        />
      ) : null}
    </SleepFormContext>
  );
}

export function useSleepForm(): OpenSleepForm {
  const open = useContext(SleepFormContext);
  if (!open) throw new Error('useSleepForm must be used inside <SleepFormProvider>');
  return open;
}
