import type { DiscoveryScope, PeerInfo } from '../types/protocol.js';
import { Peer } from './peer.js';

// 5-letter uppercase alphabet excluding ambiguous O, I, L
const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const ROOM_CODE_LENGTH = 5;

export class RoomManager {
  private readonly peers = new Map<string, Peer>();
  private readonly ipRooms = new Map<string, Set<string>>();
  private readonly pairedRooms = new Map<string, Set<string>>();
  private readonly publicRooms = new Map<string, Set<string>>();

  public addPeer(peer: Peer): void {
    this.peers.set(peer.id, peer);
    this.joinBucket(this.ipRooms, peer.ipHash, peer.id);
    for (const pairKey of peer.pairKeys) {
      this.joinBucket(this.pairedRooms, pairKey, peer.id);
    }
  }

  public removePeer(peerId: string): Peer | undefined {
    const peer = this.peers.get(peerId);
    if (!peer) return undefined;

    this.leaveBucket(this.ipRooms, peer.ipHash, peerId);
    for (const pairKey of peer.pairKeys) {
      this.leaveBucket(this.pairedRooms, pairKey, peerId);
    }
    if (peer.publicRoom) {
      this.leaveBucket(this.publicRooms, peer.publicRoom, peerId);
    }
    this.peers.delete(peerId);
    return peer;
  }

  public getPeer(peerId: string): Peer | undefined {
    return this.peers.get(peerId);
  }

  public getAllPeers(): Peer[] {
    return Array.from(this.peers.values());
  }

  public getActivePeerCount(): number {
    return this.peers.size;
  }

  public registerPairKeys(peerId: string, pairKeys: string[]): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    for (const key of pairKeys) {
      if (typeof key === 'string' && key.length > 0) {
        peer.pairKeys.add(key);
        this.joinBucket(this.pairedRooms, key, peerId);
      }
    }
  }

  public removePairKey(peerId: string, pairKey: string): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.pairKeys.delete(pairKey);
    this.leaveBucket(this.pairedRooms, pairKey, peerId);
  }

  public joinPublicRoom(peerId: string, requestedCode?: string): string | null {
    const peer = this.peers.get(peerId);
    if (!peer) return null;

    if (peer.publicRoom) {
      this.leaveBucket(this.publicRooms, peer.publicRoom, peerId);
      peer.publicRoom = null;
    }

    const code = requestedCode
      ? this.normalizeRoomCode(requestedCode)
      : this.generateRoomCode();

    if (!code) return null;

    peer.publicRoom = code;
    this.joinBucket(this.publicRooms, code, peerId);
    return code;
  }

  public leavePublicRoom(peerId: string): string | null {
    const peer = this.peers.get(peerId);
    if (!peer || !peer.publicRoom) return null;

    const oldRoom = peer.publicRoom;
    this.leaveBucket(this.publicRooms, oldRoom, peerId);
    peer.publicRoom = null;
    return oldRoom;
  }

  public hasPublicRoom(roomCode: string): boolean {
    return this.publicRooms.has(roomCode);
  }

  public getSharedScopes(viewer: Peer, target: Peer): DiscoveryScope[] {
    const scopes: DiscoveryScope[] = [];

    for (const key of viewer.pairKeys) {
      if (target.pairKeys.has(key)) {
        scopes.push('paired');
        break;
      }
    }

    if (viewer.publicRoom && viewer.publicRoom === target.publicRoom) {
      scopes.push('public-room');
    }

    if (viewer.ipHash === target.ipHash) {
      scopes.push('ip');
    }

    return scopes;
  }

  public getVisiblePeersFor(viewerId: string): PeerInfo[] {
    const viewer = this.peers.get(viewerId);
    if (!viewer) return [];

    const candidateIds = new Set<string>();
    const ipMembers = this.ipRooms.get(viewer.ipHash);
    if (ipMembers) {
      for (const id of ipMembers) candidateIds.add(id);
    }
    for (const key of viewer.pairKeys) {
      const pairedMembers = this.pairedRooms.get(key);
      if (pairedMembers) {
        for (const id of pairedMembers) candidateIds.add(id);
      }
    }
    if (viewer.publicRoom) {
      const roomMembers = this.publicRooms.get(viewer.publicRoom);
      if (roomMembers) {
        for (const id of roomMembers) candidateIds.add(id);
      }
    }

    candidateIds.delete(viewerId);

    const visible: PeerInfo[] = [];
    for (const targetId of candidateIds) {
      const target = this.peers.get(targetId);
      if (!target) continue;
      const scopes = this.getSharedScopes(viewer, target);
      if (scopes.length > 0) {
        visible.push(target.toPeerInfo(scopes));
      }
    }

    return visible;
  }

  public canPeersSeeEachOther(peerAId: string, peerBId: string): boolean {
    const a = this.peers.get(peerAId);
    const b = this.peers.get(peerBId);
    if (!a || !b || a.id === b.id) return false;
    return this.getSharedScopes(a, b).length > 0;
  }

  public normalizeRoomCode(raw: string): string | null {
    const cleaned = raw.trim().toUpperCase();
    if (!/^[A-Z]{5}$/.test(cleaned)) {
      return null;
    }
    return cleaned;
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
      }
      if (!this.publicRooms.has(code)) {
        return code;
      }
    }
    let fallback = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      fallback += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
    return fallback;
  }

  private joinBucket(
    map: Map<string, Set<string>>,
    bucketKey: string,
    peerId: string
  ): void {
    let set = map.get(bucketKey);
    if (!set) {
      set = new Set();
      map.set(bucketKey, set);
    }
    set.add(peerId);
  }

  private leaveBucket(
    map: Map<string, Set<string>>,
    bucketKey: string,
    peerId: string
  ): void {
    const set = map.get(bucketKey);
    if (!set) return;
    set.delete(peerId);
    if (set.size === 0) {
      map.delete(bucketKey);
    }
  }
}
