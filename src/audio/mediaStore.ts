import { Dexie, type EntityTable } from 'dexie';

/** The user's own ambient track. Lives only on this device: never synced or exported. */
export interface LocalTrack {
  id: 'custom';
  name: string;
  type: string;
  blob: Blob;
  addedAt: number;
}

export const MAX_TRACK_BYTES = 60 * 1024 * 1024;

class MediaDB extends Dexie {
  declare files: EntityTable<LocalTrack, 'id'>;
  constructor() {
    super('purrsist-media');
    this.version(1).stores({ files: 'id' });
  }
}

let db: MediaDB | null = null;
const media = () => (db ??= new MediaDB());

export async function saveTrack(file: File) {
  if (file.size > MAX_TRACK_BYTES) throw new Error('too-large');
  await media().files.put({ id: 'custom', name: file.name, type: file.type, blob: file, addedAt: Date.now() });
}

export const loadTrack = () => media().files.get('custom');
export const removeTrack = () => media().files.delete('custom');
