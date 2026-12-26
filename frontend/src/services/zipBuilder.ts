import { zipSync } from 'fflate';
import type { ReceivedFileEntry } from '../store/useDropStore';

export async function buildZipBlob(files: ReceivedFileEntry[]): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {};
  const usedNames = new Map<string, number>();

  for (const file of files) {
    let targetName = file.name || 'file';
    const count = usedNames.get(targetName) ?? 0;
    usedNames.set(targetName, count + 1);

    if (count > 0) {
      const dotIdx = targetName.lastIndexOf('.');
      if (dotIdx > 0) {
        targetName = `${targetName.slice(0, dotIdx)} (${count})${targetName.slice(dotIdx)}`;
      } else {
        targetName = `${targetName} (${count})`;
      }
    }

    const buffer = await file.blob.arrayBuffer();
    entries[targetName] = new Uint8Array(buffer);
  }

  // Level 0 (store) for instant client-side zipping
  const zipped = zipSync(entries, { level: 0 });
  return new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
}
