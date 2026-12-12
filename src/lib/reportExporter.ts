import { jsPDF } from 'jspdf';
import { DatasetProfile, GeminiAnalysisResult } from '../types/analytics';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildMarkdownReport(
  profile: DatasetProfile,
  analysis: GeminiAnalysisResult | null,
): string {
  const lines: string[] = [];

  lines.push(`# AI-Powered Data Analytics Advisor Report`);
  lines.push(`**Dataset:** ${profile.fileName}${profile.sheetName ? ` (Sheet: ${profile.sheetName})` : ''}`);
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push('');
  lines.push(`> Recommendations are AI-generated guidance; no models are trained in this app.`);
  lines.push('');

  lines.push(`## Dataset Overview`);
  lines.push(`- **Rows:** ${profile.rowCount.toLocaleString()}`);
  lines.push(`- **Columns:** ${profile.columnCount.toLocaleString()}`);
  lines.push(`- **Memory Estimate:** ${formatBytes(profile.memoryEstimateBytes)}`);
  lines.push(`- **Duplicate Rows:** ${profile.duplicateRowCount.toLocaleString()}`);
  lines.push('');

  lines.push(`## Column Profile`);
  lines.push(`| Column | Type | Missing | Unique | Summary |`);
  lines.push(`| --- | --- | --- | --- | --- |`);
  for (const col of profile.columns) {
    let summary = '';
    if (col.numericStats) {
      summary = `min=${col.numericStats.min.toFixed(2)}, median=${col.numericStats.median.toFixed(2)}, max=${col.numericStats.max.toFixed(2)}, skew=${col.numericStats.skewness.toFixed(2)}, outliers=${col.numericStats.outlierCount}`;
    } else if (col.datetimeStats) {
      summary = `${col.datetimeStats.minDate} to ${col.datetimeStats.maxDate} (${col.datetimeStats.inferredFrequency})`;
    } else if (col.categoricalStats && col.categoricalStats.topValues.length > 0) {
      summary = `top: ${col.categoricalStats.topValues[0].value} (${col.categoricalStats.topValues[0].percentage.toFixed(1)}%)`;
    }
    lines.push(
      `| ${col.name.replace(/\|/g, '\\|')} | ${col.inferredType} | ${col.missingCount} (${col.missingPercent.toFixed(1)}%) | ${col.uniqueCount} | ${summary.replace(/\|/g, '\\|')} |`,
    );
  }
  lines.push('');

  lines.push(`## Data Quality Findings (${profile.qualityIssues.length})`);
  if (profile.qualityIssues.length === 0) {
    lines.push(`No automated data quality issues detected.`);
  } else {
    for (const issue of profile.qualityIssues) {
      lines.push(`- **[${issue.severity.toUpperCase()}] ${issue.column} — ${issue.title}**`);
      lines.push(`  - Issue: ${issue.description}`);
      lines.push(`  - Suggested Fix: ${issue.suggestedFix}`);
    }
  }
  lines.push('');

  if (analysis) {
    lines.push(`## 1. Dataset Understanding`);
    lines.push(`- **Domain:** ${analysis.datasetUnderstanding.domain}`);
    lines.push(`- **Row Granularity:** ${analysis.datasetUnderstanding.entityGranularity}`);
    lines.push('');
    lines.push(analysis.datasetUnderstanding.summary);
    lines.push('');
    for (const obs of analysis.datasetUnderstanding.keyObservations) {
      lines.push(`- ${obs}`);
    }
    lines.push('');

    lines.push(`## 2. Analytical Objectives`);
    for (const obj of analysis.analyticalObjectives) {
      lines.push(`### ${obj.title} (${obj.taskType})`);
      lines.push(`- **Target Variable:** ${obj.targetVariable ?? 'None (Unsupervised)'}`);
      lines.push(`- **Relevant Features:** ${obj.relevantFeatures.join(', ') || 'None specified'}`);
      lines.push(`- **Excluded Features:** ${obj.excludedFeatures.join(', ') || 'None'} (${obj.exclusionReason})`);
      lines.push(`- **Description:** ${obj.description}`);
      lines.push(`- **Rationale:** ${obj.rationale}`);
      lines.push('');
    }

    lines.push(`## 3. Ordered Preprocessing Plan`);
    for (const step of analysis.preprocessingPlan) {
      lines.push(`${step.stepNumber}. **${step.stage}** — Columns: ${step.targetColumns.join(', ')}`);
      lines.push(`   - Action: ${step.action} (${step.technique})`);
      lines.push(`   - Rationale: ${step.rationale}`);
    }
    lines.push('');

    lines.push(`## 4. Ranked Algorithm Recommendations & Best Choices`);
    for (const group of analysis.algorithmRecommendations) {
      lines.push(`### Objective: ${group.objectiveTitle}`);
      lines.push(`**Best Choice:** ${group.bestAlgorithmName} — ${group.bestChoiceJustification}`);
      lines.push('');
      for (const alg of group.algorithms) {
        lines.push(
          `#### #${alg.rank} ${alg.name} (${alg.family}) — Score: ${alg.suitabilityScore}/100${alg.isBestChoice ? ' [BEST CHOICE]' : ''}`,
        );
        lines.push(`- **Fit:** ${alg.fitExplanation}`);
        lines.push(`- **Pros:** ${alg.pros.join('; ')}`);
        lines.push(`- **Cons:** ${alg.cons.join('; ')}`);
        lines.push(`- **Key Hyperparameters:** ${alg.keyHyperparameters.join(', ')}`);
        lines.push(`- **Evaluation Metrics:** ${alg.evaluationMetrics.join(', ')}`);
        lines.push('');
      }
    }

    lines.push(`## 5. Statistical & Analytical Techniques`);
    for (const tech of analysis.statisticalTechniques) {
      lines.push(`- **${tech.name}** (${tech.category}) — Columns: ${tech.targetColumns.join(', ')}`);
      lines.push(`  - Reveals: ${tech.expectedInsight}`);
      lines.push(`  - Assumptions: ${tech.assumptions}`);
    }
    lines.push('');

    lines.push(`## 6. Business Applications & Value`);
    for (const app of analysis.businessApplications) {
      lines.push(`- **${app.useCase}** (${app.objectiveTitle})`);
      lines.push(`  - Expected Outcome: ${app.expectedOutcome}`);
      lines.push(`  - Business Value: ${app.businessValue}`);
      lines.push(`  - Stakeholders: ${app.stakeholders}`);
    }
    lines.push('');

    lines.push(`## 7. Limitations & Risks`);
    const lr = analysis.limitationsAndRisks;
    lines.push(`- **Data Limitations:** ${lr.dataLimitations.join(' | ')}`);
    lines.push(`- **Model Limitations:** ${lr.modelLimitations.join(' | ')}`);
    lines.push(`- **Bias & Ethical Risks:** ${lr.biasAndEthicalRisks.join(' | ')}`);
    lines.push(`- **Leakage Risks:** ${lr.leakageRisks.join(' | ')}`);
    lines.push(`- **Recommended Additional Data:** ${lr.recommendedAdditionalData.join(' | ')}`);
  }

  return lines.join('\n');
}

export function downloadMarkdownReport(
  profile: DatasetProfile,
  analysis: GeminiAnalysisResult | null,
): void {
  const md = buildMarkdownReport(profile, analysis);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const baseName = profile.fileName.replace(/\.[^.]+$/, '');
  link.href = url;
  link.download = `${baseName}-analytics-report.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadPdfReport(
  profile: DatasetProfile,
  analysis: GeminiAnalysisResult | null,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - 52) {
      doc.addPage();
      y = 52;
    }
  };

  const addHeading = (text: string, size = 13) => {
    ensureSpace(30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
    doc.text(wrapped, margin, y);
    y += wrapped.length * (size + 4) + 6;
  };

  const addBody = (text: string, indent = 0, boldPrefix?: string) => {
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const full = boldPrefix ? `${boldPrefix}: ${text}` : text;
    const wrapped = doc.splitTextToSize(full, maxWidth - indent) as string[];
    ensureSpace(wrapped.length * 14 + 4);
    doc.setFont('helvetica', 'normal');
    doc.text(wrapped, margin + indent, y);
    y += wrapped.length * 13.5 + 4;
  };

  addHeading('AI-Powered Data Analytics Advisor Report', 17);
  addBody(
    `${profile.fileName}${profile.sheetName ? ` (Sheet: ${profile.sheetName})` : ''} | ${profile.rowCount.toLocaleString()} rows x ${profile.columnCount} columns | ${formatBytes(profile.memoryEstimateBytes)} | ${profile.duplicateRowCount.toLocaleString()} duplicates`,
  );
  addBody('Recommendations are AI-generated guidance; no models are trained in this app.');
  y += 6;

  addHeading('Data Quality Summary');
  if (profile.qualityIssues.length === 0) {
    addBody('No automated data quality issues detected.');
  } else {
    for (const issue of profile.qualityIssues.slice(0, 15)) {
      addBody(`${issue.description} Fix: ${issue.suggestedFix}`, 8, `[${issue.severity.toUpperCase()}] ${issue.column} - ${issue.title}`);
    }
  }
  y += 6;

  if (analysis) {
    addHeading('1. Dataset Understanding');
    addBody(analysis.datasetUnderstanding.domain, 0, 'Domain');
    addBody(analysis.datasetUnderstanding.entityGranularity, 0, 'Row Granularity');
    addBody(analysis.datasetUnderstanding.summary);
    y += 4;

    addHeading('2. Analytical Objectives');
    for (const obj of analysis.analyticalObjectives) {
      addBody(`${obj.description} Target: ${obj.targetVariable ?? 'Unsupervised'}.`, 8, `${obj.title} (${obj.taskType})`);
    }
    y += 4;

    addHeading('3. Preprocessing Plan');
    for (const step of analysis.preprocessingPlan) {
      addBody(`${step.action} (${step.technique}). ${step.rationale}`, 8, `${step.stepNumber}. ${step.stage} [${step.targetColumns.join(', ')}]`);
    }
    y += 4;

    addHeading('4. Best Algorithms & Rankings by Objective');
    for (const group of analysis.algorithmRecommendations) {
      addHeading(`${group.objectiveTitle} — Best: ${group.bestAlgorithmName}`, 11);
      addBody(group.bestChoiceJustification, 6, 'Why Best Choice');
      for (const alg of group.algorithms) {
        addBody(
          `Score ${alg.suitabilityScore}/100 | ${alg.fitExplanation} | Metrics: ${alg.evaluationMetrics.join(', ')}`,
          12,
          `#${alg.rank} ${alg.name}${alg.isBestChoice ? ' [BEST]' : ''}`,
        );
      }
      y += 4;
    }

    addHeading('5. Statistical & Analytical Techniques');
    for (const tech of analysis.statisticalTechniques) {
      addBody(`${tech.expectedInsight} (Columns: ${tech.targetColumns.join(', ')})`, 8, `${tech.name} [${tech.category}]`);
    }
    y += 4;

    addHeading('6. Business Applications');
    for (const app of analysis.businessApplications) {
      addBody(`${app.expectedOutcome} Value: ${app.businessValue}`, 8, `${app.useCase} (${app.objectiveTitle})`);
    }
    y += 4;

    addHeading('7. Limitations & Risks');
    const lr = analysis.limitationsAndRisks;
    addBody(lr.dataLimitations.join('; '), 8, 'Data Limitations');
    addBody(lr.modelLimitations.join('; '), 8, 'Model Limitations');
    addBody(lr.biasAndEthicalRisks.join('; '), 8, 'Bias & Ethical Risks');
    addBody(lr.leakageRisks.join('; '), 8, 'Leakage Risks');
    addBody(lr.recommendedAdditionalData.join('; '), 8, 'Recommended Additional Data');
  }

  const baseName = profile.fileName.replace(/\.[^.]+$/, '');
  doc.save(`${baseName}-analytics-report.pdf`);
}
