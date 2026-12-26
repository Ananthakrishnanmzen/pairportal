import { useEffect, useRef } from 'react';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { MyDeviceFooter } from './components/MyDeviceFooter';
import { Navbar } from './components/Navbar';
import { PeerConstellation } from './components/PeerConstellation';
import { RadarBackground } from './components/RadarBackground';
import { ToastContainer } from './components/ToastContainer';
import { AboutModal } from './components/modals/AboutModal';
import { PairDeviceModal } from './components/modals/PairDeviceModal';
import { PublicRoomModal } from './components/modals/PublicRoomModal';
import { ReceiveFileModal } from './components/modals/ReceiveFileModal';
import { ReceiveTextModal } from './components/modals/ReceiveTextModal';
import { SendTextModal } from './components/modals/SendTextModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { fetchIceConfig } from './config/env';
import { useClipboardPaste } from './hooks/useClipboardPaste';
import { useDragAndDrop } from './hooks/useDragAndDrop';
import { fileTransferService } from './services/fileTransfer';
import { signalingClient } from './services/signalingClient';
import { webrtcManager } from './services/webrtcManager';
import { useDropStore } from './store/useDropStore';

export function App() {
  const isDragging = useDragAndDrop();
  useClipboardPaste();

  const deepLinkHandledRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const initApp = async () => {
      const iceConfig = await fetchIceConfig();
      if (!mounted) return;

      useDropStore
        .getState()
        .setBackendWsFallbackEnabled(iceConfig.wsFallbackEnabled);
      webrtcManager.init(iceConfig.iceServers);
      fileTransferService.init();

      const unsubStatus = signalingClient.onStatus((status) => {
        useDropStore.getState().setConnectionStatus(status);
      });

      const unsubJson = signalingClient.onJson((msg) => {
        const store = useDropStore.getState();

        switch (msg.type) {
          case 'display-name':
            store.setMyIdentity({
              peerId: msg.peerId,
              displayName: msg.displayName,
              deviceName: msg.deviceName,
              os: msg.os,
              browser: msg.browser,
              deviceType: msg.deviceType,
            });

            if (!deepLinkHandledRef.current) {
              deepLinkHandledRef.current = true;
              const params = new URLSearchParams(window.location.search);
              const pairParam = params.get('pair');
              const roomParam = params.get('room');

              if (pairParam && /^\d{6}$/.test(pairParam)) {
                store.setActiveModal('pair');
                signalingClient.send({
                  type: 'pair-device-join',
                  code: pairParam,
                });
                window.history.replaceState({}, '', window.location.pathname);
              } else if (roomParam && /^[A-Za-z]{5}$/.test(roomParam)) {
                signalingClient.send({
                  type: 'join-public-room',
                  roomCode: roomParam.toUpperCase(),
                });
                window.history.replaceState({}, '', window.location.pathname);
              }
            }
            break;

          case 'peers':
            store.setPeers(msg.peers);
            break;

          case 'peer-joined':
            store.upsertPeer(msg.peer);
            break;

          case 'peer-left':
            store.removePeer(msg.peerId);
            break;

          case 'pair-device-initiated':
            store.setPendingPairCode({
              code: msg.code,
              expiresAt: msg.expiresAt,
            });
            break;

          case 'pair-device-joined':
            store.addPairedDevice({
              pairKey: msg.pairKey,
              peerName: msg.peerName,
              pairedAt: Date.now(),
            });
            store.setPendingPairCode(null);
            store.addToast(`Paired with ${msg.peerName}!`, 'success');
            if (store.activeModal === 'pair') {
              store.setActiveModal(null);
            }
            break;

          case 'pair-device-error':
            store.addToast(msg.message, 'error');
            break;

          case 'public-room-joined':
            store.setPublicRoom(msg.roomCode);
            store.addToast(`Joined Public Room ${msg.roomCode}`, 'success');
            break;

          case 'public-room-left':
            store.setPublicRoom(null);
            store.addToast(`Left Public Room ${msg.roomCode}`, 'info');
            break;
        }
      });

      signalingClient.connect(() => {
        const state = useDropStore.getState();
        return {
          type: 'hello',
          customDisplayName: state.settings.customDisplayName || undefined,
          pairKeys: state.pairedDevices.map((d) => d.pairKey),
        };
      });

      return () => {
        unsubStatus();
        unsubJson();
        signalingClient.disconnect();
      };
    };

    const cleanupPromise = initApp();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        useDropStore.getState().setActiveModal(null);
        useDropStore.getState().setSendTextTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mounted = false;
      window.removeEventListener('keydown', onKeyDown);
      void cleanupPromise.then((cleanup) => cleanup?.());
    };
  }, []);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <RadarBackground />
      <Navbar />
      <PeerConstellation />
      <MyDeviceFooter />

      <DropZoneOverlay visible={isDragging} />
      <ToastContainer />

      <ReceiveFileModal />
      <SendTextModal />
      <ReceiveTextModal />
      <PairDeviceModal />
      <PublicRoomModal />
      <SettingsModal />
      <AboutModal />
    </div>
  );
}

export default App;
