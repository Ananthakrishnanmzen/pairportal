import { useState } from 'react';
import {
  Archive,
  Check,
  Download,
  File as FileIcon,
  Film,
  Image as ImageIcon,
  Music,
  X,
} from 'lucide-react';
import { fileTransferService } from '../../services/fileTransfer';
import { buildZipBlob } from '../../services/zipBuilder';
import { useDropStore, type ReceivedFileEntry } from '../../store/useDropStore';
import { formatBytes, formatEta } from '../../utils/format';

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function ReceiveFileModal() {
  const session = useDropStore((s) => s.incomingRequest);
  const setIncomingRequest = useDropStore((s) => s.setIncomingRequest);
  const [zipping, setZipping] = useState(false);

  if (!session) return null;

  const totalSize = session.files.reduce((sum, f) => sum + f.size, 0);

  const handleCloseAndCleanup = () => {
    for (const f of session.receivedFiles) {
      URL.revokeObjectURL(f.url);
    }
    setIncomingRequest(null);
  };

  const handleDownloadAllZip = async () => {
    if (session.receivedFiles.length === 0) return;
    setZipping(true);
    try {
      const zipBlob = await buildZipBlob(session.receivedFiles);
      const zipUrl = URL.createObjectURL(zipBlob);
      triggerDownload(zipUrl, `pairportal-files-${Date.now()}.zip`);
      setTimeout(() => URL.revokeObjectURL(zipUrl), 10_000);
    } finally {
      setZipping(false);
    }
  };

  const renderSinglePreview = (file: ReceivedFileEntry) => {
    if (file.mime.startsWith('image/')) {
      return (
        <img
          src={file.url}
          alt={file.name}
          className="max-h-64 w-full rounded-xl border border-[var(--border-subtle)] bg-black/20 object-contain"
        />
      );
    }
    if (file.mime.startsWith('audio/')) {
      return (
        <audio src={file.url} controls className="w-full" />
      );
    }
    if (file.mime.startsWith('video/')) {
      return (
        <video
          src={file.url}
          controls
          className="max-h-64 w-full rounded-xl border border-[var(--border-subtle)] bg-black"
        />
      );
    }
    return null;
  };

  const getFileIcon = (mime: string) => {
    if (mime.startsWith('image/')) return ImageIcon;
    if (mime.startsWith('audio/')) return Music;
    if (mime.startsWith('video/')) return Film;
    return FileIcon;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="animate-float-in w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">
              {session.status === 'prompt'
                ? 'Incoming File Transfer'
                : session.status === 'receiving'
                  ? 'Receiving Files...'
                  : 'Transfer Complete'}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              From <span className="font-semibold text-blue-400">{session.peerName}</span>{' '}
              • {session.files.length}{' '}
              {session.files.length === 1 ? 'file' : 'files'} ({formatBytes(totalSize)})
            </p>
          </div>
          {session.status === 'completed' && (
            <button
              type="button"
              onClick={handleCloseAndCleanup}
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Prompt State */}
        {session.status === 'prompt' && (
          <>
            <div className="mt-4 max-h-48 space-y-2 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              {session.files.map((f, idx) => {
                const Icon = getFileIcon(f.mime);
                return (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-blue-400" />
                      <span className="truncate font-medium">{f.name}</span>
                    </div>
                    <span className="shrink-0 text-[var(--text-secondary)]">
                      {formatBytes(f.size)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() =>
                  void fileTransferService.declineIncoming(session.transferId)
                }
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold transition hover:bg-[var(--bg-card-hover)]"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() =>
                  void fileTransferService.acceptIncoming(session.transferId)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
              >
                <Check className="h-4 w-4" />
                Accept
              </button>
            </div>
          </>
        )}

        {/* Receiving State */}
        {session.status === 'receiving' && (
          <div className="mt-5 space-y-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-500/15">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-150"
                style={{ width: `${session.progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>{session.progressPercent}%</span>
              <span>
                {session.speedMBps.toFixed(1)} MB/s{' '}
                {formatEta(session.etaSeconds)
                  ? `• ${formatEta(session.etaSeconds)}`
                  : ''}
              </span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  void fileTransferService.cancelTransfer(
                    session.peerId,
                    session.transferId
                  )
                }
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Completed State */}
        {session.status === 'completed' && (
          <div className="mt-4 space-y-4">
            {session.receivedFiles.length === 1 ? (
              <div className="space-y-3">
                {renderSinglePreview(session.receivedFiles[0])}
                <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
                  <span className="truncate font-medium">
                    {session.receivedFiles[0].name}
                  </span>
                  <span className="ml-2 shrink-0 text-[var(--text-secondary)]">
                    {formatBytes(session.receivedFiles[0].size)}
                  </span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCloseAndCleanup}
                    className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-card-hover)]"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        session.receivedFiles[0].url,
                        session.receivedFiles[0].name
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Download className="h-4 w-4" />
                    Save File
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="max-h-60 space-y-2 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  {session.receivedFiles.map((file, idx) => {
                    const Icon = getFileIcon(file.mime);
                    return (
                      <div
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {file.mime.startsWith('image/') ? (
                            <img
                              src={file.url}
                              alt={file.name}
                              className="h-9 w-9 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
                              <Icon className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium">
                              {file.name}
                            </div>
                            <div className="text-[10px] text-[var(--text-secondary)]">
                              {formatBytes(file.size)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerDownload(file.url, file.name)}
                          className="shrink-0 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-semibold hover:bg-[var(--bg-card-hover)]"
                        >
                          Save
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCloseAndCleanup}
                    className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-card-hover)]"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={zipping}
                    onClick={() => void handleDownloadAllZip()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                  >
                    <Archive className="h-4 w-4" />
                    {zipping ? 'Creating ZIP...' : 'Download All as ZIP'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
