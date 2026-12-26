import { useState } from 'react';
import { Check, Edit3, Wifi } from 'lucide-react';
import { signalingClient } from '../services/signalingClient';
import { useDropStore } from '../store/useDropStore';

export function MyDeviceFooter() {
  const myDisplayName = useDropStore((s) => s.myDisplayName);
  const publicRoom = useDropStore((s) => s.publicRoom);
  const pairedCount = useDropStore((s) => s.pairedDevices.length);
  const updateSettings = useDropStore((s) => s.updateSettings);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const startEditing = () => {
    setDraft(myDisplayName);
    setEditing(true);
  };

  const commitName = () => {
    const trimmed = draft.trim().slice(0, 40);
    setEditing(false);
    if (trimmed && trimmed !== myDisplayName) {
      updateSettings({ customDisplayName: trimmed });
      signalingClient.send({
        type: 'update-display-name',
        displayName: trimmed,
      });
    }
  };

  return (
    <footer className="relative z-20 flex flex-col items-center gap-2.5 px-4 pb-6 pt-2 text-center">
      {/* Bottom-center broadcast origin icon */}
      <div
        id="radar-origin-icon"
        className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#4285F4] text-white shadow-[0_0_24px_rgba(66,133,244,0.35)]"
      >
        <Wifi className="h-6 w-6" />
      </div>

      {/* Line 1: You are known as + editable pill */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-sm">
        <span className="text-[var(--text-secondary)]">You are known as</span>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitName();
            }}
            className="inline-flex items-center gap-1"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitName}
              maxLength={40}
              autoFocus
              className="w-40 rounded-full border border-[#4285F4] bg-[var(--bg-card)] px-3 py-0.5 text-sm font-semibold outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-[#4285F4] p-1 text-white"
              title="Save Name"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={startEditing}
            title="Click to rename your device"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 px-3 py-0.5 font-semibold text-[#4285F4] backdrop-blur-sm transition hover:border-[#4285F4]/50"
          >
            <span>{myDisplayName}</span>
            <Edit3 className="h-3 w-3 opacity-75" />
          </button>
        )}
      </div>

      {/* Line 2: Discoverable status */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)]">
        <span>Discoverable</span>
        <span className="rounded-full bg-[#4285F4]/15 px-2.5 py-0.5 font-medium text-[#4285F4]">
          on this network
        </span>
        {publicRoom && (
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono font-semibold text-amber-500">
            Room: {publicRoom}
          </span>
        )}
        {pairedCount > 0 && (
          <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 font-semibold text-violet-400">
            {pairedCount} Paired
          </span>
        )}
      </div>
    </footer>
  );
}
