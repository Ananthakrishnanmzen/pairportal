import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  port: number;
  corsOrigins: string[] | '*';
  trustProxy: boolean;
  wsFallbackEnabled: boolean;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}

function parseCorsOrigins(raw: string | undefined): string[] | '*' {
  if (!raw || raw.trim() === '') {
    return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }
  if (raw.trim() === '*') {
    return '*';
  }
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function loadConfig(): AppConfig {
  const port = Number.parseInt(process.env.PORT ?? '3001', 10);
  const trustProxy = (process.env.TRUST_PROXY ?? 'true').toLowerCase() !== 'false';
  const wsFallbackEnabled =
    (process.env.WS_FALLBACK_ENABLED ?? 'true').toLowerCase() !== 'false';

  return {
    port: Number.isNaN(port) ? 3001 : port,
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
    trustProxy,
    wsFallbackEnabled,
    turnUrl: process.env.TURN_URL?.trim() || undefined,
    turnUsername: process.env.TURN_USERNAME?.trim() || undefined,
    turnCredential: process.env.TURN_CREDENTIAL?.trim() || undefined,
  };
}
