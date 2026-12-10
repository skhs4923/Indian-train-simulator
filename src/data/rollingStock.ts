export type LocoPropulsion = 'electric' | 'diesel' | 'emu';

export type LocoBodyStyle =
  | 'wap7'
  | 'wap5'
  | 'wap4'
  | 'wag9'
  | 'wag12b'
  | 'wag7'
  | 'wam4'
  | 'wdp4d'
  | 'wdg4g'
  | 'alco'
  | 'vandebharat'
  | 'mumbai_emu'
  | 'memu';

export interface LocoLivery {
  id: string;
  name: string;
  shed: string;
  primaryColor: string;
  secondaryColor: string;
  stripeColor: string;
  roofColor: string;
  underframeColor: string;
  numberPrefix: string;
}

export interface LocomotiveSpec {
  id: string;
  name: string;
  classCode: string;
  category: 'Electric Passenger' | 'Electric Freight' | 'Diesel Passenger' | 'Diesel Freight' | 'Trainset & EMU';
  propulsion: LocoPropulsion;
  bodyStyle: LocoBodyStyle;
  horsepower: number; // HP
  maxSpeedKmh: number;
  maxTractiveEffortKn: number; // kN starting
  continuousTractiveEffortKn: number; // kN continuous
  dynamicBrakeKn: number; // kN dynamic/regenerative braking
  massTonnes: number;
  axleLoadTonnes: number;
  wheelArrangement: string;
  lengthMeters: number;
  isArticulatedTwin?: boolean; // WAG-12B twin-section Bo-Bo+Bo-Bo
  isPushPullCapable?: boolean; // WAP-5 Amrit Bharat push-pull
  isFixedConsist?: boolean; // Vande Bharat / EMU / MEMU
  fixedConsistLength?: number;
  soundProfile: 'igbt_3phase' | 'tap_changer' | 'emd_diesel' | 'ge_diesel' | 'alco_diesel' | 'emu_traction';
  description: string;
  liveries: LocoLivery[];
}

export type ConsistCategory = 'passenger' | 'freight';

export type CoachStyle =
  | 'lhb_rajdhani'
  | 'lhb_shatabdi'
  | 'lhb_humsafar'
  | 'lhb_garibrath'
  | 'lhb_antyodaya'
  | 'lhb_eog'
  | 'icf_blue'
  | 'icf_utkrisht'
  | 'boxnhl'
  | 'bcn'
  | 'btpn'
  | 'blcs'
  | 'bvzi';

export interface CoachSpec {
  id: CoachStyle;
  name: string;
  shortCode: string;
  category: ConsistCategory;
  lengthMeters: number;
  massTonnes: number;
  maxSpeedKmh: number;
  primaryColor: string;
  secondaryColor: string;
  stripeColor: string;
  roofColor: string;
  description: string;
  hasWindows: boolean;
  isOpenWagon?: boolean;
  isTanker?: boolean;
  isDoubleStack?: boolean;
  isGuardVan?: boolean;
}

export interface RakeConfig {
  locoId: string;
  liveryId: string;
  coachId: CoachStyle;
  consistCount: number; // up to 24 passenger or 58 freight
  pushPullRearLoco: boolean; // WAP-5 Amrit Bharat rear banker/push-pull
}

export const LOCOMOTIVES: LocomotiveSpec[] = [
  {
    id: 'wap7',
    name: 'WAP-7 (3-Phase IGBT)',
    classCode: 'WAP-7',
    category: 'Electric Passenger',
    propulsion: 'electric',
    bodyStyle: 'wap7',
    horsepower: 6350,
    maxSpeedKmh: 140,
    maxTractiveEffortKn: 322,
    continuousTractiveEffortKn: 228,
    dynamicBrakeKn: 182,
    massTonnes: 123,
    axleLoadTonnes: 20.5,
    wheelArrangement: 'Co-Co',
    lengthMeters: 20.56,
    soundProfile: 'igbt_3phase',
    description: 'Workhorse 25kV AC 3-phase passenger electric locomotive powering Rajdhani, Shatabdi, and Duronto expresses.',
    liveries: [
      {
        id: 'wap7_gzb',
        name: 'Ghaziabad (GZB) Classic White',
        shed: 'GZB',
        primaryColor: '#ECEFF4',
        secondaryColor: '#D8DEE9',
        stripeColor: '#C81E1E',
        roofColor: '#94A3B8',
        underframeColor: '#1E2530',
        numberPrefix: '304',
      },
      {
        id: 'wap7_rpm',
        name: 'Royapuram (RPM) White & Crimson',
        shed: 'RPM',
        primaryColor: '#F3F4F6',
        secondaryColor: '#E5E7EB',
        stripeColor: '#B91C1C',
        roofColor: '#64748B',
        underframeColor: '#1C222B',
        numberPrefix: '372',
      },
      {
        id: 'wap7_lgd',
        name: 'Lallaguda (LGD) White & Royal Blue',
        shed: 'LGD',
        primaryColor: '#EEF2F6',
        secondaryColor: '#DBEAFE',
        stripeColor: '#1D4ED8',
        roofColor: '#64748B',
        underframeColor: '#1E2530',
        numberPrefix: '306',
      },
    ],
  },
  {
    id: 'wap5',
    name: 'WAP-5 High-Speed Electric',
    classCode: 'WAP-5',
    category: 'Electric Passenger',
    propulsion: 'electric',
    bodyStyle: 'wap5',
    horsepower: 6000,
    maxSpeedKmh: 160,
    maxTractiveEffortKn: 258,
    continuousTractiveEffortKn: 192,
    dynamicBrakeKn: 160,
    massTonnes: 78,
    axleLoadTonnes: 19.5,
    wheelArrangement: 'Bo-Bo',
    lengthMeters: 18.16,
    isPushPullCapable: true,
    soundProfile: 'igbt_3phase',
    description: 'Aerodynamic 160 km/h high-speed Bo-Bo electric loco with Amrit Bharat twin-loco push-pull capability.',
    liveries: [
      {
        id: 'wap5_aero_gzb',
        name: 'Aerodynamic White & Red (GZB)',
        shed: 'GZB',
        primaryColor: '#F1F5F9',
        secondaryColor: '#CBD5E1',
        stripeColor: '#DC2626',
        roofColor: '#64748B',
        underframeColor: '#1E293B',
        numberPrefix: '300',
      },
      {
        id: 'wap5_amrit',
        name: 'Amrit Bharat Saffron & Slate (Push-Pull)',
        shed: 'BRC',
        primaryColor: '#EA580C',
        secondaryColor: '#334155',
        stripeColor: '#F8FAFC',
        roofColor: '#475569',
        underframeColor: '#181E27',
        numberPrefix: '350',
      },
    ],
  },
  {
    id: 'wap4',
    name: 'WAP-4 Classic Tap-Changer',
    classCode: 'WAP-4',
    category: 'Electric Passenger',
    propulsion: 'electric',
    bodyStyle: 'wap4',
    horsepower: 5000,
    maxSpeedKmh: 140,
    maxTractiveEffortKn: 308,
    continuousTractiveEffortKn: 215,
    dynamicBrakeKn: 110,
    massTonnes: 112.8,
    axleLoadTonnes: 18.8,
    wheelArrangement: 'Co-Co',
    lengthMeters: 18.79,
    soundProfile: 'tap_changer',
    description: 'Legendary red-and-cream 25kV AC DC-traction-motor mail/express locomotive with classic tap-changer notching.',
    liveries: [
      {
        id: 'wap4_hwh',
        name: 'Howrah (HWH) Classic Red & Cream',
        shed: 'HWH',
        primaryColor: '#B91C1C',
        secondaryColor: '#FDE68A',
        stripeColor: '#FEF3C7',
        roofColor: '#78716C',
        underframeColor: '#1C1917',
        numberPrefix: '226',
      },
      {
        id: 'wap4_ed',
        name: 'Erode (ED) Deep Crimson & Gold',
        shed: 'ED',
        primaryColor: '#991B1B',
        secondaryColor: '#F59E0B',
        stripeColor: '#FDE68A',
        roofColor: '#57534E',
        underframeColor: '#1C1917',
        numberPrefix: '228',
      },
    ],
  },
  {
    id: 'wag9',
    name: 'WAG-9 / WAG-9HH Heavy Freight',
    classCode: 'WAG-9HH',
    category: 'Electric Freight',
    propulsion: 'electric',
    bodyStyle: 'wag9',
    horsepower: 9000,
    maxSpeedKmh: 100,
    maxTractiveEffortKn: 510,
    continuousTractiveEffortKn: 365,
    dynamicBrakeKn: 260,
    massTonnes: 132,
    axleLoadTonnes: 22.0,
    wheelArrangement: 'Co-Co',
    lengthMeters: 20.56,
    soundProfile: 'igbt_3phase',
    description: 'High-horsepower 6,000–9,000 HP 3-phase electric freight hauler built for 58-wagon BOXNHL coal and ore rakes.',
    liveries: [
      {
        id: 'wag9_green',
        name: 'Gomoh (GMO) Forest Green & Yellow',
        shed: 'GMO',
        primaryColor: '#166534',
        secondaryColor: '#14532D',
        stripeColor: '#FACC15',
        roofColor: '#4B5563',
        underframeColor: '#18181B',
        numberPrefix: '318',
      },
      {
        id: 'wag9hh_kyn',
        name: 'Kalyan (KYN) WAG-9HH 9000HP Green',
        shed: 'KYN',
        primaryColor: '#15803D',
        secondaryColor: '#1E293B',
        stripeColor: '#F59E0B',
        roofColor: '#475569',
        underframeColor: '#18181B',
        numberPrefix: '415',
      },
    ],
  },
  {
    id: 'wag12b',
    name: 'WAG-12B (12,000 HP Twin-Section)',
    classCode: 'WAG-12B',
    category: 'Electric Freight',
    propulsion: 'electric',
    bodyStyle: 'wag12b',
    horsepower: 12000,
    maxSpeedKmh: 120,
    maxTractiveEffortKn: 706,
    continuousTractiveEffortKn: 520,
    dynamicBrakeKn: 420,
    massTonnes: 180,
    axleLoadTonnes: 22.5,
    wheelArrangement: 'Bo-Bo+Bo-Bo',
    lengthMeters: 35.0,
    isArticulatedTwin: true,
    soundProfile: 'igbt_3phase',
    description: 'India’s most powerful 12,000 HP articulated twin-section Bo-Bo+Bo-Bo electric super-freight locomotive for DFC corridors.',
    liveries: [
      {
        id: 'wag12b_mhep',
        name: 'Madhepura (SBE) DFC Blue & White',
        shed: 'SBE',
        primaryColor: '#1E3A8A',
        secondaryColor: '#F8FAFC',
        stripeColor: '#38BDF8',
        roofColor: '#64748B',
        underframeColor: '#111827',
        numberPrefix: '601',
      },
      {
        id: 'wag12b_ngp',
        name: 'Nagpur (NGP) Cobalt & Silver',
        shed: 'NGP',
        primaryColor: '#1D4ED8',
        secondaryColor: '#E2E8F0',
        stripeColor: '#F59E0B',
        roofColor: '#475569',
        underframeColor: '#111827',
        numberPrefix: '602',
      },
    ],
  },
  {
    id: 'wag7',
    name: 'WAG-7 Classic Freight Electric',
    classCode: 'WAG-7',
    category: 'Electric Freight',
    propulsion: 'electric',
    bodyStyle: 'wag7',
    horsepower: 5350,
    maxSpeedKmh: 100,
    maxTractiveEffortKn: 422,
    continuousTractiveEffortKn: 295,
    dynamicBrakeKn: 140,
    massTonnes: 123,
    axleLoadTonnes: 20.5,
    wheelArrangement: 'Co-Co',
    lengthMeters: 19.97,
    soundProfile: 'tap_changer',
    description: 'Dependable high-adhesion broad-gauge electric freight locomotive in classic Tigerface and Light Blue liveries.',
    liveries: [
      {
        id: 'wag7_tiger',
        name: 'Jhansi (JHS) Tigerface Blue & Yellow',
        shed: 'JHS',
        primaryColor: '#0284C7',
        secondaryColor: '#FACC15',
        stripeColor: '#F8FAFC',
        roofColor: '#64748B',
        underframeColor: '#1E293B',
        numberPrefix: '275',
      },
      {
        id: 'wag7_kyn',
        name: 'Kalyan (KYN) Light Blue & Red',
        shed: 'KYN',
        primaryColor: '#38BDF8',
        secondaryColor: '#E0F2FE',
        stripeColor: '#DC2626',
        roofColor: '#64748B',
        underframeColor: '#1E293B',
        numberPrefix: '284',
      },
    ],
  },
  {
    id: 'wam4',
    name: 'WAM-4 Heritage Mixed Traffic',
    classCode: 'WAM-4',
    category: 'Electric Freight',
    propulsion: 'electric',
    bodyStyle: 'wam4',
    horsepower: 3850,
    maxSpeedKmh: 120,
    maxTractiveEffortKn: 332,
    continuousTractiveEffortKn: 210,
    dynamicBrakeKn: 95,
    massTonnes: 112.8,
    axleLoadTonnes: 18.8,
    wheelArrangement: 'Co-Co',
    lengthMeters: 19.97,
    soundProfile: 'tap_changer',
    description: 'Historic mixed-traffic electric icon with distinctive dual-tone maroon and cream striping.',
    liveries: [
      {
        id: 'wam4_bsl',
        name: 'Bhusawal (BSL) Maroon & Cream',
        shed: 'BSL',
        primaryColor: '#7F1D1D',
        secondaryColor: '#FEF3C7',
        stripeColor: '#F59E0B',
        roofColor: '#52525B',
        underframeColor: '#18181B',
        numberPrefix: '212',
      },
    ],
  },
  {
    id: 'wdp4d',
    name: 'WDP-4D Dual-Cab EMD Diesel',
    classCode: 'WDP-4D',
    category: 'Diesel Passenger',
    propulsion: 'diesel',
    bodyStyle: 'wdp4d',
    horsepower: 4500,
    maxSpeedKmh: 135,
    maxTractiveEffortKn: 270,
    continuousTractiveEffortKn: 215,
    dynamicBrakeKn: 165,
    massTonnes: 123,
    axleLoadTonnes: 20.5,
    wheelArrangement: 'Bo1-1Bo',
    lengthMeters: 22.96,
    soundProfile: 'emd_diesel',
    description: '4,500 HP dual-cab EMD GT46PAC passenger diesel with deep 2-stroke turbo rumble and dynamic exhaust plume.',
    liveries: [
      {
        id: 'wdp4d_kjm',
        name: 'Krishnarajapuram (KJM) Blue & Silver',
        shed: 'KJM',
        primaryColor: '#1D4ED8',
        secondaryColor: '#E2E8F0',
        stripeColor: '#F8FAFC',
        roofColor: '#475569',
        underframeColor: '#181E27',
        numberPrefix: '402',
      },
      {
        id: 'wdp4d_bgkt',
        name: 'Bhagat Ki Kothi (BGKT) Royal Blue',
        shed: 'BGKT',
        primaryColor: '#1E3A8A',
        secondaryColor: '#CBD5E1',
        stripeColor: '#F59E0B',
        roofColor: '#475569',
        underframeColor: '#181E27',
        numberPrefix: '405',
      },
    ],
  },
  {
    id: 'wdg4g',
    name: 'WDG-4G (GE Evolution 4500 HP)',
    classCode: 'WDG-4G',
    category: 'Diesel Freight',
    propulsion: 'diesel',
    bodyStyle: 'wdg4g',
    horsepower: 4500,
    maxSpeedKmh: 100,
    maxTractiveEffortKn: 544,
    continuousTractiveEffortKn: 410,
    dynamicBrakeKn: 245,
    massTonnes: 132,
    axleLoadTonnes: 22.0,
    wheelArrangement: 'Co-Co',
    lengthMeters: 22.55,
    soundProfile: 'ge_diesel',
    description: 'Modern GE Evolution Series ES43ACmi diesel-electric freight giant with high-adhesion AC traction motors.',
    liveries: [
      {
        id: 'wdg4g_roza',
        name: 'Roza (ROZA) Yellow & Charcoal',
        shed: 'ROZA',
        primaryColor: '#EAB308',
        secondaryColor: '#1F2937',
        stripeColor: '#DC2626',
        roofColor: '#374151',
        underframeColor: '#111827',
        numberPrefix: '491',
      },
    ],
  },
  {
    id: 'wdm3a',
    name: 'WDM-3A Classic ALCO Chugger',
    classCode: 'WDM-3A',
    category: 'Diesel Passenger',
    propulsion: 'diesel',
    bodyStyle: 'alco',
    horsepower: 3100,
    maxSpeedKmh: 120,
    maxTractiveEffortKn: 300,
    continuousTractiveEffortKn: 235,
    dynamicBrakeKn: 120,
    massTonnes: 112.8,
    axleLoadTonnes: 18.8,
    wheelArrangement: 'Co-Co',
    lengthMeters: 17.12,
    soundProfile: 'alco_diesel',
    description: 'Beloved 3,100 HP ALCO DL560C long-hood diesel famed for its unmistakable rhythmic turbo chug across Konkan & ghat routes.',
    liveries: [
      {
        id: 'wdm3a_pune',
        name: 'Pune (PUNE) Classic Blue & Cream',
        shed: 'PUNE',
        primaryColor: '#1E40AF',
        secondaryColor: '#FEF3C7',
        stripeColor: '#F59E0B',
        roofColor: '#475569',
        underframeColor: '#1E2530',
        numberPrefix: '164',
      },
      {
        id: 'wdm3a_ers',
        name: 'Ernakulam (ERS) Orange & Cream',
        shed: 'ERS',
        primaryColor: '#C2410C',
        secondaryColor: '#FEF3C7',
        stripeColor: '#1E293B',
        roofColor: '#57534E',
        underframeColor: '#1C1917',
        numberPrefix: '187',
      },
    ],
  },
  {
    id: 'wdg3a',
    name: 'WDG-3A Shakti Freight ALCO',
    classCode: 'WDG-3A',
    category: 'Diesel Freight',
    propulsion: 'diesel',
    bodyStyle: 'alco',
    horsepower: 3300,
    maxSpeedKmh: 100,
    maxTractiveEffortKn: 398,
    continuousTractiveEffortKn: 290,
    dynamicBrakeKn: 140,
    massTonnes: 123,
    axleLoadTonnes: 20.5,
    wheelArrangement: 'Co-Co',
    lengthMeters: 19.13,
    soundProfile: 'alco_diesel',
    description: 'Heavy-haul 3,300 HP Shakti ALCO freight locomotive built for steep ghat climbs and heavy coal rakes.',
    liveries: [
      {
        id: 'wdg3a_kyn',
        name: 'Kalyan (KYN) Shakti Orange & Charcoal',
        shed: 'KYN',
        primaryColor: '#EA580C',
        secondaryColor: '#1F2937',
        stripeColor: '#FACC15',
        roofColor: '#374151',
        underframeColor: '#111827',
        numberPrefix: '146',
      },
    ],
  },
  {
    id: 'vandebharat',
    name: 'Vande Bharat Express (Train 18)',
    classCode: 'VB-16',
    category: 'Trainset & EMU',
    propulsion: 'emu',
    bodyStyle: 'vandebharat',
    horsepower: 12800,
    maxSpeedKmh: 160,
    maxTractiveEffortKn: 390,
    continuousTractiveEffortKn: 280,
    dynamicBrakeKn: 310,
    massTonnes: 430,
    axleLoadTonnes: 17.0,
    wheelArrangement: 'Distributed EMU',
    lengthMeters: 23.0,
    isFixedConsist: true,
    fixedConsistLength: 16,
    soundProfile: 'emu_traction',
    description: '16-car aerodynamic semi-high-speed self-propelled Indian Railways trainset with rapid 0-100 km/h in 52 seconds.',
    liveries: [
      {
        id: 'vb_white_blue',
        name: 'Classic White & Cobalt Blue',
        shed: 'NDLS',
        primaryColor: '#F8FAFC',
        secondaryColor: '#1D4ED8',
        stripeColor: '#2563EB',
        roofColor: '#CBD5E1',
        underframeColor: '#1E293B',
        numberPrefix: '224',
      },
      {
        id: 'vb_saffron_grey',
        name: 'New Saffron & Metallic Grey',
        shed: 'CSMT',
        primaryColor: '#EA580C',
        secondaryColor: '#475569',
        stripeColor: '#F8FAFC',
        roofColor: '#64748B',
        underframeColor: '#1E293B',
        numberPrefix: '201',
      },
    ],
  },
  {
    id: 'mumbai_emu',
    name: 'Mumbai Suburban EMU (12-Car Local)',
    classCode: 'EMU-12',
    category: 'Trainset & EMU',
    propulsion: 'emu',
    bodyStyle: 'mumbai_emu',
    horsepower: 7200,
    maxSpeedKmh: 110,
    maxTractiveEffortKn: 340,
    continuousTractiveEffortKn: 240,
    dynamicBrakeKn: 250,
    massTonnes: 390,
    axleLoadTonnes: 16.5,
    wheelArrangement: 'Distributed EMU',
    lengthMeters: 21.3,
    isFixedConsist: true,
    fixedConsistLength: 12,
    soundProfile: 'emu_traction',
    description: 'Iconic 12-car purple-and-white Bombardier/Medha Mumbai lifeline suburban EMU with brisk station acceleration.',
    liveries: [
      {
        id: 'emu_purple',
        name: 'CR/WR Purple & White Local',
        shed: 'KRLA',
        primaryColor: '#F8FAFC',
        secondaryColor: '#6B21A8',
        stripeColor: '#9333EA',
        roofColor: '#94A3B8',
        underframeColor: '#1F2937',
        numberPrefix: '904',
      },
    ],
  },
  {
    id: 'memu',
    name: 'MEMU 3-Phase Mainline EMU (8-Car)',
    classCode: 'MEMU-8',
    category: 'Trainset & EMU',
    propulsion: 'emu',
    bodyStyle: 'memu',
    horsepower: 4800,
    maxSpeedKmh: 110,
    maxTractiveEffortKn: 260,
    continuousTractiveEffortKn: 190,
    dynamicBrakeKn: 200,
    massTonnes: 270,
    axleLoadTonnes: 16.5,
    wheelArrangement: 'Distributed EMU',
    lengthMeters: 21.3,
    isFixedConsist: true,
    fixedConsistLength: 8,
    soundProfile: 'emu_traction',
    description: '8-car mainline electric multiple unit serving short- and medium-distance intercity commuter corridors.',
    liveries: [
      {
        id: 'memu_classic',
        name: 'Mainline Cream, Navy & Maroon',
        shed: 'GZB',
        primaryColor: '#F1F5F9',
        secondaryColor: '#1E3A8A',
        stripeColor: '#B91C1C',
        roofColor: '#94A3B8',
        underframeColor: '#1E293B',
        numberPrefix: '642',
      },
    ],
  },
];

export const COACHES: CoachSpec[] = [
  {
    id: 'lhb_rajdhani',
    name: 'LHB Rajdhani (Red / Grey)',
    shortCode: 'LHB-RAJ',
    category: 'passenger',
    lengthMeters: 23.54,
    massTonnes: 41,
    maxSpeedKmh: 160,
    primaryColor: '#C81E1E',
    secondaryColor: '#CBD5E1',
    stripeColor: '#94A3B8',
    roofColor: '#64748B',
    description: 'Stainless-steel anti-telescopic LHB AC coaches in iconic Rajdhani crimson and metallic grey.',
    hasWindows: true,
  },
  {
    id: 'lhb_shatabdi',
    name: 'LHB Shatabdi (Blue / Silver)',
    shortCode: 'LHB-SHT',
    category: 'passenger',
    lengthMeters: 23.54,
    massTonnes: 40,
    maxSpeedKmh: 160,
    primaryColor: '#1D4ED8',
    secondaryColor: '#E2E8F0',
    stripeColor: '#93C5FD',
    roofColor: '#64748B',
    description: 'High-speed LHB Chair Car coaches in Shatabdi cobalt blue and brushed silver.',
    hasWindows: true,
  },
  {
    id: 'lhb_humsafar',
    name: 'LHB Humsafar (3AC Vinyl)',
    shortCode: 'LHB-HMS',
    category: 'passenger',
    lengthMeters: 23.54,
    massTonnes: 41,
    maxSpeedKmh: 130,
    primaryColor: '#0369A1',
    secondaryColor: '#38BDF8',
    stripeColor: '#FACC15',
    roofColor: '#64748B',
    description: 'All-3AC LHB coaches wrapped in distinctive blue-and-yellow geometric vinyl.',
    hasWindows: true,
  },
  {
    id: 'lhb_garibrath',
    name: 'LHB Garib Rath (Green)',
    shortCode: 'LHB-GR',
    category: 'passenger',
    lengthMeters: 23.54,
    massTonnes: 41,
    maxSpeedKmh: 130,
    primaryColor: '#15803D',
    secondaryColor: '#FDE047',
    stripeColor: '#86EFAC',
    roofColor: '#64748B',
    description: 'High-capacity AC economy LHB coaches in signature Garib Rath green and yellow.',
    hasWindows: true,
  },
  {
    id: 'lhb_antyodaya',
    name: 'LHB Antyodaya (Unreserved)',
    shortCode: 'LHB-ANT',
    category: 'passenger',
    lengthMeters: 23.54,
    massTonnes: 39,
    maxSpeedKmh: 130,
    primaryColor: '#D97706',
    secondaryColor: '#B91C1C',
    stripeColor: '#FEF3C7',
    roofColor: '#64748B',
    description: 'Vestibuled unreserved LHB superfast coaches in warm amber and crimson.',
    hasWindows: true,
  },
  {
    id: 'lhb_eog',
    name: 'LHB EOG / SLRD Generator Car',
    shortCode: 'EOG/SLRD',
    category: 'passenger',
    lengthMeters: 23.54,
    massTonnes: 46,
    maxSpeedKmh: 160,
    primaryColor: '#B91C1C',
    secondaryColor: '#94A3B8',
    stripeColor: '#FACC15',
    roofColor: '#475569',
    description: 'End-on-Generation diesel power & guard luggage car with roof exhaust louvers.',
    hasWindows: false,
  },
  {
    id: 'icf_blue',
    name: 'Classic ICF Blue Coach',
    shortCode: 'ICF-BLU',
    category: 'passenger',
    lengthMeters: 21.34,
    massTonnes: 44,
    maxSpeedKmh: 110,
    primaryColor: '#1E3A8A',
    secondaryColor: '#3B82F6',
    stripeColor: '#93C5FD',
    roofColor: '#64748B',
    description: 'Classic Integral Coach Factory steel sleeper/express coach in nostalgic Indian Railways deep blue.',
    hasWindows: true,
  },
  {
    id: 'icf_utkrisht',
    name: 'ICF Utkrisht (Yellow / Brown)',
    shortCode: 'ICF-UTK',
    category: 'passenger',
    lengthMeters: 21.34,
    massTonnes: 44,
    maxSpeedKmh: 110,
    primaryColor: '#EAB308',
    secondaryColor: '#7C2D12',
    stripeColor: '#B91C1C',
    roofColor: '#78716C',
    description: 'Refurbished Project Utkrisht ICF coach in golden yellow and maroon-brown livery.',
    hasWindows: true,
  },
  {
    id: 'boxnhl',
    name: 'BOXNHL (Open Coal / Ore)',
    shortCode: 'BOXNHL',
    category: 'freight',
    lengthMeters: 10.96,
    massTonnes: 81.6,
    maxSpeedKmh: 100,
    primaryColor: '#0284C7',
    secondaryColor: '#1E293B',
    stripeColor: '#FACC15',
    roofColor: '#18181B',
    description: 'Stainless-steel high-axle-load open gondola wagon loaded with thermal coal or iron ore.',
    hasWindows: false,
    isOpenWagon: true,
  },
  {
    id: 'bcn',
    name: 'BCN (Covered Freight Wagon)',
    shortCode: 'BCN',
    category: 'freight',
    lengthMeters: 15.43,
    massTonnes: 78,
    maxSpeedKmh: 100,
    primaryColor: '#7C2D12',
    secondaryColor: '#9A3412',
    stripeColor: '#FEF3C7',
    roofColor: '#57534E',
    description: 'Weather-sealed broad-gauge covered bogie wagon transporting foodgrains, cement, and fertilizers.',
    hasWindows: false,
  },
  {
    id: 'btpn',
    name: 'BTPN (Petroleum Tanker)',
    shortCode: 'BTPN',
    category: 'freight',
    lengthMeters: 12.42,
    massTonnes: 76,
    maxSpeedKmh: 100,
    primaryColor: '#27272A',
    secondaryColor: '#E5E7EB',
    stripeColor: '#EF4444',
    roofColor: '#18181B',
    description: 'Cylindrical bogie petroleum/chemical tank wagon with top loading dome and safety catwalk.',
    hasWindows: false,
    isTanker: true,
  },
  {
    id: 'blcs',
    name: 'BLCS (Double-Stack Containers)',
    shortCode: 'BLCS-DS',
    category: 'freight',
    lengthMeters: 14.56,
    massTonnes: 84,
    maxSpeedKmh: 100,
    primaryColor: '#0F172A',
    secondaryColor: '#DC2626',
    stripeColor: '#2563EB',
    roofColor: '#1D4ED8',
    description: 'DFC low-platform well flatcar hauling double-stacked CONCOR 40ft intermodal ISO containers.',
    hasWindows: false,
    isDoubleStack: true,
  },
  {
    id: 'bvzi',
    name: 'BVZI (8-Wheeler Guard Brake Van)',
    shortCode: 'BVZI',
    category: 'freight',
    lengthMeters: 14.48,
    massTonnes: 28,
    maxSpeedKmh: 100,
    primaryColor: '#7F1D1D',
    secondaryColor: '#FACC15',
    stripeColor: '#FEF3C7',
    roofColor: '#52525B',
    description: 'End-of-train freight guard cabin with rear lookout veranda and flashing red tail lamp.',
    hasWindows: true,
    isGuardVan: true,
  },
];

export function getLocoById(id: string): LocomotiveSpec {
  return LOCOMOTIVES.find((l) => l.id === id) ?? LOCOMOTIVES[0];
}

export function getLivery(loco: LocomotiveSpec, liveryId: string): LocoLivery {
  return loco.liveries.find((liv) => liv.id === liveryId) ?? loco.liveries[0];
}

export function getCoachById(id: CoachStyle): CoachSpec {
  return COACHES.find((c) => c.id === id) ?? COACHES[0];
}

export function computeRakeTotalMassTonnes(config: RakeConfig): {
  locoMassTonnes: number;
  trailingMassTonnes: number;
  totalMassTonnes: number;
  totalLengthMeters: number;
  totalVehicles: number;
} {
  const loco = getLocoById(config.locoId);
  if (loco.isFixedConsist && loco.fixedConsistLength) {
    const count = loco.fixedConsistLength;
    return {
      locoMassTonnes: loco.massTonnes * 0.4,
      trailingMassTonnes: loco.massTonnes * 0.6,
      totalMassTonnes: loco.massTonnes,
      totalLengthMeters: count * loco.lengthMeters,
      totalVehicles: count,
    };
  }
  const coach = getCoachById(config.coachId);
  const maxAllowed = coach.category === 'freight' ? 58 : 24;
  const count = Math.max(1, Math.min(maxAllowed, config.consistCount));
  const rearLocoCount = loco.isPushPullCapable && config.pushPullRearLoco ? 1 : 0;
  const locoMassTonnes = loco.massTonnes * (1 + rearLocoCount);
  const trailingMassTonnes = count * coach.massTonnes;
  const totalLengthMeters = loco.lengthMeters * (1 + rearLocoCount) + count * (coach.lengthMeters + 0.6);
  return {
    locoMassTonnes,
    trailingMassTonnes,
    totalMassTonnes: locoMassTonnes + trailingMassTonnes,
    totalLengthMeters,
    totalVehicles: 1 + rearLocoCount + count,
  };
}
