import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Play,
  Trash2,
  Video,
} from 'lucide-react';
import type { MediaItem } from '../types';
import {
  contentKindLabel,
  formatRelativeTime,
  getPreviewSrc,
  shortPath,
} from '../utils/url';

interface MediaCardProps {
  item: MediaItem;
  layout?: 'grid' | 'list';
  selected?: boolean;
  selectionMode?: boolean;
  isDownloading?: boolean;
  onToggleSelect?: (id: string) => void;
  onPreview: (item: MediaItem) => void;
  onDownload: (item: MediaItem) => void;
  onCopyUrl: (item: MediaItem) => void;
  onRemove?: (id: string) => void;
}

function MediaThumbnail({
  item,
  className = '',
}: {
  item: MediaItem;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = item.thumbnail ? getPreviewSrc(item.thumbnail, 'image') : '';

  if (!src || imgFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-neutral-100 text-neutral-400 dark:bg-neutral-900 dark:text-neutral-600 ${className}`}
      >
        {item.type === 'video' ? (
          <Video className="h-6 w-6 stroke-[1.5]" />
        ) : (
          <ImageIcon className="h-6 w-6 stroke-[1.5]" />
        )}
        <span className="text-xs font-medium">
          {item.type === 'video' ? 'Video preview' : 'Image preview'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={item.title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export function MediaCard({
  item,
  layout = 'grid',
  selected = false,
  selectionMode = false,
  isDownloading = false,
  onToggleSelect,
  onPreview,
  onDownload,
  onCopyUrl,
  onRemove,
}: MediaCardProps) {
  const metaParts = [
    item.type === 'video' ? 'Video' : 'Image',
    item.quality || 'HD',
    contentKindLabel(item.contentType),
  ];
  if (item.carouselTotal && item.carouselTotal > 1 && item.carouselIndex) {
    metaParts.push(`${item.carouselIndex}/${item.carouselTotal}`);
  }

  if (layout === 'list') {
    return (
      <div
        className={`group flex items-center gap-4 border-b border-neutral-200 px-3 py-3 transition-colors last:border-b-0 hover:bg-neutral-100/70 dark:border-neutral-800 dark:hover:bg-neutral-900/70 ${
          selected ? 'bg-neutral-100 dark:bg-neutral-900' : ''
        }`}
      >
        {onToggleSelect && (
          <button
            type="button"
            onClick={() => onToggleSelect(item.id)}
            aria-label={selected ? 'Deselect item' : 'Select item'}
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
              selected
                ? 'border-neutral-950 bg-neutral-950 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : 'border-neutral-300 bg-transparent hover:border-neutral-500 dark:border-neutral-700 dark:hover:border-neutral-500'
            }`}
          >
            {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => onPreview(item)}
          className="relative h-12 w-12 shrink-0 overflow-hidden rounded border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900"
          aria-label={`Preview ${item.title}`}
        >
          <MediaThumbnail item={item} className="h-full w-full" />
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onPreview(item)}
            className="block max-w-full truncate text-left text-sm font-medium text-neutral-900 hover:underline dark:text-neutral-100"
          >
            {item.title}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            <span>{metaParts.join(' · ')}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-mono text-[11px]">{shortPath(item.originalUrl)}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden tabular-nums sm:inline">
              {formatRelativeTime(item.timestamp)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onPreview(item)}
            title="Preview"
            aria-label="Preview"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50"
          >
            <Play className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onCopyUrl(item)}
            title="Copy source URL"
            aria-label="Copy source URL"
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDownload(item)}
            disabled={isDownloading}
            title="Download"
            aria-label="Download"
            className="flex h-8 items-center gap-1.5 rounded-md bg-neutral-950 px-3 text-xs font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Save</span>
          </button>
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              title="Remove"
              aria-label="Remove"
              className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-neutral-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-lg border bg-white transition-colors dark:bg-[#111111] ${
        selected
          ? 'border-neutral-950 dark:border-neutral-100'
          : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700'
      }`}
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-neutral-100 dark:bg-neutral-900">
        <button
          type="button"
          onClick={() => (selectionMode && onToggleSelect ? onToggleSelect(item.id) : onPreview(item))}
          className="block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-950 dark:focus-visible:ring-neutral-100"
          aria-label={selectionMode ? `Toggle select ${item.title}` : `Preview ${item.title}`}
        >
          <MediaThumbnail
            item={item}
            className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
          />
          {!selectionMode && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover:bg-black/25 group-hover:opacity-100">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-neutral-950 shadow-sm">
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              </span>
            </span>
          )}
        </button>

        {onToggleSelect && (
          <button
            type="button"
            onClick={() => onToggleSelect(item.id)}
            aria-label={selected ? 'Deselect item' : 'Select item'}
            className={`absolute left-3 top-3 flex h-6 w-6 items-center justify-center rounded border transition-all ${
              selected
                ? 'border-neutral-950 bg-neutral-950 text-white opacity-100 dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : selectionMode
                ? 'border-white/90 bg-black/40 text-transparent opacity-100 backdrop-blur-sm'
                : 'border-white/80 bg-black/35 text-transparent opacity-0 backdrop-blur-sm group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          >
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            <span>{metaParts.join(' · ')}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatRelativeTime(item.timestamp)}</span>
          </div>
          <p className="mt-1 truncate text-sm font-medium text-neutral-950 dark:text-neutral-50">
            {item.title}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onDownload(item)}
            disabled={isDownloading}
            className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-3 py-2 text-xs font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download
          </button>

          <button
            type="button"
            onClick={() => onCopyUrl(item)}
            title="Copy source link"
            aria-label="Copy source link"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-neutral-200 text-neutral-600 transition-colors hover:border-neutral-300 hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:bg-neutral-900 dark:hover:text-neutral-100"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              title="Remove from library"
              aria-label="Remove from library"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-neutral-200 text-neutral-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-neutral-800 dark:text-neutral-500 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
