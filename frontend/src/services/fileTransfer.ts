import { useDropStore, type ReceivedFileEntry } from '../store/useDropStore';
import type { DataChannelMessage, FileMeta } from '../types/protocol';
import { soundEngine } from './soundEngine';
import { webrtcManager } from './webrtcManager';

const CHUNK_SIZE = 65536; // 64 KB
const PROGRESS_ACK_INTERVAL_CHUNKS = 16; // 1 MB

interface OutgoingTransfer {
  transferId: string;
  peerId: string;
  files: File[];
  totalBytes: number;
  bytesSent: number;
  startTime: number;
  cancelled: boolean;
  resolveAcceptance?: (accepted: boolean) => void;
}

interface IncomingTransferBuffer {
  transferId: string;
  peerId: string;
  files: FileMeta[];
  totalBytes: number;
  bytesReceived: number;
  chunksSinceAck: number;
  startTime: number;
  currentFileIndex: number;
  currentFileChunks: ArrayBuffer[];
  receivedFiles: ReceivedFileEntry[];
  cancelled: boolean;
}

class FileTransferService {
  private readonly outgoing = new Map<string, OutgoingTransfer>();
  private readonly incoming = new Map<string, IncomingTransferBuffer>();
  private initialized = false;

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;

    webrtcManager.onJson((peerId, msg) => {
      this.handleJsonMessage(peerId, msg);
    });

    webrtcManager.onBinary((peerId, data) => {
      this.handleBinaryChunk(peerId, data);
    });
  }

  public async sendText(peerId: string, text: string): Promise<void> {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await webrtcManager.sendJson(peerId, {
      type: 'text-message',
      id,
      text,
      timestamp: Date.now(),
    });
    useDropStore.getState().addToast('Text sent!', 'success');
  }

  public async sendFiles(peerId: string, files: File[]): Promise<void> {
    if (files.length === 0) return;

    const transferId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    const meta: FileMeta[] = files.map((f) => ({
      name: f.name,
      mime: f.type || 'application/octet-stream',
      size: f.size,
    }));

    const session: OutgoingTransfer = {
      transferId,
      peerId,
      files,
      totalBytes,
      bytesSent: 0,
      startTime: Date.now(),
      cancelled: false,
    };
    this.outgoing.set(transferId, session);

    const store = useDropStore.getState();
    store.setTransferProgress(peerId, {
      transferId,
      peerId,
      direction: 'send',
      percent: 0,
      speedMBps: 0,
      etaSeconds: 0,
      currentFileName: files[0].name,
      fileCount: files.length,
    });

    try {
      await webrtcManager.sendJson(peerId, {
        type: 'transfer-request',
        transferId,
        files: meta,
      });

      const accepted = await new Promise<boolean>((resolve) => {
        session.resolveAcceptance = resolve;
      });

      if (!accepted || session.cancelled) {
        if (!session.cancelled) {
          store.addToast('Transfer was declined by peer.', 'warning');
        }
        store.setTransferProgress(peerId, null);
        this.outgoing.delete(transferId);
        return;
      }

      session.startTime = Date.now();

      for (let i = 0; i < files.length; i++) {
        if (session.cancelled) break;
        const file = files[i];

        await webrtcManager.sendJson(peerId, {
          type: 'file-start',
          transferId,
          fileIndex: i,
          name: file.name,
          mime: file.type || 'application/octet-stream',
          size: file.size,
        });

        let offset = 0;
        while (offset < file.size) {
          if (session.cancelled) break;
          const slice = file.slice(offset, offset + CHUNK_SIZE);
          const buffer = await slice.arrayBuffer();
          await webrtcManager.sendBinary(peerId, buffer);

          offset += buffer.byteLength;
          session.bytesSent += buffer.byteLength;

          const elapsedSec = Math.max(0.05, (Date.now() - session.startTime) / 1000);
          const speedMBps = session.bytesSent / (1024 * 1024) / elapsedSec;
          const remainingBytes = Math.max(0, session.totalBytes - session.bytesSent);
          const etaSeconds =
            speedMBps > 0 ? remainingBytes / (speedMBps * 1024 * 1024) : 0;
          const percent =
            session.totalBytes > 0
              ? Math.min(99, Math.round((session.bytesSent / session.totalBytes) * 100))
              : 100;

          useDropStore.getState().setTransferProgress(peerId, {
            transferId,
            peerId,
            direction: 'send',
            percent,
            speedMBps,
            etaSeconds,
            currentFileName: file.name,
            fileCount: files.length,
          });
        }

        if (!session.cancelled) {
          await webrtcManager.sendJson(peerId, {
            type: 'file-end',
            transferId,
            fileIndex: i,
          });
        }
      }

      if (!session.cancelled) {
        await webrtcManager.sendJson(peerId, {
          type: 'transfer-complete',
          transferId,
        });
        soundEngine.playTransferComplete();
        useDropStore.getState().addToast(
          `Sent ${files.length} ${files.length === 1 ? 'file' : 'files'}!`,
          'success'
        );
      }
    } catch (err) {
      if (!session.cancelled) {
        useDropStore
          .getState()
          .addToast(
            err instanceof Error ? err.message : 'File transfer failed.',
            'error'
          );
      }
    } finally {
      useDropStore.getState().setTransferProgress(peerId, null);
      this.outgoing.delete(transferId);
    }
  }

  public async acceptIncoming(transferId: string): Promise<void> {
    const buf = this.incoming.get(transferId);
    if (!buf) return;
    buf.startTime = Date.now();

    useDropStore.getState().updateIncomingRequest((prev) =>
      prev && prev.transferId === transferId
        ? { ...prev, status: 'receiving' }
        : prev
    );

    await webrtcManager.sendJson(buf.peerId, {
      type: 'transfer-accepted',
      transferId,
    });
  }

  public async declineIncoming(transferId: string): Promise<void> {
    const buf = this.incoming.get(transferId);
    if (buf) {
      buf.cancelled = true;
      await webrtcManager.sendJson(buf.peerId, {
        type: 'transfer-declined',
        transferId,
      });
      this.incoming.delete(transferId);
    }
    useDropStore.getState().setIncomingRequest(null);
  }

  public async cancelTransfer(peerId: string, transferId: string): Promise<void> {
    const out = this.outgoing.get(transferId);
    if (out) {
      out.cancelled = true;
      out.resolveAcceptance?.(false);
      this.outgoing.delete(transferId);
    }

    const inc = this.incoming.get(transferId);
    if (inc) {
      inc.cancelled = true;
      inc.currentFileChunks = [];
      this.incoming.delete(transferId);
    }

    useDropStore.getState().setTransferProgress(peerId, null);
    useDropStore.getState().updateIncomingRequest((prev) =>
      prev && prev.transferId === transferId ? null : prev
    );

    try {
      await webrtcManager.sendJson(peerId, {
        type: 'transfer-cancel',
        transferId,
      });
    } catch {
      // Ignore if socket already closed
    }
  }

  private handleJsonMessage(peerId: string, msg: DataChannelMessage): void {
    const store = useDropStore.getState();

    switch (msg.type) {
      case 'text-message': {
        const peer = store.peers.find((p) => p.id === peerId);
        soundEngine.playIncomingTransfer();
        store.setIncomingText({
          id: msg.id,
          peerId,
          peerName: peer?.displayName ?? 'Unknown Device',
          text: msg.text,
          timestamp: msg.timestamp,
        });
        break;
      }

      case 'transfer-request': {
        const peer = store.peers.find((p) => p.id === peerId);
        const totalBytes = msg.files.reduce((sum, f) => sum + f.size, 0);
        const buf: IncomingTransferBuffer = {
          transferId: msg.transferId,
          peerId,
          files: msg.files,
          totalBytes,
          bytesReceived: 0,
          chunksSinceAck: 0,
          startTime: Date.now(),
          currentFileIndex: 0,
          currentFileChunks: [],
          receivedFiles: [],
          cancelled: false,
        };
        this.incoming.set(msg.transferId, buf);

        const isPaired = peer?.scopes.includes('paired') ?? false;
        const shouldAutoAccept = isPaired && store.settings.autoAcceptPaired;

        soundEngine.playIncomingTransfer();
        store.setIncomingRequest({
          peerId,
          peerName: peer?.displayName ?? 'Unknown Device',
          transferId: msg.transferId,
          files: msg.files,
          status: shouldAutoAccept ? 'receiving' : 'prompt',
          receivedFiles: [],
          progressPercent: 0,
          speedMBps: 0,
          etaSeconds: 0,
        });

        if (shouldAutoAccept) {
          void this.acceptIncoming(msg.transferId);
        }
        break;
      }

      case 'transfer-accepted': {
        const out = this.outgoing.get(msg.transferId);
        out?.resolveAcceptance?.(true);
        break;
      }

      case 'transfer-declined': {
        const out = this.outgoing.get(msg.transferId);
        out?.resolveAcceptance?.(false);
        break;
      }

      case 'file-start': {
        const buf = this.incoming.get(msg.transferId);
        if (!buf || buf.cancelled) return;
        buf.currentFileIndex = msg.fileIndex;
        buf.currentFileChunks = [];
        break;
      }

      case 'file-end': {
        const buf = this.incoming.get(msg.transferId);
        if (!buf || buf.cancelled) return;
        const meta = buf.files[msg.fileIndex];
        const blob = new Blob(buf.currentFileChunks, {
          type: meta?.mime || 'application/octet-stream',
        });
        const url = URL.createObjectURL(blob);
        buf.receivedFiles.push({
          name: meta?.name ?? `file-${msg.fileIndex}`,
          mime: meta?.mime || 'application/octet-stream',
          size: meta?.size ?? blob.size,
          blob,
          url,
        });
        buf.currentFileChunks = [];
        break;
      }

      case 'progress-ack': {
        const out = this.outgoing.get(msg.transferId);
        if (!out) return;
        const percent =
          out.totalBytes > 0
            ? Math.min(99, Math.round((msg.bytesReceived / out.totalBytes) * 100))
            : 100;
        const existing = store.activeTransfers[peerId];
        if (existing) {
          store.setTransferProgress(peerId, { ...existing, percent });
        }
        break;
      }

      case 'transfer-cancel': {
        const out = this.outgoing.get(msg.transferId);
        if (out) {
          out.cancelled = true;
          out.resolveAcceptance?.(false);
          this.outgoing.delete(msg.transferId);
          store.setTransferProgress(peerId, null);
          store.addToast('Transfer cancelled by peer.', 'warning');
        }
        const inc = this.incoming.get(msg.transferId);
        if (inc) {
          inc.cancelled = true;
          inc.currentFileChunks = [];
          this.incoming.delete(msg.transferId);
          store.setTransferProgress(peerId, null);
          store.updateIncomingRequest((prev) =>
            prev && prev.transferId === msg.transferId ? null : prev
          );
          store.addToast('Incoming transfer cancelled by sender.', 'warning');
        }
        break;
      }

      case 'transfer-complete': {
        const buf = this.incoming.get(msg.transferId);
        if (!buf || buf.cancelled) return;
        soundEngine.playTransferComplete();
        store.setTransferProgress(peerId, null);
        store.updateIncomingRequest((prev) =>
          prev && prev.transferId === msg.transferId
            ? {
                ...prev,
                status: 'completed',
                progressPercent: 100,
                receivedFiles: [...buf.receivedFiles],
              }
            : prev
        );
        this.incoming.delete(msg.transferId);
        break;
      }
    }
  }

  private handleBinaryChunk(peerId: string, data: ArrayBuffer): void {
    // Find active incoming transfer for this peer
    let active: IncomingTransferBuffer | undefined;
    for (const buf of this.incoming.values()) {
      if (buf.peerId === peerId && !buf.cancelled) {
        active = buf;
        break;
      }
    }
    if (!active) return;

    active.currentFileChunks.push(data);
    active.bytesReceived += data.byteLength;
    active.chunksSinceAck += 1;

    const elapsedSec = Math.max(0.05, (Date.now() - active.startTime) / 1000);
    const speedMBps = active.bytesReceived / (1024 * 1024) / elapsedSec;
    const remainingBytes = Math.max(0, active.totalBytes - active.bytesReceived);
    const etaSeconds =
      speedMBps > 0 ? remainingBytes / (speedMBps * 1024 * 1024) : 0;
    const percent =
      active.totalBytes > 0
        ? Math.min(99, Math.round((active.bytesReceived / active.totalBytes) * 100))
        : 100;

    const currentMeta = active.files[active.currentFileIndex];
    const store = useDropStore.getState();

    store.setTransferProgress(peerId, {
      transferId: active.transferId,
      peerId,
      direction: 'receive',
      percent,
      speedMBps,
      etaSeconds,
      currentFileName: currentMeta?.name ?? 'Receiving...',
      fileCount: active.files.length,
    });

    store.updateIncomingRequest((prev) =>
      prev && prev.transferId === active.transferId
        ? {
            ...prev,
            progressPercent: percent,
            speedMBps,
            etaSeconds,
          }
        : prev
    );

    if (active.chunksSinceAck >= PROGRESS_ACK_INTERVAL_CHUNKS) {
      active.chunksSinceAck = 0;
      void webrtcManager
        .sendJson(peerId, {
          type: 'progress-ack',
          transferId: active.transferId,
          bytesReceived: active.bytesReceived,
        })
        .catch(() => {});
    }
  }
}

export const fileTransferService = new FileTransferService();
