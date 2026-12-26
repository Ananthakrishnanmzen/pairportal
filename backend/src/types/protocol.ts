export type DiscoveryScope = 'ip' | 'paired' | 'public-room';

export type DeviceType = 'desktop' | 'mobile' | 'tablet';

export interface PeerInfo {
  id: string;
  displayName: string;
  deviceName: string;
  os: string;
  browser: string;
  deviceType: DeviceType;
  scopes: DiscoveryScope[];
  primaryScope: DiscoveryScope;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfigResponse {
  iceServers: IceServerConfig[];
  wsFallbackEnabled: boolean;
}

export interface HealthResponse {
  status: 'ok';
  uptime: number;
  activePeers: number;
  wsFallbackEnabled: boolean;
}

export interface RTCSessionDescriptionPayload {
  type: 'offer' | 'answer' | 'pranswer' | 'rollback';
  sdp?: string;
}

export interface RTCIceCandidatePayload {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

// Client -> Server WebSocket Messages
export type ClientWsMessage =
  | {
      type: 'hello';
      peerId?: string;
      customDisplayName?: string;
      pairKeys?: string[];
    }
  | {
      type: 'update-display-name';
      displayName: string;
    }
  | {
      type: 'signal';
      targetId: string;
      sdp?: RTCSessionDescriptionPayload;
      ice?: RTCIceCandidatePayload;
    }
  | {
      type: 'pair-device-initiate';
    }
  | {
      type: 'pair-device-join';
      code: string;
    }
  | {
      type: 'pair-device-cancel';
      code?: string;
    }
  | {
      type: 'register-pair-keys';
      pairKeys: string[];
    }
  | {
      type: 'unpair-device';
      pairKey: string;
    }
  | {
      type: 'join-public-room';
      roomCode?: string;
    }
  | {
      type: 'leave-public-room';
    }
  | {
      type: 'ws-relay-message';
      targetId: string;
      payload: unknown;
    }
  | {
      type: 'pong';
    };

// Server -> Client WebSocket Messages
export type ServerWsMessage =
  | {
      type: 'display-name';
      peerId: string;
      displayName: string;
      deviceName: string;
      os: string;
      browser: string;
      deviceType: DeviceType;
    }
  | {
      type: 'peers';
      peers: PeerInfo[];
    }
  | {
      type: 'peer-joined';
      peer: PeerInfo;
    }
  | {
      type: 'peer-left';
      peerId: string;
    }
  | {
      type: 'signal';
      senderId: string;
      sdp?: RTCSessionDescriptionPayload;
      ice?: RTCIceCandidatePayload;
    }
  | {
      type: 'pair-device-initiated';
      code: string;
      expiresAt: number;
    }
  | {
      type: 'pair-device-joined';
      pairKey: string;
      peerId: string;
      peerName: string;
    }
  | {
      type: 'pair-device-error';
      message: string;
    }
  | {
      type: 'public-room-joined';
      roomCode: string;
    }
  | {
      type: 'public-room-left';
      roomCode: string;
    }
  | {
      type: 'ws-relay-message';
      senderId: string;
      payload: unknown;
    }
  | {
      type: 'ping';
    };
