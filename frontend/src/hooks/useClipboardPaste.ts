import { useEffect } from 'react';
import { useDropStore } from '../store/useDropStore';

export function useClipboardPaste(): void {
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;

      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }

      if (files.length > 0) {
        e.preventDefault();
        useDropStore.getState().setPendingFilesToSend(files);
        useDropStore
          .getState()
          .addToast(
            `Clipboard image ready — click a device to send.`,
            'info'
          );
        return;
      }

      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim().length > 0) {
        const peers = useDropStore.getState().peers;
        if (peers.length === 1) {
          useDropStore.getState().setSendTextTarget(peers[0]);
        } else if (peers.length > 1) {
          useDropStore
            .getState()
            .addToast(
              'Right-click or tap the message icon on a peer to send text.',
              'info'
            );
        }
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);
}
