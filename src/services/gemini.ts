import { auth } from '../lib/firebase';
import { buildGeminiSummaryPayload } from '../lib/dataProfiler';
import { ChatMessage, DatasetProfile, GeminiAnalysisResult } from '../types/analytics';

export interface AggregatedBudgetInput {
  totalPool: number;
  spentSoFar: number;
  safeToSpendToday: number;
  daysLeft: number;
  paceStatus: string;
  categoryTotals: Array<{ name: string; value: number }>;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required. Please sign in again.');
  }
  const token = await currentUser.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function postApiJson<T>(url: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders();
  const response = await fetch(url, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
  });

  const rawText = await response.text();
  const trimmed = rawText.trim();
  const contentType = response.headers.get('content-type') || '';

  if (
    trimmed.startsWith('<') ||
    (!contentType.includes('application/json') && trimmed.toLowerCase().includes('<!doctype'))
  ) {
    if (
      response.url.includes('__cookie_check') ||
      trimmed.includes('Cookie check') ||
      trimmed.includes('_aistudio-iframe')
    ) {
      throw new Error(
        'Your preview session cookie check interrupted the request. Please refresh this page in a standalone browser tab and click Retry Analysis.',
      );
    }
    throw new Error(
      `API endpoint returned HTML instead of JSON (HTTP ${response.status}). Please redeploy the app so the backend /api routes are active.`,
    );
  }

  let payload: (T & { error?: string }) | null = null;
  try {
    payload = JSON.parse(trimmed || '{}') as T & { error?: string };
  } catch {
    throw new Error(
      `Invalid response from server (HTTP ${response.status}): ${trimmed.slice(0, 180)}`,
    );
  }

  if (!response.ok) {
    throw new Error(
      payload?.error || `Request failed with HTTP ${response.status}.`,
    );
  }

  return payload;
}

export async function analyzeDatasetWithGemini(
  profile: DatasetProfile,
): Promise<GeminiAnalysisResult> {
  const profileSummary = buildGeminiSummaryPayload(profile);
  const payload = await postApiJson<{ analysis?: GeminiAnalysisResult }>('/api/analyze', {
    profileSummary,
  });

  if (!payload.analysis) {
    throw new Error('Server returned a 200 response without analysis data. Please retry.');
  }

  return payload.analysis;
}

export async function askFollowUpQuestion(
  profile: DatasetProfile,
  analysis: GeminiAnalysisResult | null,
  history: ChatMessage[],
  question: string,
): Promise<string> {
  if (!question || !question.trim()) {
    throw new Error('Please enter a question about your dataset.');
  }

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

  const payload = await postApiJson<{ answer?: string }>('/api/chat', {
    profileSummary,
    analysisSummary,
    history: history.map((m) => ({ role: m.role, content: m.content })),
    question,
  });

  if (!payload.answer) {
    throw new Error('Server returned a 200 response without an answer. Please retry.');
  }

  return payload.answer;
}

export async function fetchAggregatedFinanceTip(
  aggregated: AggregatedBudgetInput,
): Promise<string[]> {
  const payload = await postApiJson<{ tips?: string[] }>('/api/finance-tip', {
    aggregated,
  });

  if (!Array.isArray(payload.tips) || payload.tips.length === 0) {
    throw new Error('Unable to generate spending tip.');
  }

  return payload.tips;
}
