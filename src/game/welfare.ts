import {
  BuildingType,
  CITIZEN_JOB_META,
  CitizenJob,
  CrisisCode,
  EconomicTier,
  GameState,
  IndividualCitizen,
  LIFE_NEED_ORDER,
  LifeNeedKey,
  MARKET_GOOD_META,
  MARKET_GOOD_ORDER,
  MarketGoodKey,
  MarketGoodsState,
  Nation,
  Province,
  ProvinceWelfare,
  RATION_POLICY_META,
  TAX_POLICY_META,
  WELFARE_POLICY_META,
} from './types';
import { getMinisterBonuses, isProvinceCity } from './governance';

const CITIZEN_FIRST = [
  'Andi', 'Rini', 'Joko', 'Sari', 'Bambang', 'Dewi', 'Tono', 'Lina',
  'Rudi', 'Maya', 'Hadi', 'Nita', 'Yusuf', 'Fitri', 'Agung', 'Wati',
  'Ilham', 'Ratih', 'Dani', 'Sinta', 'Dian', 'Arman', 'Sulis', 'Reza',
  'Omar', 'Hana', 'Liam', 'Nora', 'Kenji', 'Aoi', 'Mateo', 'Rosa',
];

const CITIZEN_LAST = [
  'Wijaya', 'Saputra', 'Susanto', 'Lestari', 'Hidayat', 'Rahma', 'Setiawan', 'Kurnia',
  'Pratama', 'Utami', 'Gunawan', 'Handayani', 'Putri', 'Mulyono', 'Siregar', 'Ningsih',
  'Hakim', 'Tanjung', 'Nasution', 'Salim', 'Syah', 'Basri', 'Haris', 'Maulana',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function createInitialMarketGoods(): MarketGoodsState {
  const out = {} as MarketGoodsState;
  for (const k of MARKET_GOOD_ORDER) {
    const meta = MARKET_GOOD_META[k];
    out[k] = {
      stock: 120,
      production: 40,
      demand: 36,
      price: meta.basePrice,
      basePrice: meta.basePrice,
    };
  }
  return out;
}

function pickCitizenJobForProvince(p: Province, idx: number): CitizenJob {
  const isCity = isProvinceCity(p);
  if (idx === 0) return 'petani';
  if (idx === 1) return p.isCoastal ? 'nelayan' : 'peternak';
  if (idx === 2) return 'pedagang';
  if (idx === 3) return isCity ? 'pekerja' : 'petani';
  if (idx === 4) return p.buildings.universitas >= 1 || isCity ? 'guru' : 'pekerja';
  if (idx === 5) return 'medis';
  if (idx === 6) return p.stability < 62 || p.buildings.pabrik === 0 ? 'pengangguran' : 'pekerja';
  return p.isCoastal && Math.random() < 0.45 ? 'nelayan' : Math.random() < 0.25 ? 'pengangguran' : 'peternak';
}

function createEmptyNeeds(base = 68): Record<LifeNeedKey, number> {
  const obj = {} as Record<LifeNeedKey, number>;
  for (const k of LIFE_NEED_ORDER) {
    obj[k] = base;
  }
  return obj;
}

function createCitizen(p: Province, idx: number): IndividualCitizen {
  const job = pickCitizenJobForProvince(p, idx);
  const jobMeta = CITIZEN_JOB_META[job];
  const age = randInt(19, 62);
  const baseSat = clamp(Math.round(p.stability * 0.78 + randInt(-10, 14)), 25, 92);
  const income = Math.max(4, Math.round(jobMeta.baseIncome * (0.85 + Math.random() * 0.35)));
  const needs = createEmptyNeeds(baseSat);

  return {
    id: `cit_${p.id}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${pick(CITIZEN_FIRST)} ${pick(CITIZEN_LAST)}`,
    age,
    job,
    income,
    savings: randInt(8, job === 'pengangguran' ? 18 : 85),
    familySize: randInt(1, 5),
    housingQuality: clamp(Math.round(45 + p.buildings.kota * 10 + randInt(-12, 12)), 20, 96),
    health: clamp(Math.round(58 + randInt(-14, 18)), 25, 96),
    education: clamp(Math.round(42 + p.buildings.universitas * 14 + (job === 'guru' || job === 'medis' ? 22 : randInt(-10, 12))), 15, 98),
    foodReserve: randInt(48, 86),
    socialBond: randInt(45, 88),
    satisfaction: baseSat,
    tier: job === 'pengangguran' ? 'miskin' : income >= 32 ? 'sejahtera' : income >= 20 ? 'cukup' : 'rentan',
    routine: jobMeta.routine,
    needs,
  };
}

function computeAvgNeeds(residents: IndividualCitizen[]): Record<LifeNeedKey, number> {
  const out = createEmptyNeeds(50);
  if (residents.length === 0) return out;
  for (const k of LIFE_NEED_ORDER) {
    let sum = 0;
    for (const r of residents) sum += r.needs[k];
    out[k] = Math.round(sum / residents.length);
  }
  return out;
}

export function createDefaultProvinceWelfare(p: Province): ProvinceWelfare {
  const count = isProvinceCity(p) ? 8 : 6;
  const residents: IndividualCitizen[] = [];
  for (let i = 0; i < count; i++) {
    residents.push(createCitizen(p, i));
  }
  const avgNeeds = computeAvgNeeds(residents);
  const avgIncome = Math.round(residents.reduce((s, r) => s + r.income, 0) / residents.length);
  const avgSatisfaction = Math.round(residents.reduce((s, r) => s + r.satisfaction, 0) / residents.length);
  const povertyRate = Math.round((residents.filter((r) => r.tier === 'miskin').length / residents.length) * 100);
  const unemploymentRate = Math.round((residents.filter((r) => r.job === 'pengangguran').length / residents.length) * 100);

  return {
    residents,
    avgNeeds,
    avgIncome,
    avgSatisfaction,
    povertyRate,
    unemploymentRate,
    foodAvailability: avgNeeds.makanan,
    waterAccess: avgNeeds.air_bersih,
    healthAccess: avgNeeds.kesehatan,
    educationAccess: avgNeeds.pendidikan,
    sanitation: avgNeeds.kebersihan,
    crimeRate: clamp(100 - avgNeeds.keamanan, 4, 92),
    priceIndex: 100,
    activeCrises: [],
    crisisNotes: [],
  };
}

/**
 * Ensures the player nation has initialized staple market goods, subsidy setting,
 * and every owned province/city has living individual citizen records.
 * Fully backward-compatible with older localStorage saves.
 */
export function ensureNationWelfare(state: GameState, nationId: string): void {
  const nation = state.nations[nationId];
  if (!nation || !nation.alive) return;
  if (!nation.marketGoods) nation.marketGoods = createInitialMarketGoods();
  if (nation.stapleSubsidy === undefined) nation.stapleSubsidy = 0;

  for (const p of Object.values(state.provinces)) {
    if (p.ownerId !== nationId) continue;
    if (!p.welfare || !Array.isArray(p.welfare.residents) || p.welfare.residents.length === 0) {
      p.welfare = createDefaultProvinceWelfare(p);
    }
  }
}

/**
 * Translates real active citizen crises in a province/city into the most urgent building
 * so Mayor & Governor AI truly prioritize citizen needs instead of random entertainment!
 */
export function getUrgentBuildingForCrises(p: Province): BuildingType | null {
  const crises = p.welfare?.activeCrises || [];
  if (crises.includes('kekurangan_makanan') || crises.includes('harga_tinggi')) {
    if (p.buildings.pertanian < 5) return 'pertanian';
  }
  if (crises.includes('pengangguran') || crises.includes('kemiskinan') || crises.includes('ketimpangan')) {
    if (p.buildings.pabrik < 5) return 'pabrik';
  }
  if (crises.includes('perumahan') || crises.includes('air_bersih')) {
    if (p.buildings.kota < 5) return 'kota';
    if (p.isCoastal && p.buildings.pelabuhan < 5) return 'pelabuhan';
  }
  if (crises.includes('pendidikan') || crises.includes('kesehatan') || crises.includes('kebersihan')) {
    if (p.buildings.universitas < 5) return 'universitas';
  }
  if (crises.includes('kriminalitas')) {
    if (p.buildings.benteng < 5) return 'benteng';
  }
  return null;
}

/**
 * Computes real staple market subsidy cost per turn from Kingdom treasury.
 */
export function getStapleSubsidyCost(nation: Nation): number {
  const pct = nation.stapleSubsidy || 0;
  if (pct <= 0) return 0;
  return Math.round((pct / 15) * (22 + nation.totalProvinces * 8));
}

export function setStapleSubsidy(state: GameState, nationId: string, pct: number): void {
  const nation = state.nations[nationId];
  if (!nation) return;
  nation.stapleSubsidy = clamp(Math.round(pct), 0, 30);
}

/**
 * Runs the integrated living citizen needs, local staple market, pricing,
 * individual satisfaction, and dynamic crisis simulation every turn.
 */
export function runWelfareTurn(state: GameState, nationId: string): void {
  const nation = state.nations[nationId];
  if (!nation || !nation.alive) return;

  ensureNationWelfare(state, nationId);
  const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === nationId);
  if (ownedProvs.length === 0) return;

  const bonuses = getMinisterBonuses(nation);
  const market = nation.marketGoods!;
  const pol = nation.policies || {
    taxRate: 'normal',
    rationLevel: 'normal',
    welfareLevel: 'standar',
    conscription: 'sukarela',
  };
  const taxMeta = TAX_POLICY_META[pol.taxRate];
  const ratMeta = RATION_POLICY_META[pol.rationLevel];
  const welMeta = WELFARE_POLICY_META[pol.welfareLevel];
  const subsidyPct = nation.stapleSubsidy || 0;

  // Apply real treasury cost for staple subsidy (reduces price burden for citizens!)
  const subCost = getStapleSubsidyCost(nation);
  if (subCost > 0) {
    if (nation.treasury >= subCost) {
      nation.treasury -= subCost;
    } else {
      // Auto-reduce subsidy if kingdom runs out of gold
      nation.stapleSubsidy = 0;
    }
  }

  // 1. Aggregate REAL production from living citizens' jobs + province buildings!
  let petaniCnt = 0;
  let peternakCnt = 0;
  let nelayanCnt = 0;
  let pekerjaCnt = 0;
  let pedagangCnt = 0;
  let farmLvSum = 0;
  let fabLvSum = 0;
  let portLvSum = 0;
  let cityLvSum = 0;

  for (const p of ownedProvs) {
    farmLvSum += p.buildings.pertanian;
    fabLvSum += p.buildings.pabrik;
    portLvSum += p.buildings.pelabuhan;
    cityLvSum += p.buildings.kota;
    for (const r of p.welfare!.residents) {
      if (r.job === 'petani') petaniCnt += 1;
      else if (r.job === 'peternak') peternakCnt += 1;
      else if (r.job === 'nelayan') nelayanCnt += 1;
      else if (r.job === 'pekerja') pekerjaCnt += 1;
      else if (r.job === 'pedagang') pedagangCnt += 1;
    }
  }

  const agriMult = bonuses.agriMod * (nation.shortages.includes('pangan') ? 0.65 : 1.0);
  const tradeMult = bonuses.tradeBonus;
  const provScale = Math.max(1, ownedProvs.length);

  const prodMap: Record<MarketGoodKey, number> = {
    beras: (petaniCnt * 4.2 + farmLvSum * 6.5 + provScale * 2.5) * agriMult,
    daging: (peternakCnt * 4.0 + farmLvSum * 3.0 + provScale * 1.4) * agriMult,
    ikan: (nelayanCnt * 4.5 + portLvSum * 5.0 + provScale * 1.0) * agriMult,
    sayuran: (petaniCnt * 3.8 + farmLvSum * 4.2 + provScale * 2.2) * agriMult,
    buah: (petaniCnt * 2.8 + farmLvSum * 3.4 + provScale * 1.6) * agriMult,
    pakaian: (pekerjaCnt * 3.6 + fabLvSum * 5.5 + provScale * 1.8) * tradeMult,
    air_bersih: (cityLvSum * 5.2 + portLvSum * 3.2 + provScale * 4.8) * bonuses.buildEfficiency,
  };

  // Demand scales with population & ration policy
  const popScale = Math.max(1, nation.totalPopulation / 2600);
  const demMult = ratMeta.useMult * (0.9 + (ownedProvs.length * 0.02));
  const demandMap: Record<MarketGoodKey, number> = {
    beras: (provScale * 7.2 + popScale * 1.8) * demMult,
    daging: (provScale * 4.2 + popScale * 1.0) * demMult,
    ikan: (provScale * 3.8 + popScale * 0.9) * demMult,
    sayuran: (provScale * 5.5 + popScale * 1.2) * demMult,
    buah: (provScale * 4.0 + popScale * 0.8) * demMult,
    pakaian: (provScale * 4.8 + popScale * 1.1) * (0.92 + (cityLvSum / provScale) * 0.08),
    air_bersih: (provScale * 6.0 + popScale * 1.4) * 1.0,
  };

  let priceIdxSum = 0;
  for (const gk of MARKET_GOOD_ORDER) {
    const g = market[gk];
    const prod = Math.max(2, Math.round(prodMap[gk] * 10) / 10);
    const dem = Math.max(2, Math.round(demandMap[gk] * 10) / 10);
    g.production = prod;
    g.demand = dem;
    g.stock = clamp(Math.round((g.stock + prod - dem) * 10) / 10, 0, 999);

    // Real supply/demand dynamic pricing, eased by merchants, Minister of Trade & Kingdom subsidy!
    const scarcity = dem / Math.max(1, prod * 0.85 + g.stock * 0.12);
    const tradeDiscount = clamp(1 - (pedagangCnt * 0.006 + (tradeMult - 1) * 0.45), 0.78, 1.06);
    const subDiscount = 1 - (nation.stapleSubsidy || 0) / 100;
    const rawPrice = g.basePrice * clamp(scarcity, 0.72, 2.05) * tradeDiscount * subDiscount;
    g.price = Math.max(2, Math.round(rawPrice * 10) / 10);
    priceIdxSum += (g.price / g.basePrice) * 100;
  }

  const kingdomPriceIndex = Math.round(priceIdxSum / MARKET_GOOD_ORDER.length);
  const avgProvEcon =
    ownedProvs.reduce((s, p) => s + p.economy, 0) / Math.max(1, ownedProvs.length);

  // Average staple food basket cost per resident
  const foodBasketCost =
    (market.beras.price * 0.65 +
      market.sayuran.price * 0.5 +
      market.ikan.price * 0.25 +
      market.daging.price * 0.2 +
      market.buah.price * 0.2) *
    0.85;
  const clothingCost = market.pakaian.price * 0.22;
  const waterCost = market.air_bersih.price * 0.35;

  // 2. Simulate EVERY INDIVIDUAL CITIZEN inside every province & city!
  for (const p of ownedProvs) {
    const w = p.welfare!;
    const isCity = isProvinceCity(p);
    const econFactor = clamp(0.75 + p.economy / 420 + (p.development - 1) * 0.25, 0.65, 1.65);
    const taxBurden = taxMeta.taxMult;
    const foodSupplyRatio = clamp(
      (market.beras.production + market.sayuran.production + market.ikan.production + market.daging.production + market.buah.production) /
        Math.max(1, market.beras.demand + market.sayuran.demand + market.ikan.demand + market.daging.demand + market.buah.demand),
      0.25,
      1.35
    );
    const waterSupplyRatio = clamp(market.air_bersih.production / Math.max(1, market.air_bersih.demand), 0.3, 1.3);
    const clothSupplyRatio = clamp(market.pakaian.production / Math.max(1, market.pakaian.demand), 0.3, 1.3);

    const govSatMod = p.gov ? Math.round((p.gov.satisfaction - 55) * 0.16) : 0;

    for (const r of w.residents) {
      // Dynamic job mobility driven by real factories, cities & local debt!
      if (r.job === 'pengangguran') {
        const hireChance = clamp(0.08 + p.buildings.pabrik * 0.08 + p.buildings.kota * 0.05 - (p.gov?.debt ? 0.12 : 0), 0.02, 0.55);
        if (Math.random() < hireChance) {
          r.job = p.buildings.pabrik >= 1 ? 'pekerja' : p.isCoastal ? 'nelayan' : 'petani';
        }
      } else if (p.gov && p.gov.debt >= 60 && r.job === 'pekerja' && Math.random() < 0.12) {
        r.job = 'pengangguran';
      }

      const jobMeta = CITIZEN_JOB_META[r.job];
      // Income responds to job, local economy, education, taxes & social welfare!
      const eduBonus = 0.8 + (r.education / 100) * 0.48;
      const grossIncome = jobMeta.baseIncome * econFactor * eduBonus * (0.94 + bonuses.eduMod * 0.08);
      const netIncome = Math.max(
        3,
        Math.round(grossIncome / (0.85 + taxBurden * 0.18) + (pol.welfareLevel === 'sejahtera' ? 7 : pol.welfareLevel === 'standar' ? 3 : 0))
      );
      r.income = netIncome;

      // Citizen buys staple food, water & clothing from the market!
      const totalLivingCost = foodBasketCost + clothingCost + waterCost;
      const budget = r.income + Math.max(0, r.savings * 0.25);
      const affordability = clamp(budget / Math.max(1, totalLivingCost), 0.2, 1.5);
      const deltaSave = Math.round(r.income - totalLivingCost * Math.min(1.0, affordability));
      r.savings = clamp(r.savings + deltaSave, 0, 500);

      // Update individual food reserve
      if (affordability >= 0.9 && foodSupplyRatio >= 0.8) {
        r.foodReserve = clamp(r.foodReserve + 10, 0, 100);
        r.routine = `${jobMeta.routine} Membeli bahan pangan di pasar.`;
      } else {
        r.foodReserve = clamp(r.foodReserve - Math.round((1.0 - Math.min(affordability, foodSupplyRatio)) * 28), 5, 100);
        r.routine = affordability < 0.85
          ? 'Kesulitan membeli pangan karena harga tinggi / pendapatan rendah.'
          : 'Mencari alternatif makanan akibat stok pasar menipis.';
      }

      // Compute ALL 14 individual needs (real cause & effect!)
      const nMakanan = clamp(Math.round(r.foodReserve * 0.55 + foodSupplyRatio * 42 + ratMeta.needBonus * 0.8), 5, 99);
      const nAir = clamp(Math.round(waterSupplyRatio * 55 + p.buildings.kota * 7 + (p.isCoastal ? 6 : 0) + (bonuses.buildEfficiency - 0.9) * 40 + (affordability < 0.7 ? -10 : 5)), 8, 99);
      const nRumah = clamp(Math.round(r.housingQuality * 0.45 + 24 + p.buildings.kota * 9 + (nation.shortages.includes('besi') ? -12 : 4) + (r.savings >= 35 ? 10 : -8)), 8, 99);
      const nPakaian = clamp(Math.round(clothSupplyRatio * 45 + affordability * 36 + p.buildings.pabrik * 4), 8, 99);
      const nKerja = r.job === 'pengangguran' ? clamp(18 + p.buildings.pabrik * 4, 8, 45) : clamp(72 + p.buildings.pabrik * 5 + p.buildings.kota * 3, 55, 99);
      const nPendapatan = clamp(Math.round(affordability * 68 + (r.savings > 45 ? 16 : 0) - (taxMeta.taxMult - 1) * 28), 5, 99);

      const nSehat = clamp(
        Math.round(
          42 +
            (nation.tech.populasi - 1) * 5 +
            welMeta.healthEducationBonus +
            (bonuses.healthMod - 0.9) * 45 +
            (nMakanan < 45 ? -18 : 6) +
            (nAir < 45 ? -14 : 4)
        ),
        10,
        99
      );
      const nKeamanan = clamp(
        Math.round(p.stability * 0.6 + 22 + p.buildings.benteng * 6 + (bonuses.defenseBonus - 0.95) * 45 - (p.unrest || 0) * 0.45),
        8,
        99
      );
      const nBersih = clamp(
        Math.round(38 + (nAir * 0.32) + welMeta.healthEducationBonus * 0.7 + (bonuses.healthMod - 0.9) * 35 + (isCity ? p.buildings.kota * 5 : 4) - (p.unrest || 0) * 0.2),
        10,
        99
      );
      const nPendidikan = clamp(
        Math.round(34 + p.buildings.universitas * 16 + (nation.tech.riset - 1) * 4.5 + welMeta.healthEducationBonus * 0.65 + (bonuses.eduMod - 0.9) * 40),
        10,
        99
      );
      const nHiburan = clamp(Math.round(36 + (isCity ? 14 : 0) + p.buildings.kota * 6 + (r.savings > 30 ? 12 : -6) + (p.stability >= 70 ? 8 : -8)), 10, 99);
      const nSosial = clamp(Math.round(r.socialBond * 0.6 + 24 + (p.stability >= 65 ? 12 : -10) - ((p.unrest || 0) * 0.25)), 12, 99);
      const nTransport = clamp(Math.round(32 + p.development * 22 + p.buildings.pelabuhan * 6 + p.buildings.kota * 5), 12, 99);
      const nSpiritual = clamp(Math.round(52 + (p.stability >= 60 ? 14 : -8) + (nation.ideology === 'monarki' ? 8 : 0) + (r.socialBond > 60 ? 10 : 0)), 20, 99);

      r.health = nSehat;
      r.education = clamp(Math.round(r.education * 0.85 + nPendidikan * 0.15), 10, 99);
      r.housingQuality = clamp(Math.round(r.housingQuality * 0.8 + nRumah * 0.2), 10, 99);

      r.needs = {
        makanan: nMakanan,
        air_bersih: nAir,
        tempat_tinggal: nRumah,
        pakaian: nPakaian,
        pekerjaan: nKerja,
        pendapatan: nPendapatan,
        kesehatan: nSehat,
        keamanan: nKeamanan,
        kebersihan: nBersih,
        pendidikan: nPendidikan,
        hiburan: nHiburan,
        hubungan_sosial: nSosial,
        transportasi: nTransport,
        spiritual: nSpiritual,
      };

      // Weighted personal satisfaction computed from ALL 14 individual needs!
      const basicAvg = (nMakanan * 1.4 + nAir * 1.2 + nRumah + nPakaian * 0.7 + nKerja * 1.1 + nPendapatan * 1.1) / 6.5;
      const safeAvg = (nSehat * 1.2 + nKeamanan * 1.2 + nBersih * 0.9) / 3.3;
      const socialAvg = (nPendidikan + nHiburan * 0.7 + nSosial * 0.9 + nTransport * 0.8 + nSpiritual * 0.6) / 4.0;
      r.satisfaction = clamp(Math.round(basicAvg * 0.5 + safeAvg * 0.3 + socialAvg * 0.2 + govSatMod), 5, 99);

      // Economic tier reflects real individual income & savings
      const tier: EconomicTier =
        r.job === 'pengangguran' || (r.savings < 12 && affordability < 0.8)
          ? 'miskin'
          : affordability < 1.0 || r.savings < 26
            ? 'rentan'
            : r.income >= 32 && r.savings >= 55
              ? 'sejahtera'
              : 'cukup';
      r.tier = tier;

      // Occasional aging
      if (state.turn % 12 === 0 && r.age < 78) r.age += 1;
    }

    // 3. Aggregate Province/City welfare strictly from living individuals!
    const res = w.residents;
    const avgNeeds = computeAvgNeeds(res);
    w.avgNeeds = avgNeeds;
    w.avgIncome = Math.round(res.reduce((s, r) => s + r.income, 0) / res.length);
    w.avgSatisfaction = Math.round(res.reduce((s, r) => s + r.satisfaction, 0) / res.length);
    w.povertyRate = Math.round((res.filter((r) => r.tier === 'miskin').length / res.length) * 100);
    w.unemploymentRate = Math.round((res.filter((r) => r.job === 'pengangguran').length / res.length) * 100);
    w.foodAvailability = avgNeeds.makanan;
    w.waterAccess = avgNeeds.air_bersih;
    w.healthAccess = avgNeeds.kesehatan;
    w.educationAccess = avgNeeds.pendidikan;
    w.sanitation = avgNeeds.kebersihan;
    w.crimeRate = clamp(100 - avgNeeds.keamanan, 2, 95);
    w.priceIndex = kingdomPriceIndex;

    // 4. Detect real active citizen crises!
    const crises: CrisisCode[] = [];
    const notes: string[] = [];
    if (w.foodAvailability < 52) { crises.push('kekurangan_makanan'); notes.push(`Pasokan pangan warga rendah (${w.foodAvailability}%)`); }
    if (kingdomPriceIndex >= 122) { crises.push('harga_tinggi'); notes.push(`Harga pokok melonjak (${kingdomPriceIndex}% dari normal)`); }
    if (w.waterAccess < 52) { crises.push('air_bersih'); notes.push(`Akses air bersih terbatas (${w.waterAccess}%)`); }
    if (w.unemploymentRate >= 22) { crises.push('pengangguran'); notes.push(`Pengangguran tinggi (${w.unemploymentRate}%)`); }
    if (w.povertyRate >= 25) { crises.push('kemiskinan'); notes.push(`Kemiskinan meningkat (${w.povertyRate}%)`); }
    if (avgNeeds.tempat_tinggal < 50) { crises.push('perumahan'); notes.push(`Kekurangan hunian layak (${avgNeeds.tempat_tinggal}%)`); }
    if (w.healthAccess < 50) { crises.push('kesehatan'); notes.push(`Layanan kesehatan kurang (${w.healthAccess}%)`); }
    if (w.educationAccess < 48) { crises.push('pendidikan'); notes.push(`Kualitas sekolah/pendidikan rendah (${w.educationAccess}%)`); }
    if (w.crimeRate >= 48) { crises.push('kriminalitas'); notes.push(`Kriminalitas meningkat (${w.crimeRate}%)`); }
    if (w.sanitation < 48) { crises.push('kebersihan'); notes.push(`Sanitasi & kebersihan kota buruk (${w.sanitation}%)`); }
    if (p.economy < avgProvEcon * 0.62 && ownedProvs.length >= 3) { crises.push('ketimpangan'); notes.push('Tertinggal jauh dari rata-rata ekonomi kerajaan'); }

    w.activeCrises = crises;
    w.crisisNotes = notes;

    // 5. Feed real citizen satisfaction back into province governance & stability!
    if (p.gov) {
      p.gov.satisfaction = Math.round(p.gov.satisfaction * 0.45 + w.avgSatisfaction * 0.55);
    }
    if (w.avgSatisfaction < 42) {
      p.unrest = Math.min(100, Math.round(((p.unrest || 0) + 2.5) * 10) / 10);
      p.stability = Math.max(12, p.stability - 1);
    } else if (w.avgSatisfaction >= 72) {
      p.unrest = Math.max(0, Math.round(((p.unrest || 0) - 1.5) * 10) / 10);
    }
  }
}
