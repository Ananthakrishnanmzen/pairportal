import { Send, X } from 'lucide-react';
import { useDropStore } from '../store/useDropStore';
import { PeerBubble } from './PeerBubble';

export function PeerConstellation() {
  const peers = useDropStore((s) => s.peers);
  const pendingFiles = useDropStore((s) => s.pendingFilesToSend);
  const setPendingFiles = useDropStore((s) => s.setPendingFilesToSend);

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-6">
      {pendingFiles && pendingFiles.length > 0 && (
        <div className="animate-float-in mb-6 flex items-center gap-3 rounded-full border border-[#4285F4]/40 bg-[#4285F4]/10 px-4 py-2 text-xs font-semibold text-[#4285F4] backdrop-blur-sm">
          <Send className="h-3.5 w-3.5" />
          <span>
            Click any device below to send {pendingFiles.length}{' '}
            {pendingFiles.length === 1 ? 'file' : 'files'}
          </span>
          <button
            type="button"
            onClick={() => setPendingFiles(null)}
            className="rounded-full p-0.5 hover:bg-[#4285F4]/20"
            title="Clear queued files"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {peers.length === 0 ? (
        <div className="animate-float-in px-4 text-center select-none">
          <p className="text-base font-medium text-[#4285F4] sm:text-lg">
            Open PairPortal on other devices to send files
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Use Pair or Room above to connect across networks
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-10">
          {peers.map((peer) => (
            <PeerBubble key={peer.id} peer={peer} />
          ))}
        </div>
      )}
    </main>
  );
}
