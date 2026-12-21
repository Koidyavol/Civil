export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'DEFEAT';

export type ScenarioId = 'modern_2026' | 'imperial_1815' | 'shattered';

export type MapMode = 'political' | 'economy' | 'population' | 'diplomacy' | 'terrain';

export type TerrainType =
  | 'dataran'
  | 'hutan'
  | 'pegunungan'
  | 'gurun'
  | 'tundra'
  | 'pesisir'
  | 'pulau'
  | 'metropolis';

export type IdeologyType =
  | 'republik'
  | 'demokrasi'
  | 'monarki'
  | 'otoriter'
  | 'sosialis';

export type FactionType = 'normal' | 'separatis' | 'teroris';

export type BuildingType =
  | 'kota'
  | 'pabrik'
  | 'pertanian'
  | 'benteng'
  | 'universitas'
  | 'pelabuhan';

export type TechType =
  | 'pajak'
  | 'industri'
  | 'populasi'
  | 'militer'
  | 'fortifikasi'
  | 'riset';

export type RelationStatus = 'netral' | 'pakta' | 'aliansi' | 'perang';

export type UnitType =
  | 'infanteri'
  | 'tank'
  | 'artileri'
  | 'kapal'
  | 'pesawat'
  | 'rudal'
  | 'pertahanan_udara';

export type ArmyComposition = Record<UnitType, number>;

export type CommandMode = 'none' | 'move' | 'artillery' | 'airstrike' | 'missile' | 'naval';

export type ResourceType = 'minyak' | 'besi' | 'pangan' | 'langka';

export type ResourceStock = Record<ResourceType, number>;

export interface ResourceMeta {
  id: ResourceType;
  name: string;
  shortName: string;
  color: string;
  basePrice: number; // Base gold price per unit on world market
  desc: string;
}

export const RESOURCE_ORDER: ResourceType[] = ['minyak', 'besi', 'pangan', 'langka'];

export const RESOURCE_CATALOG: Record<ResourceType, ResourceMeta> = {
  minyak: {
    id: 'minyak',
    name: 'Minyak & Energi',
    shortName: 'Minyak',
    color: '#f59e0b',
    basePrice: 14,
    desc: 'Bahan bakar tank, kapal & pesawat. Krisis BBM menurunkan -28% serangan mekanis.',
  },
  besi: {
    id: 'besi',
    name: 'Baja & Mineral',
    shortName: 'Baja',
    color: '#94a3b8',
    basePrice: 11,
    desc: 'Material utama industri, benteng, tank, artileri, kapal & persenjataan berat.',
  },
  pangan: {
    id: 'pangan',
    name: 'Pangan & Logistik',
    shortName: 'Pangan',
    color: '#4ade80',
    basePrice: 8,
    desc: 'Menopang tentara & populasi. Krisis pangan menurunkan stabilitas & pertahanan.',
  },
  langka: {
    id: 'langka',
    name: 'Uranium & Langka',
    shortName: 'Langka',
    color: '#a78bfa',
    basePrice: 26,
    desc: 'Komponen teknologi tinggi untuk rudal balistik, pesawat tempur & SAM.',
  },
};

export type NeedType = 'pangan' | 'energi' | 'kesehatan' | 'pendidikan' | 'perumahan' | 'keamanan';

export type CitizenMood = 'makmur' | 'puas' | 'waspada' | 'gelisah' | 'krisis';

export type TaxPolicy = 'rendah' | 'normal' | 'tinggi' | 'perang';
export type RationPolicy = 'hemat' | 'normal' | 'melimpah';
export type WelfarePolicy = 'minim' | 'standar' | 'sejahtera';
export type ConscriptionPolicy = 'sukarela' | 'terbatas' | 'wajib';

export interface CitizenPolicy {
  taxRate: TaxPolicy;
  rationLevel: RationPolicy;
  welfareLevel: WelfarePolicy;
  conscription: ConscriptionPolicy;
}

export interface CitizenStats {
  needs: Record<NeedType, number>; // 0 - 100
  approval: number;                // 0 - 100
  unrest: number;                  // 0 - 100
  productivity: number;            // 0.65 - 1.25
  popGrowthMod: number;            // 0.4 - 1.5
  welfareCost: number;             // Gold/turn
  civilianUpkeep: ResourceStock;   // Civilian consumption per turn
  mood: CitizenMood;
}

export const NEED_ORDER: NeedType[] = [
  'pangan',
  'energi',
  'kesehatan',
  'pendidikan',
  'perumahan',
  'keamanan',
];

export const NEED_META: Record<NeedType, { name: string; color: string; desc: string }> = {
  pangan: {
    name: 'Pangan & Air',
    color: '#4ade80',
    desc: 'Ditopang stok pangan, lumbung pertanian & jatah makan.',
  },
  energi: {
    name: 'Energi & BBM',
    color: '#f59e0b',
    desc: 'Ditopang stok minyak, pelabuhan, industri & bebas embargo.',
  },
  kesehatan: {
    name: 'Kesehatan',
    color: '#38bdf8',
    desc: 'Ditopang riset medis, jaminan sosial & rendahnya korban perang.',
  },
  pendidikan: {
    name: 'Pendidikan',
    color: '#a78bfa',
    desc: 'Ditopang universitas, riset sains & anggaran jaminan sosial.',
  },
  perumahan: {
    name: 'Perumahan & Kerja',
    color: '#cbd5e1',
    desc: 'Ditopang level kota, pabrik & pasokan baja konstruksi.',
  },
  keamanan: {
    name: 'Keamanan & Tertib',
    color: '#fb7185',
    desc: 'Ditopang stabilitas kota, benteng, damai & reputasi baik.',
  },
};

export const TAX_POLICY_META: Record<
  TaxPolicy,
  { name: string; taxMult: number; approvalDelta: number; desc: string }
> = {
  rendah: { name: 'Rendah', taxMult: 0.78, approvalDelta: 10, desc: '-22% pajak, +10 kepuasan' },
  normal: { name: 'Normal', taxMult: 1.0, approvalDelta: 0, desc: 'Seimbang antara kas & warga' },
  tinggi: { name: 'Tinggi', taxMult: 1.24, approvalDelta: -10, desc: '+24% pajak, -10 kepuasan' },
  perang: { name: 'Pajak Perang', taxMult: 1.45, approvalDelta: -20, desc: '+45% pajak, -20 kepuasan' },
};

export const RATION_POLICY_META: Record<
  RationPolicy,
  { name: string; useMult: number; needBonus: number; approvalDelta: number; growthMult: number; desc: string }
> = {
  hemat: { name: 'Hemat', useMult: 0.72, needBonus: -14, approvalDelta: -8, growthMult: 0.85, desc: '-28% konsumsi, warga kurang puas' },
  normal: { name: 'Normal', useMult: 1.0, needBonus: 0, approvalDelta: 0, growthMult: 1.0, desc: 'Jatah standar nasional' },
  melimpah: { name: 'Melimpah', useMult: 1.32, needBonus: 14, approvalDelta: 10, growthMult: 1.2, desc: '+32% konsumsi, +10 kepuasan' },
};

export const WELFARE_POLICY_META: Record<
  WelfarePolicy,
  { name: string; costPerPop: number; healthEducationBonus: number; approvalDelta: number; desc: string }
> = {
  minim: { name: 'Minim', costPerPop: 0.002, healthEducationBonus: -14, approvalDelta: -7, desc: 'Hemat kas, layanan dasar minim' },
  standar: { name: 'Standar', costPerPop: 0.008, healthEducationBonus: 6, approvalDelta: 4, desc: 'Klinik & sekolah merata' },
  sejahtera: { name: 'Sejahtera', costPerPop: 0.017, healthEducationBonus: 20, approvalDelta: 12, desc: 'Subsidi penuh, warga makmur' },
};

export const CONSCRIPTION_POLICY_META: Record<
  ConscriptionPolicy,
  { name: string; recruitMult: number; prodMult: number; approvalDelta: number; desc: string }
> = {
  sukarela: { name: 'Sukarela', recruitMult: 0.82, prodMult: 1.04, approvalDelta: 5, desc: '+4% ekonomi, rekrut lebih kecil' },
  terbatas: { name: 'Terbatas', recruitMult: 1.15, prodMult: 1.0, approvalDelta: -3, desc: 'Keseimbangan wamil & industri' },
  wajib: { name: 'Wajib Militer', recruitMult: 1.55, prodMult: 0.92, approvalDelta: -12, desc: '+55% pool rekrut, -8% ekonomi' },
};

export type SocialProgramType = 'subsidi_pangan' | 'festival_rakyat' | 'dialog_damai' | 'fasilitas_umum';

export interface UnitMeta {
  id: UnitType;
  name: string;
  shortName: string;
  category: 'darat' | 'laut' | 'udara' | 'strategis';
  desc: string;
  cost: number;           // Emas per unit
  upkeep: number;         // Emas per giliran per unit
  attack: number;         // Kekuatan serang per unit
  defense: number;        // Kekuatan bertahan per unit
  strengthEquiv: number;  // Bobot tampilan kekuatan gabungan ("troops")
  minBatch: number;       // Default batch size
  requiresCoastal?: boolean;
  requiresBuilding?: { type: BuildingType; level: number };
  requiresTech?: { type: TechType; level: number };
  rangeWorld?: number;    // Max jarak tempuh dunia (projected px) untuk serangan jarak jauh
  popCost?: number;       // Konsumsi populasi per unit
  resourceCost?: Partial<ResourceStock>;   // Biaya sumber daya per unit
  resourceUpkeep?: Partial<ResourceStock>; // Konsumsi sumber daya per giliran per unit
}

export const UNIT_ORDER: UnitType[] = [
  'infanteri',
  'tank',
  'artileri',
  'kapal',
  'pesawat',
  'rudal',
  'pertahanan_udara',
];

export const UNIT_CATALOG: Record<UnitType, UnitMeta> = {
  infanteri: {
    id: 'infanteri',
    name: 'Tentara / Infanteri',
    shortName: 'Tentara',
    category: 'darat',
    desc: 'Pasukan inti untuk merebut & menjaga kota. Tangguh di hutan & pegunungan.',
    cost: 0.55,
    upkeep: 0.08,
    attack: 1.0,
    defense: 1.15,
    strengthEquiv: 1,
    minBatch: 50,
    popCost: 0.35,
    resourceCost: { pangan: 0.04 },
    resourceUpkeep: { pangan: 0.015 },
  },
  tank: {
    id: 'tank',
    name: 'Tank / Lapis Baja',
    shortName: 'Tank',
    category: 'darat',
    desc: 'Pukulan berat di dataran & gurun (+35%), unggul melawan infanteri.',
    cost: 28,
    upkeep: 2.2,
    attack: 22,
    defense: 14,
    strengthEquiv: 16,
    minBatch: 1,
    requiresBuilding: { type: 'pabrik', level: 1 },
    popCost: 2,
    resourceCost: { besi: 2, minyak: 1 },
    resourceUpkeep: { minyak: 0.45 },
  },
  artileri: {
    id: 'artileri',
    name: 'Artileri Berat',
    shortName: 'Artileri',
    category: 'darat',
    desc: 'Hancurkan bonus benteng musuh & lakukan bombardemen ke tetangga.',
    cost: 34,
    upkeep: 2.6,
    attack: 26,
    defense: 10,
    strengthEquiv: 14,
    minBatch: 1,
    requiresTech: { type: 'militer', level: 1 },
    rangeWorld: 140,
    popCost: 2,
    resourceCost: { besi: 3 },
    resourceUpkeep: { besi: 0.2 },
  },
  kapal: {
    id: 'kapal',
    name: 'Kapal Perang',
    shortName: 'Kapal',
    category: 'laut',
    desc: 'Kuasai laut, bantu pendaratan amfibi (+25%) & tembak kota pesisir.',
    cost: 55,
    upkeep: 4.5,
    attack: 44,
    defense: 36,
    strengthEquiv: 28,
    minBatch: 1,
    requiresCoastal: true,
    rangeWorld: 240,
    popCost: 3,
    resourceCost: { besi: 4, minyak: 2 },
    resourceUpkeep: { minyak: 0.65 },
  },
  pesawat: {
    id: 'pesawat',
    name: 'Pesawat Tempur',
    shortName: 'Pesawat',
    category: 'udara',
    desc: 'Serangan udara jarak menengah melawan pasukan, tank & artileri musuh.',
    cost: 68,
    upkeep: 5.5,
    attack: 52,
    defense: 24,
    strengthEquiv: 32,
    minBatch: 1,
    requiresTech: { type: 'militer', level: 2 },
    rangeWorld: 310,
    popCost: 2,
    resourceCost: { besi: 3, minyak: 3, langka: 1 },
    resourceUpkeep: { minyak: 0.85 },
  },
  rudal: {
    id: 'rudal',
    name: 'Rudal Balistik',
    shortName: 'Rudal',
    category: 'strategis',
    desc: 'Senjata jarak jauh sekali pakai: hantam garnisun, benteng & ekonomi musuh.',
    cost: 120,
    upkeep: 0.5,
    attack: 145,
    defense: 0,
    strengthEquiv: 0,
    minBatch: 1,
    requiresTech: { type: 'militer', level: 2 },
    rangeWorld: 680,
    popCost: 0,
    resourceCost: { besi: 4, langka: 3 },
  },
  pertahanan_udara: {
    id: 'pertahanan_udara',
    name: 'Pertahanan Udara (SAM)',
    shortName: 'SAM',
    category: 'strategis',
    desc: 'Otomatis mencegat serangan pesawat tempur & rudal balistik musuh.',
    cost: 42,
    upkeep: 2.0,
    attack: 6,
    defense: 28,
    strengthEquiv: 10,
    minBatch: 1,
    requiresTech: { type: 'fortifikasi', level: 1 },
    popCost: 1,
    resourceCost: { besi: 2, langka: 1 },
  },
};

export interface BuildingsState {
  kota: number;        // 0-5 (0 = wilayah/desa, 1-5 = tingkat kota)
  pabrik: number;      // 0-5
  pertanian: number;   // 0-5
  benteng: number;     // 0-5
  universitas: number; // 0-5
  pelabuhan: number;   // 0-5
}

export interface TechState {
  pajak: number;       // 1-10
  industri: number;    // 1-10
  populasi: number;    // 1-10
  militer: number;     // 1-10
  fortifikasi: number; // 1-10
  riset: number;       // 1-10
}

export interface Province {
  id: string;
  baseCountryId: string;   // Original country geometry ID
  ownerId: string;         // Current owning nation ID
  coreOwnerId: string;     // Original homeland nation ID
  name: string;            // Province or city name (customizable!)
  hasCity: boolean;        // Whether a formal city has been founded
  isCapital: boolean;      // Capital of ownerId
  terrain: TerrainType;
  lon: number;
  lat: number;
  x: number;               // Projected virtual canvas X
  y: number;               // Projected virtual canvas Y
  isCoastal: boolean;
  population: number;      // Thousands-like units or exact citizens
  economy: number;         // Economic output base value
  development: number;     // 0.5 - 3.0 multiplier
  stability: number;       // 0 - 100
  troops: number;          // Total effective combat strength (derived from army)
  army: ArmyComposition;   // Complete multi-unit military force!
  troopsMovedThisTurn: number; // Exhausted manpower movement
  attackedThisTurn?: boolean;  // Whether ranged unit fired this turn
  buildings: BuildingsState;
  neighbors: string[];     // Adjacent province IDs (land + sea lanes)
  seaNeighbors: string[];  // Subset of neighbors connected via sea lane
  resourceType?: ResourceType;  // Primary strategic deposit
  resourceYield?: number;       // Base production per turn
  unrest?: number;              // 0 - 100 local unrest / riot risk
  insurgentKind?: 'teroris' | 'pemberontak' | null;
  insurgencyLevel?: number;     // 0 - 100 militant/terrorist cell buildup
}

export interface Nation {
  id: string;
  name: string;
  code: string;            // 2-3 char cartographic crest code
  continent: string;
  color: string;
  accentColor: string;     // Secondary banner stripe color
  ideology: IdeologyType;
  treasury: number;
  researchPoints: number;
  tech: TechState;
  diplomacyPoints: number; // Regenerates each turn
  capitalProvinceId: string;
  aggression: number;      // AI personality 0.1 - 0.9
  alive: boolean;
  isPlayer: boolean;
  // Derived cached stats updated each turn / action
  totalIncome: number;
  totalUpkeep: number;
  totalEconomy: number;
  totalPopulation: number;
  totalTroops: number;
  totalArmy: ArmyComposition;
  totalProvinces: number;
  totalCities: number;
  totalResearch: number;
  score: number;
  // Interconnected Resources, War Exhaustion & Infamy
  resources: ResourceStock;
  resourceIncome: ResourceStock;
  resourceUpkeep: ResourceStock;
  shortages: ResourceType[];
  warExhaustion: number;   // 0 - 100 (rises at war, lowers stability & income)
  infamy: number;          // 0 - 100 (reputation penalty from aggression/missiles/betrayal)
  // Citizen Needs & Welfare System
  policies?: CitizenPolicy;
  citizens?: CitizenStats;
  // Dynamic Breakaway / Rebel / Terrorist Faction metadata
  factionType?: FactionType;
  parentNationId?: string;
  foundedTurn?: number;
}

export interface RelationEntry {
  score: number;           // -100 to +100
  status: RelationStatus;
  truceUntilTurn: number;
  warScore?: number;       // Perspective of keyA vs keyB (stored for first sorted ID)
  warStartTurn?: number;
  trust?: number;          // 0 - 100 deep trust earned over time
  pactSinceTurn?: number;  // Turn when pact/alliance began
  lastImproveTurn?: number;
  lastHarmTurn?: number;
  lastGiftTurn?: number;
  lastOfferTurn?: number;
  improveCount?: number;
  tradeActive?: boolean;   // Active bilateral resource & commerce deal
  embargoBy?: string[];    // Nation IDs currently imposing economic embargo
  warReason?: 'penaklukan' | 'klaim' | 'koalisi' | 'ultimatum';
}

export type BattleFxKind = 'move' | 'battle' | 'artillery' | 'airstrike' | 'missile' | 'naval' | 'intercept';

export interface PendingBattleFx {
  id: string;
  kind?: BattleFxKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  label: string;
  isSea: boolean;
  isCapture: boolean;
  createdAt: number;
}

export interface WorldEvent {
  id: string;
  turn: number;
  text: string;
  kind: 'war' | 'peace' | 'city' | 'capture' | 'alliance' | 'tech' | 'info';
  provinceId?: string;
}

export interface GameState {
  phase: GamePhase;
  scenario: ScenarioId;
  turn: number;
  year: number;
  month: number;           // 1 - 12
  playerNationId: string;
  nations: Record<string, Nation>;
  provinces: Record<string, Province>;
  relations: Record<string, RelationEntry>; // key = `${minId}|${maxId}`
  events: WorldEvent[];
  selectedProvinceId: string | null;
  commandMode: CommandMode;
  moveAmount: number;
  moveComposition?: Partial<ArmyComposition>; // optional custom unit mix percentage (0-100)
  mapMode: MapMode;
  sandboxContinued: boolean;
  winnerId: string | null;
  victoryReason: string | null;
  globalPrices?: ResourceStock; // Dynamic market prices driven by global wars & demand
  stats: {
    battlesWon: number;
    battlesLost: number;
    citiesFounded: number;
    provincesConquered: number;
    warsDeclared: number;
    missilesFired: number;
    airstrikesFlown: number;
    shipsSunk: number;
  };
}

export interface BuildingMeta {
  id: BuildingType;
  name: string;
  shortDesc: string;
  baseCost: number;
  costMult: number;
  requiresCoastal?: boolean;
}

export interface TechMeta {
  id: TechType;
  name: string;
  shortDesc: string;
  bonusPerLevel: string;
  baseCost: number;
}

export const BUILDING_CATALOG: Record<BuildingType, BuildingMeta> = {
  kota: {
    id: 'kota',
    name: 'Kota & Balai',
    shortDesc: 'Pajak, kapasitas populasi & rekrutmen',
    baseCost: 140,
    costMult: 1.55,
  },
  pabrik: {
    id: 'pabrik',
    name: 'Bengkel & Pabrik',
    shortDesc: '+Ekonomi & emas per giliran',
    baseCost: 130,
    costMult: 1.5,
  },
  pertanian: {
    id: 'pertanian',
    name: 'Lumbung & Lahan',
    shortDesc: '+Pertumbuhan penduduk & moral',
    baseCost: 95,
    costMult: 1.45,
  },
  benteng: {
    id: 'benteng',
    name: 'Benteng',
    shortDesc: '+25% pertahanan per level',
    baseCost: 120,
    costMult: 1.5,
  },
  universitas: {
    id: 'universitas',
    name: 'Universitas',
    shortDesc: '+Poin riset teknologi global',
    baseCost: 170,
    costMult: 1.6,
  },
  pelabuhan: {
    id: 'pelabuhan',
    name: 'Pelabuhan',
    shortDesc: 'Perdagangan laut & kekuatan armada',
    baseCost: 150,
    costMult: 1.55,
    requiresCoastal: true,
  },
};

export const TECH_CATALOG: Record<TechType, TechMeta> = {
  pajak: {
    id: 'pajak',
    name: 'Pajak & Administrasi',
    shortDesc: 'Meningkatkan efisiensi pemungutan kas negara.',
    bonusPerLevel: '+8% pendapatan emas',
    baseCost: 80,
  },
  industri: {
    id: 'industri',
    name: 'Industri & Dagang',
    shortDesc: 'Mempercepat nilai ekonomi setiap kota.',
    bonusPerLevel: '+9% output ekonomi',
    baseCost: 90,
  },
  populasi: {
    id: 'populasi',
    name: 'Medis & Demografi',
    shortDesc: 'Pertumbuhan populasi & rekrutmen lebih besar.',
    bonusPerLevel: '+10% laju populasi',
    baseCost: 75,
  },
  militer: {
    id: 'militer',
    name: 'Taktik & Persenjataan',
    shortDesc: 'Meningkatkan daya serang seluruh divisi.',
    bonusPerLevel: '+10% kekuatan serang',
    baseCost: 100,
  },
  fortifikasi: {
    id: 'fortifikasi',
    name: 'Teknik Fortifikasi',
    shortDesc: 'Memperkuat garnisun & pertahanan kota.',
    bonusPerLevel: '+8% pertahanan',
    baseCost: 85,
  },
  riset: {
    id: 'riset',
    name: 'Akademi & Sains',
    shortDesc: 'Mempercepat perolehan poin teknologi.',
    bonusPerLevel: '+15% poin riset',
    baseCost: 95,
  },
};

export const IDEOLOGY_META: Record<
  IdeologyType,
  { name: string; desc: string; taxMod: number; armyMod: number; researchMod: number; stabMod: number }
> = {
  republik: {
    name: 'Republik',
    desc: 'Seimbang antara pajak, stabilitas & militer.',
    taxMod: 1.05,
    armyMod: 1.0,
    researchMod: 1.0,
    stabMod: 1.05,
  },
  demokrasi: {
    name: 'Demokrasi',
    desc: '+Riset & +Pajak tinggi, sedikit lebih lambat mobilisasi.',
    taxMod: 1.15,
    armyMod: 0.94,
    researchMod: 1.2,
    stabMod: 1.1,
  },
  monarki: {
    name: 'Monarki',
    desc: '+Stabilitas & +Pertahanan kuat, diplomasi prestisius.',
    taxMod: 1.08,
    armyMod: 1.06,
    researchMod: 0.92,
    stabMod: 1.15,
  },
  otoriter: {
    name: 'Otoriter',
    desc: '+Kekuatan tempur tinggi & rekrutmen cepat.',
    taxMod: 0.98,
    armyMod: 1.16,
    researchMod: 0.9,
    stabMod: 0.92,
  },
  sosialis: {
    name: 'Sosialis',
    desc: '+Pertumbuhan populasi & industri negeri.',
    taxMod: 1.0,
    armyMod: 1.05,
    researchMod: 1.08,
    stabMod: 1.0,
  },
};

export const TERRAIN_META: Record<
  TerrainType,
  { name: string; defenseBonus: number; color: string }
> = {
  dataran: { name: 'Dataran', defenseBonus: 1.0, color: '#698a5b' },
  hutan: { name: 'Hutan', defenseBonus: 1.18, color: '#3b6647' },
  pegunungan: { name: 'Pegunungan', defenseBonus: 1.38, color: '#70685f' },
  gurun: { name: 'Gurun', defenseBonus: 1.12, color: '#b89b6a' },
  tundra: { name: 'Tundra', defenseBonus: 1.22, color: '#7f96a3' },
  pesisir: { name: 'Pesisir', defenseBonus: 1.06, color: '#58857f' },
  pulau: { name: 'Kepulauan', defenseBonus: 1.25, color: '#4c8075' },
  metropolis: { name: 'Metropolis', defenseBonus: 1.2, color: '#8f7d65' },
};

export const MONTH_NAMES_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export const SCENARIO_META: Record<
  ScenarioId,
  { name: string; year: number; month: number; desc: string }
> = {
  modern_2026: {
    name: 'Dunia Modern 2026',
    year: 2026,
    month: 1,
    desc: 'Peta politik asli abad ke-21 dengan seluruh negara modern.',
  },
  imperial_1815: {
    name: 'Era Imperium 1815',
    year: 1815,
    month: 6,
    desc: 'Imperium besar menguasai koloni: Hindia Belanda, Britania, Spanyol, Qing & Ottoman.',
  },
  shattered: {
    name: 'Dunia Terpecah',
    year: 1400,
    month: 1,
    desc: 'Setiap negara mulai setara & mandiri untuk berebut hegemoni global.',
  },
};

export const CITY_TIERS = [
  'Wilayah',
  'Kota Kecil',
  'Kota',
  'Kota Besar',
  'Metropolis',
  'Megapolis',
];
