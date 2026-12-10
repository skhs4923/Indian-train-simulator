import React from 'react';
import { Keyboard, Play, RotateCcw, Settings2, Home } from 'lucide-react';
import { getLocoById } from '../data/rollingStock';
import { simBus } from '../sim/store';

interface PauseModalProps {
  open: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenConfigurator: () => void;
  onOpenHelp: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  open,
  onResume,
  onRestart,
  onOpenConfigurator,
  onOpenHelp,
  onReturnTitle,
}) => {
  if (!open) return null;
  const { physics, corridor, rakeConfig } = simBus;
  const loco = getLocoById(rakeConfig.locoId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Simulation Paused"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto"
    >
      <div className="w-full max-w-md rounded-lg border border-[#2B3544] bg-[#10151D] p-6 shadow-2xl">
        <h2 className="font-display text-3xl font-bold text-white tracking-tight">Simulation Paused</h2>
        <p className="mt-1 text-xs text-slate-400 font-mono-num">
          {loco.classCode} · {corridor.origin.code} → {corridor.destination.code}
        </p>

        {/* 3 Live Tabular Run Stats */}
        <div className="mt-5 grid grid-cols-3 gap-3 border-y border-[#202937] py-4 text-center">
          <div>
            <div className="text-[11px] font-semibold text-slate-400">DISTANCE</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-white">
              {(physics.distanceM / 1000).toFixed(1)} <span className="text-xs text-slate-400">km</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">TOP SPEED</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-amber-400">
              {Math.round(physics.maxSpeedReachedKmh)} <span className="text-xs text-slate-400">km/h</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">STATIONS</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-emerald-400">
              {physics.stationsPassed}/{corridor.stops.length - 1}
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded bg-[#C81E1E] py-2.5 text-sm font-bold text-white hover:bg-[#DC2626]"
          >
            <Play className="h-4 w-4 fill-current" />
            Resume Driving
          </button>
          <button
            type="button"
            onClick={onOpenConfigurator}
            className="flex w-full items-center justify-center gap-2 rounded border border-[#344154] bg-[#171F2B] py-2.5 text-sm font-semibold text-slate-100 hover:border-amber-400/70"
          >
            <Settings2 className="h-4 w-4 text-amber-400" />
            Change Rake or Route
          </button>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-1.5 rounded border border-[#2A3444] bg-[#131A24] py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
            <button
              type="button"
              onClick={onOpenHelp}
              className="flex items-center justify-center gap-1.5 rounded border border-[#2A3444] bg-[#131A24] py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              <Keyboard className="h-3.5 w-3.5" />
              Controls
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="flex items-center justify-center gap-1.5 rounded border border-[#2A3444] bg-[#131A24] py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              <Home className="h-3.5 w-3.5" />
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
