import { GeminiAnalysisResult } from '../types/analytics';

interface ObjectivesViewProps {
  analysis: GeminiAnalysisResult;
  onSelectObjectiveForAlgorithms?: (objectiveId: string) => void;
}

export function ObjectivesView({
  analysis,
  onSelectObjectiveForAlgorithms,
}: ObjectivesViewProps) {
  const { datasetUnderstanding, analyticalObjectives, preprocessingPlan } = analysis;

  return (
    <div className="space-y-8">
      {/* Dataset Understanding */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <span>Domain: {datasetUnderstanding.domain}</span>
            <span aria-hidden="true"> · </span>
            <span>Row Granularity: {datasetUnderstanding.entityGranularity}</span>
          </p>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Dataset Understanding
          </h2>
        </div>

        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          {datasetUnderstanding.summary}
        </p>

        {datasetUnderstanding.keyObservations.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Key Observations
            </h3>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {datasetUnderstanding.keyObservations.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Analytical Objectives */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Analytical Objectives ({analyticalObjectives.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Plausible supervised and unsupervised modeling tasks tailored to your dataset schema.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {analyticalObjectives.map((obj) => (
            <div
              key={obj.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
                    <span>{obj.taskType}</span>
                    <span aria-hidden="true"> · </span>
                    <span>
                      Target: {obj.targetVariable ? obj.targetVariable : 'None (Unsupervised)'}
                    </span>
                  </p>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {obj.title}
                  </h3>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {obj.description}
                </p>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Relevant features:{' '}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400">
                      {obj.relevantFeatures.length > 0 ? obj.relevantFeatures.join(', ') : 'All non-excluded columns'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Excluded features:{' '}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400">
                      {obj.excludedFeatures.length > 0 ? obj.excludedFeatures.join(', ') : 'None'}
                    </span>
                    {obj.exclusionReason && (
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {obj.exclusionReason}
                      </p>
                    )}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Why this fits:{' '}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">{obj.rationale}</span>
                  </div>
                </div>
              </div>

              {onSelectObjectiveForAlgorithms && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSelectObjectiveForAlgorithms(obj.id)}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    View ranked algorithms for this objective →
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Ordered Preprocessing Plan */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Ordered Preprocessing Plan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Column-specific sequence designed to prevent leakage and prepare features for training.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {preprocessingPlan
            .slice()
            .sort((a, b) => a.stepNumber - b.stepNumber)
            .map((step) => (
              <div key={step.stepNumber} className="p-5 flex flex-col sm:flex-row gap-4">
                <div className="font-mono text-xs font-semibold tabular-nums text-teal-600 dark:text-teal-400 sm:w-20 shrink-0 pt-0.5">
                  Step {String(step.stepNumber).padStart(2, '0')}
                </div>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium text-sm text-slate-900 dark:text-white">
                      {step.stage} — {step.action}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {step.technique}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-400">
                    Columns: {step.targetColumns.length > 0 ? step.targetColumns.join(', ') : 'All relevant columns'}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.rationale}
                  </p>
                </div>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
