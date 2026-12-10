import React from 'react';
import { Award, RotateCcw, Settings2 } from 'lucide-react';
import { RunSummarySnapshot } from '../sim/store';

interface RunSummaryModalProps {
  summary: RunSummarySnapshot | null;
  onDriveAgain: () => void;
  onOpenConfigurator: () => void;
}

export const RunSummaryModal: React.FC<RunSummaryModalProps> = ({
  summary,
  onDriveAgain,
  onOpenConfigurator,
}) => {
  if (!summary) return null;

  const mins = Math.floor(summary.elapsedSec / 60);
  const secs = summary.elapsedSec % 60;
  const rating =
    summary.spadCount === 0 && summary.overspeedSeconds < 5
      ? 'Loco Pilot Grade A+'
      : summary.spadCount === 0
        ? 'Loco Pilot Grade B'
        : 'Kavach Safety Review Required';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Run Complete Summary"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 pointer-events-auto"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#2B3544] bg-[#10151D] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-950/80 border border-emerald-600/50 text-emerald-400">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-3xl font-bold text-white leading-none">
              Destination Reached
            </h2>
            <p className="mt-1 text-xs font-semibold text-amber-400">
              {rating} · {summary.locoName}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-300">
          Completed service from <strong>{summary.originName}</strong> to <strong>{summary.destinationName}</strong>.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-4 border-y border-[#202937] py-4 text-center">
          <div>
            <div className="text-[11px] font-semibold text-slate-400">DISTANCE</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-white">{summary.distanceKm} km</div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">RUN TIME</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-amber-400">
              {mins}:{String(secs).padStart(2, '0')}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">MAX SPEED</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">{summary.maxSpeedKmh} km/h</div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-400 font-mono-num">
          <span>Signals Passed at Danger (SPAD): {summary.spadCount}</span>
          <span>Overspeed Duration: {summary.overspeedSeconds}s</span>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onDriveAgain}
            className="flex flex-1 items-center justify-center gap-2 rounded bg-[#C81E1E] py-2.5 text-sm font-bold text-white hover:bg-[#DC2626]"
          >
            <RotateCcw className="h-4 w-4" />
            Drive Route Again
          </button>
          <button
            type="button"
            onClick={onOpenConfigurator}
            className="flex flex-1 items-center justify-center gap-2 rounded border border-[#344154] bg-[#171F2B] py-2.5 text-sm font-semibold text-slate-100 hover:border-amber-400/70"
          >
            <Settings2 className="h-4 w-4 text-amber-400" />
            New Route &amp; Rake
          </button>
        </div>
      </div>
    </div>
  );
};
