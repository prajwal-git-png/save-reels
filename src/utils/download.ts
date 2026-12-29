import JSZip from 'jszip';
import type { MediaItem } from '../types';
import { buildFilename, getProxyMediaUrl } from './url';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function fetchMediaBlob(item: MediaItem, signal?: AbortSignal): Promise<Blob> {
  const filename = buildFilename(item);
  const isDirectCdn =
    item.downloadUrl.includes('rapidcdn.app') || item.downloadUrl.includes('snapcdn');

  if (isDirectCdn) {
    try {
      const directRes = await fetch(item.downloadUrl, { signal });
      if (directRes.ok) {
        return await directRes.blob();
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  const proxyUrl = getProxyMediaUrl(item.downloadUrl, filename, true);
  const proxyRes = await fetch(proxyUrl, { signal });
  if (!proxyRes.ok) {
    throw new Error(`Download failed (${proxyRes.status})`);
  }
  return await proxyRes.blob();
}

export async function downloadSingleItem(item: MediaItem): Promise<void> {
  const blob = await fetchMediaBlob(item);
  triggerBlobDownload(blob, buildFilename(item));
}

export interface ZipProgress {
  completed: number;
  total: number;
  failed: number;
  phase: 'fetching' | 'packing';
}

export async function downloadItemsAsZip(
  items: MediaItem[],
  onProgress?: (progress: ZipProgress) => void,
  signal?: AbortSignal
): Promise<{ succeeded: number; failed: number }> {
  const validItems = items.filter((i) => Boolean(i.downloadUrl));
  if (validItems.length === 0) {
    return { succeeded: 0, failed: 0 };
  }

  if (validItems.length === 1) {
    onProgress?.({ completed: 0, total: 1, failed: 0, phase: 'fetching' });
    await downloadSingleItem(validItems[0]);
    onProgress?.({ completed: 1, total: 1, failed: 0, phase: 'packing' });
    return { succeeded: 1, failed: 0 };
  }

  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  const uniqueName = (rawName: string): string => {
    const count = usedNames.get(rawName) ?? 0;
    usedNames.set(rawName, count + 1);
    if (count === 0) return rawName;
    const dot = rawName.lastIndexOf('.');
    if (dot === -1) return `${rawName}_${count + 1}`;
    return `${rawName.slice(0, dot)}_${count + 1}${rawName.slice(dot)}`;
  };

  let cursor = 0;
  let completed = 0;
  let failed = 0;
  const concurrency = Math.min(3, validItems.length);

  onProgress?.({ completed: 0, total: validItems.length, failed: 0, phase: 'fetching' });

  async function worker() {
    while (cursor < validItems.length) {
      if (signal?.aborted) break;
      const item = validItems[cursor++];
      try {
        const blob = await fetchMediaBlob(item, signal);
        zip.file(uniqueName(buildFilename(item)), blob);
      } catch {
        failed++;
      } finally {
        completed++;
        onProgress?.({
          completed,
          total: validItems.length,
          failed,
          phase: 'fetching',
        });
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (signal?.aborted) {
    return { succeeded: completed - failed, failed };
  }

  const succeeded = completed - failed;
  if (succeeded === 0) {
    throw new Error('Could not download any selected media files.');
  }

  onProgress?.({
    completed: validItems.length,
    total: validItems.length,
    failed,
    phase: 'packing',
  });

  const archiveBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(archiveBlob, `instaglide_${stamp}_${succeeded}files.zip`);

  return { succeeded, failed };
}
