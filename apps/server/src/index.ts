import cors from 'cors';
import express, { type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { WebSocketServer, type RawData } from 'ws';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  WS_PATH: z.string().default('/ws'),
  CDP_ENDPOINT: z.string().url().optional()
});

const env = envSchema.parse(process.env);
const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'server', ts: new Date().toISOString() });
});

app.post('/api/session', (_req: Request, res: Response) => {
  const sessionId = randomUUID();
  res.status(201).json({
    sessionId,
    wsPath: env.WS_PATH,
    createdAt: new Date().toISOString()
  });
});

app.get('/api/cdp-status', async (_req: Request, res: Response) => {
  if (!env.CDP_ENDPOINT) {
    res.json({ mode: 'disabled', connected: false, reason: 'CDP_ENDPOINT not configured' });
    return;
  }

  try {
    const browser = await chromium.connectOverCDP(env.CDP_ENDPOINT);
    await browser.close();
    res.json({ mode: 'external-cdp', connected: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    res.status(503).json({ mode: 'external-cdp', connected: false, reason: message });
  }
});

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', (socket) => {
  socket.send(
    JSON.stringify({
      type: 'Connected',
      ts: new Date().toISOString(),
      message: 'ws channel ready'
    })
  );

  socket.on('message', (payload: RawData) => {
    socket.send(
      JSON.stringify({
        type: 'Echo',
        payload: payload.toString(),
        ts: new Date().toISOString()
      })
    );
  });
});

server.on('upgrade', (request, socket, head) => {
  if (request.url !== env.WS_PATH) {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

server.listen(env.PORT, () => {
  console.log(`[server] http://localhost:${env.PORT}`);
  console.log(`[server] ws://localhost:${env.PORT}${env.WS_PATH}`);
});
