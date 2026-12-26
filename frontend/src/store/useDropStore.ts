import { create } from 'zustand';
import type {
  DeviceType,
  FileMeta,
  PairedDeviceRecord,
  PeerInfo,
  TransportMode,
} from '../types/protocol';
import { soundEngine } from '../services/soundEngine';

export interface ReceivedFileEntry {
  name: string;
  mime: string;
  size: number;
  blob: Blob;
  url: string;
}

export interface TransferProgress {
  transferId: string;
  peerId: string;
  direction: 'send' | 'receive';
  percent: number;
  speedMBps: number;
  etaSeconds: number;
  currentFileName: string;
  fileCount: number;
}

export interface IncomingTransferSession {
  peerId: string;
  peerName: string;
  transferId: string;
  files: FileMeta[];
  status: 'prompt' | 'receiving' | 'completed' | 'error';
  receivedFiles: ReceivedFileEntry[];
  progressPercent: number;
  speedMBps: number;
  etaSeconds: number;
  error?: string;
}

export interface IncomingTextSession {
  id: string;
  peerId: string;
  peerName: string;
  text: string;
  timestamp: number;
}

export interface ToastItem {
  id: string;
  message: string;
  variant: 'info' | 'success' | 'warning' | 'error';
}

export interface UserSettings {
  customDisplayName: string;
  autoAcceptPaired: boolean;
  wsFallbackEnabled: boolean;
  soundEnabled: boolean;
  theme: 'dark' | 'light';
}

const SETTINGS_KEY = 'pairportal_settings_v1';
const PAIRED_KEY = 'pairportal_paired_devices_v1';

function loadSettings(): UserSettings {
  const defaults: UserSettings = {
    customDisplayName: '',
    autoAcceptPaired: false,
    wsFallbackEnabled: true,
    soundEnabled: true,
    theme: 'light',
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<UserSettings>) };
  } catch {
    return defaults;
  }
}

function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function loadPairedDevices(): PairedDeviceRecord[] {
  try {
    const raw = localStorage.getItem(PAIRED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePairedDevices(records: PairedDeviceRecord[]): void {
  try {
    localStorage.setItem(PAIRED_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

const initialSettings = loadSettings();
soundEngine.setMuted(!initialSettings.soundEnabled);
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialSettings.theme === 'dark');
}

export interface DropStoreState {
  myPeerId: string | null;
  myDisplayName: string;
  myDeviceName: string;
  myOs: string;
  myBrowser: string;
  myDeviceType: DeviceType;
  connectionStatus: 'connecting' | 'connected' | 'disconnected';
  peers: PeerInfo[];
  peerTransport: Record<string, TransportMode>;
  pairedDevices: PairedDeviceRecord[];
  publicRoom: string | null;
  pendingPairCode: { code: string; expiresAt: number } | null;
  backendWsFallbackEnabled: boolean;
  settings: UserSettings;
  activeTransfers: Record<string, TransferProgress>;
  incomingRequest: IncomingTransferSession | null;
  incomingText: IncomingTextSession | null;
  pendingFilesToSend: File[] | null;
  activeModal: 'pair' | 'room' | 'settings' | 'about' | null;
  sendTextTarget: PeerInfo | null;
  toasts: ToastItem[];

  setMyIdentity: (identity: {
    peerId: string;
    displayName: string;
    deviceName: string;
    os: string;
    browser: string;
    deviceType: DeviceType;
  }) => void;
  setConnectionStatus: (status: 'connecting' | 'connected' | 'disconnected') => void;
  setPeers: (peers: PeerInfo[]) => void;
  upsertPeer: (peer: PeerInfo) => void;
  removePeer: (peerId: string) => void;
  setPeerTransport: (peerId: string, mode: TransportMode) => void;
  addPairedDevice: (record: PairedDeviceRecord) => void;
  removePairedDevice: (pairKey: string) => void;
  setPublicRoom: (roomCode: string | null) => void;
  setPendingPairCode: (data: { code: string; expiresAt: number } | null) => void;
  setBackendWsFallbackEnabled: (enabled: boolean) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  setTransferProgress: (peerId: string, progress: TransferProgress | null) => void;
  setIncomingRequest: (session: IncomingTransferSession | null) => void;
  updateIncomingRequest: (
    updater: (prev: IncomingTransferSession | null) => IncomingTransferSession | null
  ) => void;
  setIncomingText: (text: IncomingTextSession | null) => void;
  setPendingFilesToSend: (files: File[] | null) => void;
  setActiveModal: (modal: 'pair' | 'room' | 'settings' | 'about' | null) => void;
  setSendTextTarget: (peer: PeerInfo | null) => void;
  addToast: (message: string, variant?: ToastItem['variant']) => void;
  removeToast: (id: string) => void;
}

export const useDropStore = create<DropStoreState>((set) => ({
  myPeerId: null,
  myDisplayName: 'Connecting...',
  myDeviceName: '',
  myOs: '',
  myBrowser: '',
  myDeviceType: 'desktop',
  connectionStatus: 'connecting',
  peers: [],
  peerTransport: {},
  pairedDevices: loadPairedDevices(),
  publicRoom: null,
  pendingPairCode: null,
  backendWsFallbackEnabled: true,
  settings: initialSettings,
  activeTransfers: {},
  incomingRequest: null,
  incomingText: null,
  pendingFilesToSend: null,
  activeModal: null,
  sendTextTarget: null,
  toasts: [],

  setMyIdentity: (identity) =>
    set({
      myPeerId: identity.peerId,
      myDisplayName: identity.displayName,
      myDeviceName: identity.deviceName,
      myOs: identity.os,
      myBrowser: identity.browser,
      myDeviceType: identity.deviceType,
    }),

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  setPeers: (peers) => set({ peers }),

  upsertPeer: (peer) =>
    set((state) => {
      const idx = state.peers.findIndex((p) => p.id === peer.id);
      if (idx === -1) {
        soundEngine.playPeerJoined();
        return { peers: [...state.peers, peer] };
      }
      const next = [...state.peers];
      next[idx] = peer;
      return { peers: next };
    }),

  removePeer: (peerId) =>
    set((state) => {
      const nextTransfers = { ...state.activeTransfers };
      delete nextTransfers[peerId];
      const nextTransport = { ...state.peerTransport };
      delete nextTransport[peerId];
      return {
        peers: state.peers.filter((p) => p.id !== peerId),
        activeTransfers: nextTransfers,
        peerTransport: nextTransport,
      };
    }),

  setPeerTransport: (peerId, mode) =>
    set((state) => ({
      peerTransport: { ...state.peerTransport, [peerId]: mode },
    })),

  addPairedDevice: (record) =>
    set((state) => {
      const filtered = state.pairedDevices.filter(
        (d) => d.pairKey !== record.pairKey
      );
      const next = [...filtered, record];
      savePairedDevices(next);
      return { pairedDevices: next };
    }),

  removePairedDevice: (pairKey) =>
    set((state) => {
      const next = state.pairedDevices.filter((d) => d.pairKey !== pairKey);
      savePairedDevices(next);
      return { pairedDevices: next };
    }),

  setPublicRoom: (publicRoom) => set({ publicRoom }),

  setPendingPairCode: (pendingPairCode) => set({ pendingPairCode }),

  setBackendWsFallbackEnabled: (backendWsFallbackEnabled) =>
    set({ backendWsFallbackEnabled }),

  updateSettings: (partial) =>
    set((state) => {
      const next = { ...state.settings, ...partial };
      saveSettings(next);
      soundEngine.setMuted(!next.soundEnabled);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next.theme === 'dark');
      }
      return { settings: next };
    }),

  setTransferProgress: (peerId, progress) =>
    set((state) => {
      const next = { ...state.activeTransfers };
      if (!progress) {
        delete next[peerId];
      } else {
        next[peerId] = progress;
      }
      return { activeTransfers: next };
    }),

  setIncomingRequest: (incomingRequest) => set({ incomingRequest }),

  updateIncomingRequest: (updater) =>
    set((state) => ({
      incomingRequest: updater(state.incomingRequest),
    })),

  setIncomingText: (incomingText) => set({ incomingText }),

  setPendingFilesToSend: (pendingFilesToSend) => set({ pendingFilesToSend }),

  setActiveModal: (activeModal) => set({ activeModal }),

  setSendTextTarget: (sendTextTarget) => set({ sendTextTarget }),

  addToast: (message, variant = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-4), { id, message, variant }],
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, 3600);
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));
