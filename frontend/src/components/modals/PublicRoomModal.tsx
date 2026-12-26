import { useState } from 'react';
import { Check, Copy, LogOut, Plus, Radio, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { signalingClient } from '../../services/signalingClient';
import { useDropStore } from '../../store/useDropStore';

export function PublicRoomModal() {
  const activeModal = useDropStore((s) => s.activeModal);
  const setActiveModal = useDropStore((s) => s.setActiveModal);
  const publicRoom = useDropStore((s) => s.publicRoom);

  const [roomInput, setRoomInput] = useState('');
  const [copied, setCopied] = useState(false);

  if (activeModal !== 'room') return null;

  const roomUrl = publicRoom
    ? `${window.location.origin}/?room=${publicRoom}`
    : '';

  const handleCreate = () => {
    signalingClient.send({ type: 'join-public-room' });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (cleaned.length !== 5) return;
    signalingClient.send({ type: 'join-public-room', roomCode: cleaned });
    setRoomInput('');
  };

  const handleLeave = () => {
    signalingClient.send({ type: 'leave-public-room' });
  };

  const handleCopy = async () => {
    if (!roomUrl) return;
    await navigator.clipboard.writeText(roomUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="h-5 w-5 text-amber-400" />
            <h3 className="text-base font-bold">Public Room</h3>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Share a temporary 5-letter room code to discover anyone in the same
          room across any network.
        </p>

        {publicRoom ? (
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-amber-500/30 bg-[var(--bg-canvas)] p-4">
            <div className="rounded-2xl bg-white p-3">
              <QRCodeSVG value={roomUrl} size={136} />
            </div>
            <div className="mt-3 font-mono text-2xl font-bold tracking-[0.35em] text-amber-400">
              {publicRoom}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-card-hover)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied Link
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Room Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleLeave}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                Leave Room
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <button
              type="button"
              onClick={handleCreate}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              Create New Public Room
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
              <span className="mx-3 text-[11px] text-[var(--text-secondary)]">
                or join existing
              </span>
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
            </div>

            <form onSubmit={handleJoin} className="flex gap-2">
              <input
                type="text"
                maxLength={5}
                value={roomInput}
                onChange={(e) =>
                  setRoomInput(
                    e.target.value.toUpperCase().replace(/[^A-Z]/g, '')
                  )
                }
                placeholder="5-letter code (e.g. KXMPT)"
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-sm uppercase tracking-widest outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={roomInput.length !== 5}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                Join
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
