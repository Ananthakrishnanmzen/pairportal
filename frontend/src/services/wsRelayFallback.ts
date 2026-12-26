import type { DataChannelMessage } from '../types/protocol';
import { signalingClient } from './signalingClient';

type RelayJsonHandler = (senderId: string, msg: DataChannelMessage) => void;
type RelayBinaryHandler = (senderId: string, data: ArrayBuffer) => void;

class WsRelayFallback {
  private readonly jsonHandlers = new Set<RelayJsonHandler>();
  private readonly binaryHandlers = new Set<RelayBinaryHandler>();
  private initialized = false;

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;

    signalingClient.onJson((msg) => {
      if (msg.type === 'ws-relay-message' && msg.payload) {
        const payload = msg.payload as DataChannelMessage;
        for (const handler of this.jsonHandlers) {
          handler(msg.senderId, payload);
        }
      }
    });

    signalingClient.onBinary((senderId, payload) => {
      for (const handler of this.binaryHandlers) {
        handler(senderId, payload);
      }
    });
  }

  public sendJson(targetId: string, payload: DataChannelMessage): void {
    signalingClient.send({
      type: 'ws-relay-message',
      targetId,
      payload,
    });
  }

  public async sendBinary(targetId: string, chunk: ArrayBuffer): Promise<void> {
    while (signalingClient.getBufferedAmount() > 1048576) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    signalingClient.sendBinaryRelay(targetId, chunk);
  }

  public onJson(handler: RelayJsonHandler): () => void {
    this.jsonHandlers.add(handler);
    return () => this.jsonHandlers.delete(handler);
  }

  public onBinary(handler: RelayBinaryHandler): () => void {
    this.binaryHandlers.add(handler);
    return () => this.binaryHandlers.delete(handler);
  }
}

export const wsRelayFallback = new WsRelayFallback();
