import http from 'node:http';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { WebSocketServer } from 'ws';
import { loadConfig, type AppConfig } from './config.js';
import { SignalingServer } from './core/signalingServer.js';
import { createApiRouter } from './routes/api.js';

export interface ServerInstance {
  app: express.Express;
  server: http.Server;
  wss: WebSocketServer;
  signalingServer: SignalingServer;
  close: () => Promise<void>;
}

function isOriginAllowed(
  origin: string | undefined,
  corsOrigins: string[] | '*'
): boolean {
  if (corsOrigins === '*') return true;
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  return corsOrigins.includes(normalized);
}

export function createPairPortalServer(customConfig?: AppConfig): ServerInstance {
  const config = customConfig ?? loadConfig();
  const app = express();

  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }

  const helmetMiddleware =
    typeof helmet === 'function'
      ? (
          helmet as unknown as (opts?: {
            crossOriginResourcePolicy?: { policy: string };
          }) => express.RequestHandler
        )({ crossOriginResourcePolicy: { policy: 'cross-origin' } })
      : (
          helmet as unknown as {
            default: (opts?: {
              crossOriginResourcePolicy?: { policy: string };
            }) => express.RequestHandler;
          }
        ).default({ crossOriginResourcePolicy: { policy: 'cross-origin' } });
  app.use(helmetMiddleware);
  app.use(
    cors({
      origin: (origin, callback) => {
        callback(null, isOriginAllowed(origin, config.corsOrigins));
      },
      credentials: true,
    })
  );
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });

  const signalingServer = new SignalingServer(wss, config);

  app.use(
    '/api',
    createApiRouter(config, () => signalingServer.getActivePeerCount())
  );

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const origin = request.headers.origin;
    if (!isOriginAllowed(origin, config.corsOrigins)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  const close = () =>
    new Promise<void>((resolve) => {
      signalingServer.close();
      wss.close(() => {
        server.close(() => resolve());
      });
    });

  return { app, server, wss, signalingServer, close };
}

if (process.env.VITEST !== 'true' && process.env.VERCEL !== '1') {
  const config = loadConfig();
  const instance = createPairPortalServer(config);

  instance.server.listen(config.port, () => {
    console.log(`PairPortal signaling server listening on port ${config.port}`);
  });

  const shutdown = async () => {
    console.log('Shutting down PairPortal signaling server...');
    await instance.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
