import { ChatMessage, DatasetProfile, GeminiAnalysisResult } from '../types/analytics';
import { buildGeminiSummaryPayload } from './dataProfiler';

export async function analyzeDatasetWithGemini(
  profile: DatasetProfile,
  idToken: string,
): Promise<GeminiAnalysisResult> {
  const profileSummary = buildGeminiSummaryPayload(profile);

  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ profileSummary }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    analysis?: GeminiAnalysisResult;
    error?: string;
  };

  if (!response.ok || !payload.analysis) {
    throw new Error(
      payload.error || `Analysis request failed with status ${response.status}.`,
    );
  }

  return payload.analysis;
}

export async function askFollowUpQuestion(
  profile: DatasetProfile,
  analysis: GeminiAnalysisResult | null,
  history: ChatMessage[],
  question: string,
  idToken: string,
): Promise<string> {
  const profileSummary = buildGeminiSummaryPayload(profile);
  const analysisSummary = analysis
    ? {
        domain: analysis.datasetUnderstanding.domain,
        summary: analysis.datasetUnderstanding.summary,
        objectives: analysis.analyticalObjectives.map((o) => ({
          title: o.title,
          taskType: o.taskType,
          targetVariable: o.targetVariable,
        })),
        bestAlgorithms: analysis.algorithmRecommendations.map((r) => ({
          objective: r.objectiveTitle,
          best: r.bestAlgorithmName,
        })),
      }
    : null;

  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      profileSummary,
      analysisSummary,
      history: history.map((m) => ({ role: m.role, content: m.content })),
      question,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    answer?: string;
    error?: string;
  };

  if (!response.ok || !payload.answer) {
    throw new Error(
      payload.error || `Follow-up request failed with status ${response.status}.`,
    );
  }

  return payload.answer;
}

export async function fetchAggregatedFinanceTip(
  aggregated: {
    totalPool: number;
    spentSoFar: number;
    safeToSpendToday: number;
    daysLeft: number;
    paceStatus: string;
    categoryTotals: Array<{ name: string; value: number }>;
  },
  idToken: string,
): Promise<string[]> {
  const response = await fetch('/api/finance-tip', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ aggregated }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    tips?: string[];
    error?: string;
  };

  if (!response.ok || !Array.isArray(payload.tips) || payload.tips.length === 0) {
    throw new Error(payload.error || 'Unable to generate spending tip.');
  }

  return payload.tips;
}
