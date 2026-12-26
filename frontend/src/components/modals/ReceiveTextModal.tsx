import { useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { useDropStore } from '../../store/useDropStore';

const URL_REGEX = /(https?:\/\/[^\s]+)/g;

export function ReceiveTextModal() {
  const incoming = useDropStore((s) => s.incomingText);
  const setIncoming = useDropStore((s) => s.setIncomingText);
  const [copied, setCopied] = useState(false);

  if (!incoming) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(incoming.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      useDropStore.getState().addToast('Could not copy to clipboard.', 'error');
    }
  };

  const parts = incoming.text.split(URL_REGEX);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Message Received</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              From{' '}
              <span className="font-semibold text-blue-400">
                {incoming.peerName}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIncoming(null)}
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed">
          {parts.map((part, idx) => {
            if (/^https?:\/\/[^\s]+$/.test(part)) {
              return (
                <a
                  key={idx}
                  href={part}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-blue-400 underline hover:text-blue-300"
                >
                  {part}
                  <ExternalLink className="inline h-3 w-3" />
                </a>
              );
            }
            return <span key={idx}>{part}</span>;
          })}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setIncoming(null)}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-card-hover)]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Text
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
