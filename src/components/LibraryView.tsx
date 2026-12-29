import { useMemo, useState } from 'react';
import {
  Archive,
  CheckSquare,
  Copy,
  LayoutGrid,
  List,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { LibraryLayout, MediaFilter, MediaItem } from '../types';
import type { ZipProgress } from '../utils/download';
import { MediaCard } from './MediaCard';

interface LibraryViewProps {
  items: MediaItem[];
  layout: LibraryLayout;
  onLayoutChange: (layout: LibraryLayout) => void;
  downloadingIds: Set<string>;
  zipProgress: ZipProgress | null;
  onPreview: (item: MediaItem) => void;
  onDownload: (item: MediaItem) => void;
  onDownloadZip: (items: MediaItem[]) => void;
  onCopyUrl: (item: MediaItem) => void;
  onCopyUrls: (items: MediaItem[]) => void;
  onRemoveOne: (id: string) => void;
  onRemoveMany: (ids: string[]) => void;
  onClearAll: () => void;
  onGoToExtract: () => void;
}

export function LibraryView({
  items,
  layout,
  onLayoutChange,
  downloadingIds,
  zipProgress,
  onPreview,
  onDownload,
  onDownloadZip,
  onCopyUrl,
  onCopyUrls,
  onRemoveOne,
  onRemoveMany,
  onClearAll,
  onGoToExtract,
}: LibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);

  const counts = useMemo(() => {
    let video = 0;
    let image = 0;
    for (const item of items) {
      if (item.type === 'video') video++;
      else image++;
    }
    return { all: items.length, video, image };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.type !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.originalUrl.toLowerCase().includes(q) ||
        (item.shortcode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, filter, searchQuery]);

  const validSelected = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds]
  );

  const selectionMode = validSelected.length > 0;
  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((item) => selectedIds.has(item.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)));
    }
  };

  const handleDeleteSelected = () => {
    onRemoveMany(validSelected.map((i) => i.id));
    setSelectedIds(new Set());
  };

  if (items.length === 0) {
    return (
      <div className="animate-ig-fade mx-auto flex max-w-md flex-col items-center justify-center py-24 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-neutral-50">
          Your library is empty
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
          Reels, posts, and carousels you extract are kept locally in this browser for instant preview and ZIP export.
        </p>
        <button
          type="button"
          onClick={onGoToExtract}
          className="mt-6 rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-medium text-neutral-50 transition-colors hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          Extract your first link
        </button>
      </div>
    );
  }

  return (
    <div className="animate-ig-fade space-y-6 pt-6 sm:pt-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-neutral-50">
            Library
          </h1>
          <p className="mt-1 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
            {counts.all} saved · {counts.video} videos · {counts.image} images
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onDownloadZip(filteredItems)}
            disabled={Boolean(zipProgress) || filteredItems.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            {zipProgress ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {zipProgress.phase === 'packing'
                  ? 'Packing ZIP...'
                  : `${zipProgress.completed}/${zipProgress.total}`}
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" />
                Download ZIP ({filteredItems.length})
              </>
            )}
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="whitespace-nowrap rounded-md border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              Clear all
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setSelectedIds(new Set());
                  setConfirmClear(false);
                }}
                className="whitespace-nowrap rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="whitespace-nowrap rounded-md border border-neutral-200 px-2.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-900"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter / Search / Layout Toolbar */}
      <div className="flex flex-col gap-3 border-y border-neutral-200 py-3 dark:border-neutral-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented filter buttons */}
          <div
            role="group"
            aria-label="Filter media type"
            className="inline-flex items-center rounded-md bg-neutral-100 p-0.5 dark:bg-neutral-900"
          >
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'video', label: 'Videos', count: counts.video },
                { id: 'image', label: 'Images', count: counts.image },
              ] as const
            ).map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`whitespace-nowrap rounded px-3 py-1 text-xs font-medium tabular-nums transition-colors ${
                    active
                      ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#1A1A1A] dark:text-neutral-50'
                      : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {opt.label} {opt.count}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={toggleSelectAllFiltered}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            {allFilteredSelected ? 'Deselect all' : 'Select all'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search shortcode or URL"
              aria-label="Search library"
              className="w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-8 pr-7 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#111111] dark:text-neutral-100 dark:placeholder:text-neutral-600 dark:focus:border-neutral-200"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="View layout"
            className="inline-flex shrink-0 items-center rounded-md border border-neutral-200 bg-white p-0.5 dark:border-neutral-800 dark:bg-[#111111]"
          >
            <button
              type="button"
              onClick={() => onLayoutChange('grid')}
              aria-label="Grid view"
              className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                layout === 'grid'
                  ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('list')}
              aria-label="List view"
              className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                layout === 'list'
                  ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-select Action Bar */}
      {selectionMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-900 bg-neutral-950 px-4 py-2.5 text-xs text-neutral-50 dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950">
          <span className="font-medium tabular-nums">
            {validSelected.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onDownloadZip(validSelected)}
              disabled={Boolean(zipProgress)}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-opacity hover:opacity-80 disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              ZIP
            </button>
            <button
              type="button"
              onClick={() => onCopyUrls(validSelected)}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-opacity hover:opacity-80"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy URLs
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium text-red-400 transition-opacity hover:opacity-80 dark:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded px-2 py-1 text-neutral-400 hover:text-white dark:text-neutral-500 dark:hover:text-neutral-950"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      {filteredItems.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            No items match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="mt-2 text-xs font-medium text-neutral-950 underline underline-offset-4 dark:text-neutral-100"
          >
            Reset filters
          </button>
        </div>
      ) : layout === 'grid' ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <MediaCard
              key={item.id}
              item={item}
              layout="grid"
              selected={selectedIds.has(item.id)}
              selectionMode={selectionMode}
              isDownloading={downloadingIds.has(item.id)}
              onToggleSelect={toggleSelect}
              onPreview={onPreview}
              onDownload={onDownload}
              onCopyUrl={onCopyUrl}
              onRemove={onRemoveOne}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#111111]">
          {filteredItems.map((item) => (
            <MediaCard
              key={item.id}
              item={item}
              layout="list"
              selected={selectedIds.has(item.id)}
              selectionMode={selectionMode}
              isDownloading={downloadingIds.has(item.id)}
              onToggleSelect={toggleSelect}
              onPreview={onPreview}
              onDownload={onDownload}
              onCopyUrl={onCopyUrl}
              onRemove={onRemoveOne}
            />
          ))}
        </div>
      )}
    </div>
  );
}
