export type InferredColumnType =
  | 'numeric'
  | 'integer'
  | 'float'
  | 'categorical'
  | 'boolean'
  | 'datetime'
  | 'text'
  | 'id'
  | 'constant';

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  outlierCount: number;
  histogram: HistogramBin[];
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percentage: number;
}

export interface CategoricalStats {
  cardinality: number;
  topValues: CategoryFrequency[];
}

export interface DatetimeStats {
  minDate: string;
  maxDate: string;
  inferredFrequency: string;
  spanDays: number;
}

export interface ColumnProfile {
  name: string;
  inferredType: InferredColumnType;
  totalCount: number;
  nonNullCount: number;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  uniquePercent: number;
  sampleValues: string[];
  mixedTypesDetected: boolean;
  detectedTypeBreakdown?: Record<string, number>;
  numericStats?: NumericStats;
  categoricalStats?: CategoricalStats;
  datetimeStats?: DatetimeStats;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
}

export interface CorrelationMatrix {
  columns: string[];
  matrix: number[][];
}

export type QualitySeverity = 'low' | 'medium' | 'high';

export interface QualityIssue {
  id: string;
  severity: QualitySeverity;
  category:
    | 'missing_values'
    | 'duplicates'
    | 'constant_column'
    | 'high_cardinality'
    | 'id_column'
    | 'outliers'
    | 'skewed_distribution'
    | 'mixed_types'
    | 'class_imbalance'
    | 'possible_leakage'
    | 'collinearity';
  column: string;
  title: string;
  description: string;
  suggestedFix: string;
}

export interface DatasetProfile {
  fileName: string;
  sheetName?: string;
  fileSizeBytes: number;
  rowCount: number;
  columnCount: number;
  memoryEstimateBytes: number;
  duplicateRowCount: number;
  columns: ColumnProfile[];
  correlations: CorrelationMatrix;
  topCorrelatedPairs: CorrelationPair[];
  previewRows: Record<string, string>[];
  sampleRowsForGemini: Record<string, string>[];
  qualityIssues: QualityIssue[];
}

export interface AnalyticalObjective {
  id: string;
  title: string;
  taskType: string;
  description: string;
  targetVariable: string | null;
  relevantFeatures: string[];
  excludedFeatures: string[];
  exclusionReason: string;
  rationale: string;
}

export interface PreprocessingStep {
  stepNumber: number;
  stage: string;
  targetColumns: string[];
  action: string;
  technique: string;
  rationale: string;
}

export interface RankedAlgorithm {
  rank: number;
  name: string;
  family: string;
  suitabilityScore: number;
  isBestChoice: boolean;
  fitExplanation: string;
  pros: string[];
  cons: string[];
  keyHyperparameters: string[];
  evaluationMetrics: string[];
}

export interface ObjectiveAlgorithmSet {
  objectiveId: string;
  objectiveTitle: string;
  bestAlgorithmName: string;
  bestChoiceJustification: string;
  algorithms: RankedAlgorithm[];
}

export interface StatisticalTechnique {
  name: string;
  category: string;
  targetColumns: string[];
  expectedInsight: string;
  assumptions: string;
}

export interface BusinessApplication {
  objectiveTitle: string;
  useCase: string;
  expectedOutcome: string;
  businessValue: string;
  stakeholders: string;
}

export interface LimitationsAndRisks {
  dataLimitations: string[];
  modelLimitations: string[];
  biasAndEthicalRisks: string[];
  leakageRisks: string[];
  recommendedAdditionalData: string[];
}

export interface GeminiAnalysisResult {
  datasetUnderstanding: {
    summary: string;
    domain: string;
    entityGranularity: string;
    keyObservations: string[];
  };
  analyticalObjectives: AnalyticalObjective[];
  preprocessingPlan: PreprocessingStep[];
  algorithmRecommendations: ObjectiveAlgorithmSet[];
  statisticalTechniques: StatisticalTechnique[];
  businessApplications: BusinessApplication[];
  limitationsAndRisks: LimitationsAndRisks;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}
