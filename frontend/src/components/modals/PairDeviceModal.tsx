import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Trash2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { signalingClient } from '../../services/signalingClient';
import { useDropStore } from '../../store/useDropStore';

export function PairDeviceModal() {
  const activeModal = useDropStore((s) => s.activeModal);
  const setActiveModal = useDropStore((s) => s.setActiveModal);
  const pendingPairCode = useDropStore((s) => s.pendingPairCode);
  const setPendingPairCode = useDropStore((s) => s.setPendingPairCode);
  const pairedDevices = useDropStore((s) => s.pairedDevices);
  const removePairedDevice = useDropStore((s) => s.removePairedDevice);

  const [joinCode, setJoinCode] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const isOpen = activeModal === 'pair';

  useEffect(() => {
    if (isOpen && !pendingPairCode) {
      signalingClient.send({ type: 'pair-device-initiate' });
    }
  }, [isOpen, pendingPairCode]);

  if (!isOpen) return null;

  const pairUrl = pendingPairCode
    ? `${window.location.origin}/?pair=${pendingPairCode.code}`
    : '';

  const handleClose = () => {
    if (pendingPairCode) {
      signalingClient.send({
        type: 'pair-device-cancel',
        code: pendingPairCode.code,
      });
      setPendingPairCode(null);
    }
    setActiveModal(null);
  };

  const handleCopyLink = async () => {
    if (!pairUrl) return;
    await navigator.clipboard.writeText(pairUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) return;
    signalingClient.send({ type: 'pair-device-join', code: cleaned });
    setJoinCode('');
  };

  const handleUnpair = (pairKey: string) => {
    removePairedDevice(pairKey);
    signalingClient.send({ type: 'unpair-device', pairKey });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-violet-400" />
            <h3 className="text-base font-bold">Pair Devices Permanently</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Paired devices discover each other across different networks (Wi-Fi ↔ 5G).
        </p>

        {/* Generated 6-digit code & QR */}
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          {pendingPairCode ? (
            <>
              <div className="rounded-2xl bg-white p-3">
                <QRCodeSVG value={pairUrl} size={136} />
              </div>
              <div className="mt-3 font-mono text-2xl font-bold tracking-[0.3em] text-violet-400">
                {pendingPairCode.code}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-card-hover)]"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Pairing Link
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="py-6 text-xs text-[var(--text-secondary)]">
              Generating 6-digit pairing code...
            </div>
          )}
        </div>

        {/* Enter code */}
        <form onSubmit={handleJoin} className="mt-4 flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 6-digit code"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-sm tracking-widest outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={joinCode.length !== 6}
            className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            Pair
          </button>
        </form>

        {/* Paired list */}
        {pairedDevices.length > 0 && (
          <div className="mt-5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Paired Devices ({pairedDevices.length})
            </h4>
            <div className="mt-2 space-y-2">
              {pairedDevices.map((d) => (
                <div
                  key={d.pairKey}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <span className="font-medium">{d.peerName}</span>
                  <button
                    type="button"
                    onClick={() => handleUnpair(d.pairKey)}
                    className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                    title="Unpair device"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
