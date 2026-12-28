import { currentInstallPlatform, type InstallPlatform } from './device';

/**
 * Save a file the user asked for (a backup). On iPhone and iPad this opens
 * the share sheet, where 「存储到文件」 keeps it in the Files app: a home
 * screen app has no downloads list. Everywhere else, or if sharing is not
 * possible, it is a normal download. Returns false when the user closed the
 * share sheet without saving.
 */
export async function saveFile(file: File, platform: InstallPlatform = currentInstallPlatform()): Promise<boolean> {
  if (platform === 'ios' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // e.g. NotAllowedError (the tap is too long ago): fall back to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
