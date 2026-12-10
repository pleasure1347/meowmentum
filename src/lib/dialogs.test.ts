// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenNoDialogOpen } from './dialogs';

afterEach(() => {
  document.body.innerHTML = '';
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('whenNoDialogOpen', () => {
  it('runs right away when nothing is open', () => {
    const fn = vi.fn();
    whenNoDialogOpen(fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('waits for the open dialog to close, then runs once', async () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    const fn = vi.fn();
    whenNoDialogOpen(fn);
    await flush();
    expect(fn).not.toHaveBeenCalled();

    dialog.removeAttribute('open');
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
    dialog.setAttribute('open', '');
    dialog.removeAttribute('open');
    await flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('also runs when the open dialog is removed, and not at all once cancelled', async () => {
    const make = () => {
      const dialog = document.createElement('dialog');
      dialog.setAttribute('open', '');
      document.body.append(dialog);
      return dialog;
    };
    const removed = vi.fn();
    const first = make();
    whenNoDialogOpen(removed);
    first.remove();
    await flush();
    expect(removed).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const second = make();
    const cancel = whenNoDialogOpen(cancelled);
    cancel();
    second.removeAttribute('open');
    await flush();
    expect(cancelled).not.toHaveBeenCalled();
  });
});
