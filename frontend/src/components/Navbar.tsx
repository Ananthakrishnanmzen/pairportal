import {
  Info,
  Link2,
  Moon,
  Radio,
  Settings,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import logoUrl from '../assets/logo.svg';
import { useDropStore } from '../store/useDropStore';

export function Navbar() {
  const pairedCount = useDropStore((s) => s.pairedDevices.length);
  const publicRoom = useDropStore((s) => s.publicRoom);
  const settings = useDropStore((s) => s.settings);
  const updateSettings = useDropStore((s) => s.updateSettings);
  const setActiveModal = useDropStore((s) => s.setActiveModal);

  return (
    <header className="relative z-20 bg-transparent">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <img
            src={logoUrl}
            alt="Enteportal.com PairPortal"
            className="h-9 w-9 rounded-xl shadow-sm select-none"
          />
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight">
              Pair<span className="text-[#009BE0]">Portal</span>
            </h1>
            <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)]/75 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] backdrop-blur-sm sm:inline-block">
              Ente<span className="font-semibold text-[#009BE0]">portal</span>.com
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('pair')}
            title="Pair Device"
            className="relative flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 px-2.5 py-2 text-xs font-semibold backdrop-blur-sm transition hover:bg-[var(--bg-card-hover)]"
          >
            <Link2 className="h-4 w-4 text-[#009BE0]" />
            <span className="hidden sm:inline">Pair</span>
            {pairedCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#009BE0] px-1 text-[10px] font-bold text-white">
                {pairedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('room')}
            title="Public Room"
            className={`relative flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold backdrop-blur-sm transition ${
              publicRoom
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-500 hover:bg-amber-500/20'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/80 hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            <Radio className="h-4 w-4 text-amber-500" />
            <span className="hidden sm:inline">
              {publicRoom ? publicRoom : 'Room'}
            </span>
            {publicRoom && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-500 sm:hidden">
                {publicRoom}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              updateSettings({
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            title={
              settings.theme === 'dark'
                ? 'Switch to Light Mode'
                : 'Switch to Dark Mode'
            }
            aria-label="Toggle Theme"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-2 text-[var(--text-secondary)] backdrop-blur-sm transition hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
          >
            {settings.theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              updateSettings({ soundEnabled: !settings.soundEnabled })
            }
            title={settings.soundEnabled ? 'Mute Sounds' : 'Enable Sounds'}
            aria-label="Toggle Sound"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-2 text-[var(--text-secondary)] backdrop-blur-sm transition hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
          >
            {settings.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#009BE0]" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            title="Settings"
            aria-label="Settings"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-2 text-[var(--text-secondary)] backdrop-blur-sm transition hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('about')}
            title="About & Privacy"
            aria-label="About"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 p-2 text-[var(--text-secondary)] backdrop-blur-sm transition hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
          >
            <Info className="h-4 w-4" />
          </button>
        </nav>
      </div>
    </header>
  );
}
