import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json not found.');
  }
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
  if (!raw.projectId || raw.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is missing or unconfigured.');
  }
  return raw.projectId;
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseProjectId });

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface AuthenticatedRequest extends Request {
  userUid?: string;
  userEmail?: string;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.userUid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    datasetUnderstanding: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING, description: 'Plain-English summary of what the dataset represents.' },
        domain: { type: Type.STRING, description: 'Inferred industry or subject domain.' },
        entityGranularity: { type: Type.STRING, description: 'What each row represents (e.g., customer, transaction, sensor reading).' },
        keyObservations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '3-5 concrete observations derived from the schema, types, and sample values.',
        },
      },
      required: ['summary', 'domain', 'entityGranularity', 'keyObservations'],
    },
    analyticalObjectives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short identifier such as obj_1, obj_2.' },
          title: { type: Type.STRING, description: 'Clear objective title.' },
          taskType: { type: Type.STRING, description: 'ML or analytical paradigm.' },
          description: { type: Type.STRING, description: 'What this objective accomplishes for this dataset.' },
          targetVariable: { type: Type.STRING, nullable: true, description: 'Suggested target column name if supervised, or null if unsupervised.' },
          relevantFeatures: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          excludedFeatures: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          exclusionReason: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'taskType',
          'description',
          'targetVariable',
          'relevantFeatures',
          'excludedFeatures',
          'exclusionReason',
          'rationale',
        ],
      },
    },
    preprocessingPlan: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          stage: { type: Type.STRING },
          targetColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          action: { type: Type.STRING },
          technique: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: ['stepNumber', 'stage', 'targetColumns', 'action', 'technique', 'rationale'],
      },
    },
    algorithmRecommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          objectiveId: { type: Type.STRING },
          objectiveTitle: { type: Type.STRING },
          bestAlgorithmName: { type: Type.STRING },
          bestChoiceJustification: { type: Type.STRING },
          algorithms: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rank: { type: Type.INTEGER },
                name: { type: Type.STRING },
                family: { type: Type.STRING },
                suitabilityScore: { type: Type.INTEGER },
                isBestChoice: { type: Type.BOOLEAN },
                fitExplanation: { type: Type.STRING },
                pros: { type: Type.ARRAY, items: { type: Type.STRING } },
                cons: { type: Type.ARRAY, items: { type: Type.STRING } },
                keyHyperparameters: { type: Type.ARRAY, items: { type: Type.STRING } },
                evaluationMetrics: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'rank',
                'name',
                'family',
                'suitabilityScore',
                'isBestChoice',
                'fitExplanation',
                'pros',
                'cons',
                'keyHyperparameters',
                'evaluationMetrics',
              ],
            },
          },
        },
        required: [
          'objectiveId',
          'objectiveTitle',
          'bestAlgorithmName',
          'bestChoiceJustification',
          'algorithms',
        ],
      },
    },
    statisticalTechniques: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: { type: Type.STRING },
          targetColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          expectedInsight: { type: Type.STRING },
          assumptions: { type: Type.STRING },
        },
        required: ['name', 'category', 'targetColumns', 'expectedInsight', 'assumptions'],
      },
    },
    businessApplications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          objectiveTitle: { type: Type.STRING },
          useCase: { type: Type.STRING },
          expectedOutcome: { type: Type.STRING },
          businessValue: { type: Type.STRING },
          stakeholders: { type: Type.STRING },
        },
        required: ['objectiveTitle', 'useCase', 'expectedOutcome', 'businessValue', 'stakeholders'],
      },
    },
    limitationsAndRisks: {
      type: Type.OBJECT,
      properties: {
        dataLimitations: { type: Type.ARRAY, items: { type: Type.STRING } },
        modelLimitations: { type: Type.ARRAY, items: { type: Type.STRING } },
        biasAndEthicalRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
        leakageRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
        recommendedAdditionalData: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        'dataLimitations',
        'modelLimitations',
        'biasAndEthicalRisks',
        'leakageRisks',
        'recommendedAdditionalData',
      ],
    },
  },
  required: [
    'datasetUnderstanding',
    'analyticalObjectives',
    'preprocessingPlan',
    'algorithmRecommendations',
    'statisticalTechniques',
    'businessApplications',
    'limitationsAndRisks',
  ],
};

const ANALYSIS_SYSTEM_INSTRUCTION = `You are a Principal Data Scientist and Machine Learning Architect.
You will receive a compact JSON profile of a newly uploaded dataset including schema, inferred column types, summary statistics, correlations, detected data quality issues, and ~20 representative sample rows.

Your task is to analyze THIS SPECIFIC dataset from first principles and generate dynamic, deeply tailored recommendations.
Rules:
- Never use generic boilerplate or restrict recommendations to a fixed list of algorithms. Choose modern and classical algorithms (e.g., LightGBM, CatBoost, XGBoost, TabPFN, ElasticNet, Logistic Regression, Generalized Additive Models, Isolation Forest, HDBSCAN, Gaussian Mixture Models, Prophet, Temporal Fusion Transformer, N-BEATS, SARIMAX, FP-Growth, Sentence Embeddings + UMAP/HDBSCAN, Two-Tower / ALS, Survival CoxPH, etc.) strictly based on THIS dataset's row count, column count, feature types, cardinality, skewness, missingness, collinearity, and sample values.
- Only reference exact column names that actually appear in the provided profile.
- For every analytical objective you identify in "analyticalObjectives", provide a matching entry in "algorithmRecommendations" with matching objectiveId and objectiveTitle, containing 3-5 ranked algorithms ordered by suitabilityScore (0-100) descending, with exactly ONE algorithm marked isBestChoice: true and matching bestAlgorithmName.
- Order "preprocessingPlan" logically (e.g., deduplication & leakage removal before train/test split, then split before leakage-prone imputation/encoding/scaling/resampling).
- Be realistic and candid in "limitationsAndRisks" about sample size, potential leakage, class imbalance, ethical/bias pitfalls, and missing signals.
- Respond strictly in valid JSON matching the configured responseSchema.`;

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      if (
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('not configured')
      ) {
        throw error;
      }
      if (attempt < maxRetries) {
        const delayMs = 700 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: `Gemini analysis failed: ${raw}`,
  };
}

function stripMarkdownFences(rawText: string): string {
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

function toStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.map((item) => String(item)) : [];
}

function normalizeAnalysisPayload(raw: Record<string, unknown>) {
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/analyze', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { profileSummary } = req.body as { profileSummary?: unknown };
      if (
        !profileSummary ||
        typeof profileSummary !== 'object' ||
        !Array.isArray((profileSummary as { columns?: unknown }).columns)
      ) {
        res.status(400).json({ error: 'Invalid dataset profile summary payload.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `Analyze the following dataset profile summary and produce complete, dataset-specific recommendations covering all required sections:\n\n${JSON.stringify(profileSummary)}`;

      const parseAnalysis = (rawText: string) => {
        const parsed = JSON.parse(stripMarkdownFences(rawText)) as Record<string, unknown>;
        if (!parsed.datasetUnderstanding || !Array.isArray(parsed.analyticalObjectives)) {
          throw new Error('Model response missed required analytical sections.');
        }
        return normalizeAnalysisPayload(parsed);
      };

      let analysis;
      try {
        analysis = await callWithRetry(async () => {
          const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
            config: {
              systemInstruction: ANALYSIS_SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: ANALYSIS_RESPONSE_SCHEMA,
            },
          });

          const rawText = (response.text ?? '').trim();
          if (!rawText) {
            throw new Error('Model returned an empty response.');
          }
          return parseAnalysis(rawText);
        }, 2);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('not configured')
        ) {
          throw primaryErr;
        }
        // Fallback retry without strict responseSchema in case of schema/JSON issues
        const fallbackResp = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: `${ANALYSIS_SYSTEM_INSTRUCTION}\nReturn raw valid JSON only matching the fields datasetUnderstanding, analyticalObjectives, preprocessingPlan, algorithmRecommendations, statisticalTechniques, businessApplications, limitationsAndRisks.`,
            responseMimeType: 'application/json',
          },
        });
        const fallbackText = (fallbackResp.text ?? '').trim();
        if (!fallbackText) {
          throw primaryErr;
        }
        analysis = parseAnalysis(fallbackText);
      }

      res.json({ analysis });
    } catch (error) {
      console.error('Error in /api/analyze:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { profileSummary, analysisSummary, history, question } = req.body as {
        profileSummary?: unknown;
        analysisSummary?: unknown;
        history?: Array<{ role: string; content: string }>;
        question?: string;
      };

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question about your dataset.' });
        return;
      }
      if (!profileSummary || typeof profileSummary !== 'object') {
        res.status(400).json({ error: 'Dataset profile context is required for follow-up questions.' });
        return;
      }

      const ai = getGeminiClient();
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

      const answer = await callWithRetry(async () => {
        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Principal Data Scientist advising the user on their uploaded dataset. Answer concisely, practically, and specifically using the exact column names, statistics, and quality issues in the dataset profile. Do not claim to have trained models; provide guidance only.',
          },
        });

        const text = (response.text ?? '').trim();
        if (!text) {
          throw new Error('Model returned an empty answer.');
        }
        return text;
      }, 1);

      res.json({ answer });
    } catch (error) {
      console.error('Error in /api/chat:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/finance-tip', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { aggregated } = req.body as {
        aggregated?: {
          totalPool?: number;
          spentSoFar?: number;
          safeToSpendToday?: number;
          daysLeft?: number;
          paceStatus?: string;
          categoryTotals?: Array<{ name: string; value: number }>;
        };
      };

      if (!aggregated || typeof aggregated !== 'object') {
        res.status(400).json({ error: 'Aggregated budget summary is required.' });
        return;
      }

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

      const ai = getGeminiClient();
      const response = await callWithRetry(
        () =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Give 1-2 short, supportive plain-language tips in INR (₹) for an Indian college student based strictly on this aggregated monthly summary:\n${JSON.stringify(safePayload)}`,
            config: {
              systemInstruction:
                'You are FinMate, a calm student budget helper for Indian college students. Return 1-2 practical, encouraging plain-language tips using INR (₹). Never mention loans, credit cards, BNPL, investments, stocks, or financial jargon. Keep each tip under 28 words.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  tips: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['tips'],
              },
            },
          }),
        1,
      );

      const parsed = JSON.parse(stripMarkdownFences(response.text ?? '{}')) as {
        tips?: string[];
      };
      const tips = Array.isArray(parsed.tips)
        ? parsed.tips.filter((t) => typeof t === 'string' && t.trim()).slice(0, 2)
        : [];

      if (tips.length === 0) {
        throw new Error('Empty tips returned.');
      }
      res.json({ tips });
    } catch (error) {
      console.error('Error in /api/finance-tip:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
