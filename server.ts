import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import derivAccountsHandler from './netlify/functions/deriv-accounts.mjs';
import derivOtpHandler from './netlify/functions/deriv-otp.mjs';
import sessionHandler from './netlify/functions/session.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type NetlifyFn = (event: {
  httpMethod: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}) => Promise<
  | {
      statusCode: number;
      headers?: Record<string, string>;
      body: string;
    }
  | globalThis.Response
>;

function adaptNetlifyFunction(fn: NetlifyFn) {
  return async (req: Request, res: Response) => {
    try {
      const bodyStr =
        req.body === undefined || req.body === null
          ? ''
          : typeof req.body === 'string'
            ? req.body
            : JSON.stringify(req.body);

      const result = await fn({
        httpMethod: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
        body: bodyStr,
      });

      if (typeof globalThis.Response !== 'undefined' && result instanceof globalThis.Response) {
        const text = await result.text();
        res.status(result.status);
        result.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        res.send(text);
        return;
      }

      const legacyResult = result as {
        statusCode: number;
        headers?: Record<string, string>;
        body: string;
      };
      if (legacyResult.headers) {
        for (const [k, v] of Object.entries(legacyResult.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(legacyResult.statusCode).send(legacyResult.body);
    } catch {
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.all('/api/session', adaptNetlifyFunction(sessionHandler as NetlifyFn));
  app.all('/api/deriv-accounts', adaptNetlifyFunction(derivAccountsHandler as NetlifyFn));
  app.all('/api/deriv-otp', adaptNetlifyFunction(derivOtpHandler as NetlifyFn));

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Studionn88 server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
