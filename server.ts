import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fundamentalsHandler from './api/fundamentals.ts';
import logoHandler from './api/logo.ts';
import quoteHandler from './api/quote.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Yahoo Finance zero-key quote proxy matching Vercel api/quote.ts
app.get('/api/quote', async (req, res) => {
  await quoteHandler(
    {
      method: req.method,
      query: req.query as Record<string, string | string[] | undefined>,
    },
    {
      status: (code: number) => {
        res.status(code);
        return {
          status: () => {
            throw new Error('Nested status call not supported');
          },
          json: (body: unknown) => res.json(body),
          setHeader: (name: string, value: string) => res.setHeader(name, value),
          end: () => res.end(),
        };
      },
      json: (body: unknown) => res.json(body),
      setHeader: (name: string, value: string) => res.setHeader(name, value),
      end: () => res.end(),
    }
  );
});

app.options('/api/quote', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.status(204).end();
});

// Zero-key official stock logo proxy matching Vercel api/logo.ts
app.get('/api/logo', async (req, res) => {
  await logoHandler(
    {
      method: req.method,
      query: req.query as Record<string, string | string[] | undefined>,
    },
    {
      status: (code: number) => {
        res.status(code);
        return {
          status: () => {
            throw new Error('Nested status call not supported');
          },
          send: (body: Buffer | string) => res.send(body),
          json: (body: unknown) => res.json(body),
          setHeader: (name: string, value: string) => res.setHeader(name, value),
          end: () => res.end(),
        };
      },
      send: (body: Buffer | string) => res.send(body),
      json: (body: unknown) => res.json(body),
      setHeader: (name: string, value: string) => res.setHeader(name, value),
      end: () => res.end(),
    }
  );
});

app.options('/api/logo', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.status(204).end();
});

// Zero-key Market Cap & Enterprise Value (Company Value) batch proxy matching Vercel api/fundamentals.ts
app.get('/api/fundamentals', async (req, res) => {
  await fundamentalsHandler(
    {
      method: req.method,
      query: req.query as Record<string, string | string[] | undefined>,
    },
    {
      status: (code: number) => {
        res.status(code);
        return {
          status: () => {
            throw new Error('Nested status call not supported');
          },
          json: (body: unknown) => res.json(body),
          setHeader: (name: string, value: string) => res.setHeader(name, value),
          end: () => res.end(),
        };
      },
      json: (body: unknown) => res.json(body),
      setHeader: (name: string, value: string) => res.setHeader(name, value),
      end: () => res.end(),
    }
  );
});

app.options('/api/fundamentals', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.status(204).end();
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`XFUND telemetry server listening on http://localhost:${PORT}`);
  });
}

start();
