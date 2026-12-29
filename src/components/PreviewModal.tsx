import { useEffect, useState } from 'react';
import { Copy, Download, ExternalLink, Loader2, X } from 'lucide-react';
import type { MediaItem } from '../types';
import { contentKindLabel, getPreviewSrc, shortPath } from '../utils/url';

interface PreviewModalProps {
  item: MediaItem | null;
  isDownloading: boolean;
  onClose: () => void;
  onDownload: (item: MediaItem) => void;
  onCopyUrl: (item: MediaItem) => void;
}

export function PreviewModal({
  item,
  isDownloading,
  onClose,
  onDownload,
  onCopyUrl,
}: PreviewModalProps) {
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    setMediaError(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [item, onClose]);

  if (!item) return null;

  const streamUrl = getPreviewSrc(item.downloadUrl, item.type);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ig-scale flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#111111]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-neutral-950 dark:text-neutral-50">
              {item.title}
            </h2>
            <p className="truncate font-mono text-xs text-neutral-500 dark:text-neutral-400">
              {item.type === 'video' ? 'Video' : 'Image'} · {item.quality || 'HD'} ·{' '}
              {contentKindLabel(item.contentType)} · {shortPath(item.originalUrl)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden bg-neutral-950">
          {mediaError ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center text-neutral-400">
              <p className="text-sm">Stream preview unavailable or link expired.</p>
              <a
                href={item.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-200 underline underline-offset-4 hover:text-white"
              >
                Open original post
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ) : item.type === 'video' ? (
            <video
              key={streamUrl}
              src={streamUrl}
              poster={item.thumbnail ? getPreviewSrc(item.thumbnail, 'image') : undefined}
              controls
              autoPlay
              playsInline
              onError={() => setMediaError(true)}
              className="max-h-[65vh] w-full object-contain"
            />
          ) : (
            <img
              key={streamUrl}
              src={streamUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => setMediaError(true)}
              className="max-h-[65vh] w-full object-contain"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCopyUrl(item)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy link
            </button>
            <a
              href={item.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Source
            </a>
          </div>

          <button
            type="button"
            onClick={() => onDownload(item)}
            disabled={isDownloading}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-4 py-1.5 text-xs font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download file
          </button>
        </div>
      </div>
    </div>
  );
}
