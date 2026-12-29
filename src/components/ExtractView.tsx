import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Archive,
  Loader2,
  RotateCw,
  X,
} from 'lucide-react';
import type { MediaItem } from '../types';
import { contentKindLabel, parseInstagramUrl } from '../utils/url';
import { MediaCard } from './MediaCard';

interface ExtractViewProps {
  urlInput: string;
  onUrlInputChange: (val: string) => void;
  isExtracting: boolean;
  errorMessage: string | null;
  lastExtractMeta: { count: number; elapsedMs: number; cached: boolean } | null;
  activeResults: MediaItem[];
  recentItems: MediaItem[];
  downloadingIds: Set<string>;
  isZipping: boolean;
  onExtract: (urlOverride?: string) => void;
  onClearError: () => void;
  onPreview: (item: MediaItem) => void;
  onDownload: (item: MediaItem) => void;
  onDownloadZip: (items: MediaItem[]) => void;
  onCopyUrl: (item: MediaItem) => void;
  onRemoveHistory: (id: string) => void;
  onGoToBatch: () => void;
  onGoToLibrary: () => void;
  focusInputTrigger: number;
}

export function ExtractView({
  urlInput,
  onUrlInputChange,
  isExtracting,
  errorMessage,
  lastExtractMeta,
  activeResults,
  recentItems,
  downloadingIds,
  isZipping,
  onExtract,
  onClearError,
  onPreview,
  onDownload,
  onDownloadZip,
  onCopyUrl,
  onRemoveHistory,
  onGoToBatch,
  onGoToLibrary,
  focusInputTrigger,
}: ExtractViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusInputTrigger > 0) {
      inputRef.current?.focus();
    }
  }, [focusInputTrigger]);

  const parsedPreview = urlInput.trim() ? parseInstagramUrl(urlInput) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isExtracting && urlInput.trim()) {
      onExtract(urlInput);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const parsed = parseInstagramUrl(pasted);
    if (parsed) {
      e.preventDefault();
      onUrlInputChange(parsed.cleanUrl);
      onExtract(parsed.cleanUrl);
    }
  };

  return (
    <div className="animate-ig-fade space-y-12">
      {/* Focused Extraction Hero */}
      <section className="mx-auto max-w-2xl pt-8 text-center sm:pt-14">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-neutral-950 dark:text-neutral-50 sm:text-5xl sm:leading-[1.1]">
          Download Instagram media without the clutter.
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-400">
          Paste any public Reel, post, or carousel link. Links extract automatically on paste and save directly to your local library.
        </p>

        <form onSubmit={handleSubmit} className="mt-8">
          <div className="flex flex-col gap-2 rounded-lg border border-neutral-300 bg-white p-1.5 transition-colors focus-within:border-neutral-950 dark:border-neutral-700 dark:bg-[#111111] dark:focus-within:border-neutral-200 sm:flex-row sm:items-center">
            <div className="relative flex flex-1 items-center">
              <input
                ref={inputRef}
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                value={urlInput}
                onChange={(e) => {
                  onUrlInputChange(e.target.value);
                  if (errorMessage) onClearError();
                }}
                onPaste={handlePaste}
                placeholder="https://www.instagram.com/reel/..."
                aria-label="Instagram URL"
                className="w-full bg-transparent px-3 py-2.5 pr-9 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none dark:text-neutral-50 dark:placeholder:text-neutral-600"
              />
              {urlInput && !isExtracting && (
                <button
                  type="button"
                  onClick={() => {
                    onUrlInputChange('');
                    onClearError();
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear URL"
                  className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isExtracting || !urlInput.trim()}
              className="flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-neutral-950 px-5 text-sm font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Extracting
                </>
              ) : (
                <>
                  Extract
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-neutral-500 dark:text-neutral-400">
            <span>
              {parsedPreview
                ? `Detected ${contentKindLabel(parsedPreview.contentType).toLowerCase()}${
                    parsedPreview.shortcode ? ` · ${parsedPreview.shortcode}` : ''
                  }`
                : 'Supports Reels, Posts, Carousels, TV, and Stories'}
            </span>
            <button
              type="button"
              onClick={onGoToBatch}
              className="underline underline-offset-4 transition-colors hover:text-neutral-950 dark:hover:text-neutral-100"
            >
              Have multiple links? Use Batch
            </button>
          </div>
        </form>
      </section>

      {/* Loading Skeleton */}
      {isExtracting && (
        <section
          aria-label="Extracting media"
          className="mx-auto max-w-4xl border-t border-neutral-200 pt-8 dark:border-neutral-800"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#111111]">
              <div className="aspect-[4/5] w-full animate-pulse bg-neutral-100 dark:bg-neutral-900" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-28 animate-pulse rounded bg-neutral-100 dark:bg-neutral-900" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-neutral-100 dark:bg-neutral-900" />
                <div className="h-8 w-full animate-pulse rounded bg-neutral-100 dark:bg-neutral-900" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Actionable Error State */}
      {!isExtracting && errorMessage && (
        <section className="mx-auto max-w-2xl">
          <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50/70 p-4 text-sm dark:border-red-900/60 dark:bg-red-950/30 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-red-700 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-snug">{errorMessage}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {urlInput.trim() && (
                <button
                  type="button"
                  onClick={() => onExtract(urlInput)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-transparent dark:text-red-300 dark:hover:bg-red-950/60"
                >
                  <RotateCw className="h-3 w-3" />
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={onClearError}
                className="whitespace-nowrap px-2 py-1.5 text-xs font-medium text-red-600 hover:underline dark:text-red-400"
              >
                Dismiss
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Latest Extraction Output */}
      {!isExtracting && activeResults.length > 0 && (
        <section className="mx-auto max-w-4xl border-t border-neutral-200 pt-8 dark:border-neutral-800">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-950 dark:text-neutral-50">
                Extracted media
              </h2>
              {lastExtractMeta && (
                <p className="mt-0.5 font-mono text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                  {lastExtractMeta.count}{' '}
                  {lastExtractMeta.count === 1 ? 'item' : 'items'} ·{' '}
                  {lastExtractMeta.elapsedMs}ms
                  {lastExtractMeta.cached ? ' · cached' : ''}
                </p>
              )}
            </div>

            {activeResults.length > 1 && (
              <button
                type="button"
                onClick={() => onDownloadZip(activeResults)}
                disabled={isZipping}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                {isZipping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Archive className="h-3.5 w-3.5" />
                )}
                Download ZIP ({activeResults.length})
              </button>
            )}
          </div>

          <div
            className={`grid gap-5 ${
              activeResults.length === 1
                ? 'max-w-sm grid-cols-1'
                : activeResults.length === 2
                ? 'max-w-2xl grid-cols-1 sm:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {activeResults.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                isDownloading={downloadingIds.has(item.id)}
                onPreview={onPreview}
                onDownload={onDownload}
                onCopyUrl={onCopyUrl}
                onRemove={onRemoveHistory}
              />
            ))}
          </div>
        </section>
      )}

      {/* Quiet Recent History Preview */}
      {recentItems.length > 0 && activeResults.length === 0 && !isExtracting && (
        <section className="mx-auto max-w-4xl border-t border-neutral-200 pt-8 dark:border-neutral-800">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
              Recent extractions
            </h2>
            <button
              type="button"
              onClick={onGoToLibrary}
              className="text-xs font-medium text-neutral-900 underline underline-offset-4 transition-opacity hover:opacity-70 dark:text-neutral-100"
            >
              View library
            </button>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recentItems.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                isDownloading={downloadingIds.has(item.id)}
                onPreview={onPreview}
                onDownload={onDownload}
                onCopyUrl={onCopyUrl}
                onRemove={onRemoveHistory}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
