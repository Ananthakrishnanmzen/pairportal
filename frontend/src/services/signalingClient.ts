import { WS_URL } from '../config/env';
import type { ClientWsMessage, ServerWsMessage } from '../types/protocol';

type JsonListener = (message: ServerWsMessage) => void;
type BinaryListener = (senderId: string, payload: ArrayBuffer) => void;
type StatusListener = (status: 'connecting' | 'connected' | 'disconnected') => void;

const PEER_ID_HEADER_BYTES = 36;

export class SignalingClient {
  private ws: WebSocket | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private readonly jsonListeners = new Set<JsonListener>();
  private readonly binaryListeners = new Set<BinaryListener>();
  private readonly statusListeners = new Set<StatusListener>();
  private getHelloPayload: (() => ClientWsMessage) | null = null;

  public connect(getHelloPayload: () => ClientWsMessage): void {
    this.getHelloPayload = getHelloPayload;
    this.intentionalClose = false;
    this.openSocket();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.emitStatus('disconnected');
  }

  public send(message: ClientWsMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  public sendBinaryRelay(targetPeerId: string, payload: ArrayBuffer): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    if (this.ws.bufferedAmount > 2 * 1024 * 1024) return false;

    const frame = new Uint8Array(PEER_ID_HEADER_BYTES + payload.byteLength);
    const paddedId = targetPeerId.padEnd(PEER_ID_HEADER_BYTES, ' ').slice(0, PEER_ID_HEADER_BYTES);
    for (let i = 0; i < PEER_ID_HEADER_BYTES; i++) {
      frame[i] = paddedId.charCodeAt(i);
    }
    frame.set(new Uint8Array(payload), PEER_ID_HEADER_BYTES);
    this.ws.send(frame.buffer);
    return true;
  }

  public getBufferedAmount(): number {
    return this.ws?.bufferedAmount ?? 0;
  }

  public onJson(listener: JsonListener): () => void {
    this.jsonListeners.add(listener);
    return () => this.jsonListeners.delete(listener);
  }

  public onBinary(listener: BinaryListener): () => void {
    this.binaryListeners.add(listener);
    return () => this.binaryListeners.delete(listener);
  }

  public onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private openSocket(): void {
    this.emitStatus('connecting');
    const ws = new WebSocket(WS_URL);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.emitStatus('connected');
      if (this.getHelloPayload) {
        this.send(this.getHelloPayload());
      }
    };

    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        if (event.data.byteLength <= PEER_ID_HEADER_BYTES) return;
        const headerBytes = new Uint8Array(event.data, 0, PEER_ID_HEADER_BYTES);
        let senderId = '';
        for (let i = 0; i < headerBytes.length; i++) {
          senderId += String.fromCharCode(headerBytes[i]);
        }
        senderId = senderId.trim();
        const payload = event.data.slice(PEER_ID_HEADER_BYTES);
        for (const listener of this.binaryListeners) {
          listener(senderId, payload);
        }
        return;
      }

      try {
        const msg = JSON.parse(String(event.data)) as ServerWsMessage;
        if (msg.type === 'ping') {
          this.send({ type: 'pong' });
          return;
        }
        for (const listener of this.jsonListeners) {
          listener(msg);
        }
      } catch {
        // Ignore malformed JSON
      }
    };

    ws.onclose = () => {
      this.ws = null;
      this.emitStatus('disconnected');
      if (!this.intentionalClose) {
        this.scheduleReconnect();
      }
    };

    ws.onerror = () => {
      // onclose will handle reconnect
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delayMs = Math.min(15_000, 1000 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionalClose) {
        this.openSocket();
      }
    }, delayMs);
  }

  private emitStatus(status: 'connecting' | 'connected' | 'disconnected'): void {
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }
}

export const signalingClient = new SignalingClient();
