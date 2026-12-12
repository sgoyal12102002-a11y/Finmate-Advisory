import {
  CategoricalStats,
  ColumnProfile,
  CorrelationMatrix,
  CorrelationPair,
  DatasetProfile,
  DatetimeStats,
  HistogramBin,
  InferredColumnType,
  NumericStats,
  QualityIssue,
} from '../types/analytics';
import { ParsedDatasetResult } from './datasetParser';

const MISSING_TOKENS = new Set([
  '',
  'null',
  'nil',
  'na',
  'n/a',
  'nan',
  'none',
  'undefined',
  '-',
  '--',
  '?',
]);

const BOOLEAN_PAIRS = new Set(['true', 'false', 'yes', 'no', 'y', 'n']);

const NUMERIC_REGEX = /^[+-]?(?:[$€£¥])?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?%?$/;
const ISO_OR_DATE_HINT = /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/;

function isMissingValue(raw: string): boolean {
  return MISSING_TOKENS.has(raw.trim().toLowerCase());
}

function parseNumericValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !NUMERIC_REGEX.test(trimmed)) return null;
  const cleaned = trimmed.replace(/[$€£¥,\s%]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseDatetimeValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 6 || trimmed.length > 40) return null;
  // Avoid treating plain numbers as timestamps
  if (/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return null;
  if (!ISO_OR_DATE_HINT.test(trimmed) && !trimmed.includes('T')) return null;

  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  const year = new Date(ms).getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  return ms;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1] ?? sorted[base];
  return sorted[base] + rest * (next - sorted[base]);
}

function buildHistogram(sorted: number[], binCount = 10): HistogramBin[] {
  if (sorted.length === 0) return [];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  if (min === max) {
    return [{ label: `${formatShortNumber(min)}`, min, max, count: sorted.length }];
  }

  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);
  for (let i = 0; i < sorted.length; i++) {
    let idx = Math.floor((sorted[i] - min) / width);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }

  return counts.map((count, i) => {
    const bMin = min + i * width;
    const bMax = min + (i + 1) * width;
    return {
      label: `${formatShortNumber(bMin)}–${formatShortNumber(bMax)}`,
      min: bMin,
      max: bMax,
      count,
    };
  });
}

function formatShortNumber(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}

function inferFrequency(sortedTimestamps: number[]): string {
  if (sortedTimestamps.length < 3) return 'irregular';
  const diffs: number[] = [];
  for (let i = 1; i < sortedTimestamps.length; i++) {
    const d = sortedTimestamps[i] - sortedTimestamps[i - 1];
    if (d > 0) diffs.push(d);
  }
  if (diffs.length === 0) return 'single timestamp';
  diffs.sort((a, b) => a - b);
  const medianMs = quantile(diffs, 0.5);
  const hour = 3600_000;
  const day = 24 * hour;

  if (medianMs < hour) return 'sub-hourly';
  if (medianMs < 12 * hour) return 'hourly';
  if (medianMs < 3 * day) return 'daily';
  if (medianMs < 14 * day) return 'weekly';
  if (medianMs < 45 * day) return 'monthly';
  if (medianMs < 130 * day) return 'quarterly';
  if (medianMs < 420 * day) return 'yearly';
  return 'irregular';
}

function looksLikeIdName(colName: string): boolean {
  const lower = colName.toLowerCase();
  return (
    lower === 'id' ||
    lower.endsWith('_id') ||
    lower.endsWith('id') && lower.length <= 12 ||
    lower.includes('uuid') ||
    lower.includes('guid') ||
    lower.includes('record_no') ||
    lower.includes('order_no') ||
    lower.includes('customer_code') ||
    lower.includes('account_number')
  );
}

function looksLikeLeakageName(colName: string): boolean {
  const lower = colName.toLowerCase();
  return (
    lower.includes('leak') ||
    lower.startsWith('post_') ||
    lower.startsWith('future_') ||
    lower.includes('_after_') ||
    lower.includes('target_copy') ||
    lower.includes('ground_truth')
  );
}

function computeNumericStats(values: number[]): NumericStats {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];

  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  const mean = sum / n;

  let sqDiffSum = 0;
  let cubeDiffSum = 0;
  for (let i = 0; i < n; i++) {
    const diff = sorted[i] - mean;
    sqDiffSum += diff * diff;
    cubeDiffSum += diff * diff * diff;
  }
  const variance = n > 1 ? sqDiffSum / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);
  const skewness = stdDev > 1e-12 && n > 2 ? (cubeDiffSum / n) / Math.pow(stdDev, 3) : 0;

  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;

  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  let outlierCount = 0;
  if (iqr > 0) {
    for (let i = 0; i < n; i++) {
      if (sorted[i] < lowerFence || sorted[i] > upperFence) {
        outlierCount++;
      }
    }
  }

  return {
    min,
    max,
    mean,
    median,
    stdDev,
    q1,
    q3,
    iqr,
    skewness,
    outlierCount,
    histogram: buildHistogram(sorted, 10),
  };
}

function computePearson(x: (number | null)[], y: (number | null)[]): number {
  let n = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = y[i];
    if (xi !== null && yi !== null) {
      n++;
      sumX += xi;
      sumY += yi;
    }
  }
  if (n < 3) return 0;
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = y[i];
    if (xi !== null && yi !== null) {
      const dx = xi - meanX;
      const dy = yi - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }
  }
  const denom = Math.sqrt(denX * denY);
  if (denom < 1e-12) return 0;
  return Math.max(-1, Math.min(1, num / denom));
}

function buildRowObject(headers: string[], row: string[], maxCellLen?: number): Record<string, string> {
  const obj: Record<string, string> = {};
  for (let c = 0; c < headers.length; c++) {
    let val = row[c] ?? '';
    if (maxCellLen && val.length > maxCellLen) {
      val = `${val.slice(0, maxCellLen)}...`;
    }
    obj[headers[c]] = val;
  }
  return obj;
}

export function profileDataset(parsed: ParsedDatasetResult): DatasetProfile {
  const { fileName, sheetName, fileSizeBytes, headers, rows } = parsed;
  const rowCount = rows.length;
  const columnCount = headers.length;

  // Estimate memory footprint and duplicate rows in one pass
  let totalChars = 0;
  const seenRowSignatures = new Set<string>();
  let duplicateRowCount = 0;

  for (let r = 0; r < rowCount; r++) {
    const row = rows[r];
    let sig = '';
    for (let c = 0; c < columnCount; c++) {
      const cell = row[c] ?? '';
      totalChars += cell.length;
      sig += (c > 0 ? '\u0001' : '') + cell;
    }
    if (seenRowSignatures.has(sig)) {
      duplicateRowCount++;
    } else {
      seenRowSignatures.add(sig);
    }
  }
  const memoryEstimateBytes = totalChars * 2 + rowCount * columnCount * 16;

  // Preview rows (first 10)
  const previewRows = rows.slice(0, 10).map((row) => buildRowObject(headers, row));

  // Sample rows for Gemini (~20 evenly spaced rows)
  const sampleTarget = Math.min(20, rowCount);
  const sampleRowsForGemini: Record<string, string>[] = [];
  if (sampleTarget > 0) {
    const step = rowCount / sampleTarget;
    for (let i = 0; i < sampleTarget; i++) {
      const idx = Math.min(rowCount - 1, Math.floor(i * step));
      sampleRowsForGemini.push(buildRowObject(headers, rows[idx], 120));
    }
  }

  // Profile each column
  const columns: ColumnProfile[] = [];
  const numericColumnVectors = new Map<string, (number | null)[]>();

  for (let c = 0; c < columnCount; c++) {
    const colName = headers[c];
    let missingCount = 0;
    const freqMap = new Map<string, number>();
    const sampleValues: string[] = [];
    const seenSamples = new Set<string>();

    let numericCount = 0;
    let integerCount = 0;
    let floatCount = 0;
    let boolCount = 0;
    let dateCount = 0;
    let textCount = 0;
    let totalTextLength = 0;

    const numericValues: number[] = [];
    const numericVector = new Array<number | null>(rowCount).fill(null);
    const dateTimestamps: number[] = [];

    for (let r = 0; r < rowCount; r++) {
      const raw = rows[r][c] ?? '';
      if (isMissingValue(raw)) {
        missingCount++;
        continue;
      }

      const trimmed = raw.trim();
      freqMap.set(trimmed, (freqMap.get(trimmed) ?? 0) + 1);
      totalTextLength += trimmed.length;

      if (sampleValues.length < 5 && !seenSamples.has(trimmed)) {
        seenSamples.add(trimmed);
        sampleValues.push(trimmed.length > 60 ? `${trimmed.slice(0, 60)}...` : trimmed);
      }

      const lower = trimmed.toLowerCase();
      if (BOOLEAN_PAIRS.has(lower)) {
        boolCount++;
        continue;
      }

      const numVal = parseNumericValue(trimmed);
      if (numVal !== null) {
        numericCount++;
        numericValues.push(numVal);
        numericVector[r] = numVal;
        if (Number.isInteger(numVal) && !trimmed.includes('.')) {
          integerCount++;
        } else {
          floatCount++;
        }
        continue;
      }

      const dateMs = parseDatetimeValue(trimmed);
      if (dateMs !== null) {
        dateCount++;
        dateTimestamps.push(dateMs);
        continue;
      }

      textCount++;
    }

    const nonNullCount = rowCount - missingCount;
    const uniqueCount = freqMap.size;
    const missingPercent = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;
    const uniquePercent = nonNullCount > 0 ? (uniqueCount / nonNullCount) * 100 : 0;

    // Detect mixed types
    const typeCounts: Record<string, number> = {};
    if (numericCount > 0) typeCounts.numeric = numericCount;
    if (boolCount > 0) typeCounts.boolean = boolCount;
    if (dateCount > 0) typeCounts.datetime = dateCount;
    if (textCount > 0) typeCounts.text = textCount;

    const activeTypes = Object.values(typeCounts).filter((cnt) => cnt > 0);
    const maxTypeCount = activeTypes.length > 0 ? Math.max(...activeTypes) : 0;
    const minorityCount = nonNullCount - maxTypeCount;
    const mixedTypesDetected =
      nonNullCount >= 5 &&
      activeTypes.length > 1 &&
      minorityCount > 0 &&
      minorityCount / nonNullCount >= 0.01;

    // Infer dominant column type
    let inferredType: InferredColumnType = 'categorical';
    if (nonNullCount === 0 || uniqueCount <= 1) {
      inferredType = 'constant';
    } else if (boolCount === nonNullCount || (uniqueCount === 2 && numericCount === nonNullCount && numericValues.every((v) => v === 0 || v === 1))) {
      inferredType = 'boolean';
    } else if (dateCount / nonNullCount >= 0.8) {
      inferredType = 'datetime';
    } else if (numericCount / nonNullCount >= 0.8) {
      if (looksLikeIdName(colName) && uniquePercent >= 90 && floatCount === 0 && nonNullCount >= 10) {
        inferredType = 'id';
      } else if (floatCount === 0) {
        inferredType = 'integer';
      } else if (integerCount === 0) {
        inferredType = 'float';
      } else {
        inferredType = 'numeric';
      }
    } else if (looksLikeIdName(colName) && uniquePercent >= 85 && nonNullCount >= 10) {
      inferredType = 'id';
    } else if (uniquePercent >= 95 && nonNullCount >= 25 && uniqueCount >= 25 && totalTextLength / nonNullCount <= 36) {
      inferredType = 'id';
    } else {
      const avgLen = totalTextLength / nonNullCount;
      if (avgLen > 40 || (uniquePercent > 65 && uniqueCount > 30)) {
        inferredType = 'text';
      } else {
        inferredType = 'categorical';
      }
    }

    let numericStats: NumericStats | undefined;
    let categoricalStats: CategoricalStats | undefined;
    let datetimeStats: DatetimeStats | undefined;

    if (
      (inferredType === 'numeric' || inferredType === 'integer' || inferredType === 'float') &&
      numericValues.length > 0
    ) {
      numericStats = computeNumericStats(numericValues);
      if (numericStats.stdDev > 0) {
        numericColumnVectors.set(colName, numericVector);
      }
    }

    if (inferredType === 'datetime' && dateTimestamps.length > 0) {
      const sortedDates = [...dateTimestamps].sort((a, b) => a - b);
      const minMs = sortedDates[0];
      const maxMs = sortedDates[sortedDates.length - 1];
      datetimeStats = {
        minDate: new Date(minMs).toISOString().split('T')[0],
        maxDate: new Date(maxMs).toISOString().split('T')[0],
        inferredFrequency: inferFrequency(sortedDates),
        spanDays: Math.round((maxMs - minMs) / (1000 * 60 * 60 * 24)),
      };
    }

    if (inferredType === 'categorical' || inferredType === 'boolean' || inferredType === 'text' || inferredType === 'id' || inferredType === 'constant') {
      const sortedFreqs = Array.from(freqMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([value, count]) => ({
          value: value.length > 40 ? `${value.slice(0, 40)}...` : value,
          count,
          percentage: nonNullCount > 0 ? (count / nonNullCount) * 100 : 0,
        }));
      categoricalStats = {
        cardinality: uniqueCount,
        topValues: sortedFreqs,
      };
    }

    columns.push({
      name: colName,
      inferredType,
      totalCount: rowCount,
      nonNullCount,
      missingCount,
      missingPercent,
      uniqueCount,
      uniquePercent,
      sampleValues,
      mixedTypesDetected,
      detectedTypeBreakdown: Object.keys(typeCounts).length > 1 ? typeCounts : undefined,
      numericStats,
      categoricalStats,
      datetimeStats,
    });
  }

  // Compute Numeric Correlation Matrix (up to 15 numeric columns)
  const corrCols = Array.from(numericColumnVectors.keys()).slice(0, 15);
  const matrix: number[][] = corrCols.map(() => new Array<number>(corrCols.length).fill(0));
  const topCorrelatedPairs: CorrelationPair[] = [];

  for (let i = 0; i < corrCols.length; i++) {
    matrix[i][i] = 1;
    const vecA = numericColumnVectors.get(corrCols[i])!;
    for (let j = i + 1; j < corrCols.length; j++) {
      const vecB = numericColumnVectors.get(corrCols[j])!;
      const r = computePearson(vecA, vecB);
      matrix[i][j] = r;
      matrix[j][i] = r;
      topCorrelatedPairs.push({ colA: corrCols[i], colB: corrCols[j], r });
    }
  }
  topCorrelatedPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  const correlations: CorrelationMatrix = {
    columns: corrCols,
    matrix,
  };

  const qualityIssues = detectQualityIssues(
    rowCount,
    duplicateRowCount,
    columns,
    topCorrelatedPairs,
  );

  return {
    fileName,
    sheetName,
    fileSizeBytes,
    rowCount,
    columnCount,
    memoryEstimateBytes,
    duplicateRowCount,
    columns,
    correlations,
    topCorrelatedPairs: topCorrelatedPairs.slice(0, 12),
    previewRows,
    sampleRowsForGemini,
    qualityIssues,
  };
}

function detectQualityIssues(
  rowCount: number,
  duplicateRowCount: number,
  columns: ColumnProfile[],
  topCorrelatedPairs: CorrelationPair[],
): QualityIssue[] {
  const issues: QualityIssue[] = [];
  let seq = 1;
  const nextId = () => `qi_${seq++}`;

  if (duplicateRowCount > 0) {
    const pct = rowCount > 0 ? (duplicateRowCount / rowCount) * 100 : 0;
    issues.push({
      id: nextId(),
      severity: pct >= 10 ? 'high' : pct >= 2 ? 'medium' : 'low',
      category: 'duplicates',
      column: 'Dataset (all columns)',
      title: `${duplicateRowCount.toLocaleString()} duplicate rows detected`,
      description: `${pct.toFixed(1)}% of rows are exact duplicates across all columns, which can inflate evaluation scores and bias models.`,
      suggestedFix: 'Deduplicate exact rows before train/test splitting unless duplicates represent valid repeated events.',
    });
  }

  for (const col of columns) {
    if (col.missingCount > 0) {
      const severity = col.missingPercent >= 35 ? 'high' : col.missingPercent >= 10 ? 'medium' : 'low';
      issues.push({
        id: nextId(),
        severity,
        category: 'missing_values',
        column: col.name,
        title: `Missing values (${col.missingPercent.toFixed(1)}%)`,
        description: `${col.missingCount.toLocaleString()} of ${col.totalCount.toLocaleString()} entries are missing in "${col.name}".`,
        suggestedFix:
          col.missingPercent >= 60
            ? 'Consider dropping this column unless domain experts confirm missingness is informative.'
            : col.numericStats
              ? 'Impute with median (robust to skew) or iterative/KNN imputation, plus an optional missingness indicator.'
              : 'Impute with a dedicated "Missing" category or mode depending on downstream algorithm.',
      });
    }

    if (col.inferredType === 'constant') {
      issues.push({
        id: nextId(),
        severity: 'medium',
        category: 'constant_column',
        column: col.name,
        title: 'Zero-variance constant column',
        description: `"${col.name}" has only ${col.uniqueCount} unique non-null value and carries no predictive signal.`,
        suggestedFix: 'Drop this column prior to modeling to reduce noise and feature dimensionality.',
      });
    }

    if (col.inferredType === 'id') {
      issues.push({
        id: nextId(),
        severity: 'medium',
        category: 'id_column',
        column: col.name,
        title: 'Identifier-like column',
        description: `"${col.name}" appears to be a unique key or identifier (${col.uniquePercent.toFixed(1)}% unique).`,
        suggestedFix: 'Exclude from model training features to avoid memorization and data leakage; retain only for record linkage.',
      });
    }

    if (col.inferredType === 'categorical' && col.uniqueCount >= 25) {
      issues.push({
        id: nextId(),
        severity: col.uniqueCount >= 100 ? 'high' : 'medium',
        category: 'high_cardinality',
        column: col.name,
        title: `High-cardinality category (${col.uniqueCount} levels)`,
        description: `One-hot encoding "${col.name}" would create ${col.uniqueCount} sparse features and risk overfitting.`,
        suggestedFix: 'Use out-of-fold target encoding, frequency encoding, CatBoost native handling, or group rare levels into "Other".',
      });
    }

    if (col.mixedTypesDetected) {
      issues.push({
        id: nextId(),
        severity: 'high',
        category: 'mixed_types',
        column: col.name,
        title: 'Mixed data types in column',
        description: `Column "${col.name}" contains a mix of parsed types (${Object.entries(col.detectedTypeBreakdown ?? {}).map(([k, v]) => `${k}: ${v}`).join(', ')}).`,
        suggestedFix: 'Standardize parsing, coerce malformed strings to NaN/null, or split structured prefixes from numeric values.',
      });
    }

    if (col.numericStats) {
      const { outlierCount, skewness } = col.numericStats;
      if (col.nonNullCount > 10 && outlierCount > 0) {
        const outPct = (outlierCount / col.nonNullCount) * 100;
        if (outPct >= 1) {
          issues.push({
            id: nextId(),
            severity: outPct >= 8 ? 'high' : outPct >= 3 ? 'medium' : 'low',
            category: 'outliers',
            column: col.name,
            title: `Outliers detected (${outlierCount} rows, ${outPct.toFixed(1)}%)`,
            description: `${outlierCount} values fall outside 1.5x IQR bounds in "${col.name}".`,
            suggestedFix: 'Inspect for data-entry errors; apply Winsorization/clipping, RobustScaler, or tree-based models.',
          });
        }
      }

      if (Math.abs(skewness) >= 1.2) {
        issues.push({
          id: nextId(),
          severity: Math.abs(skewness) >= 2.5 ? 'medium' : 'low',
          category: 'skewed_distribution',
          column: col.name,
          title: `Skewed distribution (skewness ${skewness.toFixed(2)})`,
          description: `"${col.name}" is strongly ${skewness > 0 ? 'right' : 'left'}-skewed, which can distort linear and distance-based models.`,
          suggestedFix: 'Apply log1p, Yeo-Johnson, or quantile transformation for linear/neural/KNN models.',
        });
      }
    }

    if (
      (col.inferredType === 'categorical' || col.inferredType === 'boolean') &&
      col.categoricalStats &&
      col.categoricalStats.cardinality >= 2 &&
      col.categoricalStats.cardinality <= 10 &&
      col.categoricalStats.topValues.length > 0
    ) {
      const topPct = col.categoricalStats.topValues[0].percentage;
      if (topPct >= 75) {
        issues.push({
          id: nextId(),
          severity: topPct >= 90 ? 'high' : 'medium',
          category: 'class_imbalance',
          column: col.name,
          title: `Skewed class distribution (${topPct.toFixed(1)}% in top class)`,
          description: `If "${col.name}" is used as a classification target, "${col.categoricalStats.topValues[0].value}" dominates ${topPct.toFixed(1)}% of rows.`,
          suggestedFix: 'Use stratified splits, class_weight="balanced", focal loss, or PR-AUC / macro-F1 instead of raw accuracy.',
        });
      }
    }

    if (looksLikeLeakageName(col.name)) {
      issues.push({
        id: nextId(),
        severity: 'high',
        category: 'possible_leakage',
        column: col.name,
        title: 'Potential target leakage column name',
        description: `Column name "${col.name}" suggests post-outcome or future information that may not exist at prediction time.`,
        suggestedFix: 'Verify temporal availability at inference time and exclude from predictors if generated after the target event.',
      });
    }
  }

  for (const pair of topCorrelatedPairs) {
    const absR = Math.abs(pair.r);
    if (absR >= 0.96) {
      issues.push({
        id: nextId(),
        severity: 'high',
        category: 'possible_leakage',
        column: `${pair.colA} ↔ ${pair.colB}`,
        title: `Near-deterministic correlation (r = ${pair.r.toFixed(3)})`,
        description: `"${pair.colA}" and "${pair.colB}" move almost identically, indicating potential target leakage or duplicate derived features.`,
        suggestedFix: 'Check whether one column is derived from the other or represents the target outcome; drop redundant/leaking column.',
      });
    } else if (absR >= 0.85) {
      issues.push({
        id: nextId(),
        severity: 'medium',
        category: 'collinearity',
        column: `${pair.colA} ↔ ${pair.colB}`,
        title: `High collinearity (r = ${pair.r.toFixed(3)})`,
        description: `Strong linear correlation between "${pair.colA}" and "${pair.colB}" can destabilize linear coefficients and inflate variance.`,
        suggestedFix: 'Remove one feature, apply Ridge/ElasticNet regularization, or combine via PCA.',
      });
    }
  }

  // Sort high -> medium -> low
  const weight = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => weight[a.severity] - weight[b.severity]);
  return issues;
}

export function buildGeminiSummaryPayload(profile: DatasetProfile) {
  return {
    fileName: profile.fileName,
    sheetName: profile.sheetName ?? null,
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    duplicateRowCount: profile.duplicateRowCount,
    columns: profile.columns.map((col) => ({
      name: col.name,
      inferredType: col.inferredType,
      nonNullCount: col.nonNullCount,
      missingCount: col.missingCount,
      missingPercent: Number(col.missingPercent.toFixed(2)),
      uniqueCount: col.uniqueCount,
      mixedTypesDetected: col.mixedTypesDetected,
      sampleValues: col.sampleValues,
      numericStats: col.numericStats
        ? {
            min: Number(col.numericStats.min.toFixed(4)),
            max: Number(col.numericStats.max.toFixed(4)),
            mean: Number(col.numericStats.mean.toFixed(4)),
            median: Number(col.numericStats.median.toFixed(4)),
            stdDev: Number(col.numericStats.stdDev.toFixed(4)),
            q1: Number(col.numericStats.q1.toFixed(4)),
            q3: Number(col.numericStats.q3.toFixed(4)),
            skewness: Number(col.numericStats.skewness.toFixed(3)),
            outlierCount: col.numericStats.outlierCount,
          }
        : undefined,
      categoricalStats: col.categoricalStats
        ? {
            cardinality: col.categoricalStats.cardinality,
            topValues: col.categoricalStats.topValues.map((tv) => ({
              value: tv.value,
              count: tv.count,
              percentage: Number(tv.percentage.toFixed(1)),
            })),
          }
        : undefined,
      datetimeStats: col.datetimeStats,
    })),
    topCorrelatedPairs: profile.topCorrelatedPairs.map((p) => ({
      colA: p.colA,
      colB: p.colB,
      r: Number(p.r.toFixed(3)),
    })),
    qualityIssues: profile.qualityIssues.slice(0, 30).map((q) => ({
      severity: q.severity,
      category: q.category,
      column: q.column,
      title: q.title,
      description: q.description,
    })),
    sampleRows: profile.sampleRowsForGemini,
  };
}
