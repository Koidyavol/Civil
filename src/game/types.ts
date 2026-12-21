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

export type AssistantPersonality =
  | 'militaris'
  | 'ekonom'
  | 'diplomat'
  | 'populis'
  | 'klandestin';

export interface AssistantProfile {
  name: string;
  personality: AssistantPersonality;
  ideology: IdeologyType;
  lastLog: string[];
}

export const ASSISTANT_PERSONALITY_META: Record<
  AssistantPersonality,
  { name: string; title: string; color: string; desc: string; sampleQuote: string }
> = {
  militaris: {
    name: 'Militaris',
    title: 'Panglima Perang',
    color: '#ef4444',
    desc: 'Agresif & tegas. Mengutamakan tentara, tank, artileri, dan perluasan wilayah.',
    sampleQuote: 'Perbatasan tak boleh kosong! Perkuat divisi baja dan serang saat lawan lengah.',
  },
  ekonom: {
    name: 'Ekonom',
    title: 'Menteri Kemakmuran',
    color: '#f5d06c',
    desc: 'Fokus kas emas, pabrik, pelabuhan, dagang bilateral & surplus sumber daya.',
    sampleQuote: 'Perang butuh uang. Bangun pabrik, buka dagang, dan jaga cadangan kas selalu hijau.',
  },
  diplomat: {
    name: 'Diplomat',
    title: 'Duta Besar Utama',
    color: '#38bdf8',
    desc: 'Mengutamakan aliansi, pakta damai, reputasi bersih, dan keseimbangan dunia.',
    sampleQuote: 'Musuh yang dijadikan sekutu jauh lebih berharga daripada kota yang hancur terbakar.',
  },
  populis: {
    name: 'Populis',
    title: 'Wali Kesejahteraan',
    color: '#4ade80',
    desc: 'Membela kebutuhan rakyat, pajak rendah, lumbung pangan, klinik, dan anti-rusuh.',
    sampleQuote: 'Rakyat yang kenyang dan sejahtera akan bekerja lebih keras serta setia membela negara.',
  },
  klandestin: {
    name: 'Klandestin',
    title: 'Dalang Intelijen',
    color: '#a78bfa',
    desc: 'Licik & taktis. Suka mendanai pemberontak sekutu, embargo, dan rudal strategis.',
    sampleQuote: 'Mengapa korbankan tentara sendiri bila kita bisa membiayai pemberontakan di dalam negeri musuh?',
  },
};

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
  fundedByNationId?: string | null; // Foreign nation secretly funding rebels here
  // Kingdom Governance (Province & optional City inside Province ONLY)
  governorId?: string | null;
  mayorId?: string | null;
  gov?: ProvinceGovernance;
  // Integrated Living Citizen Welfare (within existing Province & City structure only)
  welfare?: ProvinceWelfare;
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
  sponsorNationId?: string;     // Foreign nation that funded this breakaway state (starts allied!)
  foundedTurn?: number;
  // Kingdom Governance & Autonomous Officials
  officials?: Record<string, Official>;
  ministers?: Partial<Record<MinisterPortfolio, string>>;
  candidatePool?: Official[];
  governanceReports?: GovernanceReport[];
  autoGovEnabled?: boolean;
  defaultBudgetShare?: number; // 0.15 - 0.60 fraction of local tax retained by province/city
  // Integrated Staple Market & Citizen Subsidies
  marketGoods?: MarketGoodsState;
  stapleSubsidy?: number; // 0 | 15 | 30 percent subsidy reducing food/water prices for citizens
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
  assistant?: AssistantProfile; // Player's personal advisor / executive assistant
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

// === KINGDOM GOVERNANCE & AUTONOMOUS OFFICIALS ===

export type OfficialRole = 'menteri' | 'gubernur' | 'wali_kota';

export type MinisterPortfolio =
  | 'keuangan'
  | 'ekonomi'
  | 'pertanian'
  | 'perdagangan'
  | 'kesehatan'
  | 'pendidikan'
  | 'pembangunan'
  | 'penelitian'
  | 'pertahanan';

export type OfficialTrait =
  | 'cerdas'
  | 'rajin'
  | 'berpengalaman'
  | 'boros'
  | 'korup'
  | 'ambisius'
  | 'loyal'
  | 'tidak_kompeten';

export type ProvincePriority =
  | 'seimbang'
  | 'ekonomi'
  | 'pangan'
  | 'infrastruktur'
  | 'kesejahteraan'
  | 'pertahanan';

export interface Official {
  id: string;
  name: string;
  age: number;
  role: OfficialRole;
  portfolio?: MinisterPortfolio;
  assignedProvinceId?: string | null;
  traits: OfficialTrait[];
  leadership: number;      // 0 - 100
  administration: number;  // 0 - 100
  experience: number;      // 0 - 100
  loyalty: number;         // 0 - 100
  ambition: number;        // 0 - 100
  reputation: number;      // 0 - 100
  corruption: number;      // 0 - 100
  achievements: number;    // Count of notable successes
  yearsServed: number;     // Turns/months served in office
  friendIds: string[];     // Political allies inside court
  rivalIds: string[];      // Political rivals inside court
  lastAction?: string;     // Last real action taken in simulation
  history: string[];       // Short career log
}

export interface ProvinceAidRequest {
  amount: number;
  reason: string;
  turn: number;
}

export interface ProvinceGovernance {
  provincialTreasury: number;
  cityTreasury: number;
  budgetShare: number;         // 0.10 - 0.65 share of local tax retained by province/city
  localIncome: number;         // Last turn local gross income
  localExpense: number;        // Last turn local expenses (maintenance + gov + facilities + projects)
  taxToCrown: number;          // Last turn tax remitted to kingdom treasury
  govUpkeep: number;           // Operational government cost
  corruptionLoss: number;      // Gold siphoned off by corrupt officials
  debt: number;                // Unpaid local deficit
  priority: ProvincePriority;
  satisfaction: number;        // 0 - 100 citizen satisfaction with local government
  prosperity: number;          // 0 - 100 local prosperity index
  activeProject?: string;      // Current/last project description
  issues: string[];            // Concrete active problems
  pendingAidRequest?: ProvinceAidRequest | null;
  tradePartners: string[];     // Other domestic province IDs trading with this city/province
  lastAidSentTo?: string;      // Sister province assisted with resource transfer
  directedProject?: BuildingType | null; // Explicit build order from the Raja
}

export interface GovernanceReport {
  turn: number;
  year: number;
  month: number;
  summary: string;
  highlights: string[];
  warnings: string[];
  totalTaxToCrown: number;
  totalRegionalTreasury: number;
  totalCorruption: number;
  avgSatisfaction: number;
  projectsCompleted: number;
}

export const MINISTER_PORTFOLIO_ORDER: MinisterPortfolio[] = [
  'keuangan',
  'ekonomi',
  'pertanian',
  'perdagangan',
  'kesehatan',
  'pendidikan',
  'pembangunan',
  'penelitian',
  'pertahanan',
];

export const MINISTER_PORTFOLIO_META: Record<
  MinisterPortfolio,
  { name: string; title: string; color: string; bonusDesc: string }
> = {
  keuangan: {
    name: 'Keuangan',
    title: 'Menteri Keuangan',
    color: '#f5d06c',
    bonusDesc: 'Efisiensi pajak kerajaan & menekan korupsi daerah.',
  },
  ekonomi: {
    name: 'Ekonomi',
    title: 'Menteri Ekonomi',
    color: '#4ade80',
    bonusDesc: 'Meningkatkan output industri, pasar & pertumbuhan ekonomi.',
  },
  pertanian: {
    name: 'Pertanian',
    title: 'Menteri Pertanian',
    color: '#84cc16',
    bonusDesc: 'Meningkatkan produksi beras, daging, sayuran & ketahanan pangan.',
  },
  perdagangan: {
    name: 'Perdagangan',
    title: 'Menteri Perdagangan',
    color: '#38bdf8',
    bonusDesc: 'Memperkuat distribusi barang, pasar domestik & menekan inflasi harga.',
  },
  kesehatan: {
    name: 'Kesehatan',
    title: 'Menteri Kesehatan',
    color: '#2dd4bf',
    bonusDesc: 'Meningkatkan akses klinik, kebersihan & daya tahan warga.',
  },
  pendidikan: {
    name: 'Pendidikan',
    title: 'Menteri Pendidikan',
    color: '#818cf8',
    bonusDesc: 'Memperkuat kualitas sekolah, literasi & pendapatan warga.',
  },
  pembangunan: {
    name: 'Pembangunan',
    title: 'Menteri Pembangunan',
    color: '#fb923c',
    bonusDesc: 'Diskon biaya proyek daerah, air bersih & infrastruktur.',
  },
  penelitian: {
    name: 'Penelitian',
    title: 'Menteri Penelitian',
    color: '#a78bfa',
    bonusDesc: 'Meningkatkan poin riset teknologi kerajaan setiap giliran.',
  },
  pertahanan: {
    name: 'Pertahanan',
    title: 'Menteri Pertahanan & Keamanan',
    color: '#f87171',
    bonusDesc: 'Memperkuat keamanan daerah, tekan kriminalitas & biaya pasukan.',
  },
};

export const OFFICIAL_TRAIT_META: Record<
  OfficialTrait,
  { name: string; color: string; positive: boolean; desc: string }
> = {
  cerdas: {
    name: 'Cerdas',
    color: '#38bdf8',
    positive: true,
    desc: 'Anggaran efisien, proyek lebih murah & ekonomi tumbuh lebih cepat.',
  },
  rajin: {
    name: 'Rajin',
    color: '#4ade80',
    positive: true,
    desc: 'Lebih aktif membangun fasilitas, pasar & membantu rakyat.',
  },
  berpengalaman: {
    name: 'Berpengalaman',
    color: '#f5d06c',
    positive: true,
    desc: 'Keputusan lebih tepat & mampu menjaga stabilitas wilayah.',
  },
  loyal: {
    name: 'Loyal',
    color: '#2dd4bf',
    positive: true,
    desc: 'Setia kepada Raja, tahan godaan korupsi & mengutamakan kerajaan.',
  },
  boros: {
    name: 'Boros',
    color: '#fb923c',
    positive: false,
    desc: 'Sering menghabiskan kas daerah untuk biaya operasional berlebih.',
  },
  korup: {
    name: 'Korup',
    color: '#ef4444',
    positive: false,
    desc: 'Menyalahgunakan kas pajak dan menurunkan kepercayaan warga.',
  },
  ambisius: {
    name: 'Ambisius',
    color: '#a78bfa',
    positive: false,
    desc: 'Berbakat namun loyalitas turun jika lama tidak dipromosikan.',
  },
  tidak_kompeten: {
    name: 'Tidak Kompeten',
    color: '#94a3b8',
    positive: false,
    desc: 'Salah kelola anggaran yang memicu kemunduran & ketidakpuasan.',
  },
};

export const PROVINCE_PRIORITY_META: Record<
  ProvincePriority,
  { name: string; desc: string }
> = {
  seimbang: { name: 'Seimbang', desc: 'Sesuaikan otomatis dengan kebutuhan wilayah.' },
  ekonomi: { name: 'Ekonomi & Dagang', desc: 'Prioritaskan pabrik, pasar kota & investasi.' },
  pangan: { name: 'Pangan & Rakyat', desc: 'Prioritaskan lumbung pertanian & pasokan makanan.' },
  infrastruktur: { name: 'Infrastruktur', desc: 'Prioritaskan kota, jalan/pengembangan & pelabuhan.' },
  kesejahteraan: { name: 'Kesejahteraan', desc: 'Prioritaskan stabilitas, layanan umum & sekolah.' },
  pertahanan: { name: 'Pertahanan', desc: 'Prioritaskan benteng & ketertiban keamanan.' },
};

// === LIVING INDIVIDUAL CITIZEN NEEDS, PROFESSIONS & LOCAL MARKET ===

export type LifeNeedKey =
  | 'makanan'
  | 'air_bersih'
  | 'tempat_tinggal'
  | 'pakaian'
  | 'pekerjaan'
  | 'pendapatan'
  | 'kesehatan'
  | 'keamanan'
  | 'kebersihan'
  | 'pendidikan'
  | 'hiburan'
  | 'hubungan_sosial'
  | 'transportasi'
  | 'spiritual';

export type CitizenJob =
  | 'petani'
  | 'peternak'
  | 'nelayan'
  | 'pedagang'
  | 'pekerja'
  | 'guru'
  | 'medis'
  | 'pengangguran';

export type EconomicTier = 'sejahtera' | 'cukup' | 'rentan' | 'miskin';

export type MarketGoodKey =
  | 'beras'
  | 'daging'
  | 'ikan'
  | 'sayuran'
  | 'buah'
  | 'pakaian'
  | 'air_bersih';

export interface MarketGoodData {
  stock: number;
  production: number;
  demand: number;
  price: number;
  basePrice: number;
}

export type MarketGoodsState = Record<MarketGoodKey, MarketGoodData>;

export interface IndividualCitizen {
  id: string;
  name: string;
  age: number;
  job: CitizenJob;
  income: number;          // Gold earned per turn
  savings: number;         // Personal savings
  familySize: number;
  housingQuality: number;  // 0 - 100
  health: number;          // 0 - 100
  education: number;       // 0 - 100
  foodReserve: number;     // 0 - 100
  socialBond: number;      // 0 - 100
  satisfaction: number;    // 0 - 100 (computed from ALL 14 needs!)
  tier: EconomicTier;
  routine: string;         // Daily routine / last activity
  needs: Record<LifeNeedKey, number>; // All 14 individual needs (0 - 100)
}

export type CrisisCode =
  | 'kekurangan_makanan'
  | 'harga_tinggi'
  | 'air_bersih'
  | 'pengangguran'
  | 'kemiskinan'
  | 'perumahan'
  | 'kesehatan'
  | 'pendidikan'
  | 'kriminalitas'
  | 'kebersihan'
  | 'ketimpangan';

export interface ProvinceWelfare {
  residents: IndividualCitizen[]; // Representative living citizens (6-10 per province/city)
  avgNeeds: Record<LifeNeedKey, number>;
  avgIncome: number;
  avgSatisfaction: number;
  povertyRate: number;            // 0 - 100 %
  unemploymentRate: number;       // 0 - 100 %
  foodAvailability: number;       // 0 - 100 %
  waterAccess: number;            // 0 - 100 %
  healthAccess: number;           // 0 - 100 %
  educationAccess: number;        // 0 - 100 %
  sanitation: number;             // 0 - 100 %
  crimeRate: number;              // 0 - 100 %
  priceIndex: number;             // 80 - 200 (100 = normal)
  activeCrises: CrisisCode[];
  crisisNotes: string[];
  lastResponse?: string;          // Last real action taken by Mayor/Governor for welfare
}

export const LIFE_NEED_ORDER: LifeNeedKey[] = [
  'makanan',
  'air_bersih',
  'tempat_tinggal',
  'pakaian',
  'pekerjaan',
  'pendapatan',
  'kesehatan',
  'keamanan',
  'kebersihan',
  'pendidikan',
  'hiburan',
  'hubungan_sosial',
  'transportasi',
  'spiritual',
];

export const LIFE_NEED_META: Record<
  LifeNeedKey,
  { name: string; group: 'dasar' | 'sehat' | 'sosial'; color: string }
> = {
  makanan: { name: 'Makanan', group: 'dasar', color: '#4ade80' },
  air_bersih: { name: 'Air Bersih', group: 'dasar', color: '#38bdf8' },
  tempat_tinggal: { name: 'Tempat Tinggal', group: 'dasar', color: '#cbd5e1' },
  pakaian: { name: 'Pakaian', group: 'dasar', color: '#f472b6' },
  pekerjaan: { name: 'Pekerjaan', group: 'dasar', color: '#f59e0b' },
  pendapatan: { name: 'Pendapatan', group: 'dasar', color: '#f5d06c' },
  kesehatan: { name: 'Kesehatan', group: 'sehat', color: '#2dd4bf' },
  keamanan: { name: 'Keamanan', group: 'sehat', color: '#f87171' },
  kebersihan: { name: 'Kebersihan', group: 'sehat', color: '#22d3ee' },
  pendidikan: { name: 'Pendidikan', group: 'sosial', color: '#818cf8' },
  hiburan: { name: 'Hiburan', group: 'sosial', color: '#fb923c' },
  hubungan_sosial: { name: 'Hubungan Sosial', group: 'sosial', color: '#e879f9' },
  transportasi: { name: 'Transportasi', group: 'sosial', color: '#94a3b8' },
  spiritual: { name: 'Spiritual', group: 'sosial', color: '#c084fc' },
};

export const MARKET_GOOD_ORDER: MarketGoodKey[] = [
  'beras',
  'daging',
  'ikan',
  'sayuran',
  'buah',
  'pakaian',
  'air_bersih',
];

export const MARKET_GOOD_META: Record<
  MarketGoodKey,
  { name: string; basePrice: number; color: string; producer: string }
> = {
  beras: { name: 'Beras', basePrice: 10, color: '#f5d06c', producer: 'Petani' },
  daging: { name: 'Daging', basePrice: 22, color: '#f87171', producer: 'Peternak' },
  ikan: { name: 'Ikan', basePrice: 15, color: '#38bdf8', producer: 'Nelayan' },
  sayuran: { name: 'Sayuran', basePrice: 8, color: '#4ade80', producer: 'Petani' },
  buah: { name: 'Buah', basePrice: 11, color: '#fb923c', producer: 'Petani' },
  pakaian: { name: 'Pakaian', basePrice: 18, color: '#f472b6', producer: 'Pekerja' },
  air_bersih: { name: 'Air Bersih', basePrice: 5, color: '#22d3ee', producer: 'Infrastruktur' },
};

export const CITIZEN_JOB_META: Record<
  CitizenJob,
  { name: string; baseIncome: number; routine: string; color: string }
> = {
  petani: { name: 'Petani', baseIncome: 22, routine: 'Mengolah sawah & menjual hasil panen di pasar.', color: '#84cc16' },
  peternak: { name: 'Peternak', baseIncome: 26, routine: 'Merawat ternak & memasok daging ke kota.', color: '#f87171' },
  nelayan: { name: 'Nelayan', baseIncome: 24, routine: 'Melaut fajar & mendistribusikan ikan segar.', color: '#38bdf8' },
  pedagang: { name: 'Pedagang', baseIncome: 34, routine: 'Berdagang kebutuhan pokok antarpasar & kota.', color: '#f5d06c' },
  pekerja: { name: 'Pekerja', baseIncome: 28, routine: 'Bekerja di pabrik, tekstil & pembangunan jalan.', color: '#fb923c' },
  guru: { name: 'Guru', baseIncome: 30, routine: 'Mengajar siswa di sekolah & akademi lokal.', color: '#818cf8' },
  medis: { name: 'Tenaga Medis', baseIncome: 36, routine: 'Melayani pasien di klinik & menjaga sanitasi.', color: '#2dd4bf' },
  pengangguran: { name: 'Mencari Kerja', baseIncome: 6, routine: 'Mencari lowongan kerja & berhemat di pasar.', color: '#94a3b8' },
};

export const CRISIS_META: Record<CrisisCode, { name: string; fix: string; color: string }> = {
  kekurangan_makanan: { name: 'Kekurangan Makanan', fix: 'Bangun Lumbung/Pertanian & subsidi pangan', color: '#f87171' },
  harga_tinggi: { name: 'Harga Pokok Tinggi', fix: 'Subsidi pokok & perkuat dagang domestik', color: '#fb923c' },
  air_bersih: { name: 'Krisis Air Bersih', fix: 'Kembangkan Kota, Pelabuhan & infrastruktur', color: '#38bdf8' },
  pengangguran: { name: 'Pengangguran Tinggi', fix: 'Bangun Pabrik, Kota & proyek ekonomi', color: '#fbbf24' },
  kemiskinan: { name: 'Kemiskinan Warga', fix: 'Turunkan pajak, naikkan jaminan sosial', color: '#ef4444' },
  perumahan: { name: 'Kekurangan Rumah', fix: 'Naikkan level Kota & pasokan baja', color: '#cbd5e1' },
  kesehatan: { name: 'Akses Kesehatan Kurang', fix: 'Tingkatkan jaminan sosial & riset medis', color: '#2dd4bf' },
  pendidikan: { name: 'Pendidikan Buruk', fix: 'Bangun Universitas & tingkatkan anggaran', color: '#818cf8' },
  kriminalitas: { name: 'Kriminalitas Meningkat', fix: 'Bangun Benteng & jaga stabilitas', color: '#f43f5e' },
  kebersihan: { name: 'Lingkungan Kotor', fix: 'Tingkatkan fasilitas umum & layanan kesehatan', color: '#22d3ee' },
  ketimpangan: { name: 'Ketimpangan Ekonomi', fix: 'Kirim bantuan kas ke daerah tertinggal', color: '#a78bfa' },
};


