import { mapGeminiError, runFinanceTip, verifyBearerToken } from './_gemini.js';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    await verifyBearerToken(req.headers.authorization);
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
      aggregated?: {
        totalPool?: number;
        spentSoFar?: number;
        safeToSpendToday?: number;
        daysLeft?: number;
        paceStatus?: string;
        categoryTotals?: Array<{ name: string; value: number }>;
      };
    };
    const tips = await runFinanceTip(body?.aggregated ?? {});
    res.status(200).json({ tips });
  } catch (error) {
    console.error('Error in /api/finance-tip:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
}
