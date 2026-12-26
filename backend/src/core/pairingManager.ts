import crypto from 'node:crypto';

const PAIRING_TTL_MS = 120_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_INITIATES_PER_MINUTE = 10;

interface PendingPairing {
  code: string;
  initiatorId: string;
  expiresAt: number;
}

export interface InitiateResult {
  ok: true;
  code: string;
  expiresAt: number;
}

export interface InitiateError {
  ok: false;
  error: string;
}

export interface JoinResult {
  ok: true;
  initiatorId: string;
  pairKey: string;
}

export interface JoinError {
  ok: false;
  error: string;
}

export class PairingManager {
  private readonly pendingByCode = new Map<string, PendingPairing>();
  private readonly rateLimits = new Map<string, number[]>();

  public initiate(peerId: string, now: number = Date.now()): InitiateResult | InitiateError {
    this.pruneExpired(now);

    const timestamps = (this.rateLimits.get(peerId) ?? []).filter(
      (ts) => now - ts < RATE_LIMIT_WINDOW_MS
    );

    if (timestamps.length >= MAX_INITIATES_PER_MINUTE) {
      this.rateLimits.set(peerId, timestamps);
      return {
        ok: false,
        error: 'Rate limit exceeded. Please wait a minute before generating another code.',
      };
    }

    timestamps.push(now);
    this.rateLimits.set(peerId, timestamps);

    // Cancel any previous pending code from this peer
    this.cancelForPeer(peerId);

    const code = this.generateUniqueCode();
    const expiresAt = now + PAIRING_TTL_MS;
    this.pendingByCode.set(code, {
      code,
      initiatorId: peerId,
      expiresAt,
    });

    return { ok: true, code, expiresAt };
  }

  public join(
    joinerPeerId: string,
    rawCode: string,
    now: number = Date.now()
  ): JoinResult | JoinError {
    this.pruneExpired(now);

    const code = rawCode.replace(/\s+/g, '').trim();
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: 'Invalid 6-digit pairing code.' };
    }

    const pending = this.pendingByCode.get(code);
    if (!pending || pending.expiresAt <= now) {
      this.pendingByCode.delete(code);
      return { ok: false, error: 'Pairing code expired or not found.' };
    }

    if (pending.initiatorId === joinerPeerId) {
      return { ok: false, error: 'Cannot pair a device with itself.' };
    }

    // Invalidate immediately upon use
    this.pendingByCode.delete(code);
    const pairKey = crypto.randomBytes(32).toString('hex');

    return {
      ok: true,
      initiatorId: pending.initiatorId,
      pairKey,
    };
  }

  public cancelForPeer(peerId: string, code?: string): void {
    if (code) {
      const pending = this.pendingByCode.get(code);
      if (pending && pending.initiatorId === peerId) {
        this.pendingByCode.delete(code);
      }
      return;
    }

    for (const [key, pending] of this.pendingByCode.entries()) {
      if (pending.initiatorId === peerId) {
        this.pendingByCode.delete(key);
      }
    }
  }

  public cleanupPeer(peerId: string): void {
    this.cancelForPeer(peerId);
    this.rateLimits.delete(peerId);
  }

  private generateUniqueCode(): string {
    for (let i = 0; i < 100; i++) {
      const num = crypto.randomInt(0, 1_000_000);
      const code = num.toString().padStart(6, '0');
      if (!this.pendingByCode.has(code)) {
        return code;
      }
    }
    return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private pruneExpired(now: number): void {
    for (const [code, entry] of this.pendingByCode.entries()) {
      if (entry.expiresAt <= now) {
        this.pendingByCode.delete(code);
      }
    }
  }
}
