import { describe, expect, it } from 'vitest';
import { installPlatform } from './device';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

describe('installPlatform', () => {
  it('tells phones, Safari on a Mac and Firefox apart from Chrome and Edge', () => {
    expect(installPlatform(UA.iphone, 5)).toBe('ios');
    // An iPad asks for the desktop site but has a touch screen.
    expect(installPlatform(UA.ipadDesktop, 5)).toBe('ios');
    expect(installPlatform(UA.ipadDesktop, 0)).toBe('mac-safari');
    expect(installPlatform(UA.android, 5)).toBe('android');
    expect(installPlatform(UA.edge, 0)).toBe('desktop');
    expect(installPlatform(UA.chromeMac, 0)).toBe('desktop');
    expect(installPlatform(UA.firefox, 0)).toBe('firefox');
  });
});
