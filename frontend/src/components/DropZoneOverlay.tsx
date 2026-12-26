import { UploadCloud } from 'lucide-react';

interface DropZoneOverlayProps {
  visible: boolean;
}

export function DropZoneOverlay({ visible }: DropZoneOverlayProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-950/50 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-blue-400 bg-[var(--bg-card)]/90 px-10 py-8 text-center shadow-2xl">
        <UploadCloud className="h-12 w-12 text-blue-400" />
        <p className="text-lg font-semibold">Drop files to share</p>
        <p className="text-xs text-[var(--text-secondary)]">
          Drop directly on a device, or anywhere to select a recipient
        </p>
      </div>
    </div>
  );
}
