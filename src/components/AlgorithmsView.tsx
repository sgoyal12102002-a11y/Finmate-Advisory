import { Award, Check, Minus } from 'lucide-react';
import { GeminiAnalysisResult } from '../types/analytics';

interface AlgorithmsViewProps {
  analysis: GeminiAnalysisResult;
  selectedObjectiveId: string;
  onSelectObjectiveId: (id: string) => void;
  mode: 'rankings' | 'best';
}

export function AlgorithmsView({
  analysis,
  selectedObjectiveId,
  onSelectObjectiveId,
  mode,
}: AlgorithmsViewProps) {
  const groups = analysis.algorithmRecommendations;

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No algorithm recommendations were returned for this dataset.
      </div>
    );
  }

  if (mode === 'best') {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Best Algorithm per Objective
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Top recommendation for each identified analytical objective with justification tied to your dataset characteristics.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {groups.map((group) => {
            const bestAlg =
              group.algorithms.find((a) => a.isBestChoice) ?? group.algorithms[0];

            return (
              <div
                key={group.objectiveId}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
                        {group.objectiveTitle}
                      </p>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <Award className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>{group.bestAlgorithmName}</span>
                      </h3>
                    </div>
                    {bestAlg && (
                      <span className="font-mono text-sm font-semibold tabular-nums text-teal-600 dark:text-teal-400 shrink-0">
                        {bestAlg.suitabilityScore}/100
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {group.bestChoiceJustification}
                  </p>

                  {bestAlg && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Key hyperparameters:{' '}
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {bestAlg.keyHyperparameters.join(', ')}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Suggested evaluation metrics:{' '}
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {bestAlg.evaluationMetrics.join(', ')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSelectObjectiveId(group.objectiveId)}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    Compare all ranked candidates for {group.objectiveTitle} →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const activeGroup =
    groups.find((g) => g.objectiveId === selectedObjectiveId) ?? groups[0];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Algorithm Rankings by Objective
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select an analytical objective to inspect suitability scores, trade-offs, hyperparameters, and metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 w-fit max-w-full">
          {groups.map((g) => {
            const active = g.objectiveId === activeGroup.objectiveId;
            return (
              <button
                key={g.objectiveId}
                type="button"
                onClick={() => onSelectObjectiveId(g.objectiveId)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {g.objectiveTitle}
              </button>
            );
          })}
        </div>
      </div>

      {/* Best Choice Highlight */}
      <div className="rounded-xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/50 dark:bg-teal-950/30 p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
          <Award className="w-4 h-4 shrink-0" />
          <span>Best Choice for {activeGroup.objectiveTitle}: {activeGroup.bestAlgorithmName}</span>
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          {activeGroup.bestChoiceJustification}
        </p>
      </div>

      {/* Ranked Algorithm Cards */}
      <div className="space-y-4">
        {activeGroup.algorithms.map((alg) => (
          <div
            key={`${activeGroup.objectiveId}-${alg.rank}-${alg.name}`}
            className={`rounded-xl border bg-white dark:bg-slate-900 p-6 space-y-4 ${
              alg.isBestChoice
                ? 'border-teal-500 dark:border-teal-500'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    Rank #{alg.rank}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{alg.family}</span>
                  {alg.isBestChoice && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-teal-600 dark:text-teal-400">
                        Best Choice
                      </span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {alg.name}
                </h3>
              </div>

              <div className="sm:w-52 space-y-1 shrink-0">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">Suitability Score</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {alg.suitabilityScore}/100
                  </span>
                </div>
                <div className="h-2 w-full rounded-xs bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      alg.isBestChoice
                        ? 'bg-teal-600 dark:bg-teal-500'
                        : 'bg-slate-500 dark:bg-slate-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, alg.suitabilityScore))}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {alg.fitExplanation}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">Strengths</p>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                  {alg.pros.map((p, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-amber-700 dark:text-amber-400">Trade-offs</p>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                  {alg.cons.map((c, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <Minus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Key hyperparameters:{' '}
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-400">
                  {alg.keyHyperparameters.join(', ')}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Evaluation metrics:{' '}
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-400">
                  {alg.evaluationMetrics.join(', ')}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
