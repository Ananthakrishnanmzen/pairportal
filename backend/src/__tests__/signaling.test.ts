import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createPairPortalServer, type ServerInstance } from '../index.js';
import type { ServerWsMessage } from '../types/protocol.js';

interface TestClient {
  ws: WebSocket;
  messages: ServerWsMessage[];
  waitFor: (
    predicate: (msg: ServerWsMessage) => boolean,
    timeoutMs?: number
  ) => Promise<ServerWsMessage>;
  send: (payload: unknown) => void;
}

function connectClient(
  port: number,
  forwardedIp?: string
): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {};
    if (forwardedIp) {
      headers['x-forwarded-for'] = forwardedIp;
    }

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    const messages: ServerWsMessage[] = [];
    const waiters: Array<{
      predicate: (msg: ServerWsMessage) => boolean;
      resolve: (msg: ServerWsMessage) => void;
    }> = [];

    ws.on('message', (raw, isBinary) => {
      if (isBinary) return;
      const msg = JSON.parse(raw.toString('utf-8')) as ServerWsMessage;
      messages.push(msg);

      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].predicate(msg)) {
          const w = waiters.splice(i, 1)[0];
          w.resolve(msg);
        }
      }
    });

    ws.on('open', () => {
      resolve({
        ws,
        messages,
        waitFor: (predicate, timeoutMs = 3000) => {
          const existing = messages.find(predicate);
          if (existing) return Promise.resolve(existing);

          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              rej(new Error('Timed out waiting for WebSocket message'));
            }, timeoutMs);

            waiters.push({
              predicate,
              resolve: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
        send: (payload) => ws.send(JSON.stringify(payload)),
      });
    });

    ws.on('error', reject);
  });
}

describe('SignalingServer Integration Tests', () => {
  let instance: ServerInstance;
  let port: number;
  const openClients: WebSocket[] = [];

  beforeEach(async () => {
    instance = createPairPortalServer({
      port: 0,
      corsOrigins: '*',
      trustProxy: true,
      wsFallbackEnabled: true,
    });

    await new Promise<void>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => resolve());
    });
    port = (instance.server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const ws of openClients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    }
    openClients.length = 0;
    await instance.close();
  });

  it('discovers peers on the same Local LAN and forwards SDP/ICE signals', async () => {
    const c1 = await connectClient(port, '192.168.1.10');
    const c2 = await connectClient(port, '192.168.1.20');
    openClients.push(c1.ws, c2.ws);

    const id1Msg = (await c1.waitFor((m) => m.type === 'display-name')) as Extract<
      ServerWsMessage,
      { type: 'display-name' }
    >;
    const id2Msg = (await c2.waitFor((m) => m.type === 'display-name')) as Extract<
      ServerWsMessage,
      { type: 'display-name' }
    >;

    const c2Peers = (await c2.waitFor(
      (m) => m.type === 'peers' && m.peers.length === 1
    )) as Extract<ServerWsMessage, { type: 'peers' }>;

    expect(c2Peers.peers[0].id).toBe(id1Msg.peerId);
    expect(c2Peers.peers[0].primaryScope).toBe('ip');

    c1.send({
      type: 'signal',
      targetId: id2Msg.peerId,
      sdp: { type: 'offer', sdp: 'v=0-mock-sdp' },
    });

    const forwarded = (await c2.waitFor((m) => m.type === 'signal')) as Extract<
      ServerWsMessage,
      { type: 'signal' }
    >;
    expect(forwarded.senderId).toBe(id1Msg.peerId);
    expect(forwarded.sdp?.sdp).toBe('v=0-mock-sdp');
  });

  it('pairs two devices across different public IPs via 6-digit code and persists via pairKey', async () => {
    const c1 = await connectClient(port, '203.0.113.1');
    const c2 = await connectClient(port, '198.51.100.2');
    openClients.push(c1.ws, c2.ws);

    const id1 = (await c1.waitFor((m) => m.type === 'display-name')) as Extract<
      ServerWsMessage,
      { type: 'display-name' }
    >;
    await c2.waitFor((m) => m.type === 'display-name');

    // Initially cannot see each other
    const initialPeers = (await c1.waitFor(
      (m) => m.type === 'peers'
    )) as Extract<ServerWsMessage, { type: 'peers' }>;
    expect(initialPeers.peers).toHaveLength(0);

    // Initiate pairing on c1
    c1.send({ type: 'pair-device-initiate' });
    const initiated = (await c1.waitFor(
      (m) => m.type === 'pair-device-initiated'
    )) as Extract<ServerWsMessage, { type: 'pair-device-initiated' }>;
    expect(initiated.code).toMatch(/^\d{6}$/);

    // Join pairing on c2
    c2.send({ type: 'pair-device-join', code: initiated.code });
    const joined1 = (await c1.waitFor(
      (m) => m.type === 'pair-device-joined'
    )) as Extract<ServerWsMessage, { type: 'pair-device-joined' }>;
    const joined2 = (await c2.waitFor(
      (m) => m.type === 'pair-device-joined'
    )) as Extract<ServerWsMessage, { type: 'pair-device-joined' }>;

    expect(joined1.pairKey).toBe(joined2.pairKey);

    const pairedPeerMsg = (await c2.waitFor(
      (m) =>
        m.type === 'peers' &&
        m.peers.some((p) => p.id === id1.peerId && p.primaryScope === 'paired')
    )) as Extract<ServerWsMessage, { type: 'peers' }>;
    expect(pairedPeerMsg.peers[0].primaryScope).toBe('paired');

    // Simulate reconnect with stored pairKey
    c2.ws.close();
    const c2Reloaded = await connectClient(port, '198.51.100.99');
    openClients.push(c2Reloaded.ws);
    await c2Reloaded.waitFor((m) => m.type === 'display-name');
    c2Reloaded.send({ type: 'hello', pairKeys: [joined2.pairKey] });

    const rediscovered = (await c2Reloaded.waitFor(
      (m) =>
        m.type === 'peers' &&
        m.peers.some((p) => p.id === id1.peerId && p.primaryScope === 'paired')
    )) as Extract<ServerWsMessage, { type: 'peers' }>;
    expect(rediscovered.peers).toHaveLength(1);
  });

  it('supports 5-letter public room creation, joining, and leaving', async () => {
    const c1 = await connectClient(port, '203.0.113.10');
    const c2 = await connectClient(port, '198.51.100.20');
    openClients.push(c1.ws, c2.ws);

    const id1 = (await c1.waitFor((m) => m.type === 'display-name')) as Extract<
      ServerWsMessage,
      { type: 'display-name' }
    >;
    await c2.waitFor((m) => m.type === 'display-name');

    c1.send({ type: 'join-public-room' });
    const roomCreated = (await c1.waitFor(
      (m) => m.type === 'public-room-joined'
    )) as Extract<ServerWsMessage, { type: 'public-room-joined' }>;
    expect(roomCreated.roomCode).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/);

    c2.send({ type: 'join-public-room', roomCode: roomCreated.roomCode });
    await c2.waitFor((m) => m.type === 'public-room-joined');

    const c2RoomPeers = (await c2.waitFor(
      (m) =>
        m.type === 'peers' &&
        m.peers.some(
          (p) => p.id === id1.peerId && p.primaryScope === 'public-room'
        )
    )) as Extract<ServerWsMessage, { type: 'peers' }>;
    expect(c2RoomPeers.peers).toHaveLength(1);

    c2.send({ type: 'leave-public-room' });
    await c2.waitFor((m) => m.type === 'public-room-left');
    await c1.waitFor((m) => m.type === 'peer-left' && m.peerId === id1.peerId === false);
  });

  it('exposes /api/health and /api/ice-config', async () => {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.status).toBe('ok');
    expect(healthJson.wsFallbackEnabled).toBe(true);

    const iceRes = await fetch(`http://127.0.0.1:${port}/api/ice-config`);
    expect(iceRes.status).toBe(200);
    const iceJson = await iceRes.json();
    expect(Array.isArray(iceJson.iceServers)).toBe(true);
    expect(iceJson.iceServers.length).toBeGreaterThanOrEqual(1);
  });
});
