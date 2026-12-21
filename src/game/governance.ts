import {
  BUILDING_CATALOG,
  BuildingType,
  GameState,
  GovernanceReport,
  MINISTER_PORTFOLIO_ORDER,
  MinisterPortfolio,
  Nation,
  Official,
  OfficialRole,
  OfficialTrait,
  Province,
  ProvinceGovernance,
  ProvincePriority,
  RESOURCE_CATALOG,
} from './types';

// Culturally varied official names
const FIRST_NAMES = [
  'Budi', 'Siti', 'Hendra', 'Dewi', 'Arif', 'Rina', 'Wijaya', 'Lestari',
  'Bagus', 'Ratna', 'Dimas', 'Putri', 'Agus', 'Maya', 'Fajar', 'Kartika',
  'Rama', 'Nadia', 'Surya', 'Intan', 'Prabowo', 'Wulan', 'Taufik', 'Ayu',
  'Alexander', 'Elena', 'Marcus', 'Sofia', 'Henrik', 'Clara', 'Julian', 'Mei',
  'Haruto', 'Yuki', 'Tariq', 'Layla', 'Carlos', 'Isabela', 'Viktor', 'Amina',
  'Bima', 'Citra', 'Rizal', 'Sari', 'Galang', 'Mawar', 'Eko', 'Fitri',
];

const LAST_NAMES = [
  'Santoso', 'Pratama', 'Wibowo', 'Saputra', 'Kusuma', 'Hidayat', 'Nugroho', 'Mahendra',
  'Setiawan', 'Rahman', 'Hakim', 'Putra', 'Utomo', 'Gunawan', 'Hartono', 'Sanjaya',
  'Darmawan', 'Suharto', 'Subroto', 'Sudirman', 'Kartono', 'Purnama', 'Mulyadi', 'Yulianto',
  'Valk', 'Moreau', 'Sterling', 'Al-Rashid', 'Takahashi', 'Chen', 'Novak', 'Mendoza',
  'Lindqvist', 'Bianchi', 'Kowalski', 'Okafor', 'Patel', 'Hassan', 'Kurniawan', 'Wijaya',
];

const POSITIVE_TRAITS: OfficialTrait[] = ['cerdas', 'rajin', 'berpengalaman', 'loyal'];
const NEGATIVE_TRAITS: OfficialTrait[] = ['boros', 'korup', 'ambisius', 'tidak_kompeten'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

function generateName(existingNames: Set<string>): string {
  for (let i = 0; i < 20; i++) {
    const candidate = `${pickRandom(FIRST_NAMES)} ${pickRandom(LAST_NAMES)}`;
    if (!existingNames.has(candidate)) return candidate;
  }
  return `${pickRandom(FIRST_NAMES)} ${pickRandom(LAST_NAMES)} ${randInt(2, 99)}`;
}

export function createOfficial(
  role: OfficialRole,
  existingNames: Set<string>,
  opts?: { portfolio?: MinisterPortfolio; assignedProvinceId?: string | null; qualityBias?: number }
): Official {
  const bias = opts?.qualityBias ?? 0; // -15..+20
  const traits: OfficialTrait[] = [];

  // Roll distinct personality mix so officials behave differently
  const roll = Math.random();
  if (roll < 0.24) {
    traits.push(pickRandom(POSITIVE_TRAITS));
    if (Math.random() < 0.6) traits.push(pickRandom(POSITIVE_TRAITS.filter((t) => !traits.includes(t))));
  } else if (roll < 0.56) {
    traits.push(pickRandom(POSITIVE_TRAITS));
    traits.push(pickRandom(NEGATIVE_TRAITS));
  } else if (roll < 0.80) {
    traits.push(pickRandom(NEGATIVE_TRAITS));
    if (Math.random() < 0.45) traits.push(pickRandom(POSITIVE_TRAITS));
  } else {
    traits.push(pickRandom([...POSITIVE_TRAITS, ...NEGATIVE_TRAITS]));
  }

  const has = (t: OfficialTrait) => traits.includes(t);
  const roleBase = role === 'menteri' ? 60 : role === 'gubernur' ? 50 : 44;

  let leadership = randInt(roleBase - 14, roleBase + 22) + bias;
  let administration = randInt(roleBase - 14, roleBase + 24) + bias;
  let experience = role === 'menteri' ? randInt(48, 86) : role === 'gubernur' ? randInt(28, 72) : randInt(15, 58);
  let loyalty = randInt(46, 84) + bias * 0.4;
  let ambition = randInt(25, 82);
  let reputation = randInt(40, 78) + bias * 0.4;
  let corruption = randInt(8, 42);

  if (has('cerdas')) {
    administration += 16;
    leadership += 8;
  }
  if (has('rajin')) {
    administration += 10;
    reputation += 10;
  }
  if (has('berpengalaman')) {
    experience += 20;
    leadership += 10;
  }
  if (has('loyal')) {
    loyalty += 22;
    corruption -= 16;
    ambition -= 12;
  }
  if (has('korup')) {
    corruption += 38;
    loyalty -= 14;
    reputation -= 14;
  }
  if (has('boros')) {
    administration -= 14;
    corruption += 10;
  }
  if (has('ambisius')) {
    ambition += 24;
    leadership += 8;
    loyalty -= 10;
  }
  if (has('tidak_kompeten')) {
    administration -= 22;
    leadership -= 18;
    reputation -= 12;
  }

  const age =
    role === 'menteri'
      ? randInt(38, 66)
      : role === 'gubernur'
        ? randInt(32, 61)
        : randInt(26, 54);

  const name = generateName(existingNames);
  existingNames.add(name);

  return {
    id: makeId('off'),
    name,
    age,
    role,
    portfolio: opts?.portfolio,
    assignedProvinceId: opts?.assignedProvinceId ?? null,
    traits,
    leadership: clamp(Math.round(leadership), 12, 98),
    administration: clamp(Math.round(administration), 12, 98),
    experience: clamp(Math.round(experience), 8, 98),
    loyalty: clamp(Math.round(loyalty), 15, 99),
    ambition: clamp(Math.round(ambition), 10, 99),
    reputation: clamp(Math.round(reputation), 12, 98),
    corruption: clamp(Math.round(corruption), 0, 96),
    achievements: 0,
    yearsServed: 0,
    friendIds: [],
    rivalIds: [],
    lastAction: 'Baru diangkat menjabat.',
    history: ['Resmi diangkat dalam pemerintahan kerajaan.'],
  };
}

export function getOfficialScore(o: Official | undefined): number {
  if (!o) return 50;
  const raw =
    o.administration * 0.42 +
    o.leadership * 0.30 +
    o.experience * 0.20 +
    o.reputation * 0.08 -
    o.corruption * 0.22;
  return clamp(Math.round(raw), 5, 99);
}

export function isProvinceCity(p: Province): boolean {
  return Boolean(p.hasCity || p.buildings.kota >= 1);
}

export function createDefaultProvinceGov(p: Province, defaultBudgetShare = 0.30): ProvinceGovernance {
  const baseProv = Math.round(45 + p.economy * 0.14);
  const baseCity = isProvinceCity(p) ? Math.round(35 + p.buildings.kota * 28 + p.economy * 0.08) : 0;
  return {
    provincialTreasury: baseProv,
    cityTreasury: baseCity,
    budgetShare: clamp(defaultBudgetShare, 0.12, 0.65),
    localIncome: 0,
    localExpense: 0,
    taxToCrown: 0,
    govUpkeep: 0,
    corruptionLoss: 0,
    debt: 0,
    priority: 'seimbang',
    satisfaction: clamp(Math.round(p.stability * 0.85 + 10), 20, 95),
    prosperity: clamp(Math.round(30 + Math.min(50, p.economy * 0.09) + p.development * 14), 15, 95),
    activeProject: undefined,
    issues: [],
    pendingAidRequest: null,
    tradePartners: [],
    directedProject: null,
  };
}

function linkOfficialPolitics(nation: Nation): void {
  const list = Object.values(nation.officials || {});
  if (list.length < 2) return;
  for (const o of list) {
    o.friendIds = o.friendIds.filter((id) => Boolean(nation.officials?.[id]));
    o.rivalIds = o.rivalIds.filter((id) => Boolean(nation.officials?.[id]));
  }
  for (const o of list) {
    if (o.friendIds.length === 0 && Math.random() < 0.65) {
      const friend = list.find(
        (x) =>
          x.id !== o.id &&
          !o.rivalIds.includes(x.id) &&
          ((o.traits.includes('loyal') && x.traits.includes('loyal')) ||
            (o.traits.includes('korup') && x.traits.includes('korup')) ||
            Math.abs(o.reputation - x.reputation) < 18)
      );
      if (friend && !friend.friendIds.includes(o.id)) {
        o.friendIds.push(friend.id);
        friend.friendIds.push(o.id);
      }
    }
    if (o.rivalIds.length === 0 && Math.random() < 0.55) {
      const rival = list.find(
        (x) =>
          x.id !== o.id &&
          !o.friendIds.includes(x.id) &&
          ((o.traits.includes('ambisius') && x.traits.includes('ambisius')) ||
            (o.traits.includes('loyal') && x.traits.includes('korup')) ||
            (o.traits.includes('korup') && x.traits.includes('loyal')))
      );
      if (rival && !rival.rivalIds.includes(o.id)) {
        o.rivalIds.push(rival.id);
        rival.rivalIds.push(o.id);
      }
    }
  }
}

export function refillCandidatePool(nation: Nation, targetCount = 6): void {
  if (!nation.officials) nation.officials = {};
  if (!nation.candidatePool) nation.candidatePool = [];
  const names = new Set<string>([
    ...Object.values(nation.officials).map((o) => o.name),
    ...nation.candidatePool.map((o) => o.name),
  ]);
  while (nation.candidatePool.length < targetCount) {
    const role: OfficialRole = Math.random() < 0.25 ? 'menteri' : Math.random() < 0.65 ? 'gubernur' : 'wali_kota';
    nation.candidatePool.push(createOfficial(role, names, { qualityBias: randInt(-6, 14) }));
  }
}

/**
 * Ensures a nation has complete, consistent Kingdom Governance data:
 * 6 Ministers, 1 Governor per owned province, 1 Mayor per city inside a province.
 * Safe & idempotent for new games, conquered provinces, and older localStorage saves.
 */
export function ensureNationGovernance(state: GameState, nationId: string): void {
  const nation = state.nations[nationId];
  if (!nation || !nation.alive) return;

  if (!nation.officials) nation.officials = {};
  if (!nation.ministers) nation.ministers = {};
  if (!nation.governanceReports) nation.governanceReports = [];
  if (nation.autoGovEnabled === undefined) nation.autoGovEnabled = true;
  if (nation.defaultBudgetShare === undefined) nation.defaultBudgetShare = 0.30;

  const existingNames = new Set(Object.values(nation.officials).map((o) => o.name));
  const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === nationId);

  // Clean up officials whose assigned province is no longer owned by this nation
  const ownedSet = new Set(ownedProvs.map((p) => p.id));
  for (const off of Object.values(nation.officials)) {
    if ((off.role === 'gubernur' || off.role === 'wali_kota') && off.assignedProvinceId && !ownedSet.has(off.assignedProvinceId)) {
      off.assignedProvinceId = null;
    }
  }

  // 1. Ensure all 6 Ministers
  for (const port of MINISTER_PORTFOLIO_ORDER) {
    const curId = nation.ministers[port];
    if (!curId || !nation.officials[curId]) {
      const m = createOfficial('menteri', existingNames, { portfolio: port, qualityBias: 4 });
      nation.officials[m.id] = m;
      nation.ministers[port] = m.id;
    }
  }

  // 2. Ensure Governor for every owned Province & Mayor for every City inside a Province
  for (const p of ownedProvs) {
    if (!p.gov) {
      p.gov = createDefaultProvinceGov(p, nation.defaultBudgetShare);
    }

    if (!p.governorId || !nation.officials[p.governorId]) {
      const gov = createOfficial('gubernur', existingNames, { assignedProvinceId: p.id });
      nation.officials[gov.id] = gov;
      p.governorId = gov.id;
    } else {
      nation.officials[p.governorId].assignedProvinceId = p.id;
      nation.officials[p.governorId].role = 'gubernur';
    }

    if (isProvinceCity(p)) {
      if (!p.mayorId || !nation.officials[p.mayorId]) {
        const mayor = createOfficial('wali_kota', existingNames, { assignedProvinceId: p.id });
        nation.officials[mayor.id] = mayor;
        p.mayorId = mayor.id;
      } else {
        nation.officials[p.mayorId].assignedProvinceId = p.id;
        nation.officials[p.mayorId].role = 'wali_kota';
      }
    } else if (p.mayorId) {
      p.mayorId = null;
    }
  }

  refillCandidatePool(nation, 6);
  linkOfficialPolitics(nation);
}

/**
 * Returns real Kingdom-wide multipliers produced by the 6 Ministers.
 */
export function getMinisterBonuses(nation: Nation) {
  const m = nation.ministers || {};
  const o = nation.officials || {};
  const score = (port: MinisterPortfolio) => {
    const id = m[port];
    const off = id ? o[id] : undefined;
    if (!off) return 50;
    const loyalFactor = 0.72 + (off.loyalty / 100) * 0.28;
    return getOfficialScore(off) * loyalFactor;
  };

  const sKeu = score('keuangan');
  const sEko = score('ekonomi');
  const sTan = score('pertanian');
  const sPer = score('perdagangan');
  const sKes = score('kesehatan');
  const sPdk = score('pendidikan');
  const sPem = score('pembangunan');
  const sPen = score('penelitian');
  const sHan = score('pertahanan');

  return {
    taxMod: clamp(0.88 + (sKeu / 100) * 0.26, 0.85, 1.18),
    corruptionResist: clamp((sKeu / 100) * 0.45, 0.05, 0.45),
    econMod: clamp(0.90 + (sEko / 100) * 0.22, 0.88, 1.16),
    agriMod: clamp(0.88 + (sTan / 100) * 0.30, 0.85, 1.24),
    tradeBonus: clamp(0.92 + (sPer / 100) * 0.24, 0.90, 1.20),
    healthMod: clamp(0.88 + (sKes / 100) * 0.28, 0.85, 1.20),
    eduMod: clamp(0.88 + (sPdk / 100) * 0.28, 0.85, 1.20),
    buildCostMult: clamp(1.12 - (sPem / 100) * 0.28, 0.80, 1.15),
    buildEfficiency: clamp(0.90 + (sPem / 100) * 0.24, 0.88, 1.18),
    researchMod: clamp(0.88 + (sPen / 100) * 0.30, 0.86, 1.22),
    upkeepMult: clamp(1.08 - (sHan / 100) * 0.16, 0.90, 1.10),
    defenseBonus: clamp(0.94 + (sHan / 100) * 0.14, 0.92, 1.10),
  };
}

function getLocalBuildCost(type: BuildingType, p: Province, gov: Official | undefined, buildCostMult: number): number {
  const meta = BUILDING_CATALOG[type];
  const lvl = p.buildings[type] || 0;
  let cost = meta.baseCost * Math.pow(meta.costMult, lvl) * buildCostMult;
  if (gov) {
    if (gov.traits.includes('cerdas')) cost *= 0.86;
    if (gov.traits.includes('boros')) cost *= 1.18;
    if (gov.traits.includes('tidak_kompeten')) cost *= 1.12;
  }
  return Math.max(45, Math.round(cost));
}

function chooseAutonomousBuilding(
  state: GameState,
  nation: Nation,
  p: Province,
  gov: Official | undefined,
  mayor: Official | undefined
): BuildingType | null {
  const g = p.gov!;
  // Honor explicit Raja development order first
  if (g.directedProject) {
    const t = g.directedProject;
    if (p.buildings[t] < 5 && (t !== 'pelabuhan' || p.isCoastal)) {
      return t;
    }
    g.directedProject = null;
  }

  const crises = p.welfare?.activeCrises || [];
  if (crises.includes('kekurangan_makanan') || crises.includes('harga_tinggi')) {
    if (p.buildings.pertanian < 5) return 'pertanian';
  }
  if (crises.includes('pengangguran') || crises.includes('kemiskinan') || crises.includes('ketimpangan')) {
    if (p.buildings.pabrik < 5) return 'pabrik';
  }
  if (crises.includes('perumahan') || crises.includes('air_bersih')) {
    if (p.buildings.kota < 5) return 'kota';
  }
  if (crises.includes('pendidikan') || crises.includes('kesehatan') || crises.includes('kebersihan')) {
    if (p.buildings.universitas < 5) return 'universitas';
  }
  if (crises.includes('kriminalitas') && p.buildings.benteng < 5) {
    return 'benteng';
  }

  const foodShort = nation.shortages.includes('pangan') || (nation.resources.pangan || 0) < 22;
  const unrestHigh = (p.unrest || 0) >= 34 || p.stability < 60;
  const atWar = Object.values(state.relations).some(
    (r) => r.status === 'perang'
  );

  // Score candidate buildings based on province condition + priority + official traits
  const scores: Partial<Record<BuildingType, number>> = {
    pertanian: 35,
    pabrik: 38,
    kota: 34,
    universitas: 22,
    benteng: 20,
    pelabuhan: p.isCoastal ? 30 : -999,
  };

  if (foodShort) scores.pertanian = (scores.pertanian || 0) + 45;
  if (unrestHigh) {
    scores.pertanian = (scores.pertanian || 0) + 20;
    scores.benteng = (scores.benteng || 0) + 24;
    scores.kota = (scores.kota || 0) + 12;
  }
  if (p.resourceType === 'pangan') scores.pertanian = (scores.pertanian || 0) + 16;
  if (p.resourceType === 'besi' || p.resourceType === 'minyak') scores.pabrik = (scores.pabrik || 0) + 16;
  if (p.resourceType === 'langka') scores.universitas = (scores.universitas || 0) + 22;
  if (p.buildings.kota === 0 && p.population > 1200) scores.kota = (scores.kota || 0) + 28;
  if (atWar && p.neighbors.some((nid) => state.provinces[nid]?.ownerId !== nation.id)) {
    scores.benteng = (scores.benteng || 0) + 32;
  }

  // Raja's province priority
  if (g.priority === 'ekonomi') {
    scores.pabrik = (scores.pabrik || 0) + 34;
    if (p.isCoastal) scores.pelabuhan = (scores.pelabuhan || 0) + 28;
  } else if (g.priority === 'pangan') {
    scores.pertanian = (scores.pertanian || 0) + 48;
  } else if (g.priority === 'infrastruktur') {
    scores.kota = (scores.kota || 0) + 40;
    if (p.isCoastal) scores.pelabuhan = (scores.pelabuhan || 0) + 30;
  } else if (g.priority === 'kesejahteraan') {
    scores.pertanian = (scores.pertanian || 0) + 24;
    scores.universitas = (scores.universitas || 0) + 30;
    scores.kota = (scores.kota || 0) + 18;
  } else if (g.priority === 'pertahanan') {
    scores.benteng = (scores.benteng || 0) + 52;
  }

  // Personality influence
  if (gov?.traits.includes('cerdas') || mayor?.traits.includes('cerdas')) {
    scores.pabrik = (scores.pabrik || 0) + 10;
    scores.universitas = (scores.universitas || 0) + 10;
  }
  if (gov?.traits.includes('rajin') || mayor?.traits.includes('rajin')) {
    scores.pertanian = (scores.pertanian || 0) + 10;
    scores.kota = (scores.kota || 0) + 8;
  }
  if (gov?.traits.includes('tidak_kompeten')) {
    scores.benteng = (scores.benteng || 0) + 14; // Occasionally suboptimal pick
  }

  const ordered = (Object.keys(scores) as BuildingType[])
    .filter((t) => p.buildings[t] < 5 && (t !== 'pelabuhan' || p.isCoastal))
    .sort((a, b) => (scores[b] || 0) - (scores[a] || 0));

  return ordered[0] || null;
}

/**
 * Main autonomous turn simulation for the player's kingdom.
 * Runs AFTER base turn income/population calculations in endTurn().
 * Directly mutates real province economies, buildings, development, stability, unrest,
 * regional treasuries, kingdom treasury (tax remittance & corruption leak), and emits a GovernanceReport.
 */
export function runGovernanceTurn(state: GameState, nationId: string): void {
  const nation = state.nations[nationId];
  if (!nation || !nation.alive) return;

  ensureNationGovernance(state, nationId);
  const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === nationId);
  if (ownedProvs.length === 0) return;

  const bonuses = getMinisterBonuses(nation);
  const autoEnabled = nation.autoGovEnabled !== false;
  const highlights: string[] = [];
  const warnings: string[] = [];

  let totalTaxToCrown = 0;
  let totalRegionalTreasury = 0;
  let totalCorruption = 0;
  let satisfactionSum = 0;
  let projectsCompleted = 0;

  // Prepare inter-region resource pools (surplus food provinces help deficit sister provinces)
  const foodSurplusProvs: Province[] = [];
  const foodDeficitProvs: Province[] = [];

  // Identify prosperous cities for domestic inter-city trade links
  const cities = ownedProvs
    .filter((p) => isProvinceCity(p))
    .sort((a, b) => b.economy - a.economy);

  for (const p of ownedProvs) {
    if (!p.gov) p.gov = createDefaultProvinceGov(p, nation.defaultBudgetShare);
    const g = p.gov;
    const gov = p.governorId ? nation.officials?.[p.governorId] : undefined;
    const mayor = p.mayorId ? nation.officials?.[p.mayorId] : undefined;
    const govScore = getOfficialScore(gov);
    const mayorScore = mayor ? getOfficialScore(mayor) : govScore;
    const combinedAdmin = mayor ? Math.round(govScore * 0.55 + mayorScore * 0.45) : govScore;

    g.issues = [];
    g.tradePartners = [];
    g.lastAidSentTo = undefined;

    // 1. Inter-city domestic trade network (prosperous cities boost each other's local economy & tax)
    let domesticTradeGold = 0;
    if (isProvinceCity(p) && cities.length > 1) {
      const partners = cities.filter((c) => c.id !== p.id).slice(0, 3);
      g.tradePartners = partners.map((c) => c.id);
      const tradePower =
        (partners.length * 4 + p.buildings.pelabuhan * 3.5 + p.buildings.kota * 2.5) *
        bonuses.tradeBonus *
        (0.75 + combinedAdmin / 220);
      domesticTradeGold = Math.round(tradePower);
    }

    // Track food balance per province for inter-province aid
    const localFoodOut =
      (p.resourceType === 'pangan' ? (p.resourceYield || 2) : 0.8) +
      p.buildings.pertanian * 2.6;
    const localFoodNeed = p.population / 1350;
    if (localFoodOut >= localFoodNeed * 1.15) foodSurplusProvs.push(p);
    else if (localFoodOut < localFoodNeed * 0.85) foodDeficitProvs.push(p);

    // 2. Real three-tier revenue & expense breakdown
    const stabMod = 0.65 + (p.stability / 100) * 0.45;
    const grossTax = Math.round(
      (p.economy * 0.14 + p.population * 0.011 + domesticTradeGold) *
        stabMod *
        (0.82 + combinedAdmin / 220) *
        bonuses.econMod
    );

    const share = clamp(g.budgetShare, 0.10, 0.65);
    const localKeep = Math.round(grossTax * share);
    const taxRemit = Math.max(0, grossTax - localKeep);

    // Corruption siphon (reduced by Menteri Keuangan + loyal traits)
    const rawCorruptionRate = Math.max(
      0,
      ((gov?.corruption || 0) * 0.65 + (mayor?.corruption || 0) * 0.35 - 12) / 280
    );
    const effCorruptRate = clamp(
      rawCorruptionRate * (1 - bonuses.corruptionResist) * (gov?.traits.includes('loyal') ? 0.45 : 1),
      0,
      0.34
    );
    const corruptionLoss = Math.round(localKeep * effCorruptRate);

    // Operational government cost + public facility maintenance
    let wasteMult = 1.0;
    if (gov?.traits.includes('boros')) wasteMult += 0.28;
    if (mayor?.traits.includes('boros')) wasteMult += 0.18;
    if (gov?.traits.includes('cerdas')) wasteMult -= 0.12;
    if (gov?.traits.includes('tidak_kompeten')) wasteMult += 0.16;

    const totalBuildings =
      p.buildings.kota +
      p.buildings.pabrik +
      p.buildings.pertanian +
      p.buildings.benteng +
      p.buildings.universitas +
      p.buildings.pelabuhan;

    const govUpkeep = Math.max(
      6,
      Math.round((8 + totalBuildings * 2.2 + (isProvinceCity(p) ? 6 : 0)) * wasteMult)
    );

    g.localIncome = grossTax;
    g.taxToCrown = taxRemit;
    g.govUpkeep = govUpkeep;
    g.corruptionLoss = corruptionLoss;

    // Split retained regional budget between Kas Provinsi and Kas Kota (if province has a city)
    const netLocal = localKeep - govUpkeep - corruptionLoss;
    if (isProvinceCity(p)) {
      const toCity = Math.round(netLocal * 0.48);
      const toProv = netLocal - toCity;
      g.provincialTreasury += toProv;
      g.cityTreasury += toCity;
    } else {
      g.provincialTreasury += netLocal;
      g.cityTreasury = 0;
    }

    // Add real tax difference bonus/leak into Crown Treasury (subtle so it doesn't explode balance)
    const crownDelta = Math.round(
      (taxRemit * 0.25) * bonuses.taxMod - corruptionLoss * 0.45
    );
    nation.treasury = Math.max(-250, Math.round(nation.treasury + crownDelta));
    totalTaxToCrown += taxRemit;
    totalCorruption += corruptionLoss;

    // Track local debt if treasuries dip negative
    if (g.provincialTreasury < 0) {
      g.debt = Math.round(Math.abs(g.provincialTreasury) + Math.max(0, -g.cityTreasury));
      g.issues.push('Defisit Kas & Utang Daerah');
    } else {
      g.debt = Math.max(0, Math.round(Math.max(0, -g.cityTreasury)));
    }

    let turnExpense = govUpkeep + corruptionLoss;
    const poolFunds = g.provincialTreasury + g.cityTreasury;

    // 3. Autonomous Governor & Mayor AI decisions (REAL world effects!)
    if (autoEnabled && poolFunds >= 40) {
      const activeChance = clamp(
        0.38 +
          (combinedAdmin / 100) * 0.42 +
          (gov?.traits.includes('rajin') ? 0.22 : 0) +
          (mayor?.traits.includes('rajin') ? 0.14 : 0) -
          (gov?.traits.includes('tidak_kompeten') ? 0.24 : 0),
        0.15,
        0.96
      );

      if (Math.random() < activeChance || g.directedProject) {
        const pick = chooseAutonomousBuilding(state, nation, p, gov, mayor);
        const buildCost = pick ? getLocalBuildCost(pick, p, gov, bonuses.buildCostMult) : 99999;

        const spendFromRegional = (amt: number) => {
          if (isProvinceCity(p) && g.cityTreasury > 0) {
            const fromCity = Math.min(g.cityTreasury, Math.round(amt * 0.55));
            g.cityTreasury -= fromCity;
            g.provincialTreasury -= amt - fromCity;
          } else {
            g.provincialTreasury -= amt;
          }
          turnExpense += amt;
        };

        if (pick && poolFunds >= buildCost) {
          spendFromRegional(buildCost);
          p.buildings[pick] += 1;
          if (pick === 'kota') p.hasCity = true;
          if (pick === 'pabrik') p.economy += 45;
          if (pick === 'pertanian') {
            p.stability = Math.min(100, p.stability + 4);
            p.unrest = Math.max(0, (p.unrest || 0) - 6);
          }
          if (pick === 'kota' || pick === 'pelabuhan') {
            p.development = Math.min(3.0, Math.round((p.development + 0.08) * 100) / 100);
          }
          const bName = BUILDING_CATALOG[pick].name;
          g.activeProject = `Membangun ${bName} Lv.${p.buildings[pick]}`;
          g.directedProject = null;
          if (p.welfare) {
            p.welfare.lastResponse = `${mayor?.name || gov?.name || 'Pejabat'} membangun ${bName} Lv.${p.buildings[pick]} untuk kebutuhan warga.`;
          }
          projectsCompleted += 1;

          if (gov) {
            gov.achievements += 1;
            gov.experience = clamp(gov.experience + 2, 0, 99);
            gov.reputation = clamp(gov.reputation + 2, 0, 99);
            gov.lastAction = `Membangun ${bName} Lv.${p.buildings[pick]} di ${p.name}.`;
            gov.history.unshift(`T${state.turn}: Bangun ${bName} Lv.${p.buildings[pick]} (${p.name})`);
            if (gov.history.length > 8) gov.history.length = 8;
          }
          if (mayor && (pick === 'kota' || pick === 'pabrik' || pick === 'universitas')) {
            mayor.achievements += 1;
            mayor.experience = clamp(mayor.experience + 2, 0, 99);
            mayor.lastAction = `Mengelola ${bName} di kota ${p.name}.`;
          }
          if (highlights.length < 5) {
            highlights.push(`${p.name}: ${gov?.name || 'Gubernur'} membangun ${bName} Lv.${p.buildings[pick]} dari kas daerah.`);
          }
        } else if ((p.unrest || 0) >= 35 || p.stability < 62) {
          // Stabilize & provide public welfare services
          const stabCost = Math.round(52 * wasteMult);
          if (poolFunds >= stabCost) {
            spendFromRegional(stabCost);
            const stabGain = Math.round(6 + combinedAdmin * 0.08);
            p.stability = Math.min(100, p.stability + stabGain);
            p.unrest = Math.max(0, (p.unrest || 0) - Math.round(stabGain * 1.4));
            g.activeProject = 'Program ketertiban & fasilitas warga';
            if (gov) {
              gov.lastAction = `Menjaga ketertiban & meredam keresahan di ${p.name}.`;
            }
          }
        } else if (poolFunds >= 68) {
          // Local economic & road/infrastructure development
          const invCost = Math.round(68 * wasteMult);
          spendFromRegional(invCost);
          const econGain = Math.round(14 + combinedAdmin * 0.28 + (gov?.traits.includes('cerdas') ? 10 : 0));
          p.economy += econGain;
          p.development = Math.min(3.0, Math.round((p.development + 0.04) * 100) / 100);
          g.activeProject = `Perbaikan jalan & pasar (+${econGain} Eko)`;
          if (gov) {
            gov.lastAction = `Mengembangkan pasar & infrastruktur (+${econGain} Eko).`;
          }
        }
      }
    } else if (!autoEnabled) {
      g.activeProject = 'Mode manual Raja (menunggu perintah)';
    }

    // 4. Local financial mismanagement warnings & Aid Requests to the Raja
    if (corruptionLoss >= 18) {
      g.issues.push(`Kebocoran korupsi (-${corruptionLoss} Emas)`);
      if (warnings.length < 5) {
        warnings.push(`${p.name}: Dugaan penyalahgunaan kas -${corruptionLoss} Emas oleh pejabat daerah.`);
      }
    }
    if (gov && gov.traits.includes('tidak_kompeten')) {
      g.issues.push('Tata kelola gubernur buruk');
      p.economy = Math.max(40, Math.round(p.economy - 2));
    }
    if ((p.unrest || 0) >= 42) {
      g.issues.push(`Keresahan warga tinggi (${Math.round(p.unrest || 0)}%)`);
    }
    if (foodDeficitProvs.includes(p) && nation.shortages.includes('pangan')) {
      g.issues.push('Kekurangan pangan lokal');
    }

    if (
      (g.debt >= 30 || g.provincialTreasury < 10 || (foodDeficitProvs.includes(p) && p.stability < 55)) &&
      (!g.pendingAidRequest || state.turn - g.pendingAidRequest.turn >= 4)
    ) {
      const needAmt = Math.max(90, Math.min(320, Math.round(110 + g.debt * 1.4)));
      g.pendingAidRequest = {
        amount: needAmt,
        reason:
          g.debt >= 30
            ? `Kas daerah defisit (${g.debt} Emas utang).`
            : foodDeficitProvs.includes(p)
              ? 'Dana darurat pangan & kesejahteraan.'
              : 'Tambahan modal infrastruktur wilayah.',
        turn: state.turn,
      };
      if (warnings.length < 5) {
        warnings.push(`${p.name}: Mengajukan bantuan ${needAmt} Emas kepada Raja.`);
      }
    }

    // 5. Real Satisfaction & Prosperity index linked directly to Province stability/unrest!
    const foodScore = nation.shortages.includes('pangan') ? 28 : foodDeficitProvs.includes(p) ? 55 : 82;
    const jobScore = clamp(Math.round(35 + Math.min(45, p.economy * 0.08) + p.buildings.pabrik * 6), 20, 96);
    const facScore = clamp(
      Math.round(30 + p.buildings.kota * 10 + p.buildings.universitas * 12 + p.buildings.pertanian * 8 + p.buildings.pelabuhan * 6),
      20,
      98
    );
    const taxPenalty = nation.policies?.taxRate === 'perang' ? -18 : nation.policies?.taxRate === 'tinggi' ? -10 : nation.policies?.taxRate === 'rendah' ? 8 : 0;
    const corruptPenalty = Math.round(effCorruptRate * 45);
    const officialMod = Math.round((combinedAdmin - 50) * 0.35);

    g.satisfaction = clamp(
      Math.round(
        foodScore * 0.25 +
          jobScore * 0.2 +
          facScore * 0.2 +
          p.stability * 0.25 +
          (100 - (p.unrest || 0)) * 0.1 +
          taxPenalty -
          corruptPenalty +
          officialMod
      ),
      8,
      99
    );

    g.prosperity = clamp(
      Math.round(
        22 +
          Math.min(40, p.economy * 0.065) +
          p.development * 14 +
          (isProvinceCity(p) ? 10 : 0) +
          (g.tradePartners.length * 4) -
          (g.debt > 0 ? Math.min(20, g.debt * 0.25) : 0)
      ),
      10,
      99
    );

    // Feed real local satisfaction back into Province stability & unrest!
    if (g.satisfaction >= 74) {
      p.stability = Math.min(100, p.stability + 1);
      p.unrest = Math.max(0, Math.round(((p.unrest || 0) - 2) * 10) / 10);
    } else if (g.satisfaction < 42) {
      p.stability = Math.max(15, p.stability - 2);
      p.unrest = Math.min(100, Math.round(((p.unrest || 0) + 3.5) * 10) / 10);
      if (warnings.length < 5) {
        warnings.push(`${p.name}: Kepuasan warga merosot (${g.satisfaction}%).`);
      }
    }

    g.localExpense = Math.round(turnExpense);
    totalRegionalTreasury += Math.max(0, g.provincialTreasury + g.cityTreasury);
    satisfactionSum += g.satisfaction;

    // 6. Official aging, experience & political ambition dynamics
    const evolveOfficial = (off: Official | undefined) => {
      if (!off) return;
      off.yearsServed += 1;
      if (off.yearsServed % 12 === 0) off.age += 1;
      off.experience = clamp(off.experience + (off.yearsServed % 3 === 0 ? 1 : 0), 0, 99);

      if (off.traits.includes('ambisius') && off.yearsServed >= 10 && off.role !== 'menteri') {
        off.loyalty = clamp(off.loyalty - 2, 10, 99);
        if (off.loyalty < 40 && warnings.length < 5) {
          warnings.push(`${off.name} (${off.role === 'gubernur' ? 'Gubernur' : 'Wali Kota'} ${p.name}) mulai tidak puas karena lama belum dipromosikan.`);
        }
      }
      if (off.traits.includes('loyal')) {
        off.loyalty = clamp(off.loyalty + 0.5, 10, 99);
      }
      // Rivalries lower local harmony slightly
      if (off.rivalIds.length > 0 && mayor && off.rivalIds.includes(mayor.id)) {
        g.issues.push('Konflik politik Gubernur vs Wali Kota');
      }
    };
    evolveOfficial(gov);
    evolveOfficial(mayor);
  }

  // 7. Inter-province aid: food surplus provinces help deficit sister provinces!
  if (foodSurplusProvs.length > 0 && foodDeficitProvs.length > 0) {
    for (const def of foodDeficitProvs.slice(0, 4)) {
      const donor = foodSurplusProvs.find((s) => s.id !== def.id);
      if (!donor || !donor.gov || !def.gov) continue;
      def.stability = Math.min(100, def.stability + 1);
      def.unrest = Math.max(0, (def.unrest || 0) - 2);
      donor.gov.lastAidSentTo = def.name;
      if (highlights.length < 5) {
        highlights.push(`Bantuan antardaerah: ${donor.name} mengirim pasokan ${RESOURCE_CATALOG.pangan.shortName} ke ${def.name}.`);
      }
    }
  }

  // Evolve Ministers too
  for (const port of MINISTER_PORTFOLIO_ORDER) {
    const mid = nation.ministers?.[port];
    const m = mid ? nation.officials?.[mid] : undefined;
    if (!m) continue;
    m.yearsServed += 1;
    if (m.yearsServed % 12 === 0) m.age += 1;
    m.experience = clamp(m.experience + (m.yearsServed % 4 === 0 ? 1 : 0), 0, 99);
  }

  const avgSatisfaction = Math.round(satisfactionSum / Math.max(1, ownedProvs.length));
  const summary = `Pajak masuk kas kerajaan ${totalTaxToCrown} Emas · ${projectsCompleted} proyek daerah selesai · Kepuasan rata-rata ${avgSatisfaction}%${totalCorruption > 0 ? ` · Kebocoran korupsi ${totalCorruption} Emas` : ''}.`;

  const report: GovernanceReport = {
    turn: state.turn,
    year: state.year,
    month: state.month,
    summary,
    highlights,
    warnings,
    totalTaxToCrown,
    totalRegionalTreasury,
    totalCorruption,
    avgSatisfaction,
    projectsCompleted,
  };

  if (!nation.governanceReports) nation.governanceReports = [];
  nation.governanceReports.unshift(report);
  if (nation.governanceReports.length > 20) nation.governanceReports.length = 20;
}

// === RAJA EXECUTIVE ACTIONS ===

export function updateProvinceGovernance(
  state: GameState,
  provinceId: string,
  patch: { budgetShare?: number; priority?: ProvincePriority }
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false, reason: 'Provinsi tidak ditemukan.' };
  const nation = state.nations[p.ownerId];
  if (!nation) return { ok: false };
  ensureNationGovernance(state, nation.id);
  if (!p.gov) p.gov = createDefaultProvinceGov(p, nation.defaultBudgetShare);

  if (patch.budgetShare !== undefined) {
    p.gov.budgetShare = clamp(Math.round(patch.budgetShare * 100) / 100, 0.10, 0.65);
  }
  if (patch.priority !== undefined) {
    p.gov.priority = patch.priority;
  }
  return { ok: true };
}

export function grantProvinceAid(
  state: GameState,
  provinceId: string,
  amount: number,
  dismissRequestOnly = false
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false, reason: 'Provinsi tidak ditemukan.' };
  const nation = state.nations[p.ownerId];
  if (!nation) return { ok: false };
  ensureNationGovernance(state, nation.id);
  if (!p.gov) p.gov = createDefaultProvinceGov(p, nation.defaultBudgetShare);

  if (dismissRequestOnly) {
    p.gov.pendingAidRequest = null;
    const gov = p.governorId ? nation.officials?.[p.governorId] : undefined;
    if (gov) gov.loyalty = clamp(gov.loyalty - 6, 10, 99);
    return { ok: true };
  }

  const clean = Math.max(20, Math.round(amount));
  if (nation.treasury < clean) return { ok: false, reason: `Kas kerajaan tidak cukup (butuh ${clean} Emas).` };

  nation.treasury -= clean;
  if (isProvinceCity(p)) {
    const half = Math.round(clean * 0.5);
    p.gov.provincialTreasury += half;
    p.gov.cityTreasury += clean - half;
  } else {
    p.gov.provincialTreasury += clean;
  }
  p.gov.debt = Math.max(0, p.gov.debt - clean);
  p.gov.pendingAidRequest = null;
  p.stability = Math.min(100, p.stability + 4);
  p.unrest = Math.max(0, (p.unrest || 0) - 6);

  const gov = p.governorId ? nation.officials?.[p.governorId] : undefined;
  if (gov) {
    gov.loyalty = clamp(gov.loyalty + 8, 10, 99);
    gov.lastAction = `Menerima bantuan kerajaan ${clean} Emas.`;
    gov.history.unshift(`T${state.turn}: Terima bantuan kerajaan +${clean} Emas`);
  }
  return { ok: true };
}

export function orderProvinceProject(
  state: GameState,
  provinceId: string,
  building: BuildingType
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false, reason: 'Provinsi tidak ditemukan.' };
  const nation = state.nations[p.ownerId];
  if (!nation) return { ok: false };
  ensureNationGovernance(state, nation.id);
  if (!p.gov) p.gov = createDefaultProvinceGov(p, nation.defaultBudgetShare);
  if (building === 'pelabuhan' && !p.isCoastal) return { ok: false, reason: 'Provinsi ini bukan wilayah pesisir.' };
  if (p.buildings[building] >= 5) return { ok: false, reason: `${BUILDING_CATALOG[building].name} sudah level maksimal.` };

  p.gov.directedProject = building;
  p.gov.activeProject = `Perintah Raja: Bangun ${BUILDING_CATALOG[building].name}`;
  return { ok: true };
}

export function toggleAutoGovernance(state: GameState, nationId: string, enabled: boolean): void {
  const nation = state.nations[nationId];
  if (!nation) return;
  ensureNationGovernance(state, nationId);
  nation.autoGovEnabled = enabled;
}

export function setKingdomDefaultBudgetShare(state: GameState, nationId: string, share: number): void {
  const nation = state.nations[nationId];
  if (!nation) return;
  ensureNationGovernance(state, nationId);
  const s = clamp(Math.round(share * 100) / 100, 0.12, 0.60);
  nation.defaultBudgetShare = s;
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId === nationId && p.gov) p.gov.budgetShare = s;
  }
}

export function rewardOfficial(
  state: GameState,
  nationId: string,
  officialId: string
): { ok: boolean; reason?: string } {
  const nation = state.nations[nationId];
  const off = nation?.officials?.[officialId];
  if (!nation || !off) return { ok: false, reason: 'Pejabat tidak ditemukan.' };
  const cost = 60;
  if (nation.treasury < cost) return { ok: false, reason: `Kas kerajaan tidak cukup (butuh ${cost} Emas).` };

  nation.treasury -= cost;
  off.loyalty = clamp(off.loyalty + 18, 10, 99);
  off.reputation = clamp(off.reputation + 10, 10, 99);
  off.corruption = clamp(off.corruption - 6, 0, 96);
  off.history.unshift(`T${state.turn}: Dianugerahi penghargaan oleh Raja`);
  return { ok: true };
}

export function reprimandOfficial(
  state: GameState,
  nationId: string,
  officialId: string
): { ok: boolean; reason?: string } {
  const nation = state.nations[nationId];
  const off = nation?.officials?.[officialId];
  if (!nation || !off) return { ok: false, reason: 'Pejabat tidak ditemukan.' };

  off.corruption = clamp(off.corruption - 16, 0, 96);
  off.loyalty = clamp(off.loyalty - 8, 10, 99);
  off.reputation = clamp(off.reputation - 4, 10, 99);
  off.history.unshift(`T${state.turn}: Ditegur keras oleh Raja (anti-korupsi)`);
  return { ok: true };
}

export function appointOfficialToPosition(
  state: GameState,
  nationId: string,
  role: OfficialRole,
  targetId: string, // provinceId for governor/mayor, OR MinisterPortfolio for minister
  officialOrCandidateId: string
): { ok: boolean; reason?: string } {
  const nation = state.nations[nationId];
  if (!nation) return { ok: false };
  ensureNationGovernance(state, nationId);
  if (!nation.officials) nation.officials = {};
  if (!nation.ministers) nation.ministers = {};
  if (!nation.candidatePool) nation.candidatePool = [];

  // Pull from candidate pool or existing roster
  let incoming = nation.officials[officialOrCandidateId];
  const candIdx = nation.candidatePool.findIndex((c) => c.id === officialOrCandidateId);
  if (!incoming && candIdx >= 0) {
    incoming = nation.candidatePool.splice(candIdx, 1)[0];
    nation.officials[incoming.id] = incoming;
    refillCandidatePool(nation, 6);
  }
  if (!incoming) return { ok: false, reason: 'Kandidat atau pejabat tidak ditemukan.' };

  // Clear old seat of incoming official so there are no duplicate posts
  if (incoming.role === 'menteri' && incoming.portfolio && nation.ministers[incoming.portfolio] === incoming.id) {
    delete nation.ministers[incoming.portfolio];
  }
  if (incoming.assignedProvinceId && state.provinces[incoming.assignedProvinceId]) {
    const oldP = state.provinces[incoming.assignedProvinceId];
    if (oldP.governorId === incoming.id) oldP.governorId = null;
    if (oldP.mayorId === incoming.id) oldP.mayorId = null;
  }

  // Assign new seat (old holder goes unassigned/replaced cleanly)
  if (role === 'menteri') {
    const port = targetId as MinisterPortfolio;
    const prevId = nation.ministers[port];
    if (prevId && nation.officials[prevId]) {
      nation.officials[prevId].portfolio = undefined;
      nation.officials[prevId].loyalty = clamp(nation.officials[prevId].loyalty - 10, 10, 99);
    }
    incoming.role = 'menteri';
    incoming.portfolio = port;
    incoming.assignedProvinceId = null;
    incoming.loyalty = clamp(incoming.loyalty + 10, 10, 99);
    incoming.yearsServed = 0;
    incoming.history.unshift(`T${state.turn}: Diangkat sebagai Menteri ${port}`);
    nation.ministers[port] = incoming.id;
  } else {
    const prov = state.provinces[targetId];
    if (!prov || prov.ownerId !== nationId) return { ok: false, reason: 'Provinsi tidak valid.' };
    if (role === 'wali_kota' && !isProvinceCity(prov)) {
      return { ok: false, reason: 'Provinsi ini belum memiliki kota untuk Wali Kota.' };
    }
    const prevId = role === 'gubernur' ? prov.governorId : prov.mayorId;
    if (prevId && nation.officials[prevId]) {
      nation.officials[prevId].assignedProvinceId = null;
      nation.officials[prevId].loyalty = clamp(nation.officials[prevId].loyalty - 8, 10, 99);
    }
    incoming.role = role;
    incoming.portfolio = undefined;
    incoming.assignedProvinceId = prov.id;
    incoming.yearsServed = 0;
    incoming.history.unshift(
      `T${state.turn}: Diangkat menjadi ${role === 'gubernur' ? 'Gubernur' : 'Wali Kota'} ${prov.name}`
    );
    if (role === 'gubernur') prov.governorId = incoming.id;
    else prov.mayorId = incoming.id;
  }

  // Ensure no empty seats remain anywhere
  ensureNationGovernance(state, nationId);
  return { ok: true };
}

export function dismissAndReplaceOfficial(
  state: GameState,
  nationId: string,
  officialId: string
): { ok: boolean; reason?: string } {
  const nation = state.nations[nationId];
  const off = nation?.officials?.[officialId];
  if (!nation || !off) return { ok: false, reason: 'Pejabat tidak ditemukan.' };

  const names = new Set(Object.values(nation.officials || {}).map((o) => o.name));
  const replacement = createOfficial(off.role, names, {
    portfolio: off.portfolio,
    assignedProvinceId: off.assignedProvinceId,
    qualityBias: randInt(0, 14),
  });

  if (off.role === 'menteri' && off.portfolio && nation.ministers) {
    nation.ministers[off.portfolio] = replacement.id;
  } else if (off.assignedProvinceId && state.provinces[off.assignedProvinceId]) {
    const prov = state.provinces[off.assignedProvinceId];
    if (prov.governorId === off.id) prov.governorId = replacement.id;
    if (prov.mayorId === off.id) prov.mayorId = replacement.id;
  }

  delete nation.officials![officialId];
  nation.officials![replacement.id] = replacement;
  linkOfficialPolitics(nation);
  return { ok: true };
}

export function promoteOfficial(
  state: GameState,
  nationId: string,
  officialId: string,
  targetPortfolio?: MinisterPortfolio
): { ok: boolean; reason?: string } {
  const nation = state.nations[nationId];
  const off = nation?.officials?.[officialId];
  if (!nation || !off) return { ok: false, reason: 'Pejabat tidak ditemukan.' };

  if (off.role === 'wali_kota') {
    const targetProv =
      (off.assignedProvinceId && state.provinces[off.assignedProvinceId]) ||
      Object.values(state.provinces).find((p) => p.ownerId === nationId);
    if (!targetProv) return { ok: false, reason: 'Tidak ada provinsi tujuan.' };
    off.loyalty = clamp(off.loyalty + 14, 10, 99);
    off.reputation = clamp(off.reputation + 10, 10, 99);
    return appointOfficialToPosition(state, nationId, 'gubernur', targetProv.id, off.id);
  }

  if (off.role === 'gubernur') {
    const port: MinisterPortfolio = targetPortfolio || 'ekonomi';
    off.loyalty = clamp(off.loyalty + 16, 10, 99);
    off.reputation = clamp(off.reputation + 12, 10, 99);
    return appointOfficialToPosition(state, nationId, 'menteri', port, off.id);
  }

  return { ok: false, reason: 'Pejabat ini sudah menempati jabatan Menteri tertinggi.' };
}
