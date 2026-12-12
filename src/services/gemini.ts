import { ChatMessage, DatasetProfile, GeminiAnalysisResult } from '../types/analytics';
import { buildGeminiSummaryPayload } from '../lib/dataProfiler';

export const GEMINI_MODEL =
  (import.meta.env.VITE_GEMINI_MODEL as string | undefined)?.trim() || 'gemini-2.5-flash';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

let cachedFallbackFlashModel: string | null = null;

export interface AggregatedBudgetInput {
  totalPool: number;
  spentSoFar: number;
  safeToSpendToday: number;
  daysLeft: number;
  paceStatus: string;
  categoryTotals: Array<{ name: string; value: number }>;
}

class GeminiApiError extends Error {
  status: number;
  apiMessage: string;

  constructor(status: number, apiMessage: string) {
    super(`HTTP ${status}: ${apiMessage}`);
    this.name = 'GeminiApiError';
    this.status = status;
    this.apiMessage = apiMessage;
  }
}

function getApiKey(): string {
  const key = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() || '';
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Gemini API key is missing. Add VITE_GEMINI_API_KEY in your deployment environment variables.',
    );
  }
  return key;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractResponseError(status: number, rawBody: string): GeminiApiError {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; status?: string };
      message?: string;
    };
    apiMessage = parsed.error?.message || parsed.message || '';
  } catch {
    apiMessage = rawBody.trim();
  }
  const cleanMessage = apiMessage.slice(0, 400) || `Request failed with HTTP ${status}`;
  return new GeminiApiError(status, cleanMessage);
}

function isModelNotFound(error: unknown): boolean {
  if (error instanceof GeminiApiError) {
    if (error.status === 404) return true;
    return error.apiMessage.toLowerCase().includes('model not found') ||
      error.apiMessage.toLowerCase().includes('not found');
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes('model not found') || msg.includes('404');
  }
  return false;
}

function stripCodeFences(rawText: string): string {
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json|JSON)?\s*\n?([\s\S]*?)\n?```/);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  } else {
    cleaned = cleaned.replace(/^```(?:json|JSON)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

async function discoverFlashModel(apiKey: string): Promise<string | null> {
  if (cachedFallbackFlashModel) {
    return cachedFallbackFlashModel;
  }

  const response = await fetch(
    `${GEMINI_API_BASE}/models?key=${encodeURIComponent(apiKey)}`,
    { method: 'GET' },
  );

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json().catch(() => ({}))) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const models = Array.isArray(payload.models) ? payload.models : [];
  const flash = models.find((m) => {
    const name = (m.name || '').toLowerCase();
    const methods = Array.isArray(m.supportedGenerationMethods)
      ? m.supportedGenerationMethods
      : [];
    return name.includes('flash') && methods.includes('generateContent');
  });

  if (!flash?.name) {
    return null;
  }

  const cleanModel = flash.name.replace(/^models\//, '');
  cachedFallbackFlashModel = cleanModel;
  return cleanModel;
}

async function callGenerateContent(
  model: string,
  apiKey: string,
  systemInstruction: string,
  userPrompt: string,
  expectJson: boolean,
): Promise<string> {
  const endpoint = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`;

  const body: {
    systemInstruction: { parts: Array<{ text: string }> };
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
    generationConfig?: { responseMimeType: string };
  } = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
  };

  if (expectJson) {
    body.generationConfig = { responseMimeType: 'application/json' };
  }

  let lastError: unknown;
  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
      });

      const rawText = await response.text();
      if (!response.ok) {
        const apiError = extractResponseError(response.status, rawText);
        if ((response.status === 429 || (response.status >= 500 && response.status <= 599)) && attempt < 2) {
          lastError = apiError;
          await delay(800 * Math.pow(2, attempt));
          continue;
        }
        throw apiError;
      }

      const data = JSON.parse(rawText) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        promptFeedback?: { blockReason?: string };
      };

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
      if (!text) {
        const reason = data.promptFeedback?.blockReason;
        throw new Error(
          reason
            ? `Gemini returned no text (blocked: ${reason}).`
            : 'Gemini returned an empty response.',
        );
      }

      return text;
    } catch (err) {
      lastError = err;
      if (err instanceof GeminiApiError) {
        throw err;
      }
      if (attempt < 2) {
        await delay(800 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

async function generateWithFallback(
  systemInstruction: string,
  userPrompt: string,
  expectJson: boolean,
): Promise<string> {
  const apiKey = getApiKey();
  const initialModel = cachedFallbackFlashModel || GEMINI_MODEL;

  try {
    return await callGenerateContent(
      initialModel,
      apiKey,
      systemInstruction,
      userPrompt,
      expectJson,
    );
  } catch (err) {
    if (isModelNotFound(err)) {
      const discovered = await discoverFlashModel(apiKey);
      if (discovered && discovered !== initialModel) {
        return await callGenerateContent(
          discovered,
          apiKey,
          systemInstruction,
          userPrompt,
          expectJson,
        );
      }
    }
    throw err;
  }
}

function toStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.map((item) => String(item)) : [];
}

function normalizeAnalysis(raw: Record<string, unknown>): GeminiAnalysisResult {
  const du = (raw.datasetUnderstanding ?? {}) as Record<string, unknown>;
  const rawObjectives = Array.isArray(raw.analyticalObjectives) ? raw.analyticalObjectives : [];
  const rawPrep = Array.isArray(raw.preprocessingPlan) ? raw.preprocessingPlan : [];
  const rawRecs = Array.isArray(raw.algorithmRecommendations) ? raw.algorithmRecommendations : [];
  const rawTech = Array.isArray(raw.statisticalTechniques) ? raw.statisticalTechniques : [];
  const rawBiz = Array.isArray(raw.businessApplications) ? raw.businessApplications : [];
  const rawLim = (raw.limitationsAndRisks ?? {}) as Record<string, unknown>;

  const analyticalObjectives = rawObjectives.map((item, idx) => {
    const o = (item ?? {}) as Record<string, unknown>;
    return {
      id: String(o.id ?? `obj_${idx + 1}`),
      title: String(o.title ?? `Objective ${idx + 1}`),
      taskType: String(o.taskType ?? 'Predictive Modeling'),
      description: String(o.description ?? ''),
      targetVariable: o.targetVariable ? String(o.targetVariable) : null,
      relevantFeatures: toStringArray(o.relevantFeatures),
      excludedFeatures: toStringArray(o.excludedFeatures),
      exclusionReason: String(o.exclusionReason ?? ''),
      rationale: String(o.rationale ?? ''),
    };
  });

  const preprocessingPlan = rawPrep.map((item, idx) => {
    const p = (item ?? {}) as Record<string, unknown>;
    return {
      stepNumber: Number(p.stepNumber ?? idx + 1) || idx + 1,
      stage: String(p.stage ?? 'Preprocessing'),
      targetColumns: toStringArray(p.targetColumns),
      action: String(p.action ?? ''),
      technique: String(p.technique ?? ''),
      rationale: String(p.rationale ?? ''),
    };
  });

  const algorithmRecommendations = rawRecs.map((item, idx) => {
    const r = (item ?? {}) as Record<string, unknown>;
    const rawAlgs = Array.isArray(r.algorithms) ? r.algorithms : [];
    const algorithms = rawAlgs
      .map((aItem, aIdx) => {
        const a = (aItem ?? {}) as Record<string, unknown>;
        return {
          rank: Number(a.rank ?? aIdx + 1) || aIdx + 1,
          name: String(a.name ?? `Algorithm ${aIdx + 1}`),
          family: String(a.family ?? 'ML Model'),
          suitabilityScore: Math.max(0, Math.min(100, Math.round(Number(a.suitabilityScore ?? 70)))),
          isBestChoice: Boolean(a.isBestChoice),
          fitExplanation: String(a.fitExplanation ?? ''),
          pros: toStringArray(a.pros),
          cons: toStringArray(a.cons),
          keyHyperparameters: toStringArray(a.keyHyperparameters),
          evaluationMetrics: toStringArray(a.evaluationMetrics),
        };
      })
      .sort((a, b) => b.suitabilityScore - a.suitabilityScore);

    let hasBest = false;
    algorithms.forEach((alg, aIdx) => {
      alg.rank = aIdx + 1;
      if (alg.isBestChoice && !hasBest) {
        hasBest = true;
      } else {
        alg.isBestChoice = false;
      }
    });
    if (!hasBest && algorithms.length > 0) {
      algorithms[0].isBestChoice = true;
    }
    const bestAlg = algorithms.find((a) => a.isBestChoice) ?? algorithms[0];

    return {
      objectiveId: String(r.objectiveId ?? analyticalObjectives[idx]?.id ?? `obj_${idx + 1}`),
      objectiveTitle: String(r.objectiveTitle ?? analyticalObjectives[idx]?.title ?? `Objective ${idx + 1}`),
      bestAlgorithmName: String(r.bestAlgorithmName || bestAlg?.name || ''),
      bestChoiceJustification: String(r.bestChoiceJustification ?? ''),
      algorithms,
    };
  });

  return {
    datasetUnderstanding: {
      summary: String(du.summary ?? ''),
      domain: String(du.domain ?? 'General Tabular Data'),
      entityGranularity: String(du.entityGranularity ?? 'Single record per row'),
      keyObservations: toStringArray(du.keyObservations),
    },
    analyticalObjectives,
    preprocessingPlan,
    algorithmRecommendations,
    statisticalTechniques: rawTech.map((item) => {
      const t = (item ?? {}) as Record<string, unknown>;
      return {
        name: String(t.name ?? ''),
        category: String(t.category ?? 'Diagnostic'),
        targetColumns: toStringArray(t.targetColumns),
        expectedInsight: String(t.expectedInsight ?? ''),
        assumptions: String(t.assumptions ?? ''),
      };
    }),
    businessApplications: rawBiz.map((item) => {
      const b = (item ?? {}) as Record<string, unknown>;
      return {
        objectiveTitle: String(b.objectiveTitle ?? ''),
        useCase: String(b.useCase ?? ''),
        expectedOutcome: String(b.expectedOutcome ?? ''),
        businessValue: String(b.businessValue ?? ''),
        stakeholders: String(b.stakeholders ?? ''),
      };
    }),
    limitationsAndRisks: {
      dataLimitations: toStringArray(rawLim.dataLimitations),
      modelLimitations: toStringArray(rawLim.modelLimitations),
      biasAndEthicalRisks: toStringArray(rawLim.biasAndEthicalRisks),
      leakageRisks: toStringArray(rawLim.leakageRisks),
      recommendedAdditionalData: toStringArray(rawLim.recommendedAdditionalData),
    },
  };
}

const ANALYSIS_SYSTEM_INSTRUCTION = `You are a Principal Data Scientist and Machine Learning Architect.
You will receive a compact JSON profile of an uploaded dataset including schema, inferred column types, summary statistics, correlations, detected data quality issues, and representative sample rows.

Analyze THIS SPECIFIC dataset from first principles and generate dynamic, deeply tailored recommendations.
Rules:
- Never use generic boilerplate or restrict recommendations to a fixed list of algorithms. Choose modern and classical algorithms (e.g., LightGBM, CatBoost, XGBoost, TabPFN, ElasticNet, Logistic Regression, Generalized Additive Models, Isolation Forest, HDBSCAN, Gaussian Mixture Models, Prophet, Temporal Fusion Transformer, N-BEATS, SARIMAX, FP-Growth, Sentence Embeddings + UMAP/HDBSCAN, Two-Tower / ALS, Survival CoxPH, etc.) strictly based on THIS dataset's row count, column count, feature types, cardinality, skewness, missingness, collinearity, and sample values.
- Only reference exact column names that actually appear in the provided profile.
- For every analytical objective in "analyticalObjectives", provide a matching entry in "algorithmRecommendations" with matching objectiveId and objectiveTitle, containing 3-5 ranked algorithms ordered by suitabilityScore (0-100) descending, with exactly ONE algorithm marked isBestChoice: true and matching bestAlgorithmName.
- Order "preprocessingPlan" logically (e.g., deduplication & leakage removal before train/test split, then split before leakage-prone imputation/encoding/scaling/resampling).
- Return strictly valid JSON with no markdown wrappers.`;

function buildAnalysisPrompt(compactJson: string): string {
  return `Analyze this dataset profile and return strictly valid JSON with ALL of the following top-level keys:
{
  "datasetUnderstanding": {
    "summary": string,
    "domain": string,
    "entityGranularity": string,
    "keyObservations": string[]
  },
  "analyticalObjectives": [
    {
      "id": string,
      "title": string,
      "taskType": string,
      "description": string,
      "targetVariable": string | null,
      "relevantFeatures": string[],
      "excludedFeatures": string[],
      "exclusionReason": string,
      "rationale": string
    }
  ],
  "preprocessingPlan": [
    {
      "stepNumber": number,
      "stage": string,
      "targetColumns": string[],
      "action": string,
      "technique": string,
      "rationale": string
    }
  ],
  "algorithmRecommendations": [
    {
      "objectiveId": string,
      "objectiveTitle": string,
      "bestAlgorithmName": string,
      "bestChoiceJustification": string,
      "algorithms": [
        {
          "rank": number,
          "name": string,
          "family": string,
          "suitabilityScore": number,
          "isBestChoice": boolean,
          "fitExplanation": string,
          "pros": string[],
          "cons": string[],
          "keyHyperparameters": string[],
          "evaluationMetrics": string[]
        }
      ]
    }
  ],
  "statisticalTechniques": [
    {
      "name": string,
      "category": string,
      "targetColumns": string[],
      "expectedInsight": string,
      "assumptions": string
    }
  ],
  "businessApplications": [
    {
      "objectiveTitle": string,
      "useCase": string,
      "expectedOutcome": string,
      "businessValue": string,
      "stakeholders": string
    }
  ],
  "limitationsAndRisks": {
    "dataLimitations": string[],
    "modelLimitations": string[],
    "biasAndEthicalRisks": string[],
    "leakageRisks": string[],
    "recommendedAdditionalData": string[]
  }
}

Dataset profile:
${compactJson}`;
}

export async function analyzeDatasetWithGemini(
  profile: DatasetProfile,
): Promise<GeminiAnalysisResult> {
  const profileSummary = buildGeminiSummaryPayload(profile);
  const compactJson = JSON.stringify(profileSummary);
  const prompt = buildAnalysisPrompt(compactJson);

  const parseOrThrow = (rawText: string): GeminiAnalysisResult => {
    const cleaned = stripCodeFences(rawText);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.datasetUnderstanding ||
      !Array.isArray(parsed.analyticalObjectives)
    ) {
      throw new Error('Model response missed required analytical sections.');
    }
    return normalizeAnalysis(parsed);
  };

  try {
    const raw = await generateWithFallback(ANALYSIS_SYSTEM_INSTRUCTION, prompt, true);
    return parseOrThrow(raw);
  } catch (err) {
    // Retry once without responseMimeType if JSON parsing or 400 generationConfig fails
    const isMissingKey =
      err instanceof Error && err.message.includes('Gemini API key is missing');
    const isNon400Http = err instanceof GeminiApiError && err.status !== 400;
    if (isMissingKey || isNon400Http) {
      throw err;
    }

    const fallbackRaw = await generateWithFallback(
      'You are a Principal Data Scientist. Respond with raw valid JSON only.',
      prompt,
      false,
    );
    return parseOrThrow(fallbackRaw);
  }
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

  const safeHistory = Array.isArray(history)
    ? history
        .slice(-8)
        .map(
          (m) =>
            `${m.role === 'assistant' ? 'Advisor' : 'User'}: ${String(m.content).slice(0, 1200)}`,
        )
        .join('\n')
    : '';

  const prompt = [
    'Dataset Profile Summary:',
    JSON.stringify(profileSummary),
    analysisSummary ? `\nPrevious Advisor Summary:\n${JSON.stringify(analysisSummary)}` : '',
    safeHistory ? `\nRecent Conversation:\n${safeHistory}` : '',
    `\nUser Question: ${question.trim().slice(0, 1500)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const raw = await generateWithFallback(
    'You are a Principal Data Scientist advising the user on their uploaded dataset. Answer concisely, practically, and specifically using the exact column names, statistics, and quality issues in the dataset profile. Do not claim to have trained models; provide guidance only. Return JSON {"answer": "..."}.',
    prompt,
    true,
  );

  try {
    const parsed = JSON.parse(stripCodeFences(raw)) as { answer?: unknown };
    if (typeof parsed.answer === 'string' && parsed.answer.trim()) {
      return parsed.answer.trim();
    }
  } catch {
    // If Gemini returned plain text instead of JSON, return it cleanly
  }
  return raw.trim();
}

export async function fetchAggregatedFinanceTip(
  aggregated: AggregatedBudgetInput,
): Promise<string[]> {
  const safePayload = {
    totalPoolInr: Number(aggregated.totalPool ?? 0),
    spentSoFarInr: Number(aggregated.spentSoFar ?? 0),
    safeToSpendTodayInr: Number(aggregated.safeToSpendToday ?? 0),
    daysLeftInCycle: Number(aggregated.daysLeft ?? 1),
    paceStatus: String(aggregated.paceStatus ?? 'On track').slice(0, 40),
    categoryTotalsInr: Array.isArray(aggregated.categoryTotals)
      ? aggregated.categoryTotals.slice(0, 8).map((c) => ({
          category: String(c.name ?? '').slice(0, 30),
          amountInr: Number(c.value ?? 0),
        }))
      : [],
  };

  const systemInstruction =
    'You are FinMate, a calm student budget helper for Indian college students. Return 1-2 practical, encouraging plain-language tips using INR (₹) as JSON {"tips": ["..."]}. Never mention loans, credit cards, BNPL, investments, stocks, or financial jargon. Keep each tip under 28 words.';
  const userPrompt = `Give 1-2 short, supportive plain-language tips in INR (₹) for an Indian college student based strictly on this aggregated monthly summary:\n${JSON.stringify(safePayload)}`;

  const raw = await generateWithFallback(systemInstruction, userPrompt, true);
  const parsed = JSON.parse(stripCodeFences(raw)) as { tips?: unknown };
  const tips = Array.isArray(parsed.tips)
    ? parsed.tips.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 2)
    : [];

  if (tips.length === 0) {
    throw new Error('Gemini returned empty tips.');
  }
  return tips;
}
