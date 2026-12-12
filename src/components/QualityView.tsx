import { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { DatasetProfile, QualitySeverity } from '../types/analytics';

interface QualityViewProps {
  profile: DatasetProfile;
}

export function QualityView({ profile }: QualityViewProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | QualitySeverity>('all');

  const counts = useMemo(() => {
    const res = { high: 0, medium: 0, low: 0 };
    for (const q of profile.qualityIssues) {
      res[q.severity]++;
    }
    return res;
  }, [profile.qualityIssues]);

  const filteredIssues = useMemo(() => {
    if (severityFilter === 'all') return profile.qualityIssues;
    return profile.qualityIssues.filter((q) => q.severity === severityFilter);
  }, [profile.qualityIssues, severityFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Automated Data Quality Audit
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{profile.qualityIssues.length} findings</span>
            <span aria-hidden="true"> · </span>
            <span>{counts.high} high</span>
            <span aria-hidden="true"> · </span>
            <span>{counts.medium} medium</span>
            <span aria-hidden="true"> · </span>
            <span>{counts.low} low</span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start">
          {(['all', 'high', 'medium', 'low'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSeverityFilter(level)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 ${
                severityFilter === level
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {level === 'all' ? `All (${profile.qualityIssues.length})` : `${level} (${counts[level]})`}
            </button>
          ))}
        </div>
      </div>

      {filteredIssues.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
          <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <p className="font-medium text-sm text-slate-900 dark:text-white">
            {profile.qualityIssues.length === 0
              ? 'No automated data quality warnings detected'
              : `No ${severityFilter}-severity findings`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Always verify domain-specific constraints and temporal availability before modeling.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredIssues.map((issue) => {
            const Icon =
              issue.severity === 'high'
                ? AlertCircle
                : issue.severity === 'medium'
                  ? AlertTriangle
                  : Info;

            const iconColor =
              issue.severity === 'high'
                ? 'text-rose-600 dark:text-rose-400'
                : issue.severity === 'medium'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-blue-600 dark:text-blue-400';

            const severityLabel =
              issue.severity === 'high'
                ? 'High severity'
                : issue.severity === 'medium'
                  ? 'Medium severity'
                  : 'Low severity';

            return (
              <div
                key={issue.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                    <h3 className="font-medium text-sm text-slate-900 dark:text-white">
                      {issue.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    <span className={`font-medium ${iconColor}`}>{severityLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{issue.column}</span>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {issue.description}
                </p>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">Suggested fix: </span>
                  {issue.suggestedFix}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
