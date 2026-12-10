import React from 'react';
import { Keyboard, Play, Settings2 } from 'lucide-react';
import { getCoachById, getLivery, getLocoById } from '../data/rollingStock';
import { simBus } from '../sim/store';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  onStart: () => void;
  onOpenConfigurator: () => void;
  onOpenHelp: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  onStart,
  onOpenConfigurator,
  onOpenHelp,
}) => {
  const loco = getLocoById(simBus.rakeConfig.locoId);
  const livery = getLivery(loco, simBus.rakeConfig.liveryId);
  const coach = getCoachById(simBus.rakeConfig.coachId);
  const { corridor } = simBus;

  const consistText = loco.isFixedConsist
    ? `${loco.fixedConsistLength}-Car Trainset`
    : `${simBus.rakeConfig.consistCount} × ${coach.shortCode}`;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12 pointer-events-none">
      {/* Subtle left-side scrim ensuring WCAG AA readability without dimming the sunlit 3D locomotive on right */}
      <div
        aria-hidden="true"
        className="fixed inset-y-0 left-0 w-full max-w-2xl bg-gradient-to-r from-[#0B0E12]/90 via-[#0B0E12]/55 to-transparent pointer-events-none"
      />

      {/* Top-Left Bespoke Indian Railways Crest Emblem & Display Title Lockup */}
      <div className="relative z-10 max-w-lg pt-4 md:pt-8 pointer-events-auto">
        <div className="flex items-center gap-4">
          {/* Code-authored Indian Railways Crest SVG */}
          <svg
            viewBox="0 0 64 64"
            className="h-14 w-14 shrink-0"
            aria-hidden="true"
          >
            <circle cx="32" cy="32" r="29" fill="#11161E" stroke="#F59E0B" strokeWidth="2.5" />
            <circle cx="32" cy="32" r="22" fill="none" stroke="#C81E1E" strokeWidth="2" strokeDasharray="5 3" />
            <rect x="22" y="17" width="20" height="24" rx="4" fill="#F8FAFC" stroke="#1E293B" strokeWidth="2" />
            <rect x="25" y="20" width="14" height="8" rx="1.5" fill="#0F172A" />
            <rect x="22" y="31" width="20" height="3.5" fill="#C81E1E" />
            <circle cx="27" cy="37.5" r="1.8" fill="#F59E0B" />
            <circle cx="37" cy="37.5" r="1.8" fill="#F59E0B" />
            <path d="M16 47 H48 M20 51 H44" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <div>
            <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tight text-white leading-none hud-stroke">
              BHARAT RAIL SIM
            </h1>
            <p className="mt-1.5 text-sm font-medium text-amber-400 tracking-wide hud-stroke">
              3D Indian Railways Operations &amp; Traction Simulator
            </p>
          </div>
        </div>

        {/* Clean Unboxed Active Consist & Route Summary (Zero Static Pills) */}
        <div className="mt-8 border-t border-white/15 pt-5 space-y-2">
          <div className="text-base font-semibold text-white hud-stroke">
            {corridor.origin.name} ({corridor.origin.code}) → {corridor.destination.name} ({corridor.destination.code})
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-300 hud-stroke font-mono-num">
            <span>{loco.classCode} · {livery.shed} Shed</span>
            <span aria-hidden="true">·</span>
            <span>{loco.horsepower.toLocaleString()} HP</span>
            <span aria-hidden="true">·</span>
            <span>{consistText}</span>
            <span aria-hidden="true">·</span>
            <span>{corridor.realDistanceKm} km</span>
          </div>
        </div>

        {/* Focused Primary CTA + 2 Clean Secondary Actions */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="inline-flex items-center gap-2.5 rounded bg-[#C81E1E] px-7 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            Depart Station
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenConfigurator();
            }}
            className="inline-flex items-center gap-2 rounded border border-[#3B485B] bg-[#131922] px-5 py-3.5 text-sm font-semibold text-slate-100 transition hover:border-amber-400/70 hover:bg-[#1B2432] whitespace-nowrap shrink-0"
          >
            <Settings2 className="h-4 w-4 text-amber-400" />
            Rake &amp; Route Configurator
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHelp();
            }}
            className="inline-flex items-center gap-2 rounded border border-[#2D3848] bg-[#0F141B] px-4 py-3.5 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
          >
            <Keyboard className="h-4 w-4 text-slate-400" />
            Controls
          </button>

          <PWAInstallButton />
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Borderless Control Hint */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 text-xs font-medium text-slate-300 hud-stroke font-mono-num">
        <div>
          W/S Throttle · A/D Train Brake · Q/E Loco Brake · R/F Reverser · P Pantograph · V VCB · X Sander · Space Horn · 1–5 Camera · F1 HUD
        </div>
        <div className="text-slate-400">
          19 Zones · 300+ Real Stations · Twin-Pipe Air Brakes &amp; Kavach ATP
        </div>
      </div>
    </div>
  );
};
