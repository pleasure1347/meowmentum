import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toLocalNoon, type DateStr } from '../lib/dates';
import { IS_DEMO } from '../lib/demo';
import { en } from './en';
import type { Entry, Locale, Params } from './types';
import { zh } from './zh';

export type MessageKey = keyof typeof zh;
export type { Locale, Params };

const DICTS: Record<Locale, Record<MessageKey, Entry>> = { zh, en };
const INTL_LOCALE: Record<Locale, string> = { zh: 'zh-CN', en: 'en-US' };
const STORAGE_KEY = 'purrsist.locale';

export function readLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
    // Visitors to the demo get their browser's language; the real app starts in Chinese.
    if (IS_DEMO && !navigator.language.toLowerCase().startsWith('zh')) return 'en';
  } catch {
    // storage unavailable → default
  }
  return 'zh';
}

/** Translate outside React (e.g. seeding the demo before the app renders). */
export function translator(locale: Locale): Translate {
  return (key, params) => {
    const entry = DICTS[locale][key];
    return typeof entry === 'function' ? entry(params ?? {}) : entry;
  };
}

export type Translate = (key: MessageKey, params?: Params) => string;

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Translate;
  /** Date formatters bound to the active locale. */
  fmt: {
    monthDay: (d: DateStr) => string;
    long: (d: DateStr) => string;
    weekdayLong: (d: DateStr) => string;
    monthTitle: (d: DateStr) => string;
    weekdayNarrow: (d: DateStr) => string;
    percent: (ratio: number) => string;
    dateTime: (ms: number) => string;
    /** 12/9 */
    numericDate: (d: DateStr) => string;
    /** 周三 / Wed */
    weekdayShort: (d: DateStr) => string;
    /** 12月 / Dec */
    monthShort: (d: DateStr) => string;
    /** Local wall-clock time of an instant, 24-hour: 09:05 */
    clock: (ms: number) => string;
  };
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dict = DICTS[locale];
    const t: Translate = (key, params = {}) => {
      const entry = dict[key];
      return typeof entry === 'function' ? entry(params) : entry;
    };
    const intl = INTL_LOCALE[locale];
    const df = (options: Intl.DateTimeFormatOptions) => {
      const f = new Intl.DateTimeFormat(intl, options);
      return (d: DateStr) => f.format(toLocalNoon(d));
    };
    const pct = new Intl.NumberFormat(intl, { style: 'percent', maximumFractionDigits: 0 });
    const dt = new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeStyle: 'short' });
    return {
      locale,
      setLocale,
      t,
      fmt: {
        monthDay: df({ month: 'short', day: 'numeric' }),
        long: df({ year: 'numeric', month: 'long', day: 'numeric' }),
        weekdayLong: df({ month: 'long', day: 'numeric', weekday: 'long' }),
        monthTitle: df({ year: 'numeric', month: 'long' }),
        weekdayNarrow: df({ weekday: 'narrow' }),
        percent: (ratio) => pct.format(ratio),
        dateTime: (ms) => dt.format(new Date(ms)),
        numericDate: df({ month: 'numeric', day: 'numeric' }),
        weekdayShort: df({ weekday: 'short' }),
        monthShort: df({ month: 'short' }),
        clock: (ms) => {
          const d = new Date(ms);
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        },
      },
    };
  }, [locale, setLocale]);

  useEffect(() => {
    document.documentElement.lang = INTL_LOCALE[locale];
  }, [locale]);

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
