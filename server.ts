import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeOpenAIError } from './server/openaiErrors.ts';
import { openaiServerAdapter } from './server/providers/openaiAdapter.ts';
import {
  clearRuntimeOpenAIKey,
  getActiveOpenAIKey,
  getConfiguredOpenAIModel,
  getOpenAIStatus,
  setRuntimeOpenAIKey,
} from './server/providerStore.ts';
import { summarizeResponse } from './server/summarizationEngine.ts';
import { isSummaryMode } from './server/summarizationTypes.ts';
import type { IncomingChatMessage } from './server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 16_000;
const MAX_SUMMARY_SOURCE_CHARS = 32_000;
const MAX_SUMMARY_QUESTION_CHARS = 2_000;

function sanitizeIncomingMessages(raw: unknown): IncomingChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) {
    return null;
  }
  const messages: IncomingChatMessage[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      return null;
    }
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      return null;
    }
    const trimmed = content.trim();
    if (!trimmed) {
      continue;
    }
    messages.push({
      role,
      content: trimmed.slice(0, MAX_MESSAGE_CHARS),
    });
  }
  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    return null;
  }
  return messages;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Prevent API responses from being cached in browsers or intermediate proxies.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/providers/openai/status', (_req: Request, res: Response) => {
    res.json(getOpenAIStatus());
  });

  app.post('/api/providers/openai/key', async (req: Request, res: Response) => {
    const rawKey = (req.body as { apiKey?: unknown } | undefined)?.apiKey;
    if (typeof rawKey !== 'string') {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'Please provide an OpenAI API key string.',
      });
      return;
    }

    const trimmedKey = rawKey.trim();
    if (trimmedKey.length < 16 || /\s/.test(trimmedKey)) {
      res.status(400).json({
        code: 'INVALID_KEY',
        message:
          'That does not look like a valid OpenAI API key. Check for missing characters or extra spaces.',
      });
      return;
    }

    try {
      await openaiServerAdapter.validateApiKey(trimmedKey);
      const status = setRuntimeOpenAIKey(trimmedKey);
      res.json(status);
    } catch (error) {
      const normalized = normalizeOpenAIError(error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message,
      });
    }
  });

  app.delete('/api/providers/openai/key', (_req: Request, res: Response) => {
    const status = clearRuntimeOpenAIKey();
    res.json(status);
  });

  app.post('/api/chat/openai', async (req: Request, res: Response) => {
    const { apiKey } = getActiveOpenAIKey();
    if (!apiKey) {
      res.status(401).json({
        code: 'MISSING_KEY',
        message:
          'No OpenAI API key is configured. Open Settings to add and validate your key.',
      });
      return;
    }

    const messages = sanitizeIncomingMessages(
      (req.body as { messages?: unknown } | undefined)?.messages
    );
    if (!messages) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'Please submit a non-empty question with valid conversation history.',
      });
      return;
    }

    const model = getConfiguredOpenAIModel();

    try {
      const responsePayload = await openaiServerAdapter.generateResponse({
        apiKey,
        model,
        messages,
      });
      res.json(responsePayload);
    } catch (error) {
      const normalized = normalizeOpenAIError(error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message,
      });
    }
  });

  app.post('/api/summarize', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      question?: unknown;
      originalResponse?: unknown;
      mode?: unknown;
      responseOrigin?: unknown;
    };

    const originalResponse =
      typeof body.originalResponse === 'string' ? body.originalResponse.trim() : '';
    if (!originalResponse) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'A non-empty original response is required for summarization.',
      });
      return;
    }

    if (originalResponse.length > MAX_SUMMARY_SOURCE_CHARS) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'The original response exceeds the maximum length supported for summarization.',
      });
      return;
    }

    if (!isSummaryMode(body.mode)) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'Unsupported summary mode requested.',
      });
      return;
    }

    const question =
      typeof body.question === 'string'
        ? body.question.trim().slice(0, MAX_SUMMARY_QUESTION_CHARS)
        : undefined;

    const responseOrigin =
      body.responseOrigin === 'openai' || body.responseOrigin === 'sample'
        ? body.responseOrigin
        : undefined;

    try {
      const summary = await summarizeResponse({
        question,
        originalResponse,
        mode: body.mode,
        responseOrigin,
      });
      res.json(summary);
    } catch (error) {
      const normalized = normalizeOpenAIError(error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message,
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    // Log startup port only — never credentials or request contents.
    console.log(`AUDIO server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AUDIO server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
