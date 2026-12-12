import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ColumnProfile, DatasetProfile } from '../types/analytics';

interface ProfileViewProps {
  profile: DatasetProfile;
  availableSheets?: string[];
  onSwitchSheet?: (sheetName: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return Math.round(n).toLocaleString();
  if (Number.isInteger(n)) return n.toLocaleString();
  return n.toFixed(3);
}

function MiniHistogram({ col }: { col: ColumnProfile }) {
  const bins = col.numericStats?.histogram ?? [];
  if (bins.length === 0) return null;
  const maxCount = Math.max(...bins.map((b) => b.count), 1);

  return (
    <div className="space-y-1.5">
      <div className="h-14 flex items-end gap-1 pt-2" aria-label={`Histogram for ${col.name}`}>
        {bins.map((bin, i) => {
          const heightPct = Math.max(4, Math.round((bin.count / maxCount) * 100));
          return (
            <div
              key={i}
              title={`${bin.label}: ${bin.count.toLocaleString()} rows`}
              className="flex-1 bg-teal-600/80 dark:bg-teal-500/80 hover:bg-teal-600 dark:hover:bg-teal-400 rounded-t-xs transition-colors"
              style={{ height: `${heightPct}%` }}
            />
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
        <span>{formatNum(col.numericStats!.min)}</span>
        <span>median {formatNum(col.numericStats!.median)}</span>
        <span>{formatNum(col.numericStats!.max)}</span>
      </div>
    </div>
  );
}

function MiniCategoryBars({ col }: { col: ColumnProfile }) {
  const top = col.categoricalStats?.topValues ?? [];
  if (top.length === 0) return null;

  return (
    <div className="space-y-1.5 pt-1">
      {top.map((item, idx) => (
        <div key={idx} className="space-y-0.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate text-slate-700 dark:text-slate-300" title={item.value}>
              {item.value}
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              {item.count.toLocaleString()} ({item.percentage.toFixed(1)}%)
            </span>
          </div>
          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
            <div
              className="h-full bg-teal-600/80 dark:bg-teal-500/80"
              style={{ width: `${Math.max(3, Math.min(100, item.percentage))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileView({ profile, availableSheets, onSwitchSheet }: ProfileViewProps) {
  const [colSearch, setColSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const uniqueTypes = useMemo(() => {
    const set = new Set(profile.columns.map((c) => c.inferredType));
    return ['all', ...Array.from(set)];
  }, [profile.columns]);

  const filteredColumns = useMemo(() => {
    const q = colSearch.trim().toLowerCase();
    return profile.columns.filter((c) => {
      const matchesType = typeFilter === 'all' || c.inferredType === typeFilter;
      const matchesSearch = !q || c.name.toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [profile.columns, colSearch, typeFilter]);

  return (
    <div className="space-y-8">
      {/* Dataset Overview Header & KPIs */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white truncate">
              {profile.fileName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span>Local Schema Profile</span>
              {profile.sheetName && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>Sheet: {profile.sheetName}</span>
                </>
              )}
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums">File size: {formatBytes(profile.fileSizeBytes)}</span>
            </p>
          </div>

          {availableSheets && availableSheets.length > 1 && onSwitchSheet && (
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="sheet-switcher" className="text-slate-600 dark:text-slate-400 font-medium">
                Worksheet:
              </label>
              <select
                id="sheet-switcher"
                value={profile.sheetName ?? availableSheets[0]}
                onChange={(e) => onSwitchSheet(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {availableSheets.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">Rows</p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {profile.rowCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">Columns</p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {profile.columnCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">Memory Estimate</p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatBytes(profile.memoryEstimateBytes)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">Duplicate Rows</p>
            <p
              className={`font-mono text-2xl font-semibold tabular-nums ${
                profile.duplicateRowCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {profile.duplicateRowCount.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Column Profiles */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Column Profiles ({filteredColumns.length})
          </h3>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={colSearch}
                onChange={(e) => setColSearch(e.target.value)}
                placeholder="Filter columns..."
                className="pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
              />
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 overflow-x-auto max-w-full">
              {uniqueTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t === 'all' ? 'All' : t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredColumns.map((col) => (
            <div
              key={col.name}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-medium text-sm text-slate-900 dark:text-white break-words">
                    {col.name}
                  </h4>
                  <span className="font-mono text-xs text-teal-600 dark:text-teal-400 shrink-0">
                    {col.inferredType}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Unique: {col.uniqueCount.toLocaleString()}</span>
                  <span aria-hidden="true">·</span>
                  <span className={col.missingCount > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}>
                    Missing: {col.missingCount.toLocaleString()} ({col.missingPercent.toFixed(1)}%)
                  </span>
                  {col.mixedTypesDetected && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-600 dark:text-rose-400 font-medium">Mixed types</span>
                    </>
                  )}
                </div>

                {col.numericStats && (
                  <div className="space-y-3 pt-1">
                    <MiniHistogram col={col} />
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Mean</span>
                        <span className="font-mono text-slate-900 dark:text-slate-100">
                          {formatNum(col.numericStats.mean)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Std Dev</span>
                        <span className="font-mono text-slate-900 dark:text-slate-100">
                          {formatNum(col.numericStats.stdDev)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">IQR / Skew</span>
                        <span className="font-mono text-slate-900 dark:text-slate-100">
                          {formatNum(col.numericStats.iqr)} / {col.numericStats.skewness.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Q1</span>
                        <span className="font-mono text-slate-900 dark:text-slate-100">
                          {formatNum(col.numericStats.q1)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Q3</span>
                        <span className="font-mono text-slate-900 dark:text-slate-100">
                          {formatNum(col.numericStats.q3)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Outliers</span>
                        <span className={`font-mono ${col.numericStats.outlierCount > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-slate-900 dark:text-slate-100'}`}>
                          {col.numericStats.outlierCount.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {col.datetimeStats && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Min Date</span>
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {col.datetimeStats.minDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Max Date</span>
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {col.datetimeStats.maxDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Frequency</span>
                      <span className="text-slate-900 dark:text-slate-100">
                        {col.datetimeStats.inferredFrequency}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Span</span>
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {col.datetimeStats.spanDays.toLocaleString()} days
                      </span>
                    </div>
                  </div>
                )}

                {col.categoricalStats && <MiniCategoryBars col={col} />}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 truncate">
                <span className="font-medium text-slate-600 dark:text-slate-300">Samples: </span>
                <span className="font-mono">
                  {col.sampleValues.length > 0 ? col.sampleValues.join(', ') : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Correlation Heatmap & Top Pairs */}
      {profile.correlations.columns.length >= 2 && (
        <section className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Numeric Correlation Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pearson correlation coefficient across up to 15 non-constant numeric columns.
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
              <table className="w-full border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-slate-500 dark:text-slate-400 font-medium"></th>
                    {profile.correlations.columns.map((c) => (
                      <th
                        key={c}
                        title={c}
                        className="p-2 text-center text-slate-600 dark:text-slate-300 font-medium max-w-[90px] truncate"
                      >
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {profile.correlations.columns.map((rowCol, rIdx) => (
                    <tr key={rowCol}>
                      <td
                        title={rowCol}
                        className="p-2 text-left text-slate-700 dark:text-slate-300 font-medium max-w-[130px] truncate"
                      >
                        {rowCol}
                      </td>
                      {profile.correlations.matrix[rIdx].map((val, cIdx) => {
                        const abs = Math.abs(val);
                        const bgClass =
                          rIdx === cIdx
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            : val >= 0.7
                              ? 'bg-teal-600/25 dark:bg-teal-500/30 text-teal-900 dark:text-teal-100'
                              : val >= 0.4
                                ? 'bg-teal-500/15 text-teal-800 dark:text-teal-200'
                                : val <= -0.7
                                  ? 'bg-rose-600/25 dark:bg-rose-500/30 text-rose-900 dark:text-rose-100'
                                  : val <= -0.4
                                    ? 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                                    : abs >= 0.2
                                      ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                                      : 'text-slate-500 dark:text-slate-400';

                        return (
                          <td
                            key={cIdx}
                            className={`p-2 text-center border border-slate-100 dark:border-slate-800 ${bgClass}`}
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Top Correlated Pairs
              </h4>
              {profile.topCorrelatedPairs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No numeric pairs found.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {profile.topCorrelatedPairs.slice(0, 8).map((pair, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {pair.colA} ↔ {pair.colB}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-medium shrink-0 ${
                          Math.abs(pair.r) >= 0.85
                            ? 'text-amber-600 dark:text-amber-400'
                            : Math.abs(pair.r) >= 0.5
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        r = {pair.r.toFixed(3)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Data Preview Table (First 10 Rows) */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Data Preview (First {profile.previewRows.length} Rows)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Scroll horizontally to inspect all {profile.columnCount} columns.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                <th className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400 font-medium w-10">
                  #
                </th>
                {profile.columns.map((col) => (
                  <th
                    key={col.name}
                    className="px-3 py-2.5 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    {col.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.previewRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-3 py-2.5 font-mono tabular-nums text-slate-400">
                    {rIdx + 1}
                  </td>
                  {profile.columns.map((col) => (
                    <td
                      key={col.name}
                      className="px-3 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap max-w-[240px] truncate font-mono"
                      title={row[col.name] || ''}
                    >
                      {row[col.name] ? row[col.name] : <span className="text-slate-400 italic">empty</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
