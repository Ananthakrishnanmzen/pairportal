import { Shield, X } from 'lucide-react';
import { useDropStore } from '../../store/useDropStore';

export function AboutModal() {
  const activeModal = useDropStore((s) => s.activeModal);
  const setActiveModal = useDropStore((s) => s.setActiveModal);

  if (activeModal !== 'about') return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold">About PairPortal</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Part of <span className="font-semibold text-[#009BE0]">Enteportal.com</span> — Makes You Stronger
              </p>
            </div>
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

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--text-primary)]">
              Direct P2P & End-to-End Encrypted:
            </strong>{' '}
            Files and messages travel directly between browsers over WebRTC
            DTLS-encrypted DataChannels. Nothing is ever written to disk on the
            server.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">
              Privacy-First Signaling:
            </strong>{' '}
            Public IP addresses are HMAC-hashed in memory with an ephemeral
            per-boot secret so raw IPs are never stored or shared.
          </p>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div className="mb-2 font-semibold text-[var(--text-primary)]">
              Tips & Shortcuts
            </div>
            <ul className="space-y-1.5">
              <li>
                • <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Click</kbd>{' '}
                a device to send files
              </li>
              <li>
                • <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Right-click</kbd>{' '}
                (or tap message icon) to send text & links
              </li>
              <li>
                • <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Ctrl/Cmd + V</kbd>{' '}
                to paste an image from clipboard
              </li>
              <li>
                • <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Drag & Drop</kbd>{' '}
                files onto any device or anywhere on the screen
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
