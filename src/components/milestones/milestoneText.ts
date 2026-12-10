import type { Milestone } from '../../domain/milestones';
import type { Translate } from '../../i18n';

/** 「连续签到 7 天」, 「「阅读」连续 30 天」, 「累计专注 10 小时」. */
export function milestoneTitle(t: Translate, m: Pick<Milestone, 'kind' | 'target' | 'habitId'>, habitName: (id: string) => string): string {
  switch (m.kind) {
    case 'checkin':
      return t('milestone.checkin', { n: m.target });
    case 'habit':
      return t('milestone.habit', { name: habitName(m.habitId ?? ''), n: m.target });
    case 'focus':
      return t('milestone.focus', { n: m.target });
  }
}
