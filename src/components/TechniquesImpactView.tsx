import { AlertTriangle, Briefcase, FlaskConical } from 'lucide-react';
import { GeminiAnalysisResult } from '../types/analytics';

export function StatisticalTechniquesView({ analysis }: { analysis: GeminiAnalysisResult }) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>Statistical &amp; Analytical Techniques</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Recommended diagnostic tests, decompositions, and exploratory methods matched to your column types.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {analysis.statisticalTechniques.map((tech, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="space-y-1">
              <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
                {tech.category}
              </p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {tech.name}
              </h3>
            </div>

            <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
              Columns: {tech.targetColumns.length > 0 ? tech.targetColumns.join(', ') : 'Multiple columns'}
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {tech.expectedInsight}
            </p>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Assumptions: </span>
              {tech.assumptions}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BusinessImpactView({ analysis }: { analysis: GeminiAnalysisResult }) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Briefcase className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>Business Applications &amp; Value</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Concrete deployment use cases, expected outcomes, and stakeholder value per analytical objective.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {analysis.businessApplications.map((item, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <div className="space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span>Objective: {item.objectiveTitle}</span>
                <span aria-hidden="true"> · </span>
                <span>Stakeholders: {item.stakeholders}</span>
              </p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {item.useCase}
              </h3>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="font-medium text-slate-900 dark:text-white">Expected outcome: </span>
              {item.expectedOutcome}
            </p>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
              <span className="font-medium text-emerald-700 dark:text-emerald-400">Business value: </span>
              {item.businessValue}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LimitationsView({ analysis }: { analysis: GeminiAnalysisResult }) {
  const lr = analysis.limitationsAndRisks;
  const sections = [
    { title: 'Data Limitations', items: lr.dataLimitations },
    { title: 'Model Limitations', items: lr.modelLimitations },
    { title: 'Bias & Ethical Risks', items: lr.biasAndEthicalRisks },
    { title: 'Leakage Risks', items: lr.leakageRisks },
    { title: 'Recommended Additional Data', items: lr.recommendedAdditionalData },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Limitations, Bias &amp; Risks</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Critical constraints, fairness risks, leakage considerations, and enrichment opportunities.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((sec) => (
          <div
            key={sec.title}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {sec.title}
            </h3>
            {sec.items.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">None highlighted.</p>
            ) : (
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
                {sec.items.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
