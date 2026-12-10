import React from 'react';
import { X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const KEY_GROUPS = [
  {
    title: 'Traction & Power',
    keys: [
      ['W / S', 'Throttle Notch Up / Down (0 to 8)'],
      ['R', 'Cycle Reverser (Forward / Neutral / Reverse)'],
      ['P', 'Raise / Lower 25kV AC Pantograph'],
      ['V', 'Close / Open VCB (Open before Neutral Sections!)'],
      ['X', 'Toggle Track Sander (Regain wheel-slip adhesion)'],
    ],
  },
  {
    title: 'Twin-Pipe Air & Dynamic Brakes',
    keys: [
      ['A / D', 'Apply / Release Train Brake A-9 (BP 5.0 kg/cm²)'],
      ['Q / E', 'Apply / Release Independent Loco Brake SA-9'],
      ['Backspace', 'Emergency Brake Dump (BP → 0.0 kg/cm²)'],
    ],
  },
  {
    title: 'Safety, Signals & Cab Systems',
    keys: [
      ['Spacebar', 'Dual-Tone Indian Railways Air Horn (Whistle at W/L)'],
      ['F', 'Open / Close Passenger Doors (when speed < 5 km/h)'],
      ['L / M', 'Cycle Headlight (High/Dim/Off) · Toggle Marker Lights'],
      ['B / K / G', 'Amber Flasher · Windshield Wipers · VCD Reset'],
    ],
  },
  {
    title: 'Cameras & Windows Desktop',
    keys: [
      ['C or 1–5', '1 Cab · 2 Chase · 3 Roof/OHE · 4 Station/Platform · 5 Coach'],
      ['Mouse Drag / Wheel', 'Orbit & Zoom Exterior Chase Camera'],
      ['F1', 'Toggle Loco Pilot HUD for clean screenshots'],
      ['H / Esc', 'Toggle Keyboard Help / Pause & Route Menu'],
    ],
  },
];

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Controls Guide"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto"
    >
      <div className="w-full max-w-3xl rounded-lg border border-[#2B3544] bg-[#10151D] p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#222B38] pb-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-white tracking-tight">
              Loco Pilot Controls &amp; Operating Procedure
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Release A9 brake (D), ensure Panto Up (P) &amp; VCB Closed (V) on electrics, set Reverser Forward (R), then notch up (W).
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Controls Guide"
            onClick={onClose}
            className="rounded border border-[#2B3544] bg-[#18202B] p-2 text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          {KEY_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-sm font-bold text-amber-400 tracking-wide">
                {group.title}
              </h3>
              <div className="divide-y divide-[#1D2633] border-t border-[#1D2633]">
                {group.keys.map(([keyCombo, desc]) => (
                  <div key={keyCombo} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <kbd className="rounded border border-[#344154] bg-[#171F2B] px-2 py-0.5 font-mono-num font-semibold text-slate-100 whitespace-nowrap shrink-0">
                      {keyCombo}
                    </kbd>
                    <span className="text-right text-slate-300">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end border-t border-[#222B38] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-[#C81E1E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#DC2626]"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
