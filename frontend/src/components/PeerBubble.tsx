import { useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { fileTransferService } from '../services/fileTransfer';
import { useDropStore } from '../store/useDropStore';
import type { DeviceType, PeerInfo } from '../types/protocol';

interface PeerBubbleProps {
  peer: PeerInfo;
}

function SolidDeviceIcon({ type }: { type: DeviceType }) {
  if (type === 'mobile') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-8 w-8 text-white"
        aria-hidden="true"
      >
        <path d="M7 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H7zm5 18.25a1.15 1.15 0 1 1 0-2.3 1.15 1.15 0 0 1 0 2.3zM7.5 5h9v11.5h-9V5z" />
      </svg>
    );
  }

  if (type === 'tablet') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-8 w-8 text-white"
        aria-hidden="true"
      >
        <path d="M5 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H5zm7 18.25a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2zM5.5 4.5h13v12.5h-13V4.5z" />
      </svg>
    );
  }

  // Desktop / Laptop solid filled monitor with stand
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-8 w-8 text-white"
      aria-hidden="true"
    >
      <path d="M4 3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6v2H7.5a1 1 0 1 0 0 2h9a1 1 0 1 0 0-2H14v-2h6a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H4z" />
    </svg>
  );
}

export function PeerBubble({ peer }: PeerBubbleProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);
  const [dragOver, setDragOver] = useState(false);

  const transfer = useDropStore((s) => s.activeTransfers[peer.id]);
  const transport = useDropStore((s) => s.peerTransport[peer.id] ?? 'webrtc');
  const pendingFiles = useDropStore((s) => s.pendingFilesToSend);
  const setPendingFiles = useDropStore((s) => s.setPendingFilesToSend);
  const setSendTextTarget = useDropStore((s) => s.setSendTextTarget);

  const scopeLabel =
    peer.primaryScope === 'paired'
      ? 'Paired Device'
      : peer.primaryScope === 'public-room'
        ? 'Public Room'
        : 'Local Network';

  const transportLabel =
    transport === 'webrtc' ? 'P2P Encrypted' : 'WebSocket Relay';

  const dashColorClass =
    transport === 'ws-relay'
      ? 'bg-[#F59E0B] animate-pulse'
      : peer.primaryScope === 'paired'
        ? 'bg-[#8B5CF6]'
        : peer.primaryScope === 'public-room'
          ? 'bg-[#F59E0B]'
          : 'bg-[#4285F4]';

  const handleClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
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

  const handleTouchStart = () => {
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setSendTextTarget(peer);
    }, 500);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Outer 78x78 SVG progress ring
  const radius = 36;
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
      onTouchStart={handleTouchStart}
      onTouchEnd={clearLongPress}
      onTouchMove={clearLongPress}
      onTouchCancel={clearLongPress}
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
      className="animate-float-in group relative flex w-36 cursor-pointer flex-col items-center text-center select-none"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />

      {/* Avatar wrapper for tight progress ring & hover message button */}
      <div className="relative flex h-[78px] w-[78px] items-center justify-center">
        {transfer && (
          <svg
            className="pointer-events-none absolute inset-0 h-[78px] w-[78px] -rotate-90"
            viewBox="0 0 78 78"
          >
            <circle
              cx="39"
              cy="39"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="3"
            />
            <circle
              cx="39"
              cy="39"
              r={radius}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-150"
            />
          </svg>
        )}

        <div
          className={`flex h-[68px] w-[68px] items-center justify-center rounded-full bg-gradient-to-b from-[#5E9BFF] to-[#3B7DF6] shadow-[0_6px_22px_rgba(59,130,246,0.38)] transition-transform duration-200 ${
            dragOver || (pendingFiles && pendingFiles.length > 0)
              ? 'scale-110 ring-4 ring-[#4285F4]/40'
              : 'group-hover:scale-105 active:scale-95'
          }`}
        >
          <SolidDeviceIcon type={peer.deviceType} />
        </div>

        {/* Hover-only quick message trigger */}
        <button
          type="button"
          title="Send Text / URL"
          aria-label={`Send text to ${peer.displayName}`}
          onClick={(e) => {
            e.stopPropagation();
            setSendTextTarget(peer);
          }}
          className="absolute -top-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-neutral-900/90 text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 hover:bg-neutral-800"
        >
          <MessageSquare className="h-3 w-3" />
        </button>
      </div>

      {/* Tiny horizontal status dash */}
      <div
        title={`${scopeLabel} • ${transportLabel}`}
        className={`mt-2.5 h-[5px] w-4 rounded-full ${dashColorClass}`}
      />

      {/* Peer Display Name */}
      <div className="mt-1.5 max-w-[144px] truncate text-[15px] font-medium leading-tight tracking-tight text-[var(--text-primary)]">
        {peer.displayName}
      </div>

      {/* Device / Browser sublabel or live transfer progress */}
      <div className="mt-0.5 max-w-[144px] truncate text-xs text-[var(--text-secondary)]">
        {transfer
          ? `${transfer.percent}% · ${transfer.speedMBps.toFixed(1)} MB/s`
          : `${peer.os} ${peer.browser}`}
      </div>
    </div>
  );
}
