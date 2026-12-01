type UrlRulesHeaderProps = {
  onCreateRule: () => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
};

export function UrlRulesHeader({ onCreateRule, searchValue, onSearchChange }: UrlRulesHeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-100 bg-white pl-16 pr-4 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-8">
        <div className="relative w-full sm:w-auto">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">search</span>
          <input
            type="text"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search clients or functions..."
            className="w-full rounded border-none sm:w-64 bg-slate-100 py-1.5 pl-10 pr-4 text-sm focus:ring-1 focus:ring-blue-700"
          />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <button
          type="button"
          onClick={onCreateRule}
          aria-label="Create Rule"
          title="Create Rule"
          className="flex items-center gap-2 rounded bg-blue-700 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 sm:px-4"
        >
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            add_box
          </span>
          <span className="hidden sm:inline">Create Rule</span>
        </button>
      </div>
    </header>
  );
}
