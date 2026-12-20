import 'dotenv/config';
import express, { type Express, type Request, type Response } from 'express';
import fs from 'fs';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeProviderError } from './server/providerErrors.ts';
import {
  getServerProviderAdapter,
  initializeServerProviders,
} from './server/providers/providerRegistry.ts';
import {
  clearRuntimeProviderKey,
  getActiveProviderKey,
  getAllProviderStatuses,
  getProviderStatus,
  getProviderVendorLabel,
  setRuntimeProviderKey,
  setRuntimeProviderModel,
} from './server/providerStore.ts';
import { summarizeResponse } from './server/summarizationEngine.ts';
import { isSummaryMode } from './server/summarizationTypes.ts';
import { isServerProviderId, type IncomingChatMessage } from './server/types.ts';

function resolveCurrentDir(): string {
  if (typeof __dirname === 'string' && __dirname.length > 0) {
    return __dirname;
  }
  if (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')) {
    return path.dirname(fileURLToPath(import.meta.url));
  }
  return process.cwd();
}

const currentDir = resolveCurrentDir();

export interface StartAudioServerOptions {
  port?: number;
  host?: string;
  isProduction?: boolean;
  staticDir?: string;
  restrictToLoopback?: boolean;
  requireStaticDir?: boolean;
}

export interface RunningAudioServer {
  app: Express;
  server: Server;
  port: number;
  host: string;
  close: () => Promise<void>;
}

const DEFAULT_PORT = Number(process.env.PORT) || 3000;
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

function isLoopbackOriginOrEmpty(originHeader: string | undefined): boolean {
  if (!originHeader) {
    return true;
  }
  try {
    const parsed = new URL(originHeader);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function isLoopbackHostHeader(hostHeader: string | undefined): boolean {
  if (!hostHeader) {
    return true;
  }
  const normalized = hostHeader.trim().toLowerCase();
  const hostname = normalized.startsWith('[')
    ? normalized.slice(0, normalized.indexOf(']') + 1)
    : normalized.split(':')[0];
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]';
}

export async function startAudioServer(
  options: StartAudioServerOptions = {}
): Promise<RunningAudioServer> {
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? '0.0.0.0';
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const distDir = options.staticDir ?? path.resolve(currentDir, 'dist');
  const restrictToLoopback = options.restrictToLoopback ?? false;
  const requireStaticDir = options.requireStaticDir ?? false;

  if (isProduction && requireStaticDir && !fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Missing production frontend assets at ${distDir}. Run npm run build first.`);
  }

  initializeServerProviders();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Prevent API responses from being cached in browsers or intermediate proxies.
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (restrictToLoopback) {
      if (!isLoopbackHostHeader(req.headers.host) || !isLoopbackOriginOrEmpty(req.headers.origin)) {
        res.status(403).json({
          code: 'BAD_REQUEST',
          message: 'Blocked cross-origin request to local AUDIO desktop backend.',
        });
        return;
      }
    }
    next();
  });

  // Lightweight readiness check used by the desktop shell before loading the UI.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: isProduction ? 'production' : 'development',
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // Universal provider status list.
  app.get('/api/providers', (_req: Request, res: Response) => {
    res.json({ providers: getAllProviderStatuses() });
  });

  app.get('/api/providers/:providerId/status', (req: Request, res: Response) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: 'BAD_REQUEST',
        message: 'Unsupported AI provider requested.',
      });
      return;
    }
    res.json(getProviderStatus(providerId));
  });

  app.post('/api/providers/:providerId/key', async (req: Request, res: Response) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: 'BAD_REQUEST',
        message: 'Unsupported AI provider requested.',
      });
      return;
    }

    const adapter = getServerProviderAdapter(providerId);
    const rawKey = (req.body as { apiKey?: unknown } | undefined)?.apiKey;
    if (typeof rawKey !== 'string') {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: `Please provide a ${adapter.vendor} API key string.`,
      });
      return;
    }

    const trimmedKey = rawKey.trim();
    if (trimmedKey.length < 16 || /\s/.test(trimmedKey)) {
      res.status(400).json({
        code: 'INVALID_KEY',
        message: `That does not look like a valid ${adapter.vendor} API key. Check for missing characters or extra spaces.`,
      });
      return;
    }

    try {
      await adapter.validateApiKey(trimmedKey);
      const status = setRuntimeProviderKey(providerId, trimmedKey);
      res.json(status);
    } catch (error) {
      const normalized = adapter.normalizeError(error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message,
      });
    }
  });

  app.delete('/api/providers/:providerId/key', (req: Request, res: Response) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: 'BAD_REQUEST',
        message: 'Unsupported AI provider requested.',
      });
      return;
    }
    res.json(clearRuntimeProviderKey(providerId));
  });

  app.put('/api/providers/:providerId/model', (req: Request, res: Response) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: 'BAD_REQUEST',
        message: 'Unsupported AI provider requested.',
      });
      return;
    }

    const rawModel = (req.body as { model?: unknown } | undefined)?.model;
    if (typeof rawModel !== 'string' || !rawModel.trim()) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'Please provide a valid model identifier.',
      });
      return;
    }

    const updated = setRuntimeProviderModel(providerId, rawModel);
    if (!updated) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: `That model is not in the supported list for ${getProviderVendorLabel(providerId)}.`,
      });
      return;
    }

    res.json(updated);
  });

  // Universal provider chat endpoint (serves /api/chat/openai, /api/chat/anthropic, and /api/chat/xai).
  app.post('/api/chat/:providerId', async (req: Request, res: Response) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: 'BAD_REQUEST',
        message: 'Unsupported AI provider requested.',
      });
      return;
    }

    const adapter = getServerProviderAdapter(providerId);
    const { apiKey } = getActiveProviderKey(providerId);
    if (!apiKey) {
      res.status(401).json({
        code: 'MISSING_KEY',
        message: `No ${adapter.vendor} API key is configured. Open Settings to add and validate your key.`,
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

    const model = adapter.getModel();

    try {
      const responsePayload = await adapter.generateResponse({
        apiKey,
        model,
        messages,
      });
      res.json(responsePayload);
    } catch (error) {
      const normalized = adapter.normalizeError(error);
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
      isServerProviderId(body.responseOrigin) || body.responseOrigin === 'sample'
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
      const label =
        responseOrigin && isServerProviderId(responseOrigin)
          ? getProviderVendorLabel(responseOrigin)
          : 'OpenAI';
      const normalized = normalizeProviderError(label, error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message,
      });
    }
  });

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

  return new Promise<RunningAudioServer>((resolve, reject) => {
    const server = app.listen(port, host, () => {
      const addr = server.address() as AddressInfo | null;
      const boundPort = addr?.port ?? port;
      // Log startup port only — never credentials or request contents.
      console.log(`AUDIO server listening on http://${host === '0.0.0.0' ? 'localhost' : host}:${boundPort}`);
      resolve({
        app,
        server,
        port: boundPort,
        host,
        close: () =>
          new Promise<void>((closeResolve) => {
            server.closeAllConnections?.();
            server.close(() => closeResolve());
          }),
      });
    });
    server.on('error', reject);
  });
}

function isDirectCliExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  if (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')) {
    return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
  }
  return false;
}

if (isDirectCliExecution()) {
  startAudioServer().catch((err) => {
    console.error('Failed to start AUDIO server:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
}
