import React, { useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  MapPin,
  Play,
  Search,
  Sparkles,
  TrainFront,
  X,
} from 'lucide-react';
import {
  COACHES,
  CoachStyle,
  LOCOMOTIVES,
  RakeConfig,
  computeRakeTotalMassTonnes,
  getCoachById,
  getLivery,
  getLocoById,
} from '../data/rollingStock';
import {
  FEATURED_CORRIDORS,
  RAILWAY_ZONES,
  RailwayZoneCode,
  STATIONS,
  getStationByCode,
} from '../data/stations';
import { WeatherMode } from '../sim/physics';
import { buildRouteCorridor } from '../sim/routeEngine';
import { simBus } from '../sim/store';

interface ConfiguratorModalProps {
  open: boolean;
  onClose: () => void;
  onApplyAndDepart: (
    rake: RakeConfig,
    originCode: string,
    destCode: string,
    timeOfDayHours: number,
    weather: WeatherMode
  ) => void;
}

type ConfigTab = 'loco' | 'consist' | 'route' | 'briefing';

export const ConfiguratorModal: React.FC<ConfiguratorModalProps> = ({
  open,
  onClose,
  onApplyAndDepart,
}) => {
  const [tab, setTab] = useState<ConfigTab>('loco');
  const [locoCategory, setLocoCategory] = useState<string>('ALL');
  const [rake, setRake] = useState<RakeConfig>(() => ({ ...simBus.rakeConfig }));
  const [originCode, setOriginCode] = useState<string>(simBus.corridor.origin.code);
  const [destCode, setDestCode] = useState<string>(simBus.corridor.destination.code);
  const [zoneFilter, setZoneFilter] = useState<RailwayZoneCode | 'ALL'>('ALL');
  const [stationSearch, setStationSearch] = useState('');
  const [selectingFor, setSelectingFor] = useState<'origin' | 'dest'>('origin');
  const [timeOfDayHours, setTimeOfDayHours] = useState<number>(simBus.environment.timeOfDayHours);
  const [weather, setWeather] = useState<WeatherMode>(simBus.environment.weather);

  // Maps-grounded route briefing & high-thinking traction advisor state
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingText, setBriefingText] = useState('');
  const [mapLinks, setMapLinks] = useState<Array<{ title: string; uri: string }>>([]);
  const [briefingError, setBriefingError] = useState('');

  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorText, setAdvisorText] = useState('');
  const [advisorError, setAdvisorError] = useState('');

  const selectedLoco = useMemo(() => getLocoById(rake.locoId), [rake.locoId]);
  const selectedLivery = useMemo(
    () => getLivery(selectedLoco, rake.liveryId),
    [selectedLoco, rake.liveryId]
  );
  const selectedCoach = useMemo(() => getCoachById(rake.coachId), [rake.coachId]);
  const massSummary = useMemo(() => computeRakeTotalMassTonnes(rake), [rake]);
  const originStation = useMemo(() => getStationByCode(originCode), [originCode]);
  const destStation = useMemo(() => getStationByCode(destCode), [destCode]);
  const previewCorridor = useMemo(
    () => buildRouteCorridor(originCode, destCode),
    [originCode, destCode]
  );

  const filteredLocos = useMemo(() => {
    if (locoCategory === 'ALL') return LOCOMOTIVES;
    return LOCOMOTIVES.filter((l) => l.category === locoCategory);
  }, [locoCategory]);

  const filteredStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase();
    return STATIONS.filter((st) => {
      if (zoneFilter !== 'ALL' && st.zone !== zoneFilter) return false;
      if (!q) return true;
      return (
        st.code.toLowerCase().includes(q) ||
        st.name.toLowerCase().includes(q) ||
        st.state.toLowerCase().includes(q) ||
        st.zone.toLowerCase().includes(q)
      );
    }).slice(0, 80);
  }, [zoneFilter, stationSearch]);

  if (!open) return null;

  const handleSelectLoco = (locoId: string) => {
    const nextLoco = getLocoById(locoId);
    const isFreightLoco = nextLoco.category.includes('Freight');
    const curCoach = getCoachById(rake.coachId);
    let nextCoachId: CoachStyle = rake.coachId;
    let nextCount = rake.consistCount;

    if (nextLoco.isFixedConsist && nextLoco.fixedConsistLength) {
      nextCount = nextLoco.fixedConsistLength;
    } else if (isFreightLoco && curCoach.category !== 'freight') {
      nextCoachId = 'boxnhl';
      nextCount = 42;
    } else if (!isFreightLoco && curCoach.category === 'freight') {
      nextCoachId = 'lhb_rajdhani';
      nextCount = 16;
    }

    setRake({
      locoId: nextLoco.id,
      liveryId: nextLoco.liveries[0].id,
      coachId: nextCoachId,
      consistCount: nextCount,
      pushPullRearLoco: false,
    });
  };

  const handleSelectCoach = (coachId: CoachStyle) => {
    const c = getCoachById(coachId);
    const maxAllowed = c.category === 'freight' ? 58 : 24;
    setRake((prev) => ({
      ...prev,
      coachId,
      consistCount: Math.min(maxAllowed, Math.max(4, prev.consistCount)),
    }));
  };

  const handlePickFeatured = (fc: (typeof FEATURED_CORRIDORS)[number]) => {
    setOriginCode(fc.originCode);
    setDestCode(fc.destCode);
    setRake({
      locoId: fc.defaultLocoId,
      liveryId: fc.defaultLiveryId,
      coachId: fc.defaultCoachId,
      consistCount: fc.defaultConsistCount,
      pushPullRearLoco: fc.defaultLiveryId === 'wap5_amrit',
    });
  };

  const fetchMapsBriefing = async () => {
    setBriefingLoading(true);
    setBriefingError('');
    try {
      const resp = await fetch('/api/route-briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originName: originStation.name,
          originCode: originStation.code,
          destName: destStation.name,
          destCode: destStation.code,
          lat: originStation.lat,
          lng: originStation.lng,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setBriefingError(data.error || 'Unable to load route briefing.');
      } else {
        setBriefingText(data.text || '');
        setMapLinks(Array.isArray(data.mapLinks) ? data.mapLinks : []);
      }
    } catch {
      setBriefingError('Network error while requesting Maps-grounded route briefing.');
    } finally {
      setBriefingLoading(false);
    }
  };

  const fetchTractionAdvisor = async () => {
    setAdvisorLoading(true);
    setAdvisorError('');
    try {
      const consistSummary = selectedLoco.isFixedConsist
        ? `${selectedLoco.fixedConsistLength}-car self-propelled trainset`
        : `${rake.consistCount} × ${selectedCoach.name}`;
      const resp = await fetch('/api/traction-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locoName: selectedLoco.name,
          hp: selectedLoco.horsepower,
          totalMassTonnes: Math.round(massSummary.totalMassTonnes),
          consistSummary,
          originName: originStation.name,
          destName: destStation.name,
          isGhatRoute: previewCorridor.isGhatRoute,
          weather,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAdvisorError(data.error || 'Unable to generate traction plan.');
      } else {
        setAdvisorText(data.text || '');
      }
    } catch {
      setAdvisorError('Network error while requesting traction advisory.');
    } finally {
      setAdvisorLoading(false);
    }
  };

  const maxConsistSlider = selectedCoach.category === 'freight' ? 58 : 24;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rake and Pan-India Route Configurator"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 md:p-6 pointer-events-auto"
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col rounded-lg border border-[#2B3544] bg-[#0F141B] shadow-2xl overflow-hidden">
        {/* Top Configurator Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#202937] bg-[#131922] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <TrainFront className="h-6 w-6 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-white leading-none truncate">
                Rake &amp; Pan-India Route Configurator
              </h2>
              <p className="mt-1 text-xs text-slate-400 font-mono-num truncate">
                {selectedLoco.classCode} ({selectedLivery.shed}) · {massSummary.totalVehicles} vehicles · {Math.round(massSummary.totalMassTonnes).toLocaleString()} t · {originStation.code} → {destStation.code} ({previewCorridor.realDistanceKm} km)
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Configurator"
            onClick={onClose}
            className="rounded border border-[#2D3848] bg-[#171F2B] p-2 text-slate-300 hover:border-slate-500 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-[#202937] bg-[#10151D] px-6 pt-3 overflow-x-auto">
          {(
            [
              ['loco', '1. Locomotive & Livery'],
              ['consist', '2. Coaches & Freight Rake'],
              ['route', '3. Pan-India Route (19 Zones)'],
              ['briefing', '4. Route & Traction Briefing'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'border-amber-400 text-amber-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Main Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: LOCOMOTIVE & LIVERY */}
          {tab === 'loco' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  'ALL',
                  'Electric Passenger',
                  'Electric Freight',
                  'Diesel Passenger',
                  'Diesel Freight',
                  'Trainset & EMU',
                ].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLocoCategory(cat)}
                    className={`rounded px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                      locoCategory === cat
                        ? 'bg-[#C81E1E] text-white'
                        : 'bg-[#171F2B] text-slate-300 hover:bg-[#1E293B]'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Locomotives (14)' : cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredLocos.map((loco) => {
                  const active = loco.id === rake.locoId;
                  const liv = loco.liveries[0];
                  return (
                    <button
                      key={loco.id}
                      type="button"
                      onClick={() => handleSelectLoco(loco.id)}
                      className={`text-left rounded-lg border p-4 transition ${
                        active
                          ? 'border-amber-400 bg-[#18212F]'
                          : 'border-[#222C3A] bg-[#121821] hover:border-[#3B485B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xl font-bold text-white">{loco.name}</span>
                        <span
                          className="h-3.5 w-8 rounded-sm border border-white/25 shrink-0"
                          style={{
                            background: `linear-gradient(90deg, ${liv.primaryColor} 60%, ${liv.stripeColor} 60%)`,
                          }}
                        />
                      </div>
                      <div className="mt-1 text-xs font-medium text-amber-400/90 font-mono-num">
                        {loco.horsepower.toLocaleString()} HP · {loco.maxSpeedKmh} km/h · {loco.wheelArrangement} · {loco.axleLoadTonnes}t axle
                      </div>
                      <p className="mt-2 text-xs text-slate-400 leading-relaxed">{loco.description}</p>
                    </button>
                  );
                })}
              </div>

              {/* Livery & Shed Selector for Active Locomotive */}
              <div className="border-t border-[#202937] pt-5">
                <h3 className="text-sm font-bold text-slate-100">
                  Shed Livery &amp; Traction Options — {selectedLoco.name}
                </h3>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {selectedLoco.liveries.map((liv) => {
                    const isSel = liv.id === selectedLivery.id;
                    return (
                      <button
                        key={liv.id}
                        type="button"
                        onClick={() =>
                          setRake((prev) => ({
                            ...prev,
                            liveryId: liv.id,
                            pushPullRearLoco: liv.id === 'wap5_amrit' ? true : prev.pushPullRearLoco,
                          }))
                        }
                        className={`flex items-center gap-3 rounded border px-4 py-2.5 text-xs font-semibold transition ${
                          isSel
                            ? 'border-amber-400 bg-[#1B2433] text-white'
                            : 'border-[#283344] bg-[#131922] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="h-4 w-6 rounded-sm border border-white/30"
                          style={{
                            background: `linear-gradient(135deg, ${liv.primaryColor} 55%, ${liv.stripeColor} 55%)`,
                          }}
                        />
                        <span>{liv.name}</span>
                      </button>
                    );
                  })}

                  {selectedLoco.isPushPullCapable && (
                    <label className="ml-2 flex items-center gap-2 text-xs font-semibold text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rake.pushPullRearLoco}
                        onChange={(e) =>
                          setRake((prev) => ({ ...prev, pushPullRearLoco: e.target.checked }))
                        }
                        className="h-4 w-4 accent-amber-500"
                      />
                      Enable Twin-Loco Amrit Bharat Push-Pull Mode (12,000 HP)
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CONSIST & WAGONS */}
          {tab === 'consist' && (
            <div className="space-y-6">
              {selectedLoco.isFixedConsist ? (
                <div className="rounded-lg border border-amber-500/40 bg-[#1A1A14] p-5">
                  <h3 className="font-display text-2xl font-bold text-amber-300">
                    Fixed Self-Propelled Trainset Selected
                  </h3>
                  <p className="mt-1 text-sm text-slate-300">
                    <strong>{selectedLoco.name}</strong> operates as a fixed{' '}
                    <strong>{selectedLoco.fixedConsistLength}-car</strong> distributed-power rake (
                    {Math.round(massSummary.totalLengthMeters)}m length, {massSummary.totalMassTonnes} tonnes).
                    Switch to any Electric or Diesel Locomotive in Tab 1 to customize up to 24 passenger coaches or 58 freight wagons.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#202937] pb-5">
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Consist Length: <span className="font-mono-num text-amber-400">{rake.consistCount} {selectedCoach.category === 'freight' ? 'Wagons' : 'Coaches'}</span>
                      </h3>
                      <p className="mt-1 text-xs text-slate-400 font-mono-num">
                        Total Rake Mass: {Math.round(massSummary.totalMassTonnes).toLocaleString()} tonnes · Total Length: {Math.round(massSummary.totalLengthMeters)} m · Max Coach Speed: {selectedCoach.maxSpeedKmh} km/h
                      </p>
                    </div>
                    <div className="flex items-center gap-3 w-full md:w-80">
                      <span className="text-xs font-mono-num text-slate-400">1</span>
                      <input
                        type="range"
                        aria-label="Consist coach or wagon count"
                        min={1}
                        max={maxConsistSlider}
                        value={Math.min(maxConsistSlider, rake.consistCount)}
                        onChange={(e) =>
                          setRake((prev) => ({ ...prev, consistCount: Number(e.target.value) }))
                        }
                        className="w-full accent-[#C81E1E]"
                      />
                      <span className="text-xs font-mono-num text-slate-400">{maxConsistSlider}</span>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                      Passenger Coaches — LHB &amp; ICF (Up to 24 Coaches)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      {COACHES.filter((c) => c.category === 'passenger').map((coach) => {
                        const active = coach.id === rake.coachId;
                        return (
                          <button
                            key={coach.id}
                            type="button"
                            onClick={() => handleSelectCoach(coach.id)}
                            className={`text-left rounded-lg border p-3.5 transition ${
                              active
                                ? 'border-amber-400 bg-[#18212F]'
                                : 'border-[#222C3A] bg-[#121821] hover:border-[#3B485B]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white">{coach.name}</span>
                              <span
                                className="h-3 w-6 rounded-sm border border-white/25 shrink-0"
                                style={{
                                  background: `linear-gradient(90deg, ${coach.primaryColor} 55%, ${coach.secondaryColor} 55%)`,
                                }}
                              />
                            </div>
                            <div className="mt-1 text-[11px] text-amber-400/90 font-mono-num">
                              {coach.massTonnes}t · {coach.maxSpeedKmh} km/h
                            </div>
                            <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">{coach.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                      Freight Wagons — Heavy Haul (Up to 58 Wagons)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {COACHES.filter((c) => c.category === 'freight').map((wagon) => {
                        const active = wagon.id === rake.coachId;
                        return (
                          <button
                            key={wagon.id}
                            type="button"
                            onClick={() => handleSelectCoach(wagon.id)}
                            className={`text-left rounded-lg border p-3.5 transition ${
                              active
                                ? 'border-amber-400 bg-[#18212F]'
                                : 'border-[#222C3A] bg-[#121821] hover:border-[#3B485B]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white">{wagon.name}</span>
                              <span
                                className="h-3 w-6 rounded-sm border border-white/25 shrink-0"
                                style={{ backgroundColor: wagon.primaryColor }}
                              />
                            </div>
                            <div className="mt-1 text-[11px] text-amber-400/90 font-mono-num">
                              {wagon.massTonnes}t loaded · {wagon.lengthMeters}m
                            </div>
                            <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">{wagon.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: PAN-INDIA 19-ZONE ROUTE & STATION SELECTOR */}
          {tab === 'route' && (
            <div className="space-y-6">
              {/* Featured Iconic Corridors */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Featured Indian Railways Corridors
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {FEATURED_CORRIDORS.map((fc) => {
                    const isSel = originCode === fc.originCode && destCode === fc.destCode;
                    return (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => handlePickFeatured(fc)}
                        className={`text-left rounded-lg border p-3.5 transition ${
                          isSel
                            ? 'border-amber-400 bg-[#18212F]'
                            : 'border-[#222C3A] bg-[#121821] hover:border-[#3B485B]'
                        }`}
                      >
                        <div className="text-sm font-bold text-white">{fc.name}</div>
                        <p className="mt-1 text-[11px] text-slate-400 leading-snug">{fc.highlight}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Any-to-Any Origin -> Destination Selector */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[#202937] pt-5">
                <button
                  type="button"
                  onClick={() => setSelectingFor('origin')}
                  className={`rounded-lg border p-4 text-left transition ${
                    selectingFor === 'origin'
                      ? 'border-emerald-400 bg-[#12211D]'
                      : 'border-[#243040] bg-[#121821]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-emerald-400">ORIGIN STATION (CLICK TO PICK)</div>
                  <div className="mt-1 font-display text-2xl font-bold text-white">
                    {originStation.name} ({originStation.code})
                  </div>
                  <div className="mt-1 text-xs text-slate-400 font-mono-num">
                    {originStation.zone} · {originStation.state} · MSL +{originStation.elevationM}m · {originStation.hindiName}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectingFor('dest')}
                  className={`rounded-lg border p-4 text-left transition ${
                    selectingFor === 'dest'
                      ? 'border-amber-400 bg-[#211C12]'
                      : 'border-[#243040] bg-[#121821]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-amber-400">DESTINATION STATION (CLICK TO PICK)</div>
                  <div className="mt-1 font-display text-2xl font-bold text-white">
                    {destStation.name} ({destStation.code})
                  </div>
                  <div className="mt-1 text-xs text-slate-400 font-mono-num">
                    {destStation.zone} · {destStation.state} · MSL +{destStation.elevationM}m · {destStation.hindiName}
                  </div>
                </button>
              </div>

              {/* Corridor Preview Stats */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#222C3A] bg-[#131922] px-4 py-3 text-xs font-mono-num text-slate-300">
                <span>
                  Corridor Length: <strong className="text-white">{previewCorridor.realDistanceKm} km</strong> · Intermediate Stops: <strong className="text-white">{previewCorridor.stops.length - 2}</strong> (Real + Procedural Halts)
                </span>
                <span>
                  Max Speed: <strong className="text-amber-400">{previewCorridor.maxLineSpeedKmh} km/h</strong> · Terrain:{' '}
                  <strong className="text-white">{previewCorridor.isGhatRoute ? 'Steep Ghat Section' : 'Main Line'}</strong>
                </span>
              </div>

              {/* Search & 19-Zone Filter Bar */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={stationSearch}
                      onChange={(e) => setStationSearch(e.target.value)}
                      placeholder={`Search ${STATIONS.length} real Indian stations by code (CSMT, NDLS, MAS, SBC, HWH...) or state...`}
                      className="w-full rounded border border-[#2D3848] bg-[#131922] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter by Indian Railways Zone"
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value as RailwayZoneCode | 'ALL')}
                    className="rounded border border-[#2D3848] bg-[#131922] px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="ALL">All 19 Zones ({STATIONS.length} Stations)</option>
                    {RAILWAY_ZONES.map((z) => (
                      <option key={z.code} value={z.code}>
                        {z.code} — {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Station Selection Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                  {filteredStations.map((st) => {
                    const isOrigin = st.code === originCode;
                    const isDest = st.code === destCode;
                    return (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => {
                          if (selectingFor === 'origin') {
                            setOriginCode(st.code);
                            setSelectingFor('dest');
                          } else {
                            setDestCode(st.code);
                          }
                        }}
                        className={`rounded border px-3 py-2 text-left transition ${
                          isOrigin
                            ? 'border-emerald-400 bg-[#12251E]'
                            : isDest
                              ? 'border-amber-400 bg-[#251E12]'
                              : 'border-[#202937] bg-[#131922] hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono-num text-xs font-bold text-amber-400">{st.code}</span>
                          <span className="text-[10px] font-mono-num text-slate-400">{st.zone}</span>
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-white truncate">{st.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {st.state} · +{st.elevationM}m
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time of Day & Weather Presets */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[#202937] pt-4">
                <div>
                  <div className="text-xs font-bold text-slate-300 mb-2">
                    Departure Time of Day: <span className="font-mono-num text-amber-400">{Math.floor(timeOfDayHours).toString().padStart(2, '0')}:00</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {[
                      ['Dawn', 6.2],
                      ['Noon', 12.5],
                      ['Golden Hour', 17.6],
                      ['Night', 22.0],
                    ].map(([label, hr]) => (
                      <button
                        key={String(label)}
                        type="button"
                        onClick={() => setTimeOfDayHours(Number(hr))}
                        className={`rounded px-3 py-1.5 text-xs font-semibold transition ${
                          Math.abs(timeOfDayHours - Number(hr)) < 1.2
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-[#171F2B] text-slate-300 hover:bg-[#1E293B]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-300 mb-2">Weather &amp; Rail Adhesion</div>
                  <div className="flex items-center gap-2">
                    {(
                      [
                        ['clear', 'Clear Sky (High Adhesion)'],
                        ['monsoon', 'Indian Monsoon Rain'],
                        ['fog', 'Dense Winter Fog'],
                      ] as const
                    ).map(([wId, wLabel]) => (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => setWeather(wId)}
                        className={`rounded px-3 py-1.5 text-xs font-semibold transition ${
                          weather === wId
                            ? 'bg-[#C81E1E] text-white'
                            : 'bg-[#171F2B] text-slate-300 hover:bg-[#1E293B]'
                        }`}
                      >
                        {wLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: REAL-WORLD MAPS ROUTE BRIEFING & DEEP TRACTION ADVISOR */}
          {tab === 'briefing' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Google Maps Grounded Corridor Geography */}
              <div className="rounded-lg border border-[#222C3A] bg-[#121821] p-5 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-emerald-400" />
                    <h3 className="font-display text-xl font-bold text-white">
                      Maps-Grounded Corridor Briefing
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={briefingLoading}
                    onClick={fetchMapsBriefing}
                    className="rounded bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                  >
                    {briefingLoading ? 'Fetching Maps Data...' : 'Fetch Corridor Info'}
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Retrieves real-world geographical landmarks, major intermediate junctions, and Google Maps place links for{' '}
                  <strong className="text-slate-200">{originStation.name} → {destStation.name}</strong>.
                </p>

                {briefingError && (
                  <div className="mt-4 rounded border border-amber-500/40 bg-[#221A10] p-3 text-xs text-amber-300">
                    {briefingError}
                  </div>
                )}

                {briefingText && (
                  <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-200 whitespace-pre-line">
                    {briefingText}
                    {mapLinks.length > 0 && (
                      <div className="border-t border-[#222C3A] pt-3">
                        <div className="text-[11px] font-bold text-emerald-400 mb-1.5">Google Maps Sources</div>
                        <ul className="space-y-1">
                          {mapLinks.map((lnk, idx) => (
                            <li key={`${lnk.uri}_${idx}`}>
                              <a
                                href={lnk.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-sky-400 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {lnk.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {!briefingText && !briefingError && !briefingLoading && (
                  <div className="mt-6 flex-1 rounded border border-dashed border-[#283446] p-4 text-xs text-slate-400">
                    <Compass className="h-5 w-5 text-slate-500 mb-2" />
                    Offline Corridor Summary Ready: {previewCorridor.stops.length} stops across{' '}
                    {previewCorridor.realDistanceKm} km ({originStation.zone} → {destStation.zone}). Click
                    &ldquo;Fetch Corridor Info&rdquo; for live Google Maps place grounding.
                  </div>
                )}
              </div>

              {/* High-Thinking Chief Loco Inspector Traction Plan */}
              <div className="rounded-lg border border-[#222C3A] bg-[#121821] p-5 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    <h3 className="font-display text-xl font-bold text-white">
                      Chief Loco Inspector Traction Plan
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={advisorLoading}
                    onClick={fetchTractionAdvisor}
                    className="rounded bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                  >
                    {advisorLoading ? 'Analyzing Physics...' : 'Generate Driving Plan'}
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Analyzes {selectedLoco.classCode} ({selectedLoco.horsepower.toLocaleString()} HP) pulling{' '}
                  {Math.round(massSummary.totalMassTonnes).toLocaleString()}t in {weather} weather for notch, sander, and twin-pipe BP braking tips.
                </p>

                {advisorError && (
                  <div className="mt-4 rounded border border-amber-500/40 bg-[#221A10] p-3 text-xs text-amber-300">
                    {advisorError}
                  </div>
                )}

                {advisorText && (
                  <div className="mt-4 text-xs leading-relaxed text-slate-200 whitespace-pre-line">
                    {advisorText}
                  </div>
                )}

                {!advisorText && !advisorError && !advisorLoading && (
                  <div className="mt-6 flex-1 rounded border border-dashed border-[#283446] p-4 text-xs text-slate-400 space-y-1.5 font-mono-num">
                    <div>Loco Starting TE: {selectedLoco.maxTractiveEffortKn} kN</div>
                    <div>Dynamic/Regen Brake: {selectedLoco.dynamicBrakeKn} kN</div>
                    <div>Consist Mass: {Math.round(massSummary.totalMassTonnes).toLocaleString()} tonnes</div>
                    <div>BP Nominal: 5.0 kg/cm² · FP Nominal: 6.0 kg/cm²</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#202937] bg-[#131922] px-6 py-4">
          <div className="text-xs text-slate-300 font-mono-num">
            <strong>{selectedLoco.classCode}</strong> · {selectedLivery.name} ·{' '}
            <strong>
              {originStation.code} → {destStation.code}
            </strong>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#344154] bg-[#171F2B] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onApplyAndDepart(rake, originCode, destCode, timeOfDayHours, weather)
              }
              className="inline-flex items-center gap-2 rounded bg-[#C81E1E] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#DC2626]"
            >
              <Play className="h-4 w-4 fill-current" />
              Spawn Rake &amp; Depart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
