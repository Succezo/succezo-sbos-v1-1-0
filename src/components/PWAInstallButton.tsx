import React from 'react';
import { Download, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled) {
    return compact ? null : (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-mono text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Installed App</span>
      </span>
    );
  }

  if (!canInstall) return null;

  return (
    <button
      type="button"
      onClick={() => promptInstall()}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-mono font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
      title="Install Succezo Business OS as Desktop / Mobile App"
    >
      <Download className="w-3.5 h-3.5" />
      <span>{compact ? 'Install' : 'Install App'}</span>
    </button>
  );
};
