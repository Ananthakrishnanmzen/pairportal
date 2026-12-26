import { WebSocket } from 'ws';
import type {
  DeviceType,
  DiscoveryScope,
  PeerInfo,
  ServerWsMessage,
} from '../types/protocol.js';

export interface PeerInit {
  id: string;
  displayName: string;
  deviceName: string;
  os: string;
  browser: string;
  deviceType: DeviceType;
  ipHash: string;
  ws: WebSocket;
}

export class Peer {
  public readonly id: string;
  public displayName: string;
  public readonly deviceName: string;
  public readonly os: string;
  public readonly browser: string;
  public readonly deviceType: DeviceType;
  public readonly ipHash: string;
  public readonly pairKeys: Set<string> = new Set();
  public publicRoom: string | null = null;
  public readonly ws: WebSocket;
  public isAlive = true;
  public lastSeen: number = Date.now();
  public pongTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(init: PeerInit) {
    this.id = init.id;
    this.displayName = init.displayName;
    this.deviceName = init.deviceName;
    this.os = init.os;
    this.browser = init.browser;
    this.deviceType = init.deviceType;
    this.ipHash = init.ipHash;
    this.ws = init.ws;
  }

  public sendJson(message: ServerWsMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  public toPeerInfo(scopes: DiscoveryScope[]): PeerInfo {
    const primaryScope = Peer.resolvePrimaryScope(scopes);
    return {
      id: this.id,
      displayName: this.displayName,
      deviceName: this.deviceName,
      os: this.os,
      browser: this.browser,
      deviceType: this.deviceType,
      scopes,
      primaryScope,
    };
  }

  public static resolvePrimaryScope(scopes: DiscoveryScope[]): DiscoveryScope {
    if (scopes.includes('paired')) return 'paired';
    if (scopes.includes('public-room')) return 'public-room';
    return 'ip';
  }
}
