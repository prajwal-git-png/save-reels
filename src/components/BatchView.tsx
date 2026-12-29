import { useMemo } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Loader2,
  Play,
  RotateCw,
  Square,
  Trash2,
} from 'lucide-react';
import type { BatchJobItem } from '../types';
import { parseBatchInput, shortPath } from '../utils/url';

interface BatchViewProps {
  rawInput: string;
  onRawInputChange: (val: string) => void;
  jobs: BatchJobItem[];
  isRunning: boolean;
  onPasteClipboard: () => void;
  onStartBatch: () => void;
  onCancelBatch: () => void;
  onRetryFailed: () => void;
  onClearJobs: () => void;
  onOpenLibrary: () => void;
}

export function BatchView({
  rawInput,
  onRawInputChange,
  jobs,
  isRunning,
  onPasteClipboard,
  onStartBatch,
  onCancelBatch,
  onRetryFailed,
  onClearJobs,
  onOpenLibrary,
}: BatchViewProps) {
  const summary = useMemo(() => parseBatchInput(rawInput), [rawInput]);

  const stats = useMemo(() => {
    const total = jobs.length;
    const done = jobs.filter((j) => j.status === 'done').length;
    const failed = jobs.filter((j) => j.status === 'error').length;
    const active = jobs.filter((j) => j.status === 'extracting').length;
    const mediaFound = jobs.reduce((acc, j) => acc + (j.itemCount || 0), 0);
    return { total, done, failed, active, mediaFound };
  }, [jobs]);

  const progressPct =
    stats.total > 0 ? Math.round(((stats.done + stats.failed) / stats.total) * 100) : 0;

  return (
    <div className="animate-ig-fade mx-auto max-w-3xl space-y-8 pt-6 sm:pt-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-neutral-50 sm:text-3xl">
          Batch extraction
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
          Paste up to 25 Instagram links separated by lines, spaces, or commas. Duplicates are removed automatically and links process 3 at a time.
        </p>
      </div>

      {/* Input Block */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
            <span>
              {summary.valid.length} valid {summary.valid.length === 1 ? 'link' : 'links'}
            </span>
            {summary.duplicateCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{summary.duplicateCount} duplicates ignored</span>
              </>
            )}
            {summary.invalidLines.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-600 dark:text-amber-400">
                  {summary.invalidLines.length} unrecognized
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={onPasteClipboard}
              disabled={isRunning}
              className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition-colors hover:text-neutral-950 disabled:opacity-50 dark:text-neutral-300 dark:hover:text-neutral-50"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Append clipboard
            </button>
            {rawInput && (
              <button
                type="button"
                onClick={() => onRawInputChange('')}
                disabled={isRunning}
                className="inline-flex items-center gap-1 font-medium text-neutral-500 transition-colors hover:text-neutral-950 disabled:opacity-50 dark:text-neutral-400 dark:hover:text-neutral-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        <textarea
          value={rawInput}
          onChange={(e) => onRawInputChange(e.target.value)}
          disabled={isRunning}
          rows={7}
          spellCheck={false}
          placeholder={`https://www.instagram.com/reel/...\nhttps://www.instagram.com/p/...\nhttps://www.instagram.com/reel/...`}
          aria-label="Instagram URLs list"
          className="w-full resize-y rounded-lg border border-neutral-300 bg-white p-4 font-mono text-xs leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none disabled:opacity-60 dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-50 dark:placeholder:text-neutral-600 dark:focus:border-neutral-200"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {summary.valid.length > 25
              ? 'First 25 unique links will run in this batch.'
              : 'Results save straight to your Library.'}
          </span>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={onCancelBatch}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-900 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100 dark:hover:bg-neutral-900"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop queue
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartBatch}
                disabled={summary.valid.length === 0}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-5 py-2 text-sm font-medium text-neutral-50 transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Extract {Math.min(summary.valid.length, 25)}{' '}
                {summary.valid.length === 1 ? 'link' : 'links'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Live Queue Status */}
      {jobs.length > 0 && (
        <section className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
                Queue progress
              </h2>
              <p className="mt-0.5 font-mono text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                {stats.done + stats.failed}/{stats.total} processed · {stats.mediaFound} media saved
                {stats.failed > 0 ? ` · ${stats.failed} failed` : ''}
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs">
              {!isRunning && stats.failed > 0 && (
                <button
                  type="button"
                  onClick={onRetryFailed}
                  className="inline-flex items-center gap-1.5 font-medium text-neutral-900 underline underline-offset-4 hover:opacity-70 dark:text-neutral-100"
                >
                  <RotateCw className="h-3 w-3" />
                  Retry failed ({stats.failed})
                </button>
              )}
              {!isRunning && stats.done > 0 && (
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="inline-flex items-center rounded-md bg-neutral-950 px-3 py-1.5 font-medium text-neutral-50 hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  Open library
                </button>
              )}
              {!isRunning && (
                <button
                  type="button"
                  onClick={onClearJobs}
                  className="font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className="h-full bg-neutral-950 transition-transform duration-300 ease-out dark:bg-neutral-100"
              style={{ transform: `translateX(${progressPct - 100}%)` }}
            />
          </div>

          <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#111111]">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between gap-4 border-b border-neutral-200 px-4 py-3 text-xs last:border-b-0 dark:border-neutral-800"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-neutral-900 dark:text-neutral-100">
                    {shortPath(job.cleanUrl)}
                  </p>
                  {job.error && (
                    <p className="mt-0.5 truncate text-red-600 dark:text-red-400">
                      {job.error}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 font-medium tabular-nums">
                  {job.status === 'queued' && (
                    <span className="text-neutral-400 dark:text-neutral-500">Queued</span>
                  )}
                  {job.status === 'extracting' && (
                    <span className="inline-flex items-center gap-1.5 text-neutral-900 dark:text-neutral-100">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Extracting
                    </span>
                  )}
                  {job.status === 'done' && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      {job.itemCount} {job.itemCount === 1 ? 'item' : 'items'}
                      {job.cached ? ' · cached' : ''}
                    </span>
                  )}
                  {job.status === 'error' && (
                    <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Failed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
