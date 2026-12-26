import type { IncomingMessage } from 'node:http';
import { v4 as uuidv4 } from 'uuid';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { AppConfig } from '../config.js';
import type { ClientWsMessage } from '../types/protocol.js';
import { extractClientIp, hashIpBucket } from '../utils/ip.js';
import { generateDisplayName, parseUserAgent } from '../utils/nameGen.js';
import { PairingManager } from './pairingManager.js';
import { Peer } from './peer.js';
import { RoomManager } from './roomManager.js';

const HEARTBEAT_INTERVAL_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;
const MAX_RELAY_FRAME_BYTES = 128 * 1024;
const PEER_ID_HEADER_BYTES = 36;
const MAX_WS_BUFFERED_BYTES = 4 * 1024 * 1024;

export class SignalingServer {
  private readonly roomManager = new RoomManager();
  private readonly pairingManager = new PairingManager();
  private readonly config: AppConfig;
  private readonly heartbeatTimer: ReturnType<typeof setInterval>;

  constructor(
    private readonly wss: WebSocketServer,
    config: AppConfig
  ) {
    this.config = config;

    this.wss.on('connection', (ws, req) => {
      this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
  }

  public getActivePeerCount(): number {
    return this.roomManager.getActivePeerCount();
  }

  public close(): void {
    clearInterval(this.heartbeatTimer);
    for (const peer of this.roomManager.getAllPeers()) {
      if (peer.pongTimer) {
        clearTimeout(peer.pongTimer);
      }
      peer.ws.terminate();
    }
  }

  private runHeartbeat(): void {
    for (const peer of this.roomManager.getAllPeers()) {
      if (peer.ws.readyState !== WebSocket.OPEN) continue;

      peer.isAlive = false;
      peer.sendJson({ type: 'ping' });

      if (peer.pongTimer) {
        clearTimeout(peer.pongTimer);
      }
      peer.pongTimer = setTimeout(() => {
        if (!peer.isAlive && peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.terminate();
        }
      }, PONG_TIMEOUT_MS);
    }
  }

  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    const clientIp = extractClientIp(req, this.config.trustProxy);
    const ipHash = hashIpBucket(clientIp);
    const ua = req.headers['user-agent'];
    const deviceInfo = parseUserAgent(
      Array.isArray(ua) ? ua[0] : ua
    );

    const peerId = uuidv4();
    const peer = new Peer({
      id: peerId,
      displayName: generateDisplayName(),
      deviceName: deviceInfo.deviceName,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      deviceType: deviceInfo.deviceType,
      ipHash,
      ws,
    });

    this.roomManager.addPeer(peer);

    // Send initial identity to the connected peer
    peer.sendJson({
      type: 'display-name',
      peerId: peer.id,
      displayName: peer.displayName,
      deviceName: peer.deviceName,
      os: peer.os,
      browser: peer.browser,
      deviceType: peer.deviceType,
    });

    // Send current visible peers and notify existing visible peers
    this.syncVisibilityForPeer(peer);

    ws.on('message', (data, isBinary) => {
      peer.isAlive = true;
      peer.lastSeen = Date.now();
      if (peer.pongTimer) {
        clearTimeout(peer.pongTimer);
        peer.pongTimer = null;
      }

      if (isBinary) {
        this.handleBinaryRelay(peer, data);
      } else {
        this.handleTextMessage(peer, data);
      }
    });

    ws.on('close', () => {
      this.handleDisconnect(peer);
    });

    ws.on('error', () => {
      this.handleDisconnect(peer);
    });
  }

  private handleDisconnect(peer: Peer): void {
    if (peer.pongTimer) {
      clearTimeout(peer.pongTimer);
      peer.pongTimer = null;
    }

    const visibleBefore = this.roomManager.getVisiblePeersFor(peer.id);
    const removed = this.roomManager.removePeer(peer.id);
    if (!removed) return;

    this.pairingManager.cleanupPeer(peer.id);

    for (const other of visibleBefore) {
      const target = this.roomManager.getPeer(other.id);
      if (target) {
        target.sendJson({ type: 'peer-left', peerId: peer.id });
      }
    }
  }

  private handleBinaryRelay(sender: Peer, data: RawData): void {
    if (!this.config.wsFallbackEnabled) return;

    const buffer = Array.isArray(data)
      ? Buffer.concat(data)
      : Buffer.isBuffer(data)
        ? data
        : Buffer.from(data as ArrayBuffer);

    if (
      buffer.length <= PEER_ID_HEADER_BYTES ||
      buffer.length > MAX_RELAY_FRAME_BYTES
    ) {
      return;
    }

    const targetId = buffer
      .subarray(0, PEER_ID_HEADER_BYTES)
      .toString('ascii')
      .trim();

    if (!this.roomManager.canPeersSeeEachOther(sender.id, targetId)) {
      return;
    }

    const target = this.roomManager.getPeer(targetId);
    if (!target || target.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (target.ws.bufferedAmount > MAX_WS_BUFFERED_BYTES) {
      return;
    }

    // Replace 36-byte header with sender.id so receiver knows who sent it
    const outBuffer = Buffer.allocUnsafe(buffer.length);
    Buffer.from(sender.id.padEnd(PEER_ID_HEADER_BYTES, ' '), 'ascii').copy(
      outBuffer,
      0,
      0,
      PEER_ID_HEADER_BYTES
    );
    buffer.copy(outBuffer, PEER_ID_HEADER_BYTES, PEER_ID_HEADER_BYTES);

    target.ws.send(outBuffer, { binary: true });
  }

  private handleTextMessage(peer: Peer, data: RawData): void {
    let message: ClientWsMessage;
    try {
      message = JSON.parse(data.toString('utf-8')) as ClientWsMessage;
    } catch {
      return;
    }

    if (!message || typeof message.type !== 'string') return;

    switch (message.type) {
      case 'pong':
        break;

      case 'hello': {
        let changed = false;
        if (
          typeof message.customDisplayName === 'string' &&
          message.customDisplayName.trim().length > 0
        ) {
          peer.displayName = message.customDisplayName.trim().slice(0, 40);
          changed = true;
        }
        if (Array.isArray(message.pairKeys) && message.pairKeys.length > 0) {
          this.roomManager.registerPairKeys(peer.id, message.pairKeys);
          changed = true;
        }
        if (changed) {
          peer.sendJson({
            type: 'display-name',
            peerId: peer.id,
            displayName: peer.displayName,
            deviceName: peer.deviceName,
            os: peer.os,
            browser: peer.browser,
            deviceType: peer.deviceType,
          });
          this.syncVisibilityForPeer(peer);
        }
        break;
      }

      case 'update-display-name': {
        const nextName =
          typeof message.displayName === 'string'
            ? message.displayName.trim().slice(0, 40)
            : '';
        if (!nextName) return;

        peer.displayName = nextName;
        peer.sendJson({
          type: 'display-name',
          peerId: peer.id,
          displayName: peer.displayName,
          deviceName: peer.deviceName,
          os: peer.os,
          browser: peer.browser,
          deviceType: peer.deviceType,
        });
        this.notifyPeerUpdated(peer);
        break;
      }

      case 'signal': {
        if (!message.targetId) return;
        if (!this.roomManager.canPeersSeeEachOther(peer.id, message.targetId)) {
          return;
        }
        const target = this.roomManager.getPeer(message.targetId);
        if (!target) return;

        target.sendJson({
          type: 'signal',
          senderId: peer.id,
          sdp: message.sdp,
          ice: message.ice,
        });
        break;
      }

      case 'pair-device-initiate': {
        const result = this.pairingManager.initiate(peer.id);
        if (result.ok) {
          peer.sendJson({
            type: 'pair-device-initiated',
            code: result.code,
            expiresAt: result.expiresAt,
          });
        } else {
          peer.sendJson({
            type: 'pair-device-error',
            message: result.error,
          });
        }
        break;
      }

      case 'pair-device-join': {
        const result = this.pairingManager.join(peer.id, message.code ?? '');
        if (!result.ok) {
          peer.sendJson({
            type: 'pair-device-error',
            message: result.error,
          });
          return;
        }

        const initiator = this.roomManager.getPeer(result.initiatorId);
        if (!initiator) {
          peer.sendJson({
            type: 'pair-device-error',
            message: 'Initiating device is no longer connected.',
          });
          return;
        }

        this.roomManager.registerPairKeys(initiator.id, [result.pairKey]);
        this.roomManager.registerPairKeys(peer.id, [result.pairKey]);

        initiator.sendJson({
          type: 'pair-device-joined',
          pairKey: result.pairKey,
          peerId: peer.id,
          peerName: peer.displayName,
        });

        peer.sendJson({
          type: 'pair-device-joined',
          pairKey: result.pairKey,
          peerId: initiator.id,
          peerName: initiator.displayName,
        });

        this.syncVisibilityForPeer(initiator);
        this.syncVisibilityForPeer(peer);
        break;
      }

      case 'pair-device-cancel': {
        this.pairingManager.cancelForPeer(peer.id, message.code);
        break;
      }

      case 'register-pair-keys': {
        if (Array.isArray(message.pairKeys)) {
          this.roomManager.registerPairKeys(peer.id, message.pairKeys);
          this.syncVisibilityForPeer(peer);
        }
        break;
      }

      case 'unpair-device': {
        if (typeof message.pairKey !== 'string' || !message.pairKey) return;
        const previouslyVisible = this.roomManager.getVisiblePeersFor(peer.id);
        this.roomManager.removePairKey(peer.id, message.pairKey);

        // Also remove if any connected peer shared this pairKey?
        // Only remove from the requesting peer; if they are no longer mutually visible, send peer-left.
        this.syncVisibilityAfterLeave(peer, previouslyVisible);
        break;
      }

      case 'join-public-room': {
        const previouslyVisible = this.roomManager.getVisiblePeersFor(peer.id);
        const roomCode = this.roomManager.joinPublicRoom(
          peer.id,
          message.roomCode
        );
        if (!roomCode) {
          peer.sendJson({
            type: 'pair-device-error',
            message: 'Invalid room code. Must be 5 uppercase letters.',
          });
          return;
        }
        peer.sendJson({ type: 'public-room-joined', roomCode });
        this.syncVisibilityAfterLeave(peer, previouslyVisible);
        this.syncVisibilityForPeer(peer);
        break;
      }

      case 'leave-public-room': {
        const previouslyVisible = this.roomManager.getVisiblePeersFor(peer.id);
        const oldRoom = this.roomManager.leavePublicRoom(peer.id);
        if (oldRoom) {
          peer.sendJson({ type: 'public-room-left', roomCode: oldRoom });
          this.syncVisibilityAfterLeave(peer, previouslyVisible);
        }
        break;
      }

      case 'ws-relay-message': {
        if (!this.config.wsFallbackEnabled) return;
        if (!message.targetId) return;
        if (!this.roomManager.canPeersSeeEachOther(peer.id, message.targetId)) {
          return;
        }
        const target = this.roomManager.getPeer(message.targetId);
        if (!target) return;

        target.sendJson({
          type: 'ws-relay-message',
          senderId: peer.id,
          payload: message.payload,
        });
        break;
      }
    }
  }

  private syncVisibilityForPeer(peer: Peer): void {
    const visiblePeers = this.roomManager.getVisiblePeersFor(peer.id);
    peer.sendJson({ type: 'peers', peers: visiblePeers });

    for (const info of visiblePeers) {
      const target = this.roomManager.getPeer(info.id);
      if (!target) continue;
      const scopesForTarget = this.roomManager.getSharedScopes(target, peer);
      if (scopesForTarget.length > 0) {
        target.sendJson({
          type: 'peer-joined',
          peer: peer.toPeerInfo(scopesForTarget),
        });
      }
    }
  }

  private notifyPeerUpdated(peer: Peer): void {
    const visiblePeers = this.roomManager.getVisiblePeersFor(peer.id);
    for (const info of visiblePeers) {
      const target = this.roomManager.getPeer(info.id);
      if (!target) continue;
      const scopesForTarget = this.roomManager.getSharedScopes(target, peer);
      if (scopesForTarget.length > 0) {
        target.sendJson({
          type: 'peer-joined',
          peer: peer.toPeerInfo(scopesForTarget),
        });
      }
    }
  }

  private syncVisibilityAfterLeave(
    peer: Peer,
    previouslyVisible: { id: string }[]
  ): void {
    const nowVisible = this.roomManager.getVisiblePeersFor(peer.id);
    const nowVisibleSet = new Set(nowVisible.map((p) => p.id));

    peer.sendJson({ type: 'peers', peers: nowVisible });

    for (const prev of previouslyVisible) {
      const target = this.roomManager.getPeer(prev.id);
      if (!target) continue;
      if (!nowVisibleSet.has(prev.id)) {
        target.sendJson({ type: 'peer-left', peerId: peer.id });
      } else {
        const scopesForTarget = this.roomManager.getSharedScopes(target, peer);
        target.sendJson({
          type: 'peer-joined',
          peer: peer.toPeerInfo(scopesForTarget),
        });
      }
    }
  }
}
