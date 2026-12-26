import type { IceConfigResponse } from '../types/protocol';

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:3001';
export const API_URL = trimTrailingSlash(rawApiUrl);

function resolveWsUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit && explicit.trim().length > 0) {
    return trimTrailingSlash(explicit.trim());
  }
  const wsBase = API_URL.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/ws`;
}

export const WS_URL = resolveWsUrl();

const DEFAULT_ICE_CONFIG: IceConfigResponse = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
  ],
  wsFallbackEnabled: true,
};

export async function fetchIceConfig(): Promise<IceConfigResponse> {
  try {
    const res = await fetch(`${API_URL}/api/ice-config`, {
      method: 'GET',
      credentials: 'omit',
    });
    if (!res.ok) {
      return DEFAULT_ICE_CONFIG;
    }
    const data = (await res.json()) as IceConfigResponse;
    if (!Array.isArray(data.iceServers)) {
      return DEFAULT_ICE_CONFIG;
    }
    return data;
  } catch {
    return DEFAULT_ICE_CONFIG;
  }
}
