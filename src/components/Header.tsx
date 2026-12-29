import type { ViewTab } from '../types';

interface HeaderProps {
  activeTab: ViewTab;
  libraryCount: number;
  onSelectTab: (tab: ViewTab) => void;
  onQuickPaste: () => void;
}

const NAV_ITEMS: Array<{ id: ViewTab; label: string }> = [
  { id: 'extract', label: 'Extract' },
  { id: 'batch', label: 'Batch' },
  { id: 'library', label: 'Library' },
];

export function Header({
  activeTab,
  libraryCount,
  onSelectTab,
  onQuickPaste,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-[#FAFAFA]/90 backdrop-blur-md dark:border-neutral-800/80 dark:bg-[#0A0A0A]/90">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand mark & wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('extract')}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-base font-semibold tracking-tight text-neutral-950 transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:text-neutral-50 dark:focus-visible:ring-neutral-100 sm:text-lg"
        >
          <img
            src="/favicon-32x32.png"
            alt=""
            width={22}
            height={22}
            className="h-[22px] w-[22px] rounded-[5px] object-contain dark:ring-1 dark:ring-neutral-700/70"
          />
          InstaGlide
        </button>

        {/* Zone 2: Navigation links */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-4 sm:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-neutral-100 ${
                  isActive
                    ? 'text-neutral-950 dark:text-neutral-50'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {item.label}
                {item.id === 'library' && libraryCount > 0 && (
                  <span className="ml-1.5 font-mono text-xs text-neutral-400 tabular-nums dark:text-neutral-500">
                    {libraryCount}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[1.5px] bg-neutral-950 dark:bg-neutral-50 sm:-bottom-[21px]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onQuickPaste}
          className="shrink-0 whitespace-nowrap rounded-md bg-neutral-950 px-3 py-1.5 text-xs font-medium text-neutral-50 transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAFAFA] dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:ring-neutral-100 dark:focus-visible:ring-offset-[#0A0A0A] sm:px-4 sm:py-2 sm:text-sm"
        >
          Paste link
        </button>
      </div>
    </header>
  );
}
