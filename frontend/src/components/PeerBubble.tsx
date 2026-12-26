import { useRef, useState } from 'react';
import {
  Laptop,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Tablet,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import { fileTransferService } from '../services/fileTransfer';
import { useDropStore } from '../store/useDropStore';
import type { PeerInfo } from '../types/protocol';
import { formatEta } from '../utils/format';

interface PeerBubbleProps {
  peer: PeerInfo;
}

export function PeerBubble({ peer }: PeerBubbleProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const transfer = useDropStore((s) => s.activeTransfers[peer.id]);
  const transport = useDropStore((s) => s.peerTransport[peer.id] ?? 'webrtc');
  const pendingFiles = useDropStore((s) => s.pendingFilesToSend);
  const setPendingFiles = useDropStore((s) => s.setPendingFilesToSend);
  const setSendTextTarget = useDropStore((s) => s.setSendTextTarget);

  const DeviceIcon =
    peer.deviceType === 'mobile'
      ? Smartphone
      : peer.deviceType === 'tablet'
        ? Tablet
        : Laptop;

  const scopeBadge =
    peer.primaryScope === 'paired'
      ? {
          label: 'Paired',
          classes: 'bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/25',
        }
      : peer.primaryScope === 'public-room'
        ? {
            label: 'Room',
            classes: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25',
          }
        : {
            label: 'Local',
            classes: 'bg-[#009BE0]/12 text-[#009BE0] border-[#009BE0]/25',
          };

  const handleClick = () => {
    if (pendingFiles && pendingFiles.length > 0) {
      const files = pendingFiles;
      setPendingFiles(null);
      void fileTransferService.sendFiles(peer.id, files);
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > 0) {
      void fileTransferService.sendFiles(peer.id, files);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      setPendingFiles(null);
      void fileTransferService.sendFiles(peer.id, files);
    }
  };

  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = transfer
    ? circumference - (transfer.percent / 100) * circumference
    : circumference;

  return (
    <div
      onClick={handleClick}
      onContextMenu={(e) => {
        e.preventDefault();
        setSendTextTarget(peer);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        setDragOver(false);
      }}
      onDrop={handleDrop}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className={`animate-float-in portal-card group relative flex w-48 cursor-pointer flex-col items-center rounded-2xl p-4 text-center transition-all select-none sm:w-52 ${
        dragOver || (pendingFiles && pendingFiles.length > 0)
          ? 'border-[#009BE0] ring-2 ring-[#009BE0]/25'
          : 'hover:-translate-y-0.5 hover:border-[#009BE0]/50'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />

      {/* Top row: Transport status & Message button */}
      <div className="mb-2 flex w-full items-center justify-between">
        {transport === 'webrtc' ? (
          <span
            title="Direct P2P Encrypted"
            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
          >
            <ShieldCheck className="h-2.5 w-2.5" />
            P2P
          </span>
        ) : (
          <span
            title="WebSocket Relay Fallback"
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400"
          >
            <Wifi className="h-2.5 w-2.5" />
            Relayed
          </span>
        )}

        <button
          type="button"
          title="Send Text / URL"
          aria-label={`Send text to ${peer.displayName}`}
          onClick={(e) => {
            e.stopPropagation();
            setSendTextTarget(peer);
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] transition hover:border-[#009BE0]/40 hover:text-[#009BE0]"
        >
          <MessageSquare className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Device Avatar + Progress Ring */}
      <div className="relative mb-3 flex h-20 w-20 items-center justify-center">
        <svg
          className="absolute inset-0 h-20 w-20 -rotate-90"
          viewBox="0 0 88 88"
        >
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            className="text-slate-200 dark:text-slate-700"
          />
          {transfer && (
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke="#009BE0"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-150"
            />
          )}
        </svg>

        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#009BE0]/10 text-[#009BE0] transition group-hover:bg-[#009BE0]/15">
          <DeviceIcon className="h-7 w-7" />
        </div>
      </div>

      {/* Name & OS/Browser */}
      <div className="w-full truncate text-sm font-bold">
        {peer.displayName}
      </div>
      <div className="mt-0.5 w-full truncate text-[11px] text-[var(--text-secondary)]">
        {peer.os} • {peer.browser}
      </div>

      {/* Scope badge + subtle action hint */}
      <div className="mt-3 flex w-full items-center justify-center gap-1.5">
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${scopeBadge.classes}`}
        >
          {scopeBadge.label}
        </span>
      </div>

      {!transfer && (
        <div className="mt-2.5 flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] opacity-75 transition group-hover:text-[#009BE0] group-hover:opacity-100">
          <Upload className="h-3 w-3" />
          <span>Send files</span>
        </div>
      )}

      {/* Active Transfer Bar */}
      {transfer && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 w-full rounded-xl border border-[#009BE0]/30 bg-[#009BE0]/10 px-2.5 py-1.5 text-[11px]"
        >
          <div className="flex items-center justify-between font-semibold text-[#009BE0]">
            <span>
              {transfer.direction === 'send' ? 'Sending' : 'Receiving'}{' '}
              {transfer.percent}%
            </span>
            <button
              type="button"
              title="Cancel transfer"
              onClick={() =>
                void fileTransferService.cancelTransfer(
                  peer.id,
                  transfer.transferId
                )
              }
              className="rounded p-0.5 text-rose-500 hover:bg-rose-500/15"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-0.5 truncate text-[10px] text-[var(--text-secondary)]">
            {transfer.speedMBps.toFixed(1)} MB/s{' '}
            {formatEta(transfer.etaSeconds)
              ? `• ${formatEta(transfer.etaSeconds)}`
              : ''}
          </div>
        </div>
      )}
    </div>
  );
}
