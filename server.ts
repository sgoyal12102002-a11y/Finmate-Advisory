import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  mapGeminiError,
  runAnalyzeDataset,
  runChatFollowUp,
  runFinanceTip,
  verifyBearerToken,
} from './api/_gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

interface AuthenticatedRequest extends Request {
  userUid?: string;
  userEmail?: string;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const decoded = await verifyBearerToken(req.headers.authorization);
    req.userUid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (error) {
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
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
      const analysis = await runAnalyzeDataset(profileSummary);
      res.json({ analysis });
    } catch (error) {
      console.error('Error in /api/analyze:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as {
        profileSummary?: unknown;
        analysisSummary?: unknown;
        history?: Array<{ role: string; content: string }>;
        question?: string;
      };
      const answer = await runChatFollowUp(body ?? {});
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
      const tips = await runFinanceTip(aggregated ?? {});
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
