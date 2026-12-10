import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded border border-[#3B485B] bg-[#151C26] px-4 py-2 text-xs font-semibold text-slate-100 transition hover:border-amber-500/70 hover:bg-[#1E2736] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-amber-400" />
        Install Desktop App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded border border-[#3B485B] bg-[#151C26] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-500/70 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-amber-400" />
          Install App
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto">
            <div className="w-full max-w-sm rounded-lg border border-[#2B3544] bg-[#11161E] p-6">
              <h3 className="font-display text-xl font-bold text-slate-100">Install Bharat Rail Sim</h3>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in your Safari toolbar.<br />
                2. Select <strong>Add to Home Screen</strong> for full-screen offline driving.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded bg-[#C81E1E] py-2 text-sm font-semibold text-white hover:bg-[#B91C1C]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 rounded border border-amber-500/60 bg-[#1B160C] px-3 py-1.5 text-xs font-semibold text-amber-300 shadow-lg pointer-events-none"
    >
      Offline Mode · Full 3D simulator running locally
    </div>
  );
};
