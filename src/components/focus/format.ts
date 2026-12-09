import type { Translate } from '../../i18n';

/** Focus time for reading: "25 分钟" under an hour, "2 小时 5 分" from an hour up. */
export function minutesText(t: Translate, minutes: number): string {
  const n = Math.round(minutes);
  return n < 60 ? t('focus.minutes', { n }) : t('common.hm', { h: Math.floor(n / 60), m: n % 60 });
}
