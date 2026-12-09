import { describe, expect, it } from 'vitest';
import type { Translate } from '../../i18n';
import { minutesText } from './format';

const t = ((key: string, params?: object) => `${key} ${JSON.stringify(params)}`) as Translate;

describe('minutesText', () => {
  it('keeps minutes under an hour', () => {
    expect(minutesText(t, 25)).toBe('focus.minutes {"n":25}');
    expect(minutesText(t, 0.4)).toBe('focus.minutes {"n":0}');
  });

  it('switches to hours and minutes from an hour up', () => {
    expect(minutesText(t, 125)).toBe('common.hm {"h":2,"m":5}');
    expect(minutesText(t, 500)).toBe('common.hm {"h":8,"m":20}');
  });

  it('rounds before choosing, so 59.6 minutes reads as one hour', () => {
    expect(minutesText(t, 59.6)).toBe('common.hm {"h":1,"m":0}');
  });
});
