import React, { useState } from 'react';
import { Package, Search, ChevronDown, Check } from 'lucide-react';
import { ServicePackage } from '../../types';
import { formatINR } from '../../services/gstCalculator';

interface PackagePickerProps {
  packages: ServicePackage[];
  onSelectPackage: (pkg: ServicePackage, mode: 'replace' | 'append') => void;
  label?: string;
}

export const PackagePicker: React.FC<PackagePickerProps> = ({
  packages,
  onSelectPackage,
  label = 'Load Package',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>('replace');

  const filtered = packages.filter((pkg) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      pkg.name.toLowerCase().includes(q) ||
      pkg.code.toLowerCase().includes(q) ||
      pkg.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors"
      >
        <Package className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
        <span>{label}</span>
        <ChevronDown className="w-3 h-3 text-slate-400" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-[min(20rem,calc(100vw-2.5rem))] sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-40 overflow-hidden">
            <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2 bg-slate-50/70 dark:bg-slate-800/50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search saved packages..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center gap-1 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`flex-1 py-1 rounded transition-colors ${
                    mode === 'replace'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Replace Items
                </button>
                <button
                  type="button"
                  onClick={() => setMode('append')}
                  className={`flex-1 py-1 rounded transition-colors ${
                    mode === 'append'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Append Items
                </button>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No packages found. Add packages from the Packages menu.
                </div>
              ) : (
                filtered.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => {
                      onSelectPackage(pkg, mode);
                      setOpen(false);
                      setQuery('');
                    }}
                    className="w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {pkg.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{pkg.code}</span>
                          <span>·</span>
                          <span>{pkg.items.length} item{pkg.items.length > 1 ? 's' : ''}</span>
                          <span>·</span>
                          <span>{pkg.isGstApplicable ? 'GST' : 'Non-GST'}</span>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-900 dark:text-white shrink-0">
                        {formatINR(pkg.grandTotal)}
                      </span>
                    </div>
                    {pkg.sourceFileName && (
                      <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1 flex items-center gap-1 truncate">
                        <Check className="w-3 h-3 shrink-0" />
                        From {pkg.sourceFileName}
                      </p>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
