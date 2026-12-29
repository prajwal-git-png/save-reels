import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { BatchView } from './components/BatchView';
import { ExtractView } from './components/ExtractView';
import { Header } from './components/Header';
import { LibraryView } from './components/LibraryView';
import { PreviewModal } from './components/PreviewModal';
import { Toast } from './components/Toast';
import type {
  BatchJobItem,
  ExtractionResponse,
  LibraryLayout,
  MediaItem,
  ThemeMode,
  ToastPayload,
  ViewTab,
} from './types';
import { downloadItemsAsZip, downloadSingleItem } from './utils/download';
import type { ZipProgress } from './utils/download';
import { parseBatchInput, parseInstagramUrl } from './utils/url';

const STORAGE_KEY_HISTORY = 'instaglide_history_v2';
const STORAGE_KEY_THEME = 'instaglide_theme_v1';
const STORAGE_KEY_LAYOUT = 'instaglide_layout_v1';
const MAX_HISTORY_ITEMS = 120;
const BATCH_CLIENT_CONCURRENCY = 3;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadInitialHistory(): MediaItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const legacy = localStorage.getItem('instaglide_history');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item: any) => item && typeof item.downloadUrl === 'string')
          .map((item: any) => ({
            id: item.id || makeId(),
            originalUrl: item.originalUrl || '',
            downloadUrl: item.downloadUrl,
            type: item.type === 'video' ? 'video' : 'image',
            thumbnail: item.thumbnail || item.downloadUrl,
            title: item.title || 'Instagram Media',
            timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
            quality: item.quality || 'HD',
          }));
      }
    }
  } catch {
    return [];
  }
  return [];
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function loadInitialLayout(): LibraryLayout {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_LAYOUT);
    if (saved === 'grid' || saved === 'list') return saved;
  } catch {
    // ignore storage errors
  }
  return 'grid';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('extract');
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [layout, setLayout] = useState<LibraryLayout>(loadInitialLayout);
  const [history, setHistory] = useState<MediaItem[]>(loadInitialHistory);

  // Instant extract state
  const [urlInput, setUrlInput] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [activeResults, setActiveResults] = useState<MediaItem[]>([]);
  const [lastExtractMeta, setLastExtractMeta] = useState<{
    count: number;
    elapsedMs: number;
    cached: boolean;
  } | null>(null);
  const [focusInputTrigger, setFocusInputTrigger] = useState(0);

  // Batch queue state
  const [batchRawInput, setBatchRawInput] = useState('');
  const [batchJobs, setBatchJobs] = useState<BatchJobItem[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const batchAbortRef = useRef<AbortController | null>(null);

  // Preview & download state
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);

  // Toast state
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastPayload['tone'] = 'neutral') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 2800);
    },
    []
  );

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_KEY_THEME, theme);
    } catch {
      // ignore quota errors
    }
  }, [theme]);

  // Persist layout preference
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LAYOUT, layout);
    } catch {
      // ignore quota errors
    }
  }, [layout]);

  // Persist history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history));
    } catch {
      showToast('Local storage full. Remove older items to keep saving.', 'error');
    }
  }, [history, showToast]);

  const mergeHistory = useCallback((incoming: MediaItem[]) => {
    if (incoming.length === 0) return;
    setHistory((prev) => {
      const incomingUrls = new Set(incoming.map((i) => i.downloadUrl));
      const dedupedPrev = prev.filter((item) => !incomingUrls.has(item.downloadUrl));
      return [...incoming, ...dedupedPrev].slice(0, MAX_HISTORY_ITEMS);
    });
  }, []);

  const extractSingleFromApi = useCallback(
    async (
      rawUrl: string,
      signal?: AbortSignal
    ): Promise<{ items: MediaItem[]; cached: boolean; elapsedMs: number }> => {
      const started = performance.now();
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: rawUrl }),
        signal,
      });

      const data: ExtractionResponse = await response.json().catch(() => ({
        media: [],
        title: '',
        sourceUrl: rawUrl,
        error:
          response.status === 404
            ? 'Extraction API not found (404). Make sure the backend server or /api functions are deployed.'
            : `Unexpected server response (HTTP ${response.status}).`,
      }));

      if (!response.ok || !Array.isArray(data.media) || data.media.length === 0) {
        throw new Error(data.error || 'Could not extract media from this link.');
      }

      const total = data.media.length;
      const now = Date.now();
      const mapped: MediaItem[] = data.media.map((m, idx) => ({
        id: makeId(),
        originalUrl: data.sourceUrl || rawUrl,
        downloadUrl: m.url,
        thumbnail: m.thumbnail || m.url,
        type: m.type,
        quality: m.quality || 'HD',
        shortcode: data.shortcode,
        contentType: data.contentType,
        title:
          total > 1
            ? `${data.title || 'Instagram Media'} (${idx + 1}/${total})`
            : data.title || 'Instagram Media',
        carouselIndex: total > 1 ? idx + 1 : undefined,
        carouselTotal: total > 1 ? total : undefined,
        timestamp: now,
      }));

      return {
        items: mapped,
        cached: Boolean(data.cached),
        elapsedMs:
          typeof data.elapsedMs === 'number'
            ? data.elapsedMs
            : Math.round(performance.now() - started),
      };
    },
    []
  );

  const handleExtract = useCallback(
    async (urlOverride?: string) => {
      const candidate = (urlOverride ?? urlInput).trim();
      const parsed = parseInstagramUrl(candidate);
      if (!parsed) {
        setExtractError('Enter a valid public Instagram Reel, post, TV, or story link.');
        return;
      }

      setActiveTab('extract');
      setUrlInput(parsed.cleanUrl);
      setExtractError(null);
      setIsExtracting(true);
      setActiveResults([]);

      try {
        const result = await extractSingleFromApi(parsed.cleanUrl);
        setActiveResults(result.items);
        setLastExtractMeta({
          count: result.items.length,
          elapsedMs: result.elapsedMs,
          cached: result.cached,
        });
        mergeHistory(result.items);
        showToast(
          `Extracted ${result.items.length} ${result.items.length === 1 ? 'item' : 'items'}${
            result.cached ? ' from cache' : ''
          }`,
          'success'
        );
      } catch (err) {
        setExtractError(
          err instanceof Error ? err.message : 'Failed to extract media. Please try again.'
        );
      } finally {
        setIsExtracting(false);
      }
    },
    [urlInput, extractSingleFromApi, mergeHistory, showToast]
  );

  const handleQuickPaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parsed = parseInstagramUrl(text);
      if (parsed) {
        await handleExtract(parsed.cleanUrl);
        return;
      }
      setActiveTab('extract');
      setFocusInputTrigger((n) => n + 1);
      showToast('Clipboard has no Instagram link — paste manually.', 'neutral');
    } catch {
      setActiveTab('extract');
      setFocusInputTrigger((n) => n + 1);
      showToast('Press Ctrl/Cmd + V to paste your link.', 'neutral');
    }
  }, [handleExtract, showToast]);

  const handleBatchPasteClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('Clipboard is empty.', 'neutral');
        return;
      }
      setBatchRawInput((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      showToast('Appended clipboard contents.', 'success');
    } catch {
      showToast('Clipboard access blocked. Paste directly into the text box.', 'neutral');
    }
  }, [showToast]);

  const runBatchQueue = useCallback(
    async (jobsToRun: BatchJobItem[]) => {
      if (jobsToRun.length === 0) return;

      batchAbortRef.current?.abort();
      const controller = new AbortController();
      batchAbortRef.current = controller;

      setIsBatchRunning(true);
      setBatchJobs(jobsToRun);

      let cursor = 0;
      let succeeded = 0;
      let failed = 0;

      const updateJob = (id: string, patch: Partial<BatchJobItem>) => {
        setBatchJobs((prev) =>
          prev.map((job) => (job.id === id ? { ...job, ...patch } : job))
        );
      };

      const worker = async () => {
        while (cursor < jobsToRun.length) {
          if (controller.signal.aborted) break;
          const job = jobsToRun[cursor++];
          updateJob(job.id, { status: 'extracting', error: undefined });
          try {
            const res = await extractSingleFromApi(job.cleanUrl, controller.signal);
            mergeHistory(res.items);
            succeeded++;
            updateJob(job.id, {
              status: 'done',
              itemCount: res.items.length,
              cached: res.cached,
            });
          } catch (err) {
            if (controller.signal.aborted) {
              updateJob(job.id, { status: 'error', error: 'Cancelled' });
              break;
            }
            failed++;
            updateJob(job.id, {
              status: 'error',
              error: err instanceof Error ? err.message : 'Extraction failed',
            });
          }
        }
      };

      await Promise.all(
        Array.from(
          { length: Math.min(BATCH_CLIENT_CONCURRENCY, jobsToRun.length) },
          () => worker()
        )
      );

      setIsBatchRunning(false);
      if (controller.signal.aborted) {
        showToast('Batch extraction stopped.', 'neutral');
      } else if (failed === 0) {
        showToast(`Batch complete · ${succeeded} succeeded`, 'success');
      } else {
        showToast(`Batch finished · ${succeeded} succeeded, ${failed} failed`, 'neutral');
      }
    },
    [extractSingleFromApi, mergeHistory, showToast]
  );

  const handleStartBatch = useCallback(() => {
    const { valid } = parseBatchInput(batchRawInput);
    const capped = valid.slice(0, 25);
    const jobs: BatchJobItem[] = capped.map((p) => ({
      id: makeId(),
      url: p.raw,
      cleanUrl: p.cleanUrl,
      shortcode: p.shortcode,
      status: 'queued',
    }));
    runBatchQueue(jobs);
  }, [batchRawInput, runBatchQueue]);

  const handleCancelBatch = useCallback(() => {
    batchAbortRef.current?.abort();
  }, []);

  const handleRetryFailedBatch = useCallback(() => {
    const failedJobs = batchJobs
      .filter((j) => j.status === 'error')
      .map((j) => ({ ...j, status: 'queued' as const, error: undefined }));
    runBatchQueue(failedJobs);
  }, [batchJobs, runBatchQueue]);

  const handleDownloadOne = useCallback(
    async (item: MediaItem) => {
      setDownloadingIds((prev) => new Set(prev).add(item.id));
      try {
        await downloadSingleItem(item);
        showToast('Download started.', 'success');
      } catch {
        showToast('Download failed. The media link may have expired.', 'error');
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      }
    },
    [showToast]
  );

  const handleDownloadZip = useCallback(
    async (itemsToZip: MediaItem[]) => {
      if (itemsToZip.length === 0 || zipProgress) return;
      try {
        const res = await downloadItemsAsZip(itemsToZip, (progress) => {
          setZipProgress(progress);
        });
        if (res.failed > 0) {
          showToast(
            `ZIP saved (${res.succeeded} files, ${res.failed} failed).`,
            'neutral'
          );
        } else {
          showToast(
            res.succeeded === 1 ? 'Download started.' : `ZIP saved (${res.succeeded} files).`,
            'success'
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'ZIP export failed.',
          'error'
        );
      } finally {
        setZipProgress(null);
      }
    },
    [zipProgress, showToast]
  );

  const handleCopyUrl = useCallback(
    async (item: MediaItem) => {
      try {
        await navigator.clipboard.writeText(item.originalUrl);
        showToast('Source link copied.', 'success');
      } catch {
        showToast('Unable to access clipboard.', 'error');
      }
    },
    [showToast]
  );

  const handleCopyUrls = useCallback(
    async (itemsToCopy: MediaItem[]) => {
      const unique = Array.from(new Set(itemsToCopy.map((i) => i.originalUrl)));
      try {
        await navigator.clipboard.writeText(unique.join('\n'));
        showToast(`Copied ${unique.length} unique URLs.`, 'success');
      } catch {
        showToast('Unable to access clipboard.', 'error');
      }
    },
    [showToast]
  );

  const handleRemoveOne = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    setActiveResults((prev) => prev.filter((item) => item.id !== id));
    setPreviewItem((prev) => (prev?.id === id ? null : prev));
  }, []);

  const handleRemoveMany = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      setHistory((prev) => prev.filter((item) => !idSet.has(item.id)));
      setActiveResults((prev) => prev.filter((item) => !idSet.has(item.id)));
      showToast(`Removed ${ids.length} ${ids.length === 1 ? 'item' : 'items'}.`, 'neutral');
    },
    [showToast]
  );

  const handleClearAll = useCallback(() => {
    setHistory([]);
    setActiveResults([]);
    showToast('Library cleared.', 'neutral');
  }, [showToast]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-neutral-950 dark:bg-[#0A0A0A] dark:text-neutral-50">
      <Header
        activeTab={activeTab}
        libraryCount={history.length}
        onSelectTab={setActiveTab}
        onQuickPaste={handleQuickPaste}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 sm:px-6">
        {activeTab === 'extract' && (
          <ExtractView
            urlInput={urlInput}
            onUrlInputChange={setUrlInput}
            isExtracting={isExtracting}
            errorMessage={extractError}
            lastExtractMeta={lastExtractMeta}
            activeResults={activeResults}
            recentItems={history.slice(0, 3)}
            downloadingIds={downloadingIds}
            isZipping={Boolean(zipProgress)}
            onExtract={handleExtract}
            onClearError={() => setExtractError(null)}
            onPreview={setPreviewItem}
            onDownload={handleDownloadOne}
            onDownloadZip={handleDownloadZip}
            onCopyUrl={handleCopyUrl}
            onRemoveHistory={handleRemoveOne}
            onGoToBatch={() => setActiveTab('batch')}
            onGoToLibrary={() => setActiveTab('library')}
            focusInputTrigger={focusInputTrigger}
          />
        )}

        {activeTab === 'batch' && (
          <BatchView
            rawInput={batchRawInput}
            onRawInputChange={setBatchRawInput}
            jobs={batchJobs}
            isRunning={isBatchRunning}
            onPasteClipboard={handleBatchPasteClipboard}
            onStartBatch={handleStartBatch}
            onCancelBatch={handleCancelBatch}
            onRetryFailed={handleRetryFailedBatch}
            onClearJobs={() => setBatchJobs([])}
            onOpenLibrary={() => setActiveTab('library')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            items={history}
            layout={layout}
            onLayoutChange={setLayout}
            downloadingIds={downloadingIds}
            zipProgress={zipProgress}
            onPreview={setPreviewItem}
            onDownload={handleDownloadOne}
            onDownloadZip={handleDownloadZip}
            onCopyUrl={handleCopyUrl}
            onCopyUrls={handleCopyUrls}
            onRemoveOne={handleRemoveOne}
            onRemoveMany={handleRemoveMany}
            onClearAll={handleClearAll}
            onGoToExtract={() => {
              setActiveTab('extract');
              setFocusInputTrigger((n) => n + 1);
            }}
          />
        )}
      </main>

      <footer className="border-t border-neutral-200/80 dark:border-neutral-800/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-neutral-500 dark:text-neutral-400 sm:px-6">
          <span>InstaGlide · Public Instagram media only. Respect creator rights.</span>
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-neutral-50"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                Dark
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" />
                Light
              </>
            )}
          </button>
        </div>
      </footer>

      <PreviewModal
        item={previewItem}
        isDownloading={previewItem ? downloadingIds.has(previewItem.id) : false}
        onClose={() => setPreviewItem(null)}
        onDownload={handleDownloadOne}
        onCopyUrl={handleCopyUrl}
      />

      <Toast toast={toast} />
    </div>
  );
}
