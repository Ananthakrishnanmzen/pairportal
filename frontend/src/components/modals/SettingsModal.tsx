import { useState } from 'react';
import { Settings as SettingsIcon, X } from 'lucide-react';
import { signalingClient } from '../../services/signalingClient';
import { useDropStore } from '../../store/useDropStore';

export function SettingsModal() {
  const activeModal = useDropStore((s) => s.activeModal);
  const setActiveModal = useDropStore((s) => s.setActiveModal);
  const myDisplayName = useDropStore((s) => s.myDisplayName);
  const settings = useDropStore((s) => s.settings);
  const updateSettings = useDropStore((s) => s.updateSettings);
  const backendWsFallbackEnabled = useDropStore(
    (s) => s.backendWsFallbackEnabled
  );

  const [nameDraft, setNameDraft] = useState(
    settings.customDisplayName || myDisplayName
  );

  if (activeModal !== 'settings') return null;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim().slice(0, 40);
    if (!trimmed) return;
    updateSettings({ customDisplayName: trimmed });
    signalingClient.send({
      type: 'update-display-name',
      displayName: trimmed,
    });
    useDropStore.getState().addToast('Display name updated.', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-blue-400" />
            <h3 className="text-base font-bold">Settings</h3>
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

        <div className="mt-5 space-y-4">
          <form onSubmit={handleSaveName} className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Device Display Name
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={40}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Save
              </button>
            </div>
          </form>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="text-xs font-semibold">
                Auto-accept from Paired Devices
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Skip the confirmation prompt for trusted paired devices
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoAcceptPaired}
              onChange={(e) =>
                updateSettings({ autoAcceptPaired: e.target.checked })
              }
              className="h-4 w-4 accent-blue-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="text-xs font-semibold">
                WebSocket Relay Fallback
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {backendWsFallbackEnabled
                  ? 'Relay via server if strict firewall blocks WebRTC'
                  : 'Disabled by signaling server'}
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!backendWsFallbackEnabled}
              checked={settings.wsFallbackEnabled && backendWsFallbackEnabled}
              onChange={(e) =>
                updateSettings({ wsFallbackEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-blue-600 disabled:opacity-40"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="text-xs font-semibold">Sound Chimes</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Soft audio cues for peer join & transfer events
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) =>
                updateSettings({ soundEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-blue-600"
            />
          </label>

          <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs font-semibold">Appearance</div>
            <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'dark' })}
                className={`rounded-lg px-3 py-1 font-semibold ${
                  settings.theme === 'dark'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Dark
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'light' })}
                className={`rounded-lg px-3 py-1 font-semibold ${
                  settings.theme === 'light'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Light
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
