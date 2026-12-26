import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { fileTransferService } from '../../services/fileTransfer';
import { useDropStore } from '../../store/useDropStore';

export function SendTextModal() {
  const target = useDropStore((s) => s.sendTextTarget);
  const setTarget = useDropStore((s) => s.setSendTextTarget);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      await fileTransferService.sendText(target.id, trimmed);
      setText('');
      setTarget(null);
    } catch {
      useDropStore.getState().addToast('Failed to send text.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Send Text or URL</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              To <span className="font-semibold text-blue-400">{target.displayName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTarget(null)}
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            autoFocus
            placeholder="Paste a link or type a message..."
            className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm outline-none focus:border-blue-500"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTarget(null)}
              className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-card-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending...' : 'Send'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
