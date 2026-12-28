// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveFile } from './saveFile';

const file = () => new File(['{}'], 'meowmentum-backup-2026-12-28.json', { type: 'application/json' });

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'canShare');
  Reflect.deleteProperty(navigator, 'share');
});

function mockShare(share: () => Promise<void>) {
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
  const fn = vi.fn(share);
  Object.defineProperty(navigator, 'share', { configurable: true, value: fn });
  return fn;
}

function mockDownload() {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  return vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
}

describe('saveFile', () => {
  it('opens the share sheet on iPhone', async () => {
    const share = mockShare(async () => undefined);
    const click = mockDownload();
    expect(await saveFile(file(), 'ios')).toBe(true);
    expect(share).toHaveBeenCalledOnce();
    expect(click).not.toHaveBeenCalled();
  });

  it('reports a closed share sheet as not saved', async () => {
    mockShare(() => Promise.reject(new DOMException('closed', 'AbortError')));
    const click = mockDownload();
    expect(await saveFile(file(), 'ios')).toBe(false);
    expect(click).not.toHaveBeenCalled();
  });

  it('falls back to a download when sharing is refused', async () => {
    mockShare(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    const click = mockDownload();
    expect(await saveFile(file(), 'ios')).toBe(true);
    expect(click).toHaveBeenCalledOnce();
  });

  it('downloads on a computer, even where sharing exists', async () => {
    const share = mockShare(async () => undefined);
    const click = mockDownload();
    expect(await saveFile(file(), 'desktop')).toBe(true);
    expect(share).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledOnce();
  });
});
