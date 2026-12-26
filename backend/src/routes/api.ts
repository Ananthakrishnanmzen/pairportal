import { Router } from 'express';
import type { AppConfig } from '../config.js';
import type {
  HealthResponse,
  IceConfigResponse,
  IceServerConfig,
} from '../types/protocol.js';

export function createApiRouter(
  config: AppConfig,
  getActivePeers: () => number
): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const payload: HealthResponse = {
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      activePeers: getActivePeers(),
      wsFallbackEnabled: config.wsFallbackEnabled,
    };
    res.json(payload);
  });

  router.get('/ice-config', (_req, res) => {
    const iceServers: IceServerConfig[] = [
      {
        urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
        ],
      },
    ];

    if (config.turnUrl && config.turnUsername && config.turnCredential) {
      iceServers.push({
        urls: config.turnUrl,
        username: config.turnUsername,
        credential: config.turnCredential,
      });
    }

    const payload: IceConfigResponse = {
      iceServers,
      wsFallbackEnabled: config.wsFallbackEnabled,
    };
    res.json(payload);
  });

  return router;
}
