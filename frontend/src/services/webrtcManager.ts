import { useDropStore } from '../store/useDropStore';
import type {
  DataChannelMessage,
  IceServerConfig,
  RTCIceCandidatePayload,
  RTCSessionDescriptionPayload,
  TransportMode,
} from '../types/protocol';
import { signalingClient } from './signalingClient';
import { wsRelayFallback } from './wsRelayFallback';

const HIGH_WATER_MARK = 1048576; // 1 MB
const LOW_WATER_MARK = 262144; // 256 KB
const ICE_FAIL_FALLBACK_TIMEOUT_MS = 8000;

interface PeerConnectionEntry {
  peerId: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  pendingIceCandidates: RTCIceCandidatePayload[];
  iceFailureTimer: ReturnType<typeof setTimeout> | null;
  mode: TransportMode;
  openWaiters: Array<() => void>;
}

type DcJsonHandler = (peerId: string, msg: DataChannelMessage) => void;
type DcBinaryHandler = (peerId: string, data: ArrayBuffer) => void;

class WebRtcManager {
  private readonly peers = new Map<string, PeerConnectionEntry>();
  private iceServers: IceServerConfig[] = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
  ];
  private readonly jsonHandlers = new Set<DcJsonHandler>();
  private readonly binaryHandlers = new Set<DcBinaryHandler>();
  private initialized = false;

  public init(iceServers: IceServerConfig[]): void {
    this.iceServers = iceServers;
    if (this.initialized) return;
    this.initialized = true;

    wsRelayFallback.init();
    wsRelayFallback.onJson((senderId, msg) => {
      for (const h of this.jsonHandlers) h(senderId, msg);
    });
    wsRelayFallback.onBinary((senderId, data) => {
      for (const h of this.binaryHandlers) h(senderId, data);
    });

    signalingClient.onJson((msg) => {
      if (msg.type === 'signal') {
        void this.handleSignal(msg.senderId, msg.sdp, msg.ice);
      } else if (msg.type === 'peer-left') {
        this.closePeer(msg.peerId);
      }
    });
  }

  public setIceServers(iceServers: IceServerConfig[]): void {
    this.iceServers = iceServers;
  }

  public onJson(handler: DcJsonHandler): () => void {
    this.jsonHandlers.add(handler);
    return () => this.jsonHandlers.delete(handler);
  }

  public onBinary(handler: DcBinaryHandler): () => void {
    this.binaryHandlers.add(handler);
    return () => this.binaryHandlers.delete(handler);
  }

  public getTransportMode(peerId: string): TransportMode {
    return this.peers.get(peerId)?.mode ?? 'webrtc';
  }

  public async ensureConnected(peerId: string): Promise<TransportMode> {
    const entry = this.getOrCreateEntry(peerId, true);
    if (entry.mode === 'ws-relay') return 'ws-relay';
    if (entry.dc && entry.dc.readyState === 'open') return 'webrtc';

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        const store = useDropStore.getState();
        if (store.backendWsFallbackEnabled && store.settings.wsFallbackEnabled) {
          this.switchToRelay(entry);
        }
        resolve();
      }, 6000);

      entry.openWaiters.push(() => {
        clearTimeout(timeout);
        resolve();
      });
    });

    return entry.mode;
  }

  public async sendJson(peerId: string, msg: DataChannelMessage): Promise<void> {
    const mode = await this.ensureConnected(peerId);
    const entry = this.peers.get(peerId);
    if (mode === 'ws-relay' || !entry?.dc || entry.dc.readyState !== 'open') {
      const store = useDropStore.getState();
      if (store.backendWsFallbackEnabled && store.settings.wsFallbackEnabled) {
        if (entry) this.switchToRelay(entry);
        wsRelayFallback.sendJson(peerId, msg);
        return;
      }
      throw new Error('Peer connection is not open.');
    }
    entry.dc.send(JSON.stringify(msg));
  }

  public async sendBinary(peerId: string, buffer: ArrayBuffer): Promise<void> {
    const entry = this.peers.get(peerId);
    if (!entry || entry.mode === 'ws-relay' || !entry.dc || entry.dc.readyState !== 'open') {
      const store = useDropStore.getState();
      if (store.backendWsFallbackEnabled && store.settings.wsFallbackEnabled) {
        await wsRelayFallback.sendBinary(peerId, buffer);
        return;
      }
      throw new Error('DataChannel is not open.');
    }

    const dc = entry.dc;
    if (dc.bufferedAmount > HIGH_WATER_MARK) {
      await new Promise<void>((resolve, reject) => {
        const onLow = () => {
          cleanup();
          resolve();
        };
        const onClose = () => {
          cleanup();
          reject(new Error('DataChannel closed during backpressure wait'));
        };
        const cleanup = () => {
          dc.removeEventListener('bufferedamountlow', onLow);
          dc.removeEventListener('close', onClose);
        };
        dc.addEventListener('bufferedamountlow', onLow);
        dc.addEventListener('close', onClose);
      });
    }

    dc.send(buffer);
  }

  public closePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    if (entry.iceFailureTimer) {
      clearTimeout(entry.iceFailureTimer);
    }
    try {
      entry.dc?.close();
      entry.pc.close();
    } catch {
      // Ignore close errors
    }
    this.peers.delete(peerId);
  }

  private getOrCreateEntry(
    remotePeerId: string,
    createChannelIfMissing: boolean
  ): PeerConnectionEntry {
    const existing = this.peers.get(remotePeerId);
    if (existing) {
      if (createChannelIfMissing && !existing.dc) {
        const dc = existing.pc.createDataChannel('pairportal-data', {
          ordered: true,
        });
        this.attachDataChannel(existing, dc);
      }
      return existing;
    }

    const myId = useDropStore.getState().myPeerId ?? '';
    const polite = myId < remotePeerId;
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });

    const entry: PeerConnectionEntry = {
      peerId: remotePeerId,
      pc,
      dc: null,
      polite,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      pendingIceCandidates: [],
      iceFailureTimer: null,
      mode: 'webrtc',
      openWaiters: [],
    };

    this.peers.set(remotePeerId, entry);
    useDropStore.getState().setPeerTransport(remotePeerId, 'webrtc');

    pc.onnegotiationneeded = async () => {
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          signalingClient.send({
            type: 'signal',
            targetId: remotePeerId,
            sdp: {
              type: pc.localDescription.type,
              sdp: pc.localDescription.sdp,
            },
          });
        }
      } catch {
        // Ignore transient negotiation errors
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        signalingClient.send({
          type: 'signal',
          targetId: remotePeerId,
          ice: {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
            usernameFragment: candidate.usernameFragment,
          },
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        if (entry.iceFailureTimer) {
          clearTimeout(entry.iceFailureTimer);
          entry.iceFailureTimer = null;
        }
        entry.mode = 'webrtc';
        useDropStore.getState().setPeerTransport(remotePeerId, 'webrtc');
      } else if (state === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // Ignore if unsupported
        }
        if (!entry.iceFailureTimer) {
          entry.iceFailureTimer = setTimeout(() => {
            entry.iceFailureTimer = null;
            if (
              pc.iceConnectionState !== 'connected' &&
              pc.iceConnectionState !== 'completed'
            ) {
              const store = useDropStore.getState();
              if (
                store.backendWsFallbackEnabled &&
                store.settings.wsFallbackEnabled
              ) {
                this.switchToRelay(entry);
              }
            }
          }, ICE_FAIL_FALLBACK_TIMEOUT_MS);
        }
      }
    };

    pc.ondatachannel = (event) => {
      this.attachDataChannel(entry, event.channel);
    };

    if (createChannelIfMissing) {
      const dc = pc.createDataChannel('pairportal-data', { ordered: true });
      this.attachDataChannel(entry, dc);
    }

    return entry;
  }

  private attachDataChannel(
    entry: PeerConnectionEntry,
    dc: RTCDataChannel
  ): void {
    entry.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = LOW_WATER_MARK;

    dc.onopen = () => {
      entry.mode = 'webrtc';
      useDropStore.getState().setPeerTransport(entry.peerId, 'webrtc');
      const waiters = entry.openWaiters.splice(0);
      for (const resolve of waiters) resolve();
    };

    dc.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        for (const h of this.binaryHandlers) h(entry.peerId, event.data);
      } else if (typeof event.data === 'string') {
        try {
          const msg = JSON.parse(event.data) as DataChannelMessage;
          for (const h of this.jsonHandlers) h(entry.peerId, msg);
        } catch {
          // Ignore malformed JSON
        }
      }
    };

    dc.onclose = () => {
      if (entry.dc === dc) {
        entry.dc = null;
      }
    };
  }

  private switchToRelay(entry: PeerConnectionEntry): void {
    entry.mode = 'ws-relay';
    useDropStore.getState().setPeerTransport(entry.peerId, 'ws-relay');
    const waiters = entry.openWaiters.splice(0);
    for (const resolve of waiters) resolve();
  }

  private async handleSignal(
    senderId: string,
    sdp?: RTCSessionDescriptionPayload,
    ice?: RTCIceCandidatePayload
  ): Promise<void> {
    const entry = this.getOrCreateEntry(senderId, false);
    const { pc } = entry;

    try {
      if (sdp) {
        const readyForOffer =
          !entry.makingOffer &&
          (pc.signalingState === 'stable' ||
            entry.isSettingRemoteAnswerPending);
        const offerCollision = sdp.type === 'offer' && !readyForOffer;

        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) {
          return;
        }

        entry.isSettingRemoteAnswerPending = sdp.type === 'answer';
        await pc.setRemoteDescription(sdp as RTCSessionDescriptionInit);
        entry.isSettingRemoteAnswerPending = false;

        // Flush buffered ICE candidates now that remoteDescription is set
        if (entry.pendingIceCandidates.length > 0) {
          const buffered = entry.pendingIceCandidates.splice(0);
          for (const candidate of buffered) {
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              // Ignore stale ICE
            }
          }
        }

        if (sdp.type === 'offer') {
          await pc.setLocalDescription();
          if (pc.localDescription) {
            signalingClient.send({
              type: 'signal',
              targetId: senderId,
              sdp: {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            });
          }
        }
      } else if (ice) {
        if (!pc.remoteDescription) {
          entry.pendingIceCandidates.push(ice);
          return;
        }
        try {
          await pc.addIceCandidate(ice);
        } catch (err) {
          if (!entry.ignoreOffer) {
            throw err;
          }
        }
      }
    } catch {
      // Ignore transient signaling errors
    }
  }
}

export const webrtcManager = new WebRtcManager();
