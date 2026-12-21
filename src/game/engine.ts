import { getBuiltWorldMap } from './mapBuilder';
import { ensureNationGovernance, getMinisterBonuses, runGovernanceTurn } from './governance';
import { ensureNationWelfare, runWelfareTurn } from './welfare';
import {
  ArmyComposition,
  BUILDING_CATALOG,
  BuildingType,
  CitizenMood,
  CitizenPolicy,
  CommandMode,
  CONSCRIPTION_POLICY_META,
  GameState,
  IDEOLOGY_META,
  IdeologyType,
  Nation,
  PendingBattleFx,
  Province,
  RATION_POLICY_META,
  RelationEntry,
  RESOURCE_CATALOG,
  RESOURCE_ORDER,
  ResourceStock,
  ResourceType,
  SCENARIO_META,
  ScenarioId,
  SocialProgramType,
  TAX_POLICY_META,
  TECH_CATALOG,
  TechType,
  TERRAIN_META,
  UNIT_CATALOG,
  UNIT_ORDER,
  UnitType,
  WELFARE_POLICY_META,
  WorldEvent,
} from './types';

export function getDefaultCitizenPolicy(ideology: IdeologyType = 'republik'): CitizenPolicy {
  return {
    taxRate: 'normal',
    rationLevel: 'normal',
    welfareLevel: ideology === 'sosialis' || ideology === 'demokrasi' ? 'sejahtera' : 'standar',
    conscription: ideology === 'otoriter' ? 'terbatas' : 'sukarela',
  };
}

export function getSocialProgramCost(nation: Nation | undefined, program: SocialProgramType): number {
  const scale = Math.max(1, (nation?.totalProvinces || 1) * 0.45);
  if (program === 'subsidi_pangan') return Math.round(70 + scale * 32);
  if (program === 'festival_rakyat') return Math.round(65 + scale * 28);
  if (program === 'dialog_damai') return Math.round(55 + scale * 22);
  return Math.round(95 + scale * 40);
}

export function createEmptyResources(): ResourceStock {
  return { minyak: 0, besi: 0, pangan: 0, langka: 0 };
}

export function createBaseMarketPrices(): ResourceStock {
  return {
    minyak: RESOURCE_CATALOG.minyak.basePrice,
    besi: RESOURCE_CATALOG.besi.basePrice,
    pangan: RESOURCE_CATALOG.pangan.basePrice,
    langka: RESOURCE_CATALOG.langka.basePrice,
  };
}

export function getUnitResourceCost(unit: UnitType, amount = 1): Partial<ResourceStock> {
  const rc = UNIT_CATALOG[unit].resourceCost;
  if (!rc) return {};
  const out: Partial<ResourceStock> = {};
  for (const r of RESOURCE_ORDER) {
    if (rc[r]) out[r] = Math.ceil((rc[r] || 0) * amount);
  }
  return out;
}

export function getWarScoreFor(state: GameState, viewerId: string, opponentId: string): number {
  const rel = getRelation(state, viewerId, opponentId);
  const raw = rel.warScore || 0;
  return viewerId < opponentId ? raw : -raw;
}

export function addWarScore(state: GameState, winnerId: string, loserId: string, delta: number): void {
  if (winnerId === loserId || delta === 0) return;
  const rel = getRelation(state, winnerId, loserId);
  if (rel.status !== 'perang') return;
  const signed = winnerId < loserId ? delta : -delta;
  setRelation(state, winnerId, loserId, (r) => ({
    ...r,
    warScore: Math.max(-100, Math.min(100, Math.round((r.warScore || 0) + signed))),
  }));
}

export function buyResource(
  state: GameState,
  nationId: string,
  resource: ResourceType,
  amount: number
): { ok: boolean; reason?: string } {
  const n = state.nations[nationId];
  if (!n || !n.alive) return { ok: false };
  const qty = Math.max(1, Math.floor(amount));
  const prices = state.globalPrices || createBaseMarketPrices();
  // Embargo surcharge: more countries embargoing you = costlier imports!
  const embargoCount = countEmbargoesAgainst(state, nationId);
  const surcharge = 1 + Math.min(0.85, embargoCount * 0.18);
  const cost = Math.ceil(prices[resource] * qty * surcharge);
  if (n.treasury < cost) {
    return { ok: false, reason: `Emas tidak cukup (butuh ${cost}${embargoCount > 0 ? ', termasuk sanksi embargo' : ''}).` };
  }
  n.treasury -= cost;
  n.resources[resource] = (n.resources[resource] || 0) + qty;
  recalculateNationStats(state);
  return { ok: true, reason: `Membeli +${qty} ${RESOURCE_CATALOG[resource].shortName} (-${cost} emas).` };
}

export function sellResource(
  state: GameState,
  nationId: string,
  resource: ResourceType,
  amount: number
): { ok: boolean; reason?: string } {
  const n = state.nations[nationId];
  if (!n || !n.alive) return { ok: false };
  const qty = Math.max(1, Math.floor(amount));
  if ((n.resources[resource] || 0) < qty) {
    return { ok: false, reason: `Stok ${RESOURCE_CATALOG[resource].shortName} tidak cukup.` };
  }
  const prices = state.globalPrices || createBaseMarketPrices();
  const embargoCount = countEmbargoesAgainst(state, nationId);
  const penalty = Math.max(0.45, 1 - embargoCount * 0.14);
  const gain = Math.max(1, Math.floor(prices[resource] * qty * 0.82 * penalty));
  n.resources[resource] -= qty;
  n.treasury += gain;
  recalculateNationStats(state);
  return { ok: true, reason: `Menjual ${qty} ${RESOURCE_CATALOG[resource].shortName} (+${gain} emas).` };
}

export function countEmbargoesAgainst(state: GameState, nationId: string): number {
  let count = 0;
  for (const other of Object.values(state.nations)) {
    if (!other.alive || other.id === nationId) continue;
    const rel = getRelation(state, nationId, other.id);
    if (rel.embargoBy?.includes(other.id)) count += 1;
  }
  return count;
}

export function countActiveTrades(state: GameState, nationId: string): number {
  let count = 0;
  for (const other of Object.values(state.nations)) {
    if (!other.alive || other.id === nationId) continue;
    const rel = getRelation(state, nationId, other.id);
    if (rel.tradeActive && rel.status !== 'perang') count += 1;
  }
  return count;
}

const SAVE_KEY = 'atlas_kekuasaan_save_v1';

export function createEmptyArmy(): ArmyComposition {
  return {
    infanteri: 0,
    tank: 0,
    artileri: 0,
    kapal: 0,
    pesawat: 0,
    rudal: 0,
    pertahanan_udara: 0,
  };
}

export function calcEffectiveStrength(army: ArmyComposition): number {
  let total = 0;
  for (const u of UNIT_ORDER) {
    total += (army[u] || 0) * UNIT_CATALOG[u].strengthEquiv;
  }
  return Math.round(total);
}

export function syncProvinceTroops(p: Province): void {
  if (!p.army) {
    p.army = createEmptyArmy();
    p.army.infanteri = Math.max(0, Math.round(p.troops || 0));
  }
  for (const u of UNIT_ORDER) {
    p.army[u] = Math.max(0, Math.floor(p.army[u] || 0));
  }
  p.troops = calcEffectiveStrength(p.army);
}

export function calcArmyUpkeep(army: ArmyComposition): number {
  let cost = 0;
  for (const u of UNIT_ORDER) {
    cost += (army[u] || 0) * UNIT_CATALOG[u].upkeep;
  }
  return cost;
}

export function getUnitCost(unit: UnitType, province: Province | undefined, amount = 1): number {
  let unitCost = UNIT_CATALOG[unit].cost;
  if (province) {
    if ((unit === 'tank' || unit === 'artileri') && province.buildings.pabrik >= 2) {
      unitCost *= Math.max(0.75, 1 - (province.buildings.pabrik - 1) * 0.06);
    }
    if (unit === 'kapal' && province.buildings.pelabuhan >= 2) {
      unitCost *= Math.max(0.72, 1 - (province.buildings.pelabuhan - 1) * 0.07);
    }
  }
  return Math.max(1, Math.round(unitCost * amount));
}

export function getUnitUnlockStatus(
  unit: UnitType,
  province: Province | undefined,
  nation: Nation | undefined
): { unlocked: boolean; reason?: string } {
  if (!province || !nation) return { unlocked: false, reason: 'Tidak tersedia' };
  const meta = UNIT_CATALOG[unit];
  if (meta.requiresCoastal && !province.isCoastal) {
    return { unlocked: false, reason: 'Khusus wilayah pesisir/pulau' };
  }
  if (meta.requiresBuilding) {
    const have = province.buildings[meta.requiresBuilding.type];
    if (have < meta.requiresBuilding.level) {
      return {
        unlocked: false,
        reason: `Butuh ${BUILDING_CATALOG[meta.requiresBuilding.type].name} Lv ${meta.requiresBuilding.level}`,
      };
    }
  }
  if (meta.requiresTech) {
    const have = nation.tech[meta.requiresTech.type];
    if (have < meta.requiresTech.level) {
      return {
        unlocked: false,
        reason: `Butuh riset ${TECH_CATALOG[meta.requiresTech.type].name} Lv ${meta.requiresTech.level}`,
      };
    }
  }
  return { unlocked: true };
}

export function relationKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function getRelation(state: GameState, a: string, b: string): RelationEntry {
  const key = relationKey(a, b);
  return (
    state.relations[key] || {
      score: 0,
      status: 'netral',
      truceUntilTurn: 0,
    }
  );
}

export function setRelation(
  state: GameState,
  a: string,
  b: string,
  updater: (r: RelationEntry) => RelationEntry
): void {
  if (a === b) return;
  const key = relationKey(a, b);
  const current = state.relations[key] || {
    score: 0,
    status: 'netral',
    truceUntilTurn: 0,
  };
  const next = updater({ ...current });
  next.score = Math.max(-100, Math.min(100, Math.round(next.score)));
  state.relations[key] = next;
}

export function getBuildingCost(type: BuildingType, currentLevel: number): number {
  const meta = BUILDING_CATALOG[type];
  return Math.round(meta.baseCost * Math.pow(meta.costMult, currentLevel));
}

export function getTechCost(type: TechType, currentLevel: number): number {
  const meta = TECH_CATALOG[type];
  return Math.round(meta.baseCost * Math.pow(1.48, currentLevel - 1));
}

export function getRecruitCost(troops: number): number {
  return Math.max(10, Math.round(troops * UNIT_CATALOG.infanteri.cost));
}

export function getMaxRecruitable(province: Province, owner?: Nation): number {
  const conMult = owner?.policies
    ? CONSCRIPTION_POLICY_META[owner.policies.conscription].recruitMult
    : 1.0;
  const cap = province.population * (0.28 + province.buildings.kota * 0.06) * conMult;
  return Math.max(40, Math.floor(cap));
}

export function getAvailableTroopsToMove(province: Province): number {
  return Math.max(0, province.troops - province.troopsMovedThisTurn);
}

export function getDefenseMultiplier(province: Province, owner: Nation | undefined): number {
  const terrainMod = TERRAIN_META[province.terrain]?.defenseBonus ?? 1.0;
  const fortMod = 1 + province.buildings.benteng * 0.25;
  const capMod = province.isCapital ? 1.15 : 1.0;
  const techMod = owner ? 1 + (owner.tech.fortifikasi - 1) * 0.08 : 1.0;
  const stabMod = 0.8 + (province.stability / 100) * 0.25;
  return terrainMod * fortMod * capMod * techMod * stabMod;
}

export function getAttackMultiplier(attacker: Nation | undefined, isSea: boolean): number {
  if (!attacker) return 1.0;
  const techMod = 1 + (attacker.tech.militer - 1) * 0.1;
  const ideoMod = IDEOLOGY_META[attacker.ideology].armyMod;
  const seaMod = isSea ? 0.88 : 1.0;
  return techMod * ideoMod * seaMod;
}

// Compute detailed Combined-Arms Attack Power
export function calcArmyAttackPower(
  army: ArmyComposition,
  targetProvince: Province,
  attacker: Nation | undefined,
  isSea: boolean
): number {
  const baseTech = attacker ? 1 + (attacker.tech.militer - 1) * 0.1 : 1.0;
  const ideoMod = attacker ? IDEOLOGY_META[attacker.ideology].armyMod : 1.0;

  let power = 0;
  const inf = army.infanteri || 0;
  const tnk = army.tank || 0;
  const art = army.artileri || 0;
  const ship = army.kapal || 0;
  const air = army.pesawat || 0;
  const sam = army.pertahanan_udara || 0;

  // Terrain bonus for tanks vs infantry
  const isOpen = targetProvince.terrain === 'dataran' || targetProvince.terrain === 'gurun';
  const isRough = targetProvince.terrain === 'pegunungan' || targetProvince.terrain === 'hutan';

  power += inf * UNIT_CATALOG.infanteri.attack * (isRough ? 1.12 : 1.0);
  power += tnk * UNIT_CATALOG.tank.attack * (isOpen ? 1.35 : isRough ? 0.82 : 1.08);
  power += art * UNIT_CATALOG.artileri.attack * (targetProvince.buildings.benteng > 0 ? 1.32 : 1.05);
  power += ship * UNIT_CATALOG.kapal.attack * (targetProvince.isCoastal ? 1.2 : 0.45);
  power += air * UNIT_CATALOG.pesawat.attack * ((targetProvince.army?.tank || 0) > 0 ? 1.22 : 1.05);
  power += sam * UNIT_CATALOG.pertahanan_udara.attack;

  // Amphibious landing modifier mitigated / flipped by warships!
  let seaMod = 1.0;
  if (isSea) {
    seaMod = ship >= 3 ? 1.22 : ship >= 1 ? 1.05 : 0.86;
  }

  // Combined-arms synergy bonus (3+ distinct unit branches fighting together!)
  const branches = [inf > 0, tnk > 0, art > 0, ship > 0, air > 0].filter(Boolean).length;
  const synergy = branches >= 4 ? 1.22 : branches === 3 ? 1.14 : branches === 2 ? 1.07 : 1.0;

  // Counter bonus: tanks crush pure infantry defenders
  if (tnk > 0 && (targetProvince.army?.tank || 0) === 0) {
    power *= 1.08;
  }

  // RESOURCE SHORTAGE & WAR EXHAUSTION INTERCONNECTION
  const shortages = attacker?.shortages || [];
  let logisticMod = 1.0;
  if (shortages.includes('minyak') && tnk + ship + air > 0) logisticMod *= 0.72; // -28% fuel crisis!
  if (shortages.includes('besi') && art + tnk > 0) logisticMod *= 0.88;
  if (shortages.includes('pangan') && inf > 0) logisticMod *= 0.86;
  const exhaustionMod = attacker ? Math.max(0.75, 1 - (attacker.warExhaustion || 0) * 0.0025) : 1.0;
  // Core territory reconquest morale bonus (+10%)
  const coreBonus = attacker && targetProvince.coreOwnerId === attacker.id ? 1.1 : 1.0;

  return Math.max(0, power * baseTech * ideoMod * seaMod * synergy * logisticMod * exhaustionMod * coreBonus);
}

// Compute detailed Defender Power (with artillery stripping enemy fort!)
export function calcArmyDefensePower(
  defenderProvince: Province,
  defender: Nation | undefined,
  attackerArtillery = 0
): number {
  const army = defenderProvince.army || createEmptyArmy();
  let raw = 0;
  raw += (army.infanteri || 0) * UNIT_CATALOG.infanteri.defense;
  raw += (army.tank || 0) * UNIT_CATALOG.tank.defense;
  raw += (army.artileri || 0) * UNIT_CATALOG.artileri.defense;
  raw += (army.kapal || 0) * UNIT_CATALOG.kapal.defense * (defenderProvince.isCoastal ? 1.15 : 0.4);
  raw += (army.pesawat || 0) * UNIT_CATALOG.pesawat.defense;
  raw += (army.pertahanan_udara || 0) * UNIT_CATALOG.pertahanan_udara.defense;

  // Terrain & fort modifiers (artillery reduces fort effectiveness up to 65%)
  const terrainMod = TERRAIN_META[defenderProvince.terrain]?.defenseBonus ?? 1.0;
  const fortBase = defenderProvince.buildings.benteng * 0.25;
  const fortSuppression = Math.min(0.65, attackerArtillery * 0.14);
  const fortMod = 1 + fortBase * (1 - fortSuppression);
  const capMod = defenderProvince.isCapital ? 1.15 : 1.0;
  const techMod = defender ? 1 + (defender.tech.fortifikasi - 1) * 0.08 : 1.0;
  const stabMod = 0.8 + (defenderProvince.stability / 100) * 0.25;
  const defShortages = defender?.shortages || [];
  const foodMod = defShortages.includes('pangan') ? 0.85 : 1.0;
  const exhaustMod = defender ? Math.max(0.78, 1 - (defender.warExhaustion || 0) * 0.0022) : 1.0;

  return Math.max(1, raw * terrainMod * fortMod * capMod * techMod * stabMod * foodMod * exhaustMod);
}

export function getValidRangedTargets(
  state: GameState,
  fromId: string,
  mode: CommandMode
): string[] {
  const from = state.provinces[fromId];
  if (!from) return [];
  if (mode === 'none') return [];
  if (mode === 'move') return from.neighbors;

  let maxRange = 0;
  if (mode === 'artillery') {
    if ((from.army?.artileri || 0) <= 0) return [];
    return from.neighbors.filter((nid) => state.provinces[nid]?.ownerId !== from.ownerId);
  }
  if (mode === 'airstrike') {
    if ((from.army?.pesawat || 0) <= 0) return [];
    maxRange = UNIT_CATALOG.pesawat.rangeWorld || 310;
  }
  if (mode === 'missile') {
    if ((from.army?.rudal || 0) <= 0) return [];
    maxRange = UNIT_CATALOG.rudal.rangeWorld || 680;
  }
  if (mode === 'naval') {
    if (!from.isCoastal || (from.army?.kapal || 0) <= 0) return [];
    maxRange = UNIT_CATALOG.kapal.rangeWorld || 240;
  }

  const out: string[] = [];
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId === from.ownerId) continue;
    if (mode === 'naval' && !p.isCoastal) continue;
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (d <= maxRange) out.push(p.id);
  }
  return out;
}

export function pushEvent(
  state: GameState,
  text: string,
  kind: WorldEvent['kind'],
  provinceId?: string
): void {
  state.events.unshift({
    id: `${state.turn}_${Math.random().toString(36).slice(2, 7)}`,
    turn: state.turn,
    text,
    kind,
    provinceId,
  });
  if (state.events.length > 45) state.events.length = 45;
}

let _deferRecalc = false;
let _aiOwnedCache: Map<string, Province[]> | null = null;

export function recalculateNationStats(state: GameState): void {
  if (_deferRecalc) return;

  // Single-pass relation aggregation (replaces O(N_nations * N_nations) scans!)
  const tradeCountMap: Record<string, number> = {};
  const embargoCountMap: Record<string, number> = {};
  const warCountMap: Record<string, number> = {};
  for (const [key, rel] of Object.entries(state.relations)) {
    const sep = key.indexOf('|');
    if (sep <= 0) continue;
    const a = key.slice(0, sep);
    const b = key.slice(sep + 1);
    const na = state.nations[a];
    const nb = state.nations[b];
    if (!na?.alive || !nb?.alive) continue;
    if (rel.status === 'perang') {
      warCountMap[a] = (warCountMap[a] || 0) + 1;
      warCountMap[b] = (warCountMap[b] || 0) + 1;
    } else if (rel.tradeActive) {
      tradeCountMap[a] = (tradeCountMap[a] || 0) + 1;
      tradeCountMap[b] = (tradeCountMap[b] || 0) + 1;
    }
    if (rel.embargoBy && rel.embargoBy.length > 0) {
      if (rel.embargoBy.includes(b)) embargoCountMap[a] = (embargoCountMap[a] || 0) + 1;
      if (rel.embargoBy.includes(a)) embargoCountMap[b] = (embargoCountMap[b] || 0) + 1;
    }
  }

  for (const n of Object.values(state.nations)) {
    n.totalIncome = 0;
    n.totalUpkeep = 0;
    n.totalEconomy = 0;
    n.totalPopulation = 0;
    n.totalTroops = 0;
    n.totalArmy = createEmptyArmy();
    n.totalProvinces = 0;
    n.totalCities = 0;
    n.totalResearch = 0;
    if (!n.resources) n.resources = { minyak: 30, besi: 35, pangan: 60, langka: 10 };
    n.resourceIncome = createEmptyResources();
    n.resourceUpkeep = createEmptyResources();
    n.shortages = [];
    if (n.warExhaustion === undefined) n.warExhaustion = 0;
    if (n.infamy === undefined) n.infamy = 0;
    if (!n.policies) n.policies = getDefaultCitizenPolicy(n.ideology);
    if (!n.citizens) {
      n.citizens = {
        needs: { pangan: 75, energi: 75, kesehatan: 70, pendidikan: 65, perumahan: 70, keamanan: 78 },
        approval: 72,
        unrest: 10,
        productivity: 1.0,
        popGrowthMod: 1.0,
        welfareCost: 0,
        civilianUpkeep: createEmptyResources(),
        mood: 'puas',
      };
    }
    n.citizens.civilianUpkeep = createEmptyResources();
  }

  // Track aggregate per-nation infrastructure for citizen needs calculation
  const nationInfra: Record<
    string,
    {
      stabSum: number;
      unrestSum: number;
      pertanianSum: number;
      pabrikSum: number;
      kotaSum: number;
      univSum: number;
      bentengSum: number;
      pelabuhanSum: number;
    }
  > = {};

  for (const p of Object.values(state.provinces)) {
    syncProvinceTroops(p);
    const n = state.nations[p.ownerId];
    if (!n) continue;
    if (!nationInfra[n.id]) {
      nationInfra[n.id] = {
        stabSum: 0,
        unrestSum: 0,
        pertanianSum: 0,
        pabrikSum: 0,
        kotaSum: 0,
        univSum: 0,
        bentengSum: 0,
        pelabuhanSum: 0,
      };
    }
    const inf = nationInfra[n.id];
    inf.stabSum += p.stability;
    inf.unrestSum += p.unrest || 0;
    inf.pertanianSum += p.buildings.pertanian;
    inf.pabrikSum += p.buildings.pabrik;
    inf.kotaSum += p.buildings.kota;
    inf.univSum += p.buildings.universitas;
    inf.bentengSum += p.buildings.benteng;
    inf.pelabuhanSum += p.buildings.pelabuhan;

    const pol = n.policies!;
    const taxMeta = TAX_POLICY_META[pol.taxRate];
    const ratMeta = RATION_POLICY_META[pol.rationLevel];
    const conMeta = CONSCRIPTION_POLICY_META[pol.conscription];
    const prevProd = n.citizens?.productivity ?? 1.0;

    const ideo = IDEOLOGY_META[n.ideology];
    const taxTech = 1 + (n.tech.pajak - 1) * 0.08;
    const indTech = 1 + (n.tech.industri - 1) * 0.09;
    const resTech = 1 + (n.tech.riset - 1) * 0.15;

    const effEcon =
      (p.economy + p.buildings.pabrik * 85 + p.buildings.kota * 45 + p.buildings.pelabuhan * 60) *
      p.development *
      indTech *
      conMeta.prodMult;

    const stabFactor = 0.55 + (p.stability / 100) * 0.5;
    const cityTax = 1 + p.buildings.kota * 0.14;
    const exhaustTaxMod = Math.max(0.72, 1 - (n.warExhaustion || 0) * 0.0028);
    const income =
      (effEcon * 0.19 + p.population * 0.015) *
      taxTech *
      ideo.taxMod *
      stabFactor *
      cityTax *
      exhaustTaxMod *
      taxMeta.taxMult *
      prevProd;
    const research =
      (2.2 + p.buildings.kota * 1.4 + p.buildings.universitas * 8.5 + effEcon * 0.004) *
      resTech *
      ideo.researchMod;
    const upkeep = calcArmyUpkeep(p.army);

    // Province resource production (boosted by buildings, tech & citizen productivity!)
    const rType: ResourceType = p.resourceType || 'pangan';
    let rYield = p.resourceYield || 2;
    if (rType === 'besi') rYield += p.buildings.pabrik * 1.4;
    else if (rType === 'minyak') rYield += p.buildings.pabrik * 0.9 + p.buildings.pelabuhan * 0.6;
    else if (rType === 'pangan') rYield += p.buildings.pertanian * 2.2 + p.buildings.pelabuhan * 0.8;
    else if (rType === 'langka') rYield += p.buildings.universitas * 0.7;
    n.resourceIncome[rType] += rYield * indTech * stabFactor * Math.max(0.8, prevProd);

    // Civilian resource consumption (connects population & policies to strategic resources!)
    const civFood = (p.population / 1450) * ratMeta.useMult;
    const civOil = (p.population / 4600 + p.buildings.kota * 0.1) * (0.78 + ratMeta.useMult * 0.22);
    const civSteel = p.buildings.kota * 0.07 + p.population / 11000;
    n.citizens!.civilianUpkeep.pangan += civFood;
    n.citizens!.civilianUpkeep.minyak += civOil;
    n.citizens!.civilianUpkeep.besi += civSteel;
    n.resourceUpkeep.pangan += civFood;
    n.resourceUpkeep.minyak += civOil;
    n.resourceUpkeep.besi += civSteel;

    // Resource upkeep from army garrison
    for (const u of UNIT_ORDER) {
      const cnt = p.army[u] || 0;
      if (cnt <= 0) continue;
      const ru = UNIT_CATALOG[u].resourceUpkeep;
      if (!ru) continue;
      for (const rt of RESOURCE_ORDER) {
        if (ru[rt]) n.resourceUpkeep[rt] += cnt * ru[rt]!;
      }
    }

    n.totalEconomy += effEcon;
    n.totalPopulation += p.population;
    n.totalTroops += p.troops;
    for (const u of UNIT_ORDER) {
      n.totalArmy[u] += p.army[u] || 0;
    }
    n.totalProvinces += 1;
    if (p.hasCity && p.buildings.kota >= 1) n.totalCities += 1;
    n.totalIncome += income;
    n.totalUpkeep += upkeep;
    n.totalResearch += research;
  }

  // Apply bilateral Trade Deal bonuses, Embargo penalties & Citizen Welfare System!
  for (const n of Object.values(state.nations)) {
    if (!n.alive) continue;
    const tradeCount = tradeCountMap[n.id] || 0;
    const embargoCount = embargoCountMap[n.id] || 0;
    if (tradeCount > 0) {
      const bonus = Math.min(0.4, tradeCount * 0.08);
      n.totalIncome *= 1 + bonus;
      // Trade brings diversified strategic supplies!
      n.resourceIncome.minyak += tradeCount * 0.9;
      n.resourceIncome.besi += tradeCount * 0.9;
      n.resourceIncome.pangan += tradeCount * 1.1;
      n.resourceIncome.langka += tradeCount * 0.3;
    }
    if (embargoCount > 0) {
      const penalty = Math.max(0.58, 1 - embargoCount * 0.1);
      n.totalIncome *= penalty;
    }

    // Round resource income/upkeep & detect shortages
    for (const rt of RESOURCE_ORDER) {
      n.resourceIncome[rt] = Math.round(n.resourceIncome[rt] * 10) / 10;
      n.resourceUpkeep[rt] = Math.round(n.resourceUpkeep[rt] * 10) / 10;
      n.resources[rt] = Math.max(0, Math.round((n.resources[rt] || 0) * 10) / 10);
      n.citizens!.civilianUpkeep[rt] = Math.round((n.citizens!.civilianUpkeep[rt] || 0) * 10) / 10;
      if (n.resources[rt] <= 0.1 && n.resourceUpkeep[rt] > n.resourceIncome[rt]) {
        n.shortages.push(rt);
      }
    }

    // === COMPUTE 6 CITIZEN NEEDS, APPROVAL, UNREST & PRODUCTIVITY ===
    const inf = nationInfra[n.id];
    const provCnt = Math.max(1, n.totalProvinces);
    const pol = n.policies!;
    const taxMeta = TAX_POLICY_META[pol.taxRate];
    const ratMeta = RATION_POLICY_META[pol.rationLevel];
    const welMeta = WELFARE_POLICY_META[pol.welfareLevel];
    const conMeta = CONSCRIPTION_POLICY_META[pol.conscription];
    const activeWars = warCountMap[n.id] || 0;

    const avgStab = inf ? inf.stabSum / provCnt : 75;
    const avgLocalUnrest = inf ? inf.unrestSum / provCnt : 0;
    const avgFarm = inf ? inf.pertanianSum / provCnt : 0;
    const avgFab = inf ? inf.pabrikSum / provCnt : 0;
    const avgCity = inf ? inf.kotaSum / provCnt : 0;
    const avgUniv = inf ? inf.univSum / provCnt : 0;
    const avgFort = inf ? inf.bentengSum / provCnt : 0;
    const avgPort = inf ? inf.pelabuhanSum / provCnt : 0;

    const foodNet = n.resourceIncome.pangan - n.resourceUpkeep.pangan;
    const oilNet = n.resourceIncome.minyak - n.resourceUpkeep.minyak;
    const steelNet = n.resourceIncome.besi - n.resourceUpkeep.besi;

    const clamp100 = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

    const needPangan = clamp100(
      (n.shortages.includes('pangan') ? 22 : 64) +
        Math.min(20, Math.max(-18, foodNet * 1.4)) +
        Math.min(14, n.resources.pangan * 0.14) +
        avgFarm * 6 +
        tradeCount * 2.5 +
        ratMeta.needBonus
    );
    const needEnergi = clamp100(
      (n.shortages.includes('minyak') ? 20 : 62) +
        Math.min(18, Math.max(-18, oilNet * 2.2)) +
        Math.min(14, n.resources.minyak * 0.22) +
        avgPort * 4 +
        avgFab * 3 -
        embargoCount * 6 +
        ratMeta.needBonus * 0.7
    );
    const needKesehatan = clamp100(
      52 +
        (n.tech.populasi - 1) * 6 +
        welMeta.healthEducationBonus +
        avgFarm * 3 -
        (n.warExhaustion || 0) * 0.35 -
        (n.shortages.includes('pangan') ? 16 : 0)
    );
    const needPendidikan = clamp100(
      48 +
        (n.tech.riset - 1) * 5.5 +
        avgUniv * 18 +
        avgCity * 3 +
        welMeta.healthEducationBonus * 0.85
    );
    const needPerumahan = clamp100(
      54 +
        avgCity * 9 +
        avgFab * 7 +
        Math.min(12, Math.max(-14, steelNet * 1.5)) -
        (n.shortages.includes('besi') ? 14 : 0) -
        (n.treasury < 0 ? 10 : 0)
    );
    const needKeamanan = clamp100(
      avgStab * 0.62 +
        24 +
        avgFort * 6 -
        activeWars * 9 -
        (n.warExhaustion || 0) * 0.42 -
        (n.infamy || 0) * 0.18
    );

    const avgNeeds =
      (needPangan * 1.35 +
        needEnergi * 1.05 +
        needKesehatan * 1.0 +
        needPendidikan * 0.85 +
        needPerumahan * 0.95 +
        needKeamanan * 1.15) /
      6.35;

    const approval = clamp100(
      avgNeeds * 0.85 +
        14 +
        taxMeta.approvalDelta +
        ratMeta.approvalDelta +
        welMeta.approvalDelta +
        conMeta.approvalDelta +
        (n.ideology === 'demokrasi' ? 4 : n.ideology === 'otoriter' ? -4 : 0) -
        (n.treasury < -50 ? 10 : 0)
    );

    const unrest = clamp100(
      Math.max(0, 62 - approval) * 1.35 +
        (n.warExhaustion || 0) * 0.35 +
        avgLocalUnrest * 0.25 +
        (n.shortages.includes('pangan') ? 18 : 0) -
        (n.ideology === 'otoriter' ? 8 : 0)
    );

    const mood: CitizenMood =
      approval >= 80
        ? 'makmur'
        : approval >= 62
          ? 'puas'
          : approval >= 45
            ? 'waspada'
            : approval >= 30
              ? 'gelisah'
              : 'krisis';

    const productivity = Math.max(
      0.65,
      Math.min(1.24, Math.round((0.72 + (approval / 100) * 0.48) * 100) / 100)
    );
    const popGrowthMod = Math.max(
      0.4,
      Math.min(1.5, Math.round(((0.55 + (approval / 100) * 0.7) * ratMeta.growthMult) * 100) / 100)
    );
    const welfareCost = Math.round(n.totalPopulation * welMeta.costPerPop);

    n.citizens = {
      needs: {
        pangan: needPangan,
        energi: needEnergi,
        kesehatan: needKesehatan,
        pendidikan: needPendidikan,
        perumahan: needPerumahan,
        keamanan: needKeamanan,
      },
      approval,
      unrest,
      productivity,
      popGrowthMod,
      welfareCost,
      civilianUpkeep: n.citizens!.civilianUpkeep,
      mood,
    };
    n.totalUpkeep += welfareCost;

    // Apply real Minister portfolio bonuses (Keuangan/Ekonomi/Penelitian/Pertahanan)
    if (n.isPlayer && n.officials && n.ministers) {
      const mb = getMinisterBonuses(n);
      n.totalIncome *= mb.taxMod * (0.96 + mb.econMod * 0.04);
      n.totalResearch *= mb.researchMod;
      n.totalUpkeep *= mb.upkeepMult;
    }
  }

  for (const n of Object.values(state.nations)) {
    n.alive = n.totalProvinces > 0;
    n.totalIncome = Math.round(n.totalIncome);
    n.totalUpkeep = Math.round(n.totalUpkeep);
    n.totalEconomy = Math.round(n.totalEconomy);
    n.totalPopulation = Math.round(n.totalPopulation);
    n.totalResearch = Math.round(n.totalResearch * 10) / 10;
    n.score = Math.round(
      n.totalEconomy * 0.9 +
        n.totalPopulation * 0.12 +
        n.totalTroops * 0.8 +
        (n.totalArmy.rudal * 90 + n.totalArmy.pesawat * 45 + n.totalArmy.kapal * 40) +
        n.totalProvinces * 180 +
        (n.tech.pajak + n.tech.industri + n.tech.militer + n.tech.populasi + n.tech.fortifikasi + n.tech.riset) * 140
    );

    if (n.alive && (!state.provinces[n.capitalProvinceId] || state.provinces[n.capitalProvinceId].ownerId !== n.id)) {
      const owned = Object.values(state.provinces).filter((p) => p.ownerId === n.id);
      if (owned.length > 0) {
        owned.sort((a, b) => b.economy - a.economy);
        owned[0].isCapital = true;
        n.capitalProvinceId = owned[0].id;
      }
    }
  }
}

function applyImperial1815Scenario(nations: Record<string, Nation>, provinces: Record<string, Province>): void {
  const rename: Record<string, { name: string; color?: string; ideology?: IdeologyType }> = {
    netherlands: { name: 'Hindia Belanda', color: '#bf6c30', ideology: 'monarki' },
    united_kingdom: { name: 'Imperium Britania', color: '#b53841', ideology: 'monarki' },
    france: { name: 'Kekaisaran Prancis', color: '#33598c', ideology: 'monarki' },
    spain: { name: 'Imperium Spanyol', color: '#b58b33', ideology: 'monarki' },
    portugal: { name: 'Imperium Portugal', color: '#3b6e56', ideology: 'monarki' },
    russia: { name: 'Kekaisaran Rusia', color: '#3b6e4c', ideology: 'monarki' },
    china: { name: 'Dinasti Qing', color: '#c48f2b', ideology: 'monarki' },
    turkey: { name: 'Kesultanan Ottoman', color: '#993b46', ideology: 'monarki' },
    austria: { name: 'Imperium Austria', color: '#a89f82', ideology: 'monarki' },
    germany: { name: 'Kerajaan Prusia', color: '#45505e', ideology: 'monarki' },
    brazil: { name: 'Imperium Brasil', color: '#467d47', ideology: 'monarki' },
  };
  for (const [id, info] of Object.entries(rename)) {
    if (nations[id]) {
      nations[id].name = info.name;
      if (info.color) nations[id].color = info.color;
      if (info.ideology) nations[id].ideology = info.ideology;
    }
  }

  // Strip ultra-modern missiles/jets in 1815 scenario while boosting infantry, artillery & ships!
  for (const p of Object.values(provinces)) {
    p.army.rudal = 0;
    p.army.pesawat = 0;
    p.army.pertahanan_udara = 0;
    p.army.tank = Math.floor(p.army.tank * 0.4); // represents heavy cavalry / cuirassiers
    if (p.isCoastal) p.army.kapal = Math.max(p.army.kapal, p.isCapital ? 2 : 0);
    p.army.artileri = Math.max(p.army.artileri, p.isCapital ? 2 : 1);
    syncProvinceTroops(p);
  }

  const reassign = (fromIds: string[], toId: string) => {
    if (!nations[toId]) return;
    for (const p of Object.values(provinces)) {
      if (fromIds.includes(p.baseCountryId)) {
        p.ownerId = toId;
        p.isCapital = false;
        p.stability = 72;
        if (toId === 'netherlands' && p.name === 'Jakarta') {
          p.name = 'Batavia';
        }
      }
    }
  };

  reassign(['india', 'pakistan', 'bangladesh', 'sri_lanka', 'australia', 'new_zealand', 'canada', 'south_africa', 'malaysia', 'singapore', 'myanmar'], 'united_kingdom');
  reassign(['indonesia'], 'netherlands');
  reassign(['algeria', 'tunisia', 'senegal', 'madagascar', 'vietnam', 'cambodia', 'laos'], 'france');
  reassign(['mexico', 'colombia', 'peru', 'chile', 'argentina', 'venezuela', 'bolivia', 'ecuador', 'cuba', 'philippines'], 'spain');
  reassign(['angola', 'mozambique', 'timor_leste'], 'portugal');
  reassign(['ukraine', 'belarus', 'kazakhstan', 'uzbekistan', 'turkmenistan', 'kyrgyzstan', 'tajikistan', 'finland', 'poland'], 'russia');
  reassign(['egypt', 'syria', 'iraq', 'jordan', 'palestine', 'israel', 'libya', 'greece', 'bulgaria', 'serbia', 'saudi_arabia'], 'turkey');
  reassign(['hungary', 'czechia', 'slovakia', 'croatia', 'slovenia', 'bosnia_and_herz'], 'austria');
  reassign(['mongolia', 'taiwan'], 'china');
}

export function createNewGame(scenario: ScenarioId, chosenPlayerId: string): GameState {
  const world = getBuiltWorldMap();

  const nations: Record<string, Nation> = {};
  for (const [id, n] of Object.entries(world.baseNations)) {
    nations[id] = {
      ...n,
      tech: { ...n.tech },
      totalArmy: createEmptyArmy(),
      resources: { ...(n.resources || createEmptyResources()) },
      resourceIncome: createEmptyResources(),
      resourceUpkeep: createEmptyResources(),
      shortages: [],
      policies: n.policies ? { ...n.policies } : getDefaultCitizenPolicy(n.ideology),
    };
  }

  const provinces: Record<string, Province> = {};
  for (const [id, p] of Object.entries(world.baseProvinces)) {
    provinces[id] = {
      ...p,
      army: { ...(p.army || createEmptyArmy()) },
      buildings: { ...p.buildings },
      neighbors: [...p.neighbors],
      seaNeighbors: [...p.seaNeighbors],
      attackedThisTurn: false,
    };
  }

  if (scenario === 'imperial_1815') {
    applyImperial1815Scenario(nations, provinces);
    if (!Object.values(provinces).some((p) => p.ownerId === chosenPlayerId) && nations[chosenPlayerId]) {
      for (const p of Object.values(provinces)) {
        if (p.baseCountryId === chosenPlayerId) {
          p.ownerId = chosenPlayerId;
          p.stability = 88;
        }
      }
      const cap = Object.values(provinces).find((p) => p.ownerId === chosenPlayerId);
      if (cap) {
        cap.isCapital = true;
        nations[chosenPlayerId].capitalProvinceId = cap.id;
      }
    }
  } else if (scenario === 'shattered') {
    for (const p of Object.values(provinces)) {
      p.population = Math.round(650 + Math.random() * 550);
      p.economy = Math.round(120 + Math.random() * 140);
      p.stability = 85;
      p.army = {
        infanteri: Math.round(150 + Math.random() * 120),
        tank: p.isCapital ? 2 : 0,
        artileri: p.isCapital ? 1 : 0,
        kapal: p.isCoastal && p.isCapital ? 1 : 0,
        pesawat: p.isCapital ? 1 : 0,
        rudal: 0,
        pertahanan_udara: 0,
      };
      syncProvinceTroops(p);
      p.buildings = {
        kota: p.isCapital ? 2 : 1,
        pabrik: p.isCapital ? 1 : 0,
        pertanian: 1,
        benteng: 0,
        universitas: 0,
        pelabuhan: p.isCoastal ? 1 : 0,
      };
    }
    for (const n of Object.values(nations)) {
      n.treasury = 600;
      n.researchPoints = 35;
      n.tech = { pajak: 1, industri: 1, populasi: 1, militer: 1, fortifikasi: 1, riset: 1 };
    }
  }

  const safePlayerId =
    nations[chosenPlayerId] && Object.values(provinces).some((p) => p.ownerId === chosenPlayerId)
      ? chosenPlayerId
      : 'indonesia';

  if (nations[safePlayerId]) {
    nations[safePlayerId].isPlayer = true;
    nations[safePlayerId].treasury = Math.max(nations[safePlayerId].treasury, 900);
    // Guarantee player capital showcases the full combined-arms arsenal nicely in modern/shattered
    const pCap = provinces[nations[safePlayerId].capitalProvinceId];
    if (pCap && scenario === 'modern_2026') {
      pCap.army.tank = Math.max(pCap.army.tank, 3);
      pCap.army.artileri = Math.max(pCap.army.artileri, 2);
      pCap.army.pesawat = Math.max(pCap.army.pesawat, 2);
      pCap.army.rudal = Math.max(pCap.army.rudal, 2);
      pCap.army.pertahanan_udara = Math.max(pCap.army.pertahanan_udara, 2);
      if (pCap.isCoastal) pCap.army.kapal = Math.max(pCap.army.kapal, 2);
      pCap.buildings.pabrik = Math.max(pCap.buildings.pabrik, 1);
      syncProvinceTroops(pCap);
    }
    if (scenario === 'modern_2026') {
      nations[safePlayerId].tech.militer = Math.max(nations[safePlayerId].tech.militer, 2);
    }
  }

  const relations: Record<string, RelationEntry> = {};
  const setInit = (a: string, b: string, score: number, status: RelationEntry['status'] = 'netral') => {
    if (!nations[a] || !nations[b]) return;
    relations[relationKey(a, b)] = { score, status, truceUntilTurn: 0 };
  };
  if (scenario === 'modern_2026') {
    setInit('indonesia', 'malaysia', 28);
    setInit('indonesia', 'singapore', 42);
    setInit('indonesia', 'japan', 45);
    setInit('indonesia', 'australia', 25);
    setInit('indonesia', 'united_states_of_america', 20);
    setInit('united_states_of_america', 'united_kingdom', 75, 'aliansi');
    setInit('united_states_of_america', 'canada', 78, 'aliansi');
    setInit('united_states_of_america', 'japan', 70, 'aliansi');
    setInit('united_states_of_america', 'south_korea', 68, 'aliansi');
    setInit('united_states_of_america', 'china', -32);
    setInit('france', 'germany', 72, 'aliansi');
    setInit('india', 'pakistan', -48);
    setInit('china', 'taiwan', -55);
    setInit('russia', 'ukraine', -72);
    setInit('south_korea', 'north_korea', -65);
    setInit('brazil', 'argentina', 32);
    setInit('saudi_arabia', 'iran', -35);
    setInit('egypt', 'saudi_arabia', 38);
  } else if (scenario === 'imperial_1815') {
    setInit('united_kingdom', 'france', -55);
    setInit('united_kingdom', 'portugal', 60, 'aliansi');
    setInit('russia', 'turkey', -45);
    setInit('austria', 'germany', 28);
    setInit('netherlands', 'united_kingdom', 30);
  }

  const meta = SCENARIO_META[scenario];
  const state: GameState = {
    phase: 'PLAYING',
    scenario,
    turn: 1,
    year: meta.year,
    month: meta.month,
    playerNationId: safePlayerId,
    nations,
    provinces,
    relations,
    events: [],
    selectedProvinceId: nations[safePlayerId]?.capitalProvinceId || null,
    commandMode: 'none',
    moveAmount: 0,
    mapMode: 'political',
    sandboxContinued: false,
    winnerId: null,
    victoryReason: null,
    globalPrices: createBaseMarketPrices(),
    stats: {
      battlesWon: 0,
      battlesLost: 0,
      citiesFounded: 0,
      provincesConquered: 0,
      warsDeclared: 0,
      missilesFired: 0,
      airstrikesFlown: 0,
      shipsSunk: 0,
    },
  };

  ensureNationGovernance(state, safePlayerId);
  ensureNationWelfare(state, safePlayerId);
  recalculateNationStats(state);
  pushEvent(
    state,
    `Anda memimpin ${nations[safePlayerId]?.name || safePlayerId} dengan arsenal militer lengkap pada skenario ${meta.name}.`,
    'info',
    nations[safePlayerId]?.capitalProvinceId
  );
  return state;
}

export function cloneState(state: GameState): GameState {
  const nations: Record<string, Nation> = {};
  for (const [k, v] of Object.entries(state.nations)) {
    nations[k] = {
      ...v,
      tech: { ...v.tech },
      totalArmy: { ...v.totalArmy },
      resources: { ...(v.resources || createEmptyResources()) },
      resourceIncome: { ...(v.resourceIncome || createEmptyResources()) },
      resourceUpkeep: { ...(v.resourceUpkeep || createEmptyResources()) },
      shortages: [...(v.shortages || [])],
      policies: v.policies ? { ...v.policies } : getDefaultCitizenPolicy(v.ideology),
      citizens: v.citizens
        ? {
            ...v.citizens,
            needs: { ...v.citizens.needs },
            civilianUpkeep: { ...v.citizens.civilianUpkeep },
          }
        : undefined,
      officials: v.officials
        ? Object.fromEntries(
            Object.entries(v.officials).map(([oid, o]) => [
              oid,
              {
                ...o,
                traits: [...o.traits],
                friendIds: [...o.friendIds],
                rivalIds: [...o.rivalIds],
                history: [...o.history],
              },
            ])
          )
        : undefined,
      ministers: v.ministers ? { ...v.ministers } : undefined,
      candidatePool: v.candidatePool
        ? v.candidatePool.map((o) => ({
            ...o,
            traits: [...o.traits],
            friendIds: [...o.friendIds],
            rivalIds: [...o.rivalIds],
            history: [...o.history],
          }))
        : undefined,
      governanceReports: v.governanceReports
        ? v.governanceReports.map((r) => ({
            ...r,
            highlights: [...r.highlights],
            warnings: [...r.warnings],
          }))
        : undefined,
      marketGoods: v.marketGoods
        ? (Object.fromEntries(
            Object.entries(v.marketGoods).map(([gk, gv]) => [gk, { ...gv }])
          ) as typeof v.marketGoods)
        : undefined,
    };
  }
  const provinces: Record<string, Province> = {};
  for (const [k, v] of Object.entries(state.provinces)) {
    provinces[k] = {
      ...v,
      army: { ...(v.army || createEmptyArmy()) },
      buildings: { ...v.buildings },
      gov: v.gov
        ? {
            ...v.gov,
            issues: [...v.gov.issues],
            tradePartners: [...v.gov.tradePartners],
            pendingAidRequest: v.gov.pendingAidRequest ? { ...v.gov.pendingAidRequest } : null,
          }
        : undefined,
      welfare: v.welfare
        ? {
            ...v.welfare,
            avgNeeds: { ...v.welfare.avgNeeds },
            activeCrises: [...v.welfare.activeCrises],
            crisisNotes: [...v.welfare.crisisNotes],
            residents: v.welfare.residents.map((r) => ({
              ...r,
              needs: { ...r.needs },
            })),
          }
        : undefined,
    };
  }
  const relations: Record<string, RelationEntry> = {};
  for (const [k, v] of Object.entries(state.relations)) {
    relations[k] = {
      ...v,
      embargoBy: v.embargoBy ? [...v.embargoBy] : undefined,
    };
  }
  return {
    ...state,
    nations,
    provinces,
    relations,
    globalPrices: { ...(state.globalPrices || createBaseMarketPrices()) },
    assistant: state.assistant
      ? { ...state.assistant, lastLog: [...(state.assistant.lastLog || [])] }
      : undefined,
    events: [...state.events],
    stats: { ...state.stats },
  };
}

// === RECRUITMENT & PRODUCTION ===

export function recruitUnit(
  state: GameState,
  provinceId: string,
  unit: UnitType,
  amount: number
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false, reason: 'Provinsi tidak ditemukan.' };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };

  const clean = Math.max(0, Math.floor(amount));
  if (clean <= 0) return { ok: false, reason: 'Jumlah harus lebih dari 0.' };

  const unlock = getUnitUnlockStatus(unit, p, n);
  if (!unlock.unlocked) return { ok: false, reason: unlock.reason };

  if (unit === 'infanteri') {
    const maxRec = getMaxRecruitable(p, n);
    if (clean > maxRec) return { ok: false, reason: `Melebihi batas populasi (${maxRec}).` };
  }

  const cost = getUnitCost(unit, p, clean);
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };

  // Check & deduct strategic resource costs!
  const resCost = getUnitResourceCost(unit, clean);
  for (const rt of RESOURCE_ORDER) {
    const need = resCost[rt] || 0;
    if (need > 0 && (n.resources[rt] || 0) < need) {
      return {
        ok: false,
        reason: `${RESOURCE_CATALOG[rt].shortName} tidak cukup (butuh ${need}, punya ${Math.floor(n.resources[rt] || 0)}).`,
      };
    }
  }

  const meta = UNIT_CATALOG[unit];
  n.treasury -= cost;
  for (const rt of RESOURCE_ORDER) {
    const need = resCost[rt] || 0;
    if (need > 0) n.resources[rt] = Math.max(0, (n.resources[rt] || 0) - need);
  }
  p.army[unit] = (p.army[unit] || 0) + clean;
  if (meta.popCost) {
    p.population = Math.max(120, Math.round(p.population - clean * meta.popCost));
  }
  p.troopsMovedThisTurn += Math.floor(clean * meta.strengthEquiv * 0.12);
  syncProvinceTroops(p);
  recalculateNationStats(state);
  return { ok: true };
}

export function recruitTroops(
  state: GameState,
  provinceId: string,
  amount: number
): { ok: boolean; reason?: string } {
  return recruitUnit(state, provinceId, 'infanteri', amount);
}

export function generalMobilization(
  state: GameState,
  nationId: string
): { ok: boolean; recruited: number; spent: number; reason?: string } {
  const n = state.nations[nationId];
  if (!n) return { ok: false, recruited: 0, spent: 0 };
  const owned = Object.values(state.provinces).filter((p) => p.ownerId === nationId);
  const borders = owned.filter((p) => p.neighbors.some((nid) => state.provinces[nid]?.ownerId !== nationId));
  const pool = borders.length > 0 ? borders : owned;
  if (pool.length === 0) return { ok: false, recruited: 0, spent: 0, reason: 'Tidak ada provinsi.' };

  let totalRec = 0;
  let totalSpent = 0;
  const budget = Math.floor(n.treasury * 0.7);
  if (budget < 40) return { ok: false, recruited: 0, spent: 0, reason: 'Kas emas tidak mencukupi.' };
  const perProvBudget = Math.max(30, Math.floor(budget / pool.length));

  for (const p of pool) {
    const qty = Math.min(getMaxRecruitable(p, n), Math.floor(perProvBudget / UNIT_CATALOG.infanteri.cost));
    if (qty >= 15) {
      const c = getUnitCost('infanteri', p, qty);
      if (n.treasury >= c) {
        recruitUnit(state, p.id, 'infanteri', qty);
        totalRec += qty;
        totalSpent += c;
      }
    }
  }
  if (totalRec === 0) return { ok: false, recruited: 0, spent: 0, reason: 'Gagal memobilisasi pasukan.' };
  if (n.isPlayer) {
    pushEvent(state, `Mobilisasi Umum! +${totalRec.toLocaleString('id-ID')} tentara dikerahkan ke perbatasan.`, 'info');
  }
  return { ok: true, recruited: totalRec, spent: totalSpent };
}

// === BUILDINGS, CITY FOUNDING, TECH, DIPLOMACY ===

export function constructBuilding(
  state: GameState,
  provinceId: string,
  type: BuildingType
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false, reason: 'Provinsi tidak ditemukan.' };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };
  const meta = BUILDING_CATALOG[type];
  if (meta.requiresCoastal && !p.isCoastal) {
    return { ok: false, reason: 'Bangunan ini hanya bisa dibangun di wilayah pesisir/pulau.' };
  }
  const current = p.buildings[type];
  if (current >= 5) return { ok: false, reason: 'Sudah mencapai level maksimal (Lv 5).' };
  const cost = getBuildingCost(type, current);
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };

  n.treasury -= cost;
  p.buildings[type] = current + 1;
  if (type === 'kota') {
    p.hasCity = true;
    p.development = Math.min(3.0, +(p.development + 0.18).toFixed(2));
    p.economy += 45;
  } else if (type === 'pabrik') {
    p.economy += 60;
  } else if (type === 'pertanian') {
    p.population += 120;
    p.stability = Math.min(100, p.stability + 4);
  } else if (type === 'pelabuhan') {
    p.economy += 40;
  }

  recalculateNationStats(state);
  if (n.isPlayer) {
    pushEvent(state, `${meta.name} Lv ${p.buildings[type]} dibangun di ${p.name}.`, 'city', p.id);
  }
  return { ok: true };
}

export function foundOrRenameCity(
  state: GameState,
  provinceId: string,
  newName: string
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false, reason: 'Provinsi tidak ditemukan.' };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };
  const trimmed = newName.trim().slice(0, 26);
  if (trimmed.length < 2) return { ok: false, reason: 'Nama kota minimal 2 karakter.' };

  const cost = p.hasCity && p.buildings.kota >= 1 ? 60 : 180;
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };

  const wasNew = p.buildings.kota === 0;
  n.treasury -= cost;
  p.name = trimmed;
  p.hasCity = true;
  if (wasNew) {
    p.buildings.kota = 1;
    p.economy += 75;
    p.development = Math.min(3.0, +(p.development + 0.25).toFixed(2));
    if (n.isPlayer) state.stats.citiesFounded += 1;
  } else {
    p.buildings.kota = Math.min(5, p.buildings.kota + (p.buildings.kota < 2 ? 1 : 0));
    p.stability = Math.min(100, p.stability + 5);
  }
  recalculateNationStats(state);
  if (n.isPlayer) {
    pushEvent(state, `Kota baru "${trimmed}" resmi berdiri di wilayah ${n.name}!`, 'city', p.id);
  }
  return { ok: true };
}

export function investProvince(state: GameState, provinceId: string): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };
  const cost = Math.round(95 + p.economy * 0.25);
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };
  n.treasury -= cost;
  p.economy = Math.round(p.economy + 65 + p.economy * 0.08);
  p.development = Math.min(3.0, +(p.development + 0.08).toFixed(2));
  p.stability = Math.min(100, p.stability + 2);
  recalculateNationStats(state);
  return { ok: true };
}

export function stabilizeProvince(state: GameState, provinceId: string): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };
  if (p.stability >= 100) return { ok: false, reason: 'Stabilitas sudah 100%.' };
  const cost = 75;
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };
  n.treasury -= cost;
  p.stability = Math.min(100, p.stability + 22);
  p.unrest = Math.max(0, (p.unrest || 0) - 26);
  recalculateNationStats(state);
  return { ok: true };
}

export function setCitizenPolicy(
  state: GameState,
  nationId: string,
  patch: Partial<CitizenPolicy>
): { ok: boolean; reason?: string } {
  const n = state.nations[nationId];
  if (!n) return { ok: false };
  const current = n.policies || getDefaultCitizenPolicy(n.ideology);
  const next: CitizenPolicy = { ...current, ...patch };
  n.policies = next;
  recalculateNationStats(state);
  return { ok: true, reason: 'Kebijakan rakyat diperbarui.' };
}

export function runSocialProgram(
  state: GameState,
  nationId: string,
  program: SocialProgramType
): { ok: boolean; reason?: string } {
  const n = state.nations[nationId];
  if (!n) return { ok: false };
  const cost = getSocialProgramCost(n, program);
  if (n.treasury < cost) {
    return { ok: false, reason: `Kas emas tidak cukup (butuh ${cost}).` };
  }
  const owned = Object.values(state.provinces).filter((p) => p.ownerId === nationId);
  if (owned.length === 0) return { ok: false };
  n.treasury -= cost;

  let msg = '';
  if (program === 'subsidi_pangan') {
    const foodGain = Math.round(14 + owned.length * 3.5);
    n.resources.pangan = Math.min(9999, (n.resources.pangan || 0) + foodGain);
    for (const p of owned) {
      p.stability = Math.min(100, p.stability + 6);
      p.unrest = Math.max(0, (p.unrest || 0) - 14);
    }
    msg = `Bantuan pangan darurat disalurkan (+${foodGain} Pangan, kerusuhan mereda).`;
  } else if (program === 'festival_rakyat') {
    for (const p of owned) {
      p.stability = Math.min(100, p.stability + 11);
      p.unrest = Math.max(0, (p.unrest || 0) - 16);
    }
    msg = 'Festival & perayaan nasional digelar! Moral dan stabilitas warga naik.';
  } else if (program === 'dialog_damai') {
    n.warExhaustion = Math.max(0, Math.round(((n.warExhaustion || 0) - 14) * 10) / 10);
    for (const p of owned) {
      p.unrest = Math.max(0, (p.unrest || 0) - 18);
      p.stability = Math.min(100, p.stability + 4);
    }
    msg = 'Dialog publik meredakan ketegangan (-14 Kelelahan Perang & kerusuhan turun).';
  } else {
    // fasilitas_umum: klinik, sekolah, dan perumahan di provinsi terlemah
    const sorted = [...owned].sort((a, b) => a.development - b.development).slice(0, Math.max(1, Math.min(3, owned.length)));
    for (const p of sorted) {
      p.development = Math.min(3.0, Math.round((p.development + 0.08) * 100) / 100);
      p.stability = Math.min(100, p.stability + 8);
      p.unrest = Math.max(0, (p.unrest || 0) - 10);
    }
    n.researchPoints = Math.round((n.researchPoints + 10) * 10) / 10;
    msg = 'Pembangunan klinik, sekolah & perumahan rakyat selesai (+10 Riset).';
  }

  if (n.isPlayer) pushEvent(state, msg, 'info', owned[0].id);
  recalculateNationStats(state);
  return { ok: true, reason: msg };
}

const SEPARATIST_COLORS = ['#14b8a6', '#eab308', '#a855f7', '#06b6d4', '#f97316', '#84cc16', '#ec4899', '#3b82f6'];
const TERROR_COLORS = ['#40151b', '#4d1919', '#2e1622', '#591b14', '#331818', '#451a24'];
const SEPARATIST_PREFIXES = ['Republik Merdeka', 'Negara Bebas', 'Federasi', 'Konfederasi'];
const TERROR_PREFIXES = ['Front Militan', 'Brigade Pemberontak', 'Jaringan Teroris', 'Tentara Pembebasan'];

function makeShortCode(name: string): string {
  const words = name.replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1].slice(0, 2)).toUpperCase();
  return (words[0] || 'FKT').slice(0, 3).toUpperCase();
}

export function counterInsurgency(
  state: GameState,
  provinceId: string
): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };
  const cost = 90;
  if (n.treasury < cost) return { ok: false, reason: `Kas emas tidak cukup (butuh ${cost}).` };
  if ((p.unrest || 0) < 15 && (p.insurgencyLevel || 0) < 15) {
    return { ok: false, reason: 'Wilayah ini sudah aman dari sel pemberontak.' };
  }
  n.treasury -= cost;
  p.unrest = Math.max(0, Math.round((p.unrest || 0) - 38));
  p.insurgencyLevel = Math.max(0, Math.round((p.insurgencyLevel || 0) - 52));
  p.fundedByNationId = null;
  p.stability = Math.min(100, p.stability + 12);
  if (p.army.infanteri > 15) {
    p.army.infanteri = Math.max(12, Math.round(p.army.infanteri * 0.96));
    syncProvinceTroops(p);
  }
  if (n.isPlayer) {
    pushEvent(state, `Operasi Anti-Teror berhasil di ${p.name}! Sel pemberontak dibubarkan & stabilitas pulih.`, 'info', p.id);
  }
  recalculateNationStats(state);
  return { ok: true, reason: `Operasi Anti-Teror selesai di ${p.name}. Kerusuhan & sel militan turun drastis.` };
}

export const FUND_REBEL_COST = {
  gold: 135,
  diplo: 15,
  steel: 4,
};

export function fundRebels(
  state: GameState,
  sponsorId: string,
  provinceId: string
): { ok: boolean; erupted?: boolean; exposed?: boolean; reason?: string } {
  const sponsor = state.nations[sponsorId];
  const p = state.provinces[provinceId];
  if (!sponsor || !p || !sponsor.alive) return { ok: false, reason: 'Target tidak valid.' };
  const target = state.nations[p.ownerId];
  if (!target || !target.alive || target.id === sponsorId) {
    return { ok: false, reason: 'Tidak bisa mendanai pemberontak di wilayah sendiri.' };
  }
  if (sponsor.treasury < FUND_REBEL_COST.gold) {
    return { ok: false, reason: `Kas emas tidak cukup (butuh ${FUND_REBEL_COST.gold}).` };
  }
  if (sponsor.diplomacyPoints < FUND_REBEL_COST.diplo) {
    return { ok: false, reason: `Poin diplomasi tidak cukup (butuh ${FUND_REBEL_COST.diplo}).` };
  }
  if ((sponsor.resources?.besi || 0) < FUND_REBEL_COST.steel) {
    return { ok: false, reason: `Baja tidak cukup untuk selundupkan senjata (butuh ${FUND_REBEL_COST.steel}).` };
  }

  // Deduct covert operation resources
  sponsor.treasury -= FUND_REBEL_COST.gold;
  sponsor.diplomacyPoints -= FUND_REBEL_COST.diplo;
  sponsor.resources.besi = Math.max(0, (sponsor.resources.besi || 0) - FUND_REBEL_COST.steel);

  p.fundedByNationId = sponsorId;
  p.unrest = Math.min(100, Math.round((p.unrest || 0) + 28));
  p.insurgencyLevel = Math.min(100, Math.round((p.insurgencyLevel || 0) + 34));
  p.stability = Math.max(15, Math.round(p.stability - 12));

  // Chance of intelligence exposure (raises infamy & lowers relation with target)
  const exposed = target.factionType !== 'teroris' && Math.random() < 0.28;
  if (exposed) {
    sponsor.infamy = Math.min(100, (sponsor.infamy || 0) + 6);
    setRelation(state, sponsorId, target.id, (r) => ({
      ...r,
      score: Math.max(-100, r.score - 22),
      trust: Math.max(0, (r.trust ?? 0) - 18),
    }));
  }

  const canErupt =
    !p.isCapital &&
    target.totalProvinces >= 2 &&
    (p.insurgencyLevel >= 78 || p.unrest >= 82);

  if (canErupt) {
    const born = spawnBreakawayNation(state, p, 'separatis', target, sponsorId);
    if (born) {
      return {
        ok: true,
        erupted: true,
        exposed,
        reason: `Pemberontakan meletus! ${born.name} merdeka dari ${target.name} & resmi BERSEKUTU denganmu!${exposed ? ' (Aksi terendus: +6 Infamy)' : ''}`,
      };
    }
  }

  if (sponsor.isPlayer) {
    pushEvent(
      state,
      exposed
        ? `Operasi klandestin di ${p.name} terendus ${target.name} (+6 Infamy)! Namun jaringan pemberontak tetap tumbuh (${Math.round(p.insurgencyLevel)}%).`
        : `Agenmu menyalurkan dana & senjata ke pemberontak di ${p.name} (Militan ${Math.round(p.insurgencyLevel)}%, Rusuh ${Math.round(p.unrest)}%).`,
      'info',
      p.id
    );
  }
  recalculateNationStats(state);
  return {
    ok: true,
    erupted: false,
    exposed,
    reason: p.isCapital || target.totalProvinces < 2
      ? `Sabotase & pemberontak di ${p.name} didanai! Stabilitas turun -12%${exposed ? ' · Terendus (+6 Infamy)' : ''}`
      : `Pemberontak di ${p.name} didanai! Militan ${Math.round(p.insurgencyLevel)}/100 (meletus di ≥78)${exposed ? ' · Terendus (+6 Infamy)' : ''}`,
  };
}

export function spawnBreakawayNation(
  state: GameState,
  province: Province,
  kind: 'separatis' | 'teroris',
  parent: Nation,
  sponsorNationId?: string
): Nation | null {
  const effectiveSponsorId =
    kind === 'separatis' &&
    sponsorNationId &&
    sponsorNationId !== parent.id &&
    state.nations[sponsorNationId]?.alive
      ? sponsorNationId
      : kind === 'separatis' &&
          province.fundedByNationId &&
          province.fundedByNationId !== parent.id &&
          state.nations[province.fundedByNationId]?.alive
        ? province.fundedByNationId
        : undefined;
  const sponsor = effectiveSponsorId ? state.nations[effectiveSponsorId] : undefined;
  const activeSeparatists = Object.values(state.nations).filter((x) => x.alive && x.factionType === 'separatis').length;
  const activeTerrorists = Object.values(state.nations).filter((x) => x.alive && x.factionType === 'teroris');

  // Reuse an existing nearby terrorist faction if close enough (max 6 terrorist factions globally)
  if (kind === 'teroris' && activeTerrorists.length > 0) {
    const nearby = activeTerrorists.find((tf) => {
      const cap = state.provinces[tf.capitalProvinceId];
      return cap && Math.hypot(cap.x - province.x, cap.y - province.y) < 280;
    });
    if (nearby || activeTerrorists.length >= 6) {
      const host = nearby || activeTerrorists.sort((a, b) => {
        const ca = state.provinces[a.capitalProvinceId];
        const cb = state.provinces[b.capitalProvinceId];
        const da = ca ? Math.hypot(ca.x - province.x, ca.y - province.y) : 99999;
        const db = cb ? Math.hypot(cb.x - province.x, cb.y - province.y) : 99999;
        return da - db;
      })[0];
      if (host) {
        province.ownerId = host.id;
        province.isCapital = false;
        province.insurgentKind = 'teroris';
        province.insurgencyLevel = 100;
        province.unrest = 42;
        province.stability = 48;
        province.army.infanteri = Math.max(45, Math.round(province.army.infanteri * 0.5 + 55));
        province.army.artileri = Math.max(province.army.artileri || 0, Math.random() < 0.25 ? 1 : 0);
        syncProvinceTroops(province);
        setRelation(state, host.id, parent.id, (r) => ({
          ...r,
          score: -100,
          status: 'perang',
          warStartTurn: r.warStartTurn ?? state.turn,
          warReason: 'penaklukan',
          tradeActive: false,
        }));
        pushEvent(
          state,
          `SERANGAN TERORIS! ${host.name} berhasil merebut ${province.name} dari ${parent.name}!`,
          'war',
          province.id
        );
        return host;
      }
    }
  }

  if (kind === 'separatis' && activeSeparatists >= 12) {
    return null;
  }

  const slug = province.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 14) || 'prov';
  const id = `${kind === 'teroris' ? 'ter' : 'sep'}_${slug}_${state.turn}_${Math.floor(Math.random() * 999)}`;
  const prefixList = kind === 'teroris' ? TERROR_PREFIXES : SEPARATIST_PREFIXES;
  const prefix = prefixList[Math.floor(Math.random() * prefixList.length)];
  const name = `${prefix} ${province.name}`;
  const colorList = kind === 'teroris' ? TERROR_COLORS : SEPARATIST_COLORS;
  const color = colorList[Math.floor(Math.random() * colorList.length)];
  const ideology: IdeologyType =
    kind === 'teroris'
      ? 'otoriter'
      : (['republik', 'demokrasi', 'sosialis'][Math.floor(Math.random() * 3)] as IdeologyType);

  const newNation: Nation = {
    id,
    name,
    code: makeShortCode(province.name),
    continent: parent.continent || 'Dunia',
    color,
    accentColor: kind === 'teroris' ? '#ef4444' : '#f5d06c',
    ideology,
    treasury: kind === 'teroris' ? 140 : 210,
    researchPoints: Math.round((parent.researchPoints || 0) * 0.3),
    tech: {
      pajak: Math.max(1, parent.tech.pajak - 1),
      industri: Math.max(1, parent.tech.industri - 1),
      populasi: Math.max(1, parent.tech.populasi - 1),
      militer: Math.max(1, kind === 'teroris' ? parent.tech.militer : parent.tech.militer - 1),
      fortifikasi: 1,
      riset: 1,
    },
    diplomacyPoints: 65,
    capitalProvinceId: province.id,
    aggression: kind === 'teroris' ? 0.88 : 0.42,
    alive: true,
    isPlayer: false,
    totalIncome: 0,
    totalUpkeep: 0,
    totalEconomy: 0,
    totalPopulation: 0,
    totalTroops: 0,
    totalArmy: createEmptyArmy(),
    totalProvinces: 0,
    totalCities: 0,
    totalResearch: 0,
    score: 0,
    resources: {
      minyak: kind === 'teroris' ? 14 : 20,
      besi: kind === 'teroris' ? 16 : 22,
      pangan: kind === 'teroris' ? 28 : 40,
      langka: kind === 'teroris' ? 3 : 4,
    },
    resourceIncome: createEmptyResources(),
    resourceUpkeep: createEmptyResources(),
    shortages: [],
    warExhaustion: 0,
    infamy: kind === 'teroris' ? 65 : 5,
    policies: getDefaultCitizenPolicy(ideology),
    factionType: kind,
    parentNationId: parent.id,
    sponsorNationId: sponsor?.id,
    foundedTurn: state.turn,
  };

  state.nations[id] = newNation;

  // Transfer capital province to the breakaway nation / militant group
  province.ownerId = id;
  province.coreOwnerId = kind === 'separatis' ? id : province.coreOwnerId;
  province.isCapital = true;
  province.stability = kind === 'teroris' ? 54 : sponsor ? 80 : 74;
  province.unrest = kind === 'teroris' ? 38 : 14;
  province.insurgentKind = kind === 'teroris' ? 'teroris' : 'pemberontak';
  province.insurgencyLevel = kind === 'teroris' ? 100 : 0;
  province.fundedByNationId = null;
  const sponsorArms = sponsor ? 45 : 0;
  province.army.infanteri = Math.max(60, Math.round(province.army.infanteri * 0.65 + (kind === 'teroris' ? 75 : 65) + sponsorArms));
  if (sponsor) {
    province.army.artileri = Math.max(province.army.artileri || 0, 1);
  } else if (kind === 'teroris' && Math.random() < 0.4) {
    province.army.artileri = Math.max(province.army.artileri || 0, 1);
  }
  syncProvinceTroops(province);

  // Neighboring unrest cascade: unhappy sister provinces may join the separatist rebellion!
  if (kind === 'separatis') {
    let joined = 0;
    for (const nid of province.neighbors) {
      if (joined >= 2) break;
      const nb = state.provinces[nid];
      if (!nb || nb.ownerId !== parent.id || nb.isCapital) continue;
      if ((nb.unrest || 0) >= 60 || nb.stability <= 48 || nb.fundedByNationId === sponsor?.id && sponsor) {
        nb.ownerId = id;
        nb.coreOwnerId = id;
        nb.isCapital = false;
        nb.stability = 68;
        nb.unrest = 18;
        nb.insurgentKind = 'pemberontak';
        nb.fundedByNationId = null;
        nb.army.infanteri = Math.max(40, Math.round(nb.army.infanteri * 0.55 + 45));
        syncProvinceTroops(nb);
        joined += 1;
      }
    }
  }

  // Automatic state of war with former parent nation!
  setRelation(state, id, parent.id, () => ({
    score: -100,
    status: 'perang',
    truceUntilTurn: 0,
    warStartTurn: state.turn,
    warReason: kind === 'teroris' ? 'penaklukan' : 'klaim',
    trust: 0,
    tradeActive: false,
  }));

  // If backed by a foreign sponsor, immediately forge a FULL ALLIANCE + TRADE DEAL!
  if (sponsor) {
    setRelation(state, id, sponsor.id, () => ({
      score: 92,
      status: 'aliansi',
      truceUntilTurn: 0,
      pactSinceTurn: state.turn,
      trust: 75,
      tradeActive: true,
    }));
  }

  // Hostile relations for terrorists toward neighboring states
  if (kind === 'teroris') {
    for (const nid of province.neighbors) {
      const nb = state.provinces[nid];
      if (!nb || nb.ownerId === id || nb.ownerId === parent.id) continue;
      setRelation(state, id, nb.ownerId, (r) => ({
        ...r,
        score: Math.min(r.score, -75),
        tradeActive: false,
      }));
    }
    pushEvent(
      state,
      `ANCAMAN TERORIS! ${newNation.name} merebut ${province.name} dari ${parent.name}!`,
      'war',
      province.id
    );
  } else if (sponsor) {
    pushEvent(
      state,
      `REVOLUSI SEKUTU! Pemberontak dukungan ${sponsor.name} di ${province.name} memisahkan diri dari ${parent.name}, mendirikan ${newNation.name}, & langsung BERSEKUTU!`,
      'alliance',
      province.id
    );
  } else {
    pushEvent(
      state,
      `KEMERDEKAAN BARU! Rakyat ${province.name} memberontak dari ${parent.name} & mendirikan ${newNation.name}!`,
      'war',
      province.id
    );
  }

  recalculateNationStats(state);
  return newNation;
}

export function moveCapital(state: GameState, provinceId: string): { ok: boolean; reason?: string } {
  const p = state.provinces[provinceId];
  if (!p) return { ok: false };
  const n = state.nations[p.ownerId];
  if (!n) return { ok: false };
  if (p.isCapital) return { ok: false, reason: 'Sudah menjadi Ibu Kota.' };
  const cost = 200;
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };
  const oldCap = state.provinces[n.capitalProvinceId];
  if (oldCap) oldCap.isCapital = false;
  n.treasury -= cost;
  p.isCapital = true;
  p.stability = Math.min(100, p.stability + 15);
  n.capitalProvinceId = p.id;
  if (n.isPlayer) {
    pushEvent(state, `Ibu kota ${n.name} resmi dipindahkan ke ${p.name}.`, 'city', p.id);
  }
  return { ok: true };
}

export function researchTech(state: GameState, nationId: string, tech: TechType): { ok: boolean; reason?: string } {
  const n = state.nations[nationId];
  if (!n) return { ok: false };
  const lvl = n.tech[tech];
  if (lvl >= 10) return { ok: false, reason: 'Level maksimal tercapai (Lv 10).' };
  const cost = getTechCost(tech, lvl);
  if (n.researchPoints < cost) return { ok: false, reason: `Poin riset kurang (butuh ${cost}).` };
  n.researchPoints -= cost;
  n.tech[tech] = lvl + 1;
  recalculateNationStats(state);
  if (n.isPlayer) {
    pushEvent(state, `Teknologi ${TECH_CATALOG[tech].name} naik ke Level ${n.tech[tech]}!`, 'tech');
  }
  return { ok: true };
}

export function changeIdeology(state: GameState, nationId: string, ideology: IdeologyType): { ok: boolean; reason?: string } {
  const n = state.nations[nationId];
  if (!n) return { ok: false };
  if (n.ideology === ideology) return { ok: false };
  const cost = 250;
  if (n.treasury < cost) return { ok: false, reason: `Emas tidak cukup (butuh ${cost}).` };
  n.treasury -= cost;
  n.ideology = ideology;
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId === nationId) p.stability = Math.max(40, p.stability - 8);
  }
  recalculateNationStats(state);
  if (n.isPlayer) {
    pushEvent(state, `${n.name} mengubah pemerintahan menjadi ${IDEOLOGY_META[ideology].name}.`, 'info');
  }
  return { ok: true };
}

// === SMART DIPLOMACY CONSTANTS & EVALUATION ===

export const DIPLO_COOLDOWN = {
  improve: 3, // turns before you can send another envoy to the same nation
  harm: 2,
  gift: 4,
  offer: 4,   // cooldown after a rejected pact/alliance proposal
  peace: 2,   // cooldown after a rejected peace offer
};

export function getGiftCost(target: Nation | undefined): number {
  if (!target) return 200;
  return Math.max(180, Math.min(900, Math.round(140 + target.totalEconomy * 0.14)));
}

function getIdeologyAffinity(a: IdeologyType, b: IdeologyType): number {
  if (a === b) return 18;
  const democratic = new Set<IdeologyType>(['demokrasi', 'republik']);
  const authoritarian = new Set<IdeologyType>(['otoriter', 'monarki']);
  if (democratic.has(a) && democratic.has(b)) return 10;
  if ((a === 'otoriter' && b === 'sosialis') || (a === 'sosialis' && b === 'otoriter')) return 6;
  if (authoritarian.has(a) && democratic.has(b)) return -18;
  if (democratic.has(a) && authoritarian.has(b)) return -18;
  if (a === 'sosialis' && b === 'monarki') return -15;
  if (a === 'monarki' && b === 'sosialis') return -15;
  return -2;
}

function getNationActiveEnemies(state: GameState, nationId: string): string[] {
  const out: string[] = [];
  for (const other of Object.values(state.nations)) {
    if (!other.alive || other.id === nationId) continue;
    if (getRelation(state, nationId, other.id).status === 'perang') {
      out.push(other.id);
    }
  }
  return out;
}

function getNationAllies(state: GameState, nationId: string): string[] {
  const out: string[] = [];
  for (const other of Object.values(state.nations)) {
    if (!other.alive || other.id === nationId) continue;
    if (getRelation(state, nationId, other.id).status === 'aliansi') {
      out.push(other.id);
    }
  }
  return out;
}

function areNationsNeighbors(state: GameState, aId: string, bId: string): boolean {
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId !== aId) continue;
    for (const nid of p.neighbors) {
      if (state.provinces[nid]?.ownerId === bId) return true;
    }
  }
  return false;
}

export interface DiplomacyEval {
  score: number;       // internal AI willingness score
  chance: number;      // 0 - 100 displayed probability
  accept: boolean;
  blockedReason?: string;
  reasons: string[];
}

export function evaluateDiplomacyProposal(
  state: GameState,
  fromId: string,
  toId: string,
  action: 'pact' | 'alliance' | 'peace'
): DiplomacyEval {
  const a = state.nations[fromId];
  const b = state.nations[toId];
  if (!a || !b || !a.alive || !b.alive || fromId === toId) {
    return { score: -999, chance: 0, accept: false, blockedReason: 'Target tidak valid.', reasons: [] };
  }
  if (a.factionType === 'teroris' || b.factionType === 'teroris') {
    return {
      score: -999,
      chance: 0,
      accept: false,
      blockedReason: 'Faksi teroris menolak diplomasi damai — harus ditumpas secara militer.',
      reasons: ['Faksi teroris anti-diplomasi'],
    };
  }

  const rel = getRelation(state, fromId, toId);
  const trust = rel.trust ?? 0;
  const reasons: string[] = [];
  const aEnemies = getNationActiveEnemies(state, fromId);
  const bEnemies = getNationActiveEnemies(state, toId);
  const commonEnemies = aEnemies.filter((id) => bEnemies.includes(id));
  const neighbors = areNationsNeighbors(state, fromId, toId);
  const powerRatio = a.totalTroops / Math.max(1, b.totalTroops); // >1 means proposer stronger than AI
  const ideo = getIdeologyAffinity(a.ideology, b.ideology);

  if (action === 'pact') {
    if (rel.status === 'perang') {
      return { score: -999, chance: 0, accept: false, blockedReason: 'Sedang berperang.', reasons: ['Sedang berperang'] };
    }
    if (rel.status === 'pakta' || rel.status === 'aliansi') {
      return { score: 100, chance: 100, accept: true, blockedReason: 'Sudah terikat perjanjian.', reasons: ['Sudah aktif'] };
    }
    if (rel.score < 10) {
      return {
        score: -100,
        chance: 0,
        accept: false,
        blockedReason: 'Hubungan minimal +10 untuk Pakta Non-Agresi.',
        reasons: ['Hubungan kurang (+10 min)'],
      };
    }

    let score = (rel.score - 10) * 1.15 + trust * 0.55;
    if (ideo > 0) {
      score += ideo;
      reasons.push('Ideologi cocok');
    } else if (ideo < -8) {
      score += ideo;
      reasons.push('Beda ideologi');
    }
    if (commonEnemies.length > 0) {
      score += 28;
      reasons.push('Musuh bersama');
    }
    if (bEnemies.length > 0 && aEnemies.length === 0) {
      score += 18;
      reasons.push('Mereka sedang perang lain');
    }
    if (neighbors && b.aggression > 0.55 && powerRatio < 0.72) {
      score -= 30;
      reasons.push('Mereka mengincar wilayahmu');
    }
    if (rel.truceUntilTurn > state.turn) {
      score -= 12;
      reasons.push('Baru selesai perang');
    }
    if (powerRatio > 1.4 && neighbors) {
      score += 12;
      reasons.push('Mencegah seranganmu');
    }
    const chance = Math.max(0, Math.min(100, Math.round(50 + (score - 28) * 1.8)));
    return { score, chance, accept: score >= 28, reasons };
  }

  if (action === 'alliance') {
    if (rel.status === 'perang') {
      return { score: -999, chance: 0, accept: false, blockedReason: 'Sedang berperang.', reasons: ['Sedang berperang'] };
    }
    if (rel.status === 'aliansi') {
      return { score: 100, chance: 100, accept: true, blockedReason: 'Sudah bersekutu.', reasons: ['Sudah bersekutu'] };
    }
    if (rel.score < 55) {
      return {
        score: -100,
        chance: 0,
        accept: false,
        blockedReason: 'Hubungan minimal +55 untuk mengajukan aliansi.',
        reasons: ['Hubungan kurang (+55 min)'],
      };
    }
    if (rel.status !== 'pakta' && rel.score < 72) {
      return {
        score: -80,
        chance: 0,
        accept: false,
        blockedReason: 'Perlu Pakta Non-Agresi dahulu (atau hubungan +72).',
        reasons: ['Belum punya Pakta'],
      };
    }
    if (trust < 15) {
      return {
        score: -60,
        chance: 0,
        accept: false,
        blockedReason: `Kepercayaan masih rendah (${trust}/15). Kirim bantuan atau jaga pakta beberapa giliran.`,
        reasons: [`Kepercayaan kurang (${trust}/15)`],
      };
    }

    const bAllies = getNationAllies(state, toId);
    const aAllies = getNationAllies(state, fromId);
    let score = (rel.score - 55) * 1.15 + (trust - 15) * 0.95;

    if (rel.status === 'pakta') {
      const pactAge = state.turn - (rel.pactSinceTurn ?? state.turn);
      score += 10 + Math.min(18, pactAge * 2);
      if (pactAge >= 4) reasons.push(`Pakta teruji (${pactAge}g)`);
    }
    if (ideo >= 10) {
      score += ideo;
      reasons.push('Ideologi sehaluan');
    } else if (ideo <= -15) {
      score -= 26;
      reasons.push('Ideologi bertentangan');
    }
    if (commonEnemies.length > 0) {
      score += 42;
      reasons.push('Musuh bersama!');
    }
    // Shared threat: any strong nation neighboring both
    const mutualThreat = Object.values(state.nations).some((other) => {
      if (!other.alive || other.id === fromId || other.id === toId) return false;
      return (
        other.totalTroops > b.totalTroops * 1.25 &&
        other.aggression > 0.48 &&
        areNationsNeighbors(state, other.id, fromId) &&
        areNationsNeighbors(state, other.id, toId)
      );
    });
    if (mutualThreat) {
      score += 22;
      reasons.push('Ancaman tetangga bersama');
    }
    if ((a.infamy || 0) >= 35) {
      score -= Math.min(40, Math.round((a.infamy || 0) * 0.65));
      reasons.push(`Reputasi agresor (${Math.round(a.infamy || 0)})`);
    }
    if (powerRatio >= 0.55 && powerRatio <= 2.3) {
      score += 14;
      reasons.push('Kekuatan militer seimbang');
    } else if (powerRatio < 0.3) {
      score -= 38;
      reasons.push('Militer kamu terlalu lemah');
    } else if (powerRatio > 3.6) {
      score -= 24;
      reasons.push('Takut didominasi');
    }
    if (bAllies.length >= 2) {
      score -= (bAllies.length - 1) * 24;
      reasons.push(`Sudah punya ${bAllies.length} sekutu`);
    }
    if (aAllies.length >= 3) {
      score -= 16;
      reasons.push('Aliansimu terlalu besar');
    }
    // Penalty if proposer is entangled in wars the AI doesn't share
    const unsharedWars = aEnemies.filter((eid) => !bEnemies.includes(eid));
    if (unsharedWars.length > 0) {
      score -= 24 * unsharedWars.length;
      reasons.push(`Kamu sedang perang (${unsharedWars.length})`);
    }
    // Aggressive neighboring power sees you as a target/rival
    if (neighbors && b.aggression > 0.6 && powerRatio < 0.9 && commonEnemies.length === 0) {
      score -= 26;
      reasons.push('Mereka melihatmu sebagai rival');
    }
    // Check if player is allied with AI's current enemy
    const alliedWithTheirEnemy = aAllies.some((aid) => bEnemies.includes(aid));
    if (alliedWithTheirEnemy) {
      score -= 80;
      reasons.push('Kamu bersekutu dengan musuh mereka');
    }

    const chance = Math.max(0, Math.min(100, Math.round(50 + (score - 35) * 1.65)));
    return { score, chance, accept: score >= 35, reasons };
  }

  // PEACE evaluation (connected to warScore, warExhaustion & military balance!)
  if (rel.status !== 'perang') {
    return { score: -999, chance: 0, accept: false, blockedReason: 'Tidak sedang berperang.', reasons: [] };
  }
  const warTurns = state.turn - (rel.warStartTurn ?? state.turn);
  const ws = getWarScoreFor(state, fromId, toId); // positive = proposer winning
  const bStrengthRatio = b.totalTroops / Math.max(1, a.totalTroops); // >1 means AI winning
  let score = (warTurns - 3) * 6 + ws * 0.95 + (b.warExhaustion || 0) * 0.55;

  if (ws >= 25) reasons.push(`Skor perang unggul (+${ws})`);
  else if (ws <= -20) reasons.push(`Kamu sedang terdesak (${ws})`);

  if ((b.warExhaustion || 0) >= 35) reasons.push(`Mereka kelelahan perang (${Math.round(b.warExhaustion)})`);

  if (bStrengthRatio < 0.6) {
    score += 42;
    reasons.push('Mereka terdesak militer');
  } else if (bStrengthRatio < 0.85) {
    score += 18;
    reasons.push('Kekuatan mulai melemah');
  } else if (bStrengthRatio > 1.45 && warTurns < 10 && ws < 15) {
    score -= 36;
    reasons.push('Mereka merasa unggul');
  } else if (bStrengthRatio > 1.2 && warTurns < 6 && ws < 10) {
    score -= 18;
    reasons.push('Perang masih baru');
  }

  if (bEnemies.length >= 2) {
    score += 28;
    reasons.push('Terlalu banyak front perang');
  }
  if (b.treasury < -40) {
    score += 26;
    reasons.push('Kas mereka krisis');
  }
  if ((b.shortages || []).length > 0) {
    score += 18;
    reasons.push('Krisis sumber daya');
  }
  if (b.totalProvinces <= 1 && bStrengthRatio < 1.1) {
    score += 35;
    reasons.push('Takut dianeksasi');
  }
  score -= b.aggression * 18;
  if (warTurns < 2 && bStrengthRatio > 0.7 && ws < 20) {
    score -= 22;
  }

  const chance = Math.max(0, Math.min(100, Math.round(50 + (score - 20) * 1.6)));
  return { score, chance, accept: score >= 20, reasons };
}

export interface DiplomacyResult {
  ok: boolean;
  rejected?: boolean;
  reason?: string;
  chance?: number;
}

export type DiplomacyAction =
  | 'improve'
  | 'harm'
  | 'war'
  | 'peace'
  | 'peace_reparations'
  | 'peace_cede'
  | 'pact'
  | 'alliance'
  | 'gift'
  | 'trade'
  | 'embargo'
  | 'ultimatum';

export function performDiplomacy(
  state: GameState,
  fromId: string,
  toId: string,
  action: DiplomacyAction,
  forceAccept = false
): DiplomacyResult {
  const a = state.nations[fromId];
  const b = state.nations[toId];
  if (!a || !b || !a.alive || !b.alive || fromId === toId) {
    return { ok: false, reason: 'Target negara tidak valid.' };
  }
  if (
    (a.factionType === 'teroris' || b.factionType === 'teroris') &&
    action !== 'war' &&
    action !== 'embargo' &&
    action !== 'harm'
  ) {
    return { ok: false, reason: 'Faksi teroris tidak menerima negosiasi damai. Tumpas secara militer!' };
  }
  const rel = getRelation(state, fromId, toId);

  if (action === 'improve') {
    const cd = (rel.lastImproveTurn ?? -99) + DIPLO_COOLDOWN.improve;
    if (cd > state.turn) {
      return { ok: false, reason: `Utusan sudah dikirim ke ${b.name}. Tunggu giliran ${cd}.` };
    }
    if (a.diplomacyPoints < 15) return { ok: false, reason: 'Poin diplomasi tidak cukup (butuh 15).' };
    if (rel.status === 'perang') return { ok: false, reason: 'Tidak bisa memperbaiki hubungan saat perang.' };
    if (rel.score >= 55 && (rel.improveCount ?? 0) >= 3) {
      return {
        ok: false,
        reason: `Diplomasi lisan sudah maksimal (+55). Kirim Bantuan atau buat Pakta untuk menaikkan lebih lanjut.`,
      };
    }
    a.diplomacyPoints -= 15;
    // Diminishing returns!
    const gain =
      rel.score < 0 ? 15 : rel.score < 25 ? 12 : rel.score < 42 ? 9 : 6;
    const capScore = rel.status === 'aliansi' ? 100 : rel.status === 'pakta' ? 78 : 55;
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      score: Math.max(r.score, Math.min(capScore, r.score + gain)),
      trust: Math.min(100, (r.trust ?? 0) + (gain >= 12 ? 4 : 3)),
      lastImproveTurn: state.turn,
      improveCount: (r.improveCount ?? 0) + 1,
    }));
    return { ok: true, reason: `Hubungan dengan ${b.name} membaik (+${gain}). Utusan berikutnya siap giliran ${state.turn + DIPLO_COOLDOWN.improve}.` };
  }

  if (action === 'harm') {
    const cd = (rel.lastHarmTurn ?? -99) + DIPLO_COOLDOWN.harm;
    if (cd > state.turn) {
      return { ok: false, reason: `Kecaman sudah dikirim ke ${b.name}. Tunggu giliran ${cd}.` };
    }
    if (a.diplomacyPoints < 12) return { ok: false, reason: 'Poin diplomasi tidak cukup (butuh 12).' };
    a.diplomacyPoints -= 12;
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      score: r.score - 20,
      trust: Math.max(0, (r.trust ?? 0) - 12),
      lastHarmTurn: state.turn,
      status: r.status === 'aliansi' && r.score - 20 < 20 ? 'netral' : r.status,
    }));
    return { ok: true, reason: `Hubungan dengan ${b.name} memburuk (-20).` };
  }

  if (action === 'gift') {
    const cd = (rel.lastGiftTurn ?? -99) + DIPLO_COOLDOWN.gift;
    if (cd > state.turn) {
      return { ok: false, reason: `Bantuan baru dikirim ke ${b.name}. Tunggu giliran ${cd}.` };
    }
    const gift = getGiftCost(b);
    if (a.treasury < gift) return { ok: false, reason: `Emas tidak cukup (butuh ${gift}).` };
    a.treasury -= gift;
    b.treasury += gift;
    const scoreGain = rel.status === 'perang' ? 10 : 20;
    const trustGain = rel.status === 'perang' ? 5 : 16;
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      score: Math.min(100, r.score + scoreGain),
      trust: Math.min(100, (r.trust ?? 0) + trustGain),
      lastGiftTurn: state.turn,
    }));
    if (a.isPlayer || b.isPlayer) {
      pushEvent(state, `${a.name} mengirim bantuan ekonomi (${gift} emas) ke ${b.name}.`, 'alliance');
    }
    return { ok: true, reason: `Bantuan ${gift} emas dikirim ke ${b.name} (+${scoreGain} hub, +${trustGain} kepercayaan).` };
  }

  if (action === 'pact') {
    const evalRes = evaluateDiplomacyProposal(state, fromId, toId, 'pact');
    if (evalRes.blockedReason && !forceAccept) {
      return { ok: false, reason: evalRes.blockedReason };
    }
    const cd = (rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.offer;
    if (!forceAccept && a.isPlayer && cd > state.turn) {
      return { ok: false, reason: `${b.name} baru menolak proposalmu. Ajukan lagi giliran ${cd}.` };
    }
    if (!forceAccept && !evalRes.accept) {
      setRelation(state, fromId, toId, (r) => ({ ...r, lastOfferTurn: state.turn }));
      const why = evalRes.reasons.slice(0, 2).join(', ') || 'belum menguntungkan';
      if (a.isPlayer) {
        pushEvent(state, `${b.name} menolak Pakta Non-Agresi (${why}).`, 'info');
      }
      return {
        ok: false,
        rejected: true,
        chance: evalRes.chance,
        reason: `${b.name} menolak Pakta (Peluang ${evalRes.chance}%): ${why}.`,
      };
    }
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      status: 'pakta',
      score: Math.max(r.score, 22),
      trust: Math.min(100, (r.trust ?? 0) + 10),
      pactSinceTurn: state.turn,
    }));
    if (a.isPlayer || b.isPlayer) {
      pushEvent(state, `Pakta Non-Agresi ditandatangani antara ${a.name} & ${b.name}.`, 'alliance');
    }
    return { ok: true, reason: `Pakta Non-Agresi disepakati bersama ${b.name}!` };
  }

  if (action === 'alliance') {
    const evalRes = evaluateDiplomacyProposal(state, fromId, toId, 'alliance');
    if (evalRes.blockedReason && !forceAccept) {
      return { ok: false, reason: evalRes.blockedReason };
    }
    const cd = (rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.offer;
    if (!forceAccept && a.isPlayer && cd > state.turn) {
      return { ok: false, reason: `${b.name} baru menolak proposal aliansi. Tunggu giliran ${cd}.` };
    }
    if (!forceAccept && !evalRes.accept) {
      setRelation(state, fromId, toId, (r) => ({ ...r, lastOfferTurn: state.turn }));
      const why = evalRes.reasons.slice(0, 3).join(', ') || 'kepentingan strategis berbeda';
      if (a.isPlayer) {
        pushEvent(state, `${b.name} menolak Aliansi Pertahanan (${why}).`, 'info');
      }
      return {
        ok: false,
        rejected: true,
        chance: evalRes.chance,
        reason: `${b.name} MENOLAK Aliansi (Peluang ${evalRes.chance}%): ${why}.`,
      };
    }
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      status: 'aliansi',
      score: Math.max(r.score, 68),
      trust: Math.min(100, Math.max(r.trust ?? 0, 28) + 12),
      pactSinceTurn: state.turn,
    }));
    if (a.isPlayer || b.isPlayer) {
      pushEvent(state, `${a.name} dan ${b.name} resmi membentuk Aliansi Pertahanan!`, 'alliance');
    }
    return { ok: true, reason: `${b.name} menyetujui Aliansi Pertahanan bersama ${a.name}!` };
  }

  if (action === 'trade') {
    if (rel.status === 'perang') return { ok: false, reason: 'Tidak bisa berdagang saat perang.' };
    if (rel.embargoBy?.includes(toId) || rel.embargoBy?.includes(fromId)) {
      return { ok: false, reason: 'Aktivitas dagang diblokir oleh sanksi embargo.' };
    }
    if (rel.tradeActive) {
      setRelation(state, fromId, toId, (r) => ({ ...r, tradeActive: false, score: r.score - 6 }));
      recalculateNationStats(state);
      return { ok: true, reason: `Perjanjian dagang dengan ${b.name} dihentikan.` };
    }
    if (rel.score < 0 && !forceAccept) {
      return { ok: false, reason: 'Hubungan minimal 0 untuk membuka Perjanjian Dagang.' };
    }
    if (a.diplomacyPoints < 12) return { ok: false, reason: 'Poin diplomasi tidak cukup (12).' };
    a.diplomacyPoints -= 12;
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      tradeActive: true,
      score: Math.min(100, r.score + 8),
      trust: Math.min(100, (r.trust ?? 0) + 6),
    }));
    recalculateNationStats(state);
    if (a.isPlayer || b.isPlayer) {
      pushEvent(state, `Perjanjian Dagang resmi dibuka antara ${a.name} & ${b.name} (+Pendapatan & Sumber Daya).`, 'alliance');
    }
    return { ok: true, reason: `Perjanjian Dagang aktif dengan ${b.name} (+8% pajak & pasokan sumber daya)!` };
  }

  if (action === 'embargo') {
    const currently = Boolean(rel.embargoBy?.includes(fromId));
    if (currently) {
      setRelation(state, fromId, toId, (r) => ({
        ...r,
        embargoBy: (r.embargoBy || []).filter((id) => id !== fromId),
        score: r.score + 8,
      }));
      recalculateNationStats(state);
      return { ok: true, reason: `Embargo ekonomi terhadap ${b.name} dicabut.` };
    }
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      tradeActive: false,
      embargoBy: Array.from(new Set([...(r.embargoBy || []), fromId])),
      score: r.score - 18,
      trust: Math.max(0, (r.trust ?? 0) - 10),
    }));
    recalculateNationStats(state);
    if (a.isPlayer || b.isPlayer) {
      pushEvent(state, `EMBARGO! ${a.name} menjatuhkan sanksi ekonomi terhadap ${b.name}!`, 'war');
    }
    return { ok: true, reason: `Embargo dijatuhkan terhadap ${b.name}! Dagang dihentikan & impor mereka memahal.` };
  }

  if (action === 'ultimatum') {
    if (rel.status === 'perang') return { ok: false, reason: 'Sudah berperang.' };
    if (rel.truceUntilTurn > state.turn) {
      return { ok: false, reason: `Gencatan berlaku hingga giliran ${rel.truceUntilTurn}.` };
    }
    const cd = (rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.offer;
    if (cd > state.turn) return { ok: false, reason: `Tunggu giliran ${cd} untuk ultimatum baru.` };
    const ratio = a.totalTroops / Math.max(1, b.totalTroops);
    if (ratio < 1.5) {
      return { ok: false, reason: 'Militer Anda belum cukup kuat (min 1.5x kekuatan lawan).' };
    }
    const tributeGold = Math.min(Math.max(120, Math.round(b.treasury * 0.35)), 450);
    const oilGain = Math.min(Math.floor(b.resources?.minyak || 0), 12);
    const ironGain = Math.min(Math.floor(b.resources?.besi || 0), 12);
    const accepts = ratio >= 2.15 || (ratio >= 1.7 && Math.random() < 0.55);
    a.infamy = Math.min(100, (a.infamy || 0) + 12);
    if (accepts) {
      b.treasury = Math.max(-80, b.treasury - tributeGold);
      a.treasury += tributeGold;
      b.resources.minyak = Math.max(0, (b.resources.minyak || 0) - oilGain);
      b.resources.besi = Math.max(0, (b.resources.besi || 0) - ironGain);
      a.resources.minyak += oilGain;
      a.resources.besi += ironGain;
      setRelation(state, fromId, toId, (r) => ({
        ...r,
        score: r.score - 28,
        trust: 0,
        lastOfferTurn: state.turn,
      }));
      recalculateNationStats(state);
      pushEvent(state, `${b.name} tunduk pada ultimatum ${a.name} dan membayar upeti ${tributeGold} emas!`, 'info');
      return { ok: true, reason: `${b.name} tunduk! +${tributeGold} emas, +${oilGain} minyak, +${ironGain} baja.` };
    }
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      score: r.score - 35,
      lastOfferTurn: state.turn,
      warReason: 'ultimatum',
    }));
    pushEvent(state, `${b.name} MENOLAK ultimatum dari ${a.name}!`, 'war');
    return {
      ok: false,
      rejected: true,
      reason: `${b.name} menolak ultimatum! Anda mendapat alasan perang & reputasi ketegangan naik.`,
    };
  }

  if (action === 'war') {
    if (rel.status === 'perang') return { ok: false, reason: 'Sudah dalam status perang.' };
    if (rel.truceUntilTurn > state.turn) {
      return { ok: false, reason: `Gencatan senjata berlaku sampai giliran ${rel.truceUntilTurn}.` };
    }
    const brokePact = rel.status === 'pakta' || rel.status === 'aliansi';
    const hasCoreClaim = Object.values(state.provinces).some(
      (p) => p.ownerId === toId && p.coreOwnerId === fromId
    );
    const infamyGain = brokePact ? 30 : hasCoreClaim ? 4 : (b.infamy || 0) >= 35 ? 2 : 14;
    a.infamy = Math.min(100, (a.infamy || 0) + infamyGain);

    setRelation(state, fromId, toId, (r) => ({
      ...r,
      status: 'perang',
      tradeActive: false,
      score: Math.min(-65, r.score - (brokePact ? 70 : 45)),
      trust: 0,
      warScore: 0,
      warStartTurn: state.turn,
      warReason: hasCoreClaim ? 'klaim' : (b.infamy || 0) >= 35 ? 'koalisi' : 'penaklukan',
    }));
    if (brokePact) {
      // Betraying a pact damages diplomatic reputation with the world!
      for (const other of Object.values(state.nations)) {
        if (!other.alive || other.id === fromId || other.id === toId) continue;
        setRelation(state, fromId, other.id, (r) => ({
          ...r,
          score: r.score - 12,
          trust: Math.max(0, (r.trust ?? 0) - 10),
        }));
      }
      pushEvent(state, `PENGKHIANATAN! ${a.name} melanggar perjanjian & menyerang ${b.name}! (+${infamyGain} Infamy)`, 'war', b.capitalProvinceId);
    } else {
      const label = hasCoreClaim ? 'perang klaim wilayah inti' : 'perang';
      pushEvent(state, `PERANG! ${a.name} menyatakan ${label} terhadap ${b.name}!`, 'war', b.capitalProvinceId);
    }
    if (a.isPlayer) state.stats.warsDeclared += 1;

    // MUTUAL DEFENSE: Defender's AI allies decide whether to honor alliance!
    const defAllies = getNationAllies(state, toId).filter((aid) => aid !== fromId);
    for (const allyId of defAllies) {
      const ally = state.nations[allyId];
      if (!ally || !ally.alive || ally.isPlayer) continue;
      const allyRel = getRelation(state, allyId, toId);
      const allyVsAtk = getRelation(state, allyId, fromId);
      const allyWars = getNationActiveEnemies(state, allyId).length;
      if (
        allyVsAtk.status !== 'perang' &&
        allyVsAtk.truceUntilTurn <= state.turn &&
        allyWars < 2 &&
        (allyRel.trust ?? 0) >= 10 &&
        ally.totalTroops + b.totalTroops > a.totalTroops * 0.5
      ) {
        setRelation(state, allyId, fromId, (r) => ({
          ...r,
          status: 'perang',
          tradeActive: false,
          score: Math.min(-60, r.score - 45),
          trust: 0,
          warStartTurn: state.turn,
          warReason: 'koalisi',
        }));
        pushEvent(state, `${ally.name} memenuhi Aliansi dan ikut perang membela ${b.name}!`, 'war', ally.capitalProvinceId);
      } else if (allyVsAtk.status !== 'perang') {
        setRelation(state, allyId, toId, (r) => ({
          ...r,
          status: 'netral',
          score: r.score - 25,
          trust: 0,
        }));
        pushEvent(state, `${ally.name} membatalkan aliansi dan menolak membela ${b.name}.`, 'info');
      }
    }

    recalculateNationStats(state);
    return { ok: true, reason: `Perang dideklarasikan terhadap ${b.name}!` };
  }

  if (action === 'peace_reparations') {
    if (rel.status !== 'perang') return { ok: false, reason: 'Tidak sedang berperang.' };
    const ws = getWarScoreFor(state, fromId, toId);
    if (ws < 25 && !forceAccept) {
      return { ok: false, reason: `Skor perang minimal +25 untuk menuntut Ganti Rugi (sekarang ${ws}).` };
    }
    const goldRep = Math.max(180, Math.min(800, Math.round(b.totalEconomy * 0.25)));
    const oilRep = Math.min(Math.floor(b.resources?.minyak || 0), 15);
    const ironRep = Math.min(Math.floor(b.resources?.besi || 0), 18);
    b.treasury = Math.max(-180, b.treasury - goldRep);
    a.treasury += goldRep;
    b.resources.minyak = Math.max(0, (b.resources.minyak || 0) - oilRep);
    b.resources.besi = Math.max(0, (b.resources.besi || 0) - ironRep);
    a.resources.minyak += oilRep;
    a.resources.besi += ironRep;
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      status: 'netral',
      score: Math.max(-35, r.score + 10),
      truceUntilTurn: state.turn + 8,
      warScore: 0,
    }));
    recalculateNationStats(state);
    pushEvent(state, `${b.name} menyerah & membayar ganti rugi (${goldRep} emas) kepada ${a.name}!`, 'peace');
    return { ok: true, reason: `Ganti Rugi diterima! +${goldRep} emas, +${oilRep} minyak, +${ironRep} baja.` };
  }

  if (action === 'peace_cede') {
    if (rel.status !== 'perang') return { ok: false, reason: 'Tidak sedang berperang.' };
    const ws = getWarScoreFor(state, fromId, toId);
    if (ws < 40 && !forceAccept) {
      return { ok: false, reason: `Skor perang minimal +40 untuk menuntut Penyerahan Kota (sekarang ${ws}).` };
    }
    const loserProvs = Object.values(state.provinces)
      .filter((p) => p.ownerId === toId && !p.isCapital)
      .sort((x, y) => {
        const xBorder = x.neighbors.some((nid) => state.provinces[nid]?.ownerId === fromId) ? 1 : 0;
        const yBorder = y.neighbors.some((nid) => state.provinces[nid]?.ownerId === fromId) ? 1 : 0;
        if (xBorder !== yBorder) return yBorder - xBorder;
        return y.economy - x.economy;
      });
    if (loserProvs.length === 0) {
      return { ok: false, reason: `${b.name} hanya memiliki ibu kota — rebut langsung di medan perang!` };
    }
    const ceded = loserProvs[0];
    ceded.ownerId = fromId;
    ceded.stability = Math.max(40, Math.round(ceded.stability * 0.65));
    a.infamy = Math.min(100, (a.infamy || 0) + 10);
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      status: 'netral',
      score: Math.max(-55, r.score),
      truceUntilTurn: state.turn + 10,
      warScore: 0,
    }));
    recalculateNationStats(state);
    pushEvent(state, `Traktat Damai: ${b.name} menyerahkan ${ceded.name} kepada ${a.name}!`, 'capture', ceded.id);
    return { ok: true, reason: `${b.name} menyerahkan kota ${ceded.name} demi perdamaian!` };
  }

  if (action === 'peace') {
    if (rel.status !== 'perang') return { ok: false, reason: 'Tidak sedang berperang.' };
    if (!forceAccept && a.isPlayer) {
      const cd = (rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.peace;
      if (cd > state.turn) {
        return { ok: false, reason: `${b.name} baru menolak perdamaian. Coba lagi giliran ${cd}.` };
      }
      const evalRes = evaluateDiplomacyProposal(state, fromId, toId, 'peace');
      if (!evalRes.accept) {
        setRelation(state, fromId, toId, (r) => ({ ...r, lastOfferTurn: state.turn }));
        const why = evalRes.reasons.slice(0, 2).join(', ') || 'masih ingin berperang';
        return {
          ok: false,
          rejected: true,
          chance: evalRes.chance,
          reason: `${b.name} menolak damai (Peluang ${evalRes.chance}%): ${why}.`,
        };
      }
    }
    setRelation(state, fromId, toId, (r) => ({
      ...r,
      status: 'netral',
      score: Math.max(-25, r.score + 20),
      truceUntilTurn: state.turn + 6,
      warScore: 0,
    }));
    pushEvent(state, `Perjanjian Damai dicapai antara ${a.name} & ${b.name}.`, 'peace');
    return { ok: true, reason: `Perjanjian Damai dicapai bersama ${b.name}!` };
  }
  return { ok: false };
}

// === COMBINED-ARMS MOVEMENT & COMBAT ===

export interface MoveResult {
  ok: boolean;
  reason?: string;
  fx?: PendingBattleFx;
  captured?: boolean;
  annexed?: boolean;
  declaredWar?: boolean;
  intercepted?: boolean;
  report?: string;
}

function applyProportionalLoss(army: ArmyComposition, lossRatio: number): number {
  let shipsLost = 0;
  for (const u of UNIT_ORDER) {
    if (u === 'rudal') continue; // missiles don't die in ground skirmishes
    const count = army[u] || 0;
    if (count <= 0) continue;
    const loss = Math.min(count, Math.floor(count * lossRatio + (Math.random() < (count * lossRatio) % 1 ? 1 : 0)));
    if (u === 'kapal') shipsLost = loss;
    army[u] = Math.max(0, count - loss);
  }
  return shipsLost;
}

function splitArmyByRatio(source: ArmyComposition, ratio: number): ArmyComposition {
  const clamped = Math.max(0, Math.min(1, ratio));
  const out = createEmptyArmy();
  for (const u of UNIT_ORDER) {
    const have = source[u] || 0;
    if (have <= 0) continue;
    const take = u === 'rudal' ? 0 : Math.floor(have * clamped);
    out[u] = take;
    source[u] -= take;
  }
  // Guarantee at least 1 infantry moved if user wanted >0 and infantry exists
  if (calcEffectiveStrength(out) === 0 && source.infanteri > 0) {
    out.infanteri = 1;
    source.infanteri -= 1;
  }
  return out;
}

export function moveOrAttack(
  state: GameState,
  fromId: string,
  toId: string,
  requestedAmount: number,
  autoDeclareWar = false,
  customRatioOverride?: number
): MoveResult {
  const from = state.provinces[fromId];
  const to = state.provinces[toId];
  if (!from || !to || from.id === to.id) return { ok: false, reason: 'Provinsi tidak valid.' };
  if (!from.neighbors.includes(to.id)) {
    return { ok: false, reason: 'Provinsi tujuan tidak terhubung darat maupun jalur laut.' };
  }

  syncProvinceTroops(from);
  syncProvinceTroops(to);

  const available = getAvailableTroopsToMove(from);
  if (available <= 0 || from.troops <= 0) {
    return { ok: false, reason: 'Tidak ada pasukan siap gerak di provinsi ini.' };
  }

  const ratio =
    customRatioOverride !== undefined
      ? Math.max(0.1, Math.min(1, customRatioOverride))
      : Math.max(0.1, Math.min(1, requestedAmount / Math.max(1, from.troops)));

  const attacker = state.nations[from.ownerId];
  const defender = state.nations[to.ownerId];
  if (!attacker || !defender) return { ok: false };
  const isSea = from.seaNeighbors.includes(to.id);

  // Friendly transfer
  if (from.ownerId === to.ownerId) {
    const movedArmy = splitArmyByRatio(from.army, ratio);
    const movedStrength = calcEffectiveStrength(movedArmy);
    if (movedStrength <= 0) return { ok: false, reason: 'Tidak ada unit yang berpindah.' };
    for (const u of UNIT_ORDER) {
      to.army[u] = (to.army[u] || 0) + movedArmy[u];
    }
    to.troopsMovedThisTurn += movedStrength;
    syncProvinceTroops(from);
    syncProvinceTroops(to);
    recalculateNationStats(state);
    return {
      ok: true,
      captured: false,
      report: `Memindahkan kekuatan ${movedStrength} ke ${to.name}.`,
      fx: {
        id: `${Date.now()}_${Math.random()}`,
        kind: 'move',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        color: attacker.color,
        label: `+${movedStrength}`,
        isSea,
        isCapture: false,
        createdAt: performance.now(),
      },
    };
  }

  // Hostile move: verify war status
  const rel = getRelation(state, attacker.id, defender.id);
  let declaredWar = false;
  if (rel.status !== 'perang') {
    if (autoDeclareWar && rel.truceUntilTurn <= state.turn) {
      performDiplomacy(state, attacker.id, defender.id, 'war');
      declaredWar = true;
    } else {
      return {
        ok: false,
        reason:
          rel.truceUntilTurn > state.turn
            ? `Gencatan senjata aktif hingga giliran ${rel.truceUntilTurn}.`
            : `Harus menyatakan perang terhadap ${defender.name} terlebih dahulu.`,
      };
    }
  }

  const attackingArmy = splitArmyByRatio(from.army, ratio);
  const sentStrength = calcEffectiveStrength(attackingArmy);
  if (sentStrength <= 0) {
    return { ok: false, reason: 'Tidak ada unit tempur untuk menyerang.' };
  }
  syncProvinceTroops(from);

  // Enemy SAM chips away at attacking aircraft before battle resolves!
  let samNote = '';
  if ((attackingArmy.pesawat || 0) > 0 && (to.army.pertahanan_udara || 0) > 0) {
    const interceptChance = Math.min(0.65, to.army.pertahanan_udara * 0.16);
    const downed = Math.min(attackingArmy.pesawat, Math.floor(attackingArmy.pesawat * interceptChance + (Math.random() < 0.35 ? 1 : 0)));
    if (downed > 0) {
      attackingArmy.pesawat -= downed;
      samNote = ` · SAM menjatuhkan ${downed} pesawat`;
    }
  }

  const rng = 0.9 + Math.random() * 0.2;
  const atkPower = calcArmyAttackPower(attackingArmy, to, attacker, isSea) * rng;
  const defPower = calcArmyDefensePower(to, defender, attackingArmy.artileri || 0);

  if (atkPower > defPower) {
    const lossRatio = Math.min(0.88, (defPower / Math.max(1, atkPower)) * 0.8);
    const attackerShipsLost = applyProportionalLoss(attackingArmy, lossRatio);
    const defenderShipsLost = to.army.kapal || 0;
    const oldOwnerName = defender.name;
    const wasCapital = to.isCapital;
    const remainingMissiles = to.army.rudal || 0;

    to.ownerId = attacker.id;
    to.isCapital = false;
    to.army = { ...attackingArmy, rudal: Math.floor(remainingMissiles * 0.3) };
    syncProvinceTroops(to);
    to.troopsMovedThisTurn = to.troops;
    const liberatedFromTerror = defender.factionType === 'teroris' && attacker.factionType !== 'teroris';
    if (liberatedFromTerror) {
      to.insurgentKind = null;
      to.insurgencyLevel = 0;
      to.unrest = Math.max(0, (to.unrest || 0) - 35);
      to.stability = Math.min(88, Math.max(62, Math.round(to.stability + 18)));
      attacker.infamy = Math.max(0, (attacker.infamy || 0) - 8);
    } else {
      to.stability = Math.max(38, Math.round(to.stability * 0.58));
      to.unrest = Math.min(85, Math.round((to.unrest || 0) + (attacker.factionType === 'teroris' ? 28 : 14)));
      if (attacker.factionType === 'teroris') {
        to.insurgentKind = 'teroris';
        to.insurgencyLevel = 100;
      } else {
        to.insurgentKind = null;
        to.insurgencyLevel = Math.max(0, (to.insurgencyLevel || 0) - 25);
      }
    }

    if (attacker.isPlayer) {
      state.stats.battlesWon += 1;
      state.stats.provincesConquered += 1;
      state.stats.shipsSunk += defenderShipsLost;
    } else if (defender.isPlayer) {
      state.stats.battlesLost += 1;
      state.stats.shipsSunk += attackerShipsLost;
    }

    // Update War Score, War Exhaustion & Infamy!
    addWarScore(state, attacker.id, defender.id, wasCapital ? 28 : 13 + Math.round(defenderShipsLost * 1.5));
    defender.warExhaustion = Math.min(100, (defender.warExhaustion || 0) + (wasCapital ? 16 : 6));
    attacker.warExhaustion = Math.min(100, (attacker.warExhaustion || 0) + 1.5);
    if (!liberatedFromTerror && to.coreOwnerId !== attacker.id) {
      attacker.infamy = Math.min(100, (attacker.infamy || 0) + (wasCapital ? 6 : 2));
    }

    recalculateNationStats(state);
    const annexed = !defender.alive;
    const report = annexed
      ? liberatedFromTerror
        ? `${oldOwnerName} berhasil ditumpas habis! (-8 Infamy)${samNote}`
        : `Direbut & ${oldOwnerName} dianeksasi! (Sisa kekuatan ${to.troops})${samNote}`
      : liberatedFromTerror
        ? `${to.name} dibebaskan dari teroris! (-8 Infamy)${samNote}`
        : `Menang di ${to.name}! (Sisa ${to.troops})${samNote}`;

    if (attacker.isPlayer || defender.isPlayer || annexed || wasCapital || liberatedFromTerror) {
      pushEvent(
        state,
        liberatedFromTerror
          ? annexed
            ? `KEMENANGAN ANTI-TEROR! ${attacker.name} menumpas tuntas ${oldOwnerName} di ${to.name}!`
            : `${attacker.name} membebaskan ${to.name} dari pendudukan teroris ${oldOwnerName}!`
          : annexed
            ? `${attacker.name} merebut ${to.name} dan menganeksasi seluruh ${oldOwnerName}!`
            : `${attacker.name} menaklukkan ${to.name} dari ${oldOwnerName}!${samNote}`,
        'capture',
        to.id
      );
    }

    return {
      ok: true,
      captured: true,
      annexed,
      declaredWar,
      report,
      fx: {
        id: `${Date.now()}_${Math.random()}`,
        kind: 'battle',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        color: attacker.color,
        label: `Direbut! (${to.troops})`,
        isSea,
        isCapture: true,
        createdAt: performance.now(),
      },
    };
  } else {
    const lossRatio = Math.min(0.86, (atkPower / Math.max(1, defPower)) * 0.78);
    const defShipsLost = applyProportionalLoss(to.army, lossRatio);
    // Keep at least 1 garrison infantry if province survives
    if (calcEffectiveStrength(to.army) === 0) to.army.infanteri = 15;
    syncProvinceTroops(to);

    if (attacker.isPlayer) {
      state.stats.battlesLost += 1;
      state.stats.shipsSunk += defShipsLost;
    } else if (defender.isPlayer) {
      state.stats.battlesWon += 1;
    }

    addWarScore(state, defender.id, attacker.id, 6);
    attacker.warExhaustion = Math.min(100, (attacker.warExhaustion || 0) + 4);
    defender.warExhaustion = Math.min(100, (defender.warExhaustion || 0) + 1.5);

    recalculateNationStats(state);
    if (attacker.isPlayer || defender.isPlayer) {
      pushEvent(
        state,
        `Serangan ${attacker.name} ke ${to.name} (${defender.name}) gagal ditembus.${samNote}`,
        'war',
        to.id
      );
    }
    return {
      ok: true,
      captured: false,
      declaredWar,
      report: `Serangan gagal di ${to.name} (musuh sisa ${to.troops}).${samNote}`,
      fx: {
        id: `${Date.now()}_${Math.random()}`,
        kind: 'battle',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        color: '#dc5b4a',
        label: `Gagal (-${sentStrength})`,
        isSea,
        isCapture: false,
        createdAt: performance.now(),
      },
    };
  }
}

// === RANGED MILITARY OPERATIONS (ARTILLERY, AIRSTRIKE, MISSILE, NAVAL) ===

export function executeRangedStrike(
  state: GameState,
  fromId: string,
  toId: string,
  mode: 'artillery' | 'airstrike' | 'missile' | 'naval',
  autoDeclareWar = true
): MoveResult {
  const from = state.provinces[fromId];
  const to = state.provinces[toId];
  if (!from || !to || from.id === to.id) return { ok: false, reason: 'Target tidak valid.' };
  if (from.ownerId === to.ownerId) return { ok: false, reason: 'Tidak bisa menembak wilayah sendiri.' };
  if (mode !== 'missile' && from.attackedThisTurn) {
    return { ok: false, reason: 'Unit jarak jauh di provinsi ini sudah menembak giliran ini.' };
  }

  const attacker = state.nations[from.ownerId];
  const defender = state.nations[to.ownerId];
  if (!attacker || !defender) return { ok: false };

  const validTargets = getValidRangedTargets(state, fromId, mode);
  if (!validTargets.includes(toId)) {
    const names = {
      artillery: 'Jangkauan artileri hanya provinsi tetangga.',
      airstrike: 'Target di luar jangkauan pesawat tempur.',
      missile: 'Target di luar jangkauan rudal balistik.',
      naval: 'Target harus kota pesisir dalam jangkauan kapal perang.',
    };
    return { ok: false, reason: names[mode] };
  }

  const rel = getRelation(state, attacker.id, defender.id);
  let declaredWar = false;
  if (rel.status !== 'perang') {
    if (autoDeclareWar && rel.truceUntilTurn <= state.turn) {
      performDiplomacy(state, attacker.id, defender.id, 'war');
      declaredWar = true;
    } else {
      return { ok: false, reason: `Harus berperang melawan ${defender.name} dahulu.` };
    }
  }

  const techBonus = 1 + (attacker.tech.militer - 1) * 0.1;

  // 1. ARTILLERY BARRAGE
  if (mode === 'artillery') {
    const count = from.army.artileri;
    const rawDmg = count * 28 * techBonus * (0.85 + Math.random() * 0.3);
    const dmgRatio = Math.min(0.42, rawDmg / Math.max(80, to.troops * 1.1));
    applyProportionalLoss(to.army, dmgRatio);
    syncProvinceTroops(to);
    to.stability = Math.max(20, to.stability - Math.min(10, Math.round(count * 1.5)));
    if (to.buildings.benteng > 0 && count >= 3 && Math.random() < 0.45) {
      to.buildings.benteng -= 1;
    }
    from.attackedThisTurn = true;
    recalculateNationStats(state);
    const report = `Bombardemen artileri (${count} unit) menghantam ${to.name} (-${Math.round(dmgRatio * 100)}% pasukan)!`;
    if (attacker.isPlayer || defender.isPlayer) pushEvent(state, report, 'war', to.id);
    return {
      ok: true,
      declaredWar,
      report,
      fx: {
        id: `${Date.now()}_${Math.random()}`,
        kind: 'artillery',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        color: '#f5a642',
        label: `Artileri -${Math.round(dmgRatio * 100)}%`,
        isSea: false,
        isCapture: false,
        createdAt: performance.now(),
      },
    };
  }

  // 2. AIRSTRIKE (Fighter Jets)
  if (mode === 'airstrike') {
    const jets = from.army.pesawat;
    const samCount = to.army.pertahanan_udara || 0;
    let intercepted = 0;
    if (samCount > 0) {
      const chance = Math.min(0.68, samCount * 0.17);
      intercepted = Math.min(jets, Math.floor(jets * chance + (Math.random() < 0.3 ? 1 : 0)));
      from.army.pesawat = Math.max(0, from.army.pesawat - intercepted);
    }
    const survivingJets = jets - intercepted;
    from.attackedThisTurn = true;
    if (attacker.isPlayer) state.stats.airstrikesFlown += 1;

    if (survivingJets <= 0) {
      syncProvinceTroops(from);
      recalculateNationStats(state);
      const report = `Serangan udara dicegat habis oleh SAM di ${to.name}! (-${intercepted} pesawat)`;
      pushEvent(state, report, 'war', to.id);
      return {
        ok: true,
        declaredWar,
        intercepted: true,
        report,
        fx: {
          id: `${Date.now()}_${Math.random()}`,
          kind: 'intercept',
          fromX: from.x,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          color: '#76c7ff',
          label: `Dicegat SAM!`,
          isSea: false,
          isCapture: false,
          createdAt: performance.now(),
        },
      };
    }

    // Jets hit tanks & artillery especially hard!
    const rawDmg = survivingJets * 46 * techBonus * (0.9 + Math.random() * 0.25);
    const dmgRatio = Math.min(0.55, rawDmg / Math.max(90, to.troops * 1.15));
    const tLoss = Math.min(to.army.tank, Math.ceil(survivingJets * 0.65));
    const aLoss = Math.min(to.army.artileri, Math.ceil(survivingJets * 0.55));
    to.army.tank -= tLoss;
    to.army.artileri -= aLoss;
    applyProportionalLoss(to.army, dmgRatio * 0.65);
    to.stability = Math.max(20, to.stability - Math.min(12, survivingJets * 2));
    syncProvinceTroops(from);
    syncProvinceTroops(to);
    recalculateNationStats(state);

    const report =
      intercepted > 0
        ? `Serangan udara mengenai ${to.name} (-${tLoss} tank, -${aLoss} artileri) · ${intercepted} jet ditembak SAM.`
        : `Serangan udara sukses di ${to.name}! (-${tLoss} tank, -${aLoss} artileri)`;
    if (attacker.isPlayer || defender.isPlayer) pushEvent(state, report, 'war', to.id);
    return {
      ok: true,
      declaredWar,
      report,
      fx: {
        id: `${Date.now()}_${Math.random()}`,
        kind: 'airstrike',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        color: '#6ec4ff',
        label: `Airstrike!`,
        isSea: false,
        isCapture: false,
        createdAt: performance.now(),
      },
    };
  }

  // 3. BALLISTIC MISSILE STRIKE
  if (mode === 'missile') {
    from.army.rudal -= 1;
    if (attacker.isPlayer) state.stats.missilesFired += 1;

    const samCount = to.army.pertahanan_udara || 0;
    const defSamTech = 1 + (defender.tech.fortifikasi - 1) * 0.06;
    const interceptChance = Math.min(0.6, samCount * 0.14 * defSamTech);

    if (samCount > 0 && Math.random() < interceptChance) {
      to.army.pertahanan_udara = Math.max(0, to.army.pertahanan_udara - 1);
      syncProvinceTroops(to);
      recalculateNationStats(state);
      const report = `Rudal balistik dari ${from.name} BERHASIL DICEGAT oleh pertahanan SAM di ${to.name}!`;
      pushEvent(state, report, 'war', to.id);
      return {
        ok: true,
        declaredWar,
        intercepted: true,
        report,
        fx: {
          id: `${Date.now()}_${Math.random()}`,
          kind: 'intercept',
          fromX: from.x,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          color: '#7dd3fc',
          label: `Rudal Dicegat!`,
          isSea: false,
          isCapture: false,
          createdAt: performance.now(),
        },
      };
    }

    // Massive missile impact!
    const dmgRatio = Math.min(0.68, 0.36 + techBonus * 0.08);
    const shipsLost = applyProportionalLoss(to.army, dmgRatio);
    if (attacker.isPlayer) state.stats.shipsSunk += shipsLost;
    const fortDmg = to.buildings.benteng > 0 ? 1 : 0;
    if (fortDmg) to.buildings.benteng -= 1;
    const econLoss = Math.round(to.economy * 0.18);
    to.economy = Math.max(30, to.economy - econLoss);
    to.stability = Math.max(15, to.stability - 20);
    // Strategic missile raises attacker infamy & defender war exhaustion + warScore!
    attacker.infamy = Math.min(100, (attacker.infamy || 0) + 10);
    defender.warExhaustion = Math.min(100, (defender.warExhaustion || 0) + 8);
    addWarScore(state, attacker.id, defender.id, 7);
    syncProvinceTroops(to);
    recalculateNationStats(state);

    const report = `RUDAL MENGHANTAM ${to.name}! (-${Math.round(dmgRatio * 100)}% militer, -${econLoss} ekonomi${fortDmg ? ', benteng hancur -1 Lv' : ''})`;
    pushEvent(state, report, 'war', to.id);
    return {
      ok: true,
      declaredWar,
      report,
      fx: {
        id: `${Date.now()}_${Math.random()}`,
        kind: 'missile',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        color: '#ff6b42',
        label: `BOOM! Rudal`,
        isSea: false,
        isCapture: true,
        createdAt: performance.now(),
      },
    };
  }

  // 4. NAVAL BOMBARDMENT
  const ships = from.army.kapal;
  const rawDmg = ships * 38 * techBonus * (0.9 + Math.random() * 0.25);
  const dmgRatio = Math.min(0.45, rawDmg / Math.max(90, to.troops * 1.15));
  const defShipsSunk = Math.min(to.army.kapal || 0, Math.max(0, Math.round(ships * 0.35)));
  if (defShipsSunk > 0) to.army.kapal -= defShipsSunk;
  applyProportionalLoss(to.army, dmgRatio * 0.75);
  to.economy = Math.max(30, Math.round(to.economy * 0.94));
  to.stability = Math.max(20, to.stability - 8);
  from.attackedThisTurn = true;
  if (attacker.isPlayer) state.stats.shipsSunk += defShipsSunk;
  syncProvinceTroops(to);
  recalculateNationStats(state);

  const report =
    defShipsSunk > 0
      ? `Armada menembaki ${to.name}! (-${defShipsSunk} kapal musuh & -${Math.round(dmgRatio * 100)}% pasukan)`
      : `Armada laut memborbardir pesisir ${to.name}! (-${Math.round(dmgRatio * 100)}% pasukan)`;
  if (attacker.isPlayer || defender.isPlayer) pushEvent(state, report, 'war', to.id);
  return {
    ok: true,
    declaredWar,
    report,
    fx: {
      id: `${Date.now()}_${Math.random()}`,
      kind: 'naval',
      fromX: from.x,
      fromY: from.y,
      toX: to.x,
      toY: to.y,
      color: '#4ea8de',
      label: `Tembakan Armada`,
      isSea: true,
      isCapture: false,
      createdAt: performance.now(),
    },
  };
}

// === GRANDMASTER AI SIMULATION (STRATEGIC DIPLOMACY, ECONOMY, COMBINED-ARMS & TACTICS) ===

function runAiForNation(state: GameState, nation: Nation, battleFxOut: PendingBattleFx[]): void {
  if (!nation.alive || nation.isPlayer) return;

  const owned = _aiOwnedCache
    ? (_aiOwnedCache.get(nation.id) || []).filter((p) => p.ownerId === nation.id)
    : Object.values(state.provinces).filter((p) => p.ownerId === nation.id);
  if (owned.length === 0) return;

  const activeEnemies = getNationActiveEnemies(state, nation.id);
  const atWar = activeEnemies.length > 0;
  const netIncome = nation.totalIncome - nation.totalUpkeep;
  const inDeficit = netIncome < -10 || nation.treasury < 0;

  const borderProvs = owned.filter((p) =>
    p.neighbors.some((nid) => state.provinces[nid]?.ownerId !== nation.id)
  );
  const warFrontProvs = atWar
    ? owned.filter((p) =>
        p.neighbors.some((nid) => {
          const o = state.provinces[nid]?.ownerId;
          return o && activeEnemies.includes(o);
        })
      )
    : [];
  const interiorProvs = owned.filter(
    (p) => !p.neighbors.some((nid) => state.provinces[nid]?.ownerId !== nation.id)
  );

  // Measure neighbor threat for every border province
  const threatMap = new Map<string, number>();
  for (const p of borderProvs) {
    let threat = 0;
    for (const nid of p.neighbors) {
      const nb = state.provinces[nid];
      if (!nb || nb.ownerId === nation.id) continue;
      const isEnemy = activeEnemies.includes(nb.ownerId);
      const rel = getRelation(state, nation.id, nb.ownerId);
      const weight = isEnemy ? 1.8 : rel.status === 'aliansi' || rel.status === 'pakta' ? 0.15 : 0.7;
      threat += nb.troops * weight;
    }
    threatMap.set(p.id, threat);
  }
  const threatenedBorders = [...borderProvs].sort(
    (a, b) => (threatMap.get(b.id) || 0) - (threatMap.get(a.id) || 0)
  );
  const capital = state.provinces[nation.capitalProvinceId] || owned[0];

  // Collect neighboring nations
  const neighborIds = new Set<string>();
  for (const p of borderProvs) {
    for (const nid of p.neighbors) {
      const oId = state.provinces[nid]?.ownerId;
      if (oId && oId !== nation.id && state.nations[oId]?.alive) {
        neighborIds.add(oId);
      }
    }
  }

  // 1. SMART TECH RESEARCH (Situational priorities!)
  const techPriority: TechType[] = atWar
    ? nation.tech.militer < 2
      ? ['militer', 'fortifikasi', 'pajak', 'industri', 'riset', 'populasi']
      : ['militer', 'fortifikasi', 'industri', 'pajak', 'populasi', 'riset']
    : inDeficit
      ? ['pajak', 'industri', 'riset', 'populasi', 'militer', 'fortifikasi']
      : nation.tech.militer < 2 && Math.random() < 0.55
        ? ['militer', 'pajak', 'industri', 'riset', 'fortifikasi', 'populasi']
        : ['riset', 'pajak', 'industri', 'militer', 'fortifikasi', 'populasi'];

  for (const t of techPriority) {
    if (nation.tech[t] < 10 && nation.researchPoints >= getTechCost(t, nation.tech[t])) {
      researchTech(state, nation.id, t);
      break;
    }
  }

  // 2. SMART DIPLOMACY: Peace, Common-Enemy Alliances, Deterrence Pacts
  // 2a. Peace evaluation when losing, broke, or overextended
  for (const enemyId of activeEnemies) {
    const enemy = state.nations[enemyId];
    if (!enemy || !enemy.alive) continue;
    const rel = getRelation(state, nation.id, enemyId);
    const warTurns = state.turn - (rel.warStartTurn ?? state.turn);
    const powerRatio = nation.totalTroops / Math.max(1, enemy.totalTroops);
    const wantsPeace =
      (powerRatio < 0.55 && warTurns >= 3) ||
      (activeEnemies.length >= 2 && powerRatio < 0.95 && warTurns >= 4) ||
      (nation.treasury < -60 && warTurns >= 4) ||
      (warTurns >= 14 && powerRatio < 1.15);

    if (wantsPeace) {
      if (enemy.isPlayer) {
        // Player gets notified via event & AI will accept if player offers peace too
        if (Math.random() < 0.25 && warTurns >= 6) {
          pushEvent(state, `${nation.name} mengisyaratkan siap berunding damai.`, 'peace');
        }
      } else {
        performDiplomacy(state, nation.id, enemyId, 'peace', true);
      }
    }
  }

  // 2b. Coalition diplomacy: seek pacts/alliances against common enemies or threatening superpowers
  if (state.turn >= 2 && nation.diplomacyPoints >= 15 && Math.random() < 0.22) {
    const myAllies = getNationAllies(state, nation.id);
    if (myAllies.length < 2) {
      const candidates = Array.from(neighborIds)
        .map((id) => state.nations[id])
        .filter((o) => {
          if (!o || !o.alive || o.isPlayer) return false;
          const r = getRelation(state, nation.id, o.id);
          return r.status !== 'perang' && r.status !== 'aliansi';
        });

      for (const cand of candidates) {
        const candEnemies = getNationActiveEnemies(state, cand.id);
        const sharesEnemy = activeEnemies.some((e) => candEnemies.includes(e));
        const r = getRelation(state, nation.id, cand.id);
        const ideo = getIdeologyAffinity(nation.ideology, cand.ideology);
        if (sharesEnemy || (ideo >= 10 && cand.totalTroops >= nation.totalTroops * 0.45)) {
          if (r.status === 'netral' && r.score < 20) {
            performDiplomacy(state, nation.id, cand.id, 'improve');
          } else if (r.status === 'netral' && r.score >= 10) {
            performDiplomacy(state, nation.id, cand.id, 'pact');
          } else if (r.status === 'pakta' && r.score >= 55 && (r.trust ?? 0) >= 15) {
            performDiplomacy(state, nation.id, cand.id, 'alliance');
          }
          break;
        }
      }
    }
  }

  // 3. STABILIZE RESTLESS PROVINCES (lowest stability first!)
  const mostUnstable = [...owned]
    .filter((p) => p.stability < 62)
    .sort((a, b) => a.stability - b.stability)[0];
  if (mostUnstable && nation.treasury >= 95) {
    stabilizeProvince(state, mostUnstable.id);
  }

  // 4. SMART ECONOMIC & DEFENSIVE BUILDING (right building in right province!)
  if (nation.treasury > 210 && (!inDeficit || !atWar)) {
    let built = false;
    // Build fort on highest-threat border or capital during war
    if (atWar && threatenedBorders.length > 0) {
      const fTarget = threatenedBorders[0];
      if (fTarget.buildings.benteng < 4 && nation.treasury >= getBuildingCost('benteng', fTarget.buildings.benteng) + 80) {
        built = constructBuilding(state, fTarget.id, 'benteng').ok;
      }
    }
    if (!built) {
      // Economy/factory in strongest economic hub
      const econHub = [...owned].sort((a, b) => b.economy - a.economy)[0];
      if (econHub && econHub.buildings.pabrik < 4 && nation.treasury >= getBuildingCost('pabrik', econHub.buildings.pabrik) + 110) {
        built = constructBuilding(state, econHub.id, 'pabrik').ok;
      }
    }
    if (!built && Math.random() < 0.45) {
      const coastHub = owned.find((p) => p.isCoastal && p.buildings.pelabuhan < 3);
      if (coastHub && nation.treasury >= getBuildingCost('pelabuhan', coastHub.buildings.pelabuhan) + 150) {
        built = constructBuilding(state, coastHub.id, 'pelabuhan').ok;
      } else if (capital.buildings.universitas < 4 && nation.treasury >= getBuildingCost('universitas', capital.buildings.universitas) + 160) {
        built = constructBuilding(state, capital.id, 'universitas').ok;
      } else if (capital.buildings.kota < 4 && nation.treasury >= getBuildingCost('kota', capital.buildings.kota) + 160) {
        built = constructBuilding(state, capital.id, 'kota').ok;
      }
    }
    // Excess treasury -> invest in capital/best economy province
    if (!built && !atWar && nation.treasury > 550) {
      const topEcon = [...owned].sort((a, b) => b.development - a.development)[0];
      if (topEcon) investProvince(state, topEcon.id);
    }
  }

  // 5. SMART COMBINED-ARMS MILITARY PRODUCTION
  const recruitmentPool = warFrontProvs.length > 0 ? warFrontProvs : threatenedBorders.length > 0 ? threatenedBorders : owned;
  const maxAllowedMilitary = nation.totalEconomy * (atWar ? 1.05 : 0.48);
  const needMilitary = atWar || nation.totalTroops < maxAllowedMilitary;

  if (needMilitary && nation.treasury > 65 && (!inDeficit || atWar)) {
    const targetProv = [...recruitmentPool].sort(
      (a, b) => (threatMap.get(b.id) || 0) - a.troops - ((threatMap.get(a.id) || 0) - a.troops)
    )[0];

    if (targetProv) {
      // Check SAM coverage on capital & frontline
      if (
        nation.tech.fortifikasi >= 1 &&
        (capital.army.pertahanan_udara || 0) < 2 &&
        nation.treasury >= UNIT_CATALOG.pertahanan_udara.cost + 80
      ) {
        recruitUnit(state, capital.id, 'pertahanan_udara', 1);
      } else if (
        atWar &&
        nation.tech.militer >= 2 &&
        (nation.totalArmy.rudal || 0) < 2 &&
        nation.treasury >= UNIT_CATALOG.rudal.cost + 120
      ) {
        recruitUnit(state, capital.id, 'rudal', 1);
      } else if (
        atWar &&
        nation.tech.militer >= 2 &&
        (targetProv.army.pesawat || 0) < 2 &&
        nation.treasury >= UNIT_CATALOG.pesawat.cost + 80
      ) {
        recruitUnit(state, targetProv.id, 'pesawat', 1);
      } else if (
        targetProv.isCoastal &&
        (targetProv.army.kapal || 0) < 2 &&
        nation.treasury >= UNIT_CATALOG.kapal.cost + 70
      ) {
        recruitUnit(state, targetProv.id, 'kapal', 1);
      } else if (
        nation.tech.militer >= 1 &&
        (targetProv.army.artileri || 0) < 3 &&
        targetProv.neighbors.some((nid) => (state.provinces[nid]?.buildings.benteng || 0) > 0 && state.provinces[nid]?.ownerId !== nation.id) &&
        nation.treasury >= UNIT_CATALOG.artileri.cost + 50
      ) {
        recruitUnit(state, targetProv.id, 'artileri', 1);
      } else if (
        targetProv.buildings.pabrik >= 1 &&
        (targetProv.army.tank || 0) < 4 &&
        nation.treasury >= UNIT_CATALOG.tank.cost + 45
      ) {
        recruitUnit(state, targetProv.id, 'tank', atWar ? 2 : 1);
      } else {
        const budget = atWar ? nation.treasury * 0.42 : nation.treasury * 0.25;
        const rec = Math.min(
          getMaxRecruitable(targetProv),
          Math.floor(budget / UNIT_CATALOG.infanteri.cost)
        );
        if (rec >= 25) recruitUnit(state, targetProv.id, 'infanteri', rec);
      }
    }
  }

  // 6. SMART REINFORCEMENT: Interior provinces march troops to threatened frontlines!
  const reinforceTarget = warFrontProvs[0] || threatenedBorders[0];
  if (reinforceTarget) {
    let moves = 0;
    for (const ip of interiorProvs) {
      if (moves >= 2) break;
      const avail = getAvailableTroopsToMove(ip);
      if (avail < 90) continue;
      // Pick neighbor closer to the target province (greedy Manhattan distance)
      const bestStep = ip.neighbors
        .map((nid) => state.provinces[nid])
        .filter((nb): nb is Province => Boolean(nb && nb.ownerId === nation.id))
        .sort(
          (a, b) =>
            Math.hypot(a.x - reinforceTarget.x, a.y - reinforceTarget.y) -
            Math.hypot(b.x - reinforceTarget.x, b.y - reinforceTarget.y)
        )[0];
      if (
        bestStep &&
        Math.hypot(bestStep.x - reinforceTarget.x, bestStep.y - reinforceTarget.y) <
          Math.hypot(ip.x - reinforceTarget.x, ip.y - reinforceTarget.y)
      ) {
        moveOrAttack(state, ip.id, bestStep.id, avail, false, 0.72);
        moves += 1;
      }
    }
  }

  // 7. SEQUENCED TACTICAL WARFARE (Artillery -> Airstrike -> Naval -> Missile -> Ground Assault!)
  if (atWar) {
    // 7a. Artillery softens fortified / high-troop adjacent enemy provinces first!
    for (const p of warFrontProvs) {
      if (p.army.artileri <= 0 || p.attackedThisTurn) continue;
      const artTargets = getValidRangedTargets(state, p.id, 'artillery')
        .map((id) => state.provinces[id])
        .filter((t): t is Province => Boolean(t && activeEnemies.includes(t.ownerId)))
        .sort((a, b) => b.buildings.benteng * 120 + b.troops - (a.buildings.benteng * 120 + a.troops));
      if (artTargets.length > 0) {
        const res = executeRangedStrike(state, p.id, artTargets[0].id, 'artillery', false);
        if (res.ok && res.fx && state.provinces[artTargets[0].id]?.ownerId === state.playerNationId) {
          battleFxOut.push(res.fx);
        }
      }
    }

    // 7b. Airstrikes prioritize enemy tanks/artillery & lowest SAM coverage!
    const airBase = owned.find((p) => p.army.pesawat > 0 && !p.attackedThisTurn);
    if (airBase) {
      const airTargets = getValidRangedTargets(state, airBase.id, 'airstrike')
        .map((id) => state.provinces[id])
        .filter((t): t is Province => Boolean(t && activeEnemies.includes(t.ownerId)))
        .sort((a, b) => {
          const valA = a.army.tank * 60 + a.army.artileri * 50 + a.troops * 0.2 - a.army.pertahanan_udara * 110;
          const valB = b.army.tank * 60 + b.army.artileri * 50 + b.troops * 0.2 - b.army.pertahanan_udara * 110;
          return valB - valA;
        });
      if (airTargets.length > 0 && airTargets[0].army.pertahanan_udara <= airBase.army.pesawat * 1.5) {
        const res = executeRangedStrike(state, airBase.id, airTargets[0].id, 'airstrike', false);
        if (res.ok && res.fx && (airTargets[0].ownerId === state.playerNationId || res.intercepted)) {
          battleFxOut.push(res.fx);
        }
      }
    }

    // 7c. Naval bombardment on enemy coastal cities
    const navalBase = owned.find((p) => p.isCoastal && p.army.kapal > 0 && !p.attackedThisTurn);
    if (navalBase) {
      const navalTargets = getValidRangedTargets(state, navalBase.id, 'naval')
        .map((id) => state.provinces[id])
        .filter((t): t is Province => Boolean(t && activeEnemies.includes(t.ownerId)))
        .sort((a, b) => b.army.kapal * 120 + b.troops - (a.army.kapal * 120 + a.troops));
      if (navalTargets.length > 0) {
        const res = executeRangedStrike(state, navalBase.id, navalTargets[0].id, 'naval', false);
        if (res.ok && res.fx && navalTargets[0].ownerId === state.playerNationId) {
          battleFxOut.push(res.fx);
        }
      }
    }

    // 7d. Ballistic missiles hit enemy capitals, rich cities, or giant stacks (avoid heavy SAM!)
    const launcher = owned.find((p) => p.army.rudal > 0);
    if (launcher && Math.random() < 0.55) {
      const mTargets = getValidRangedTargets(state, launcher.id, 'missile')
        .map((id) => state.provinces[id])
        .filter((t): t is Province => Boolean(t && activeEnemies.includes(t.ownerId)))
        .sort((a, b) => {
          const valA = (a.isCapital ? 500 : 0) + a.economy * 1.2 + a.troops * 0.5 - a.army.pertahanan_udara * 180;
          const valB = (b.isCapital ? 500 : 0) + b.economy * 1.2 + b.troops * 0.5 - b.army.pertahanan_udara * 180;
          return valB - valA;
        });
      if (mTargets.length > 0 && (mTargets[0].troops >= 180 || mTargets[0].isCapital)) {
        const res = executeRangedStrike(state, launcher.id, mTargets[0].id, 'missile', false);
        if (res.ok && res.fx) battleFxOut.push(res.fx);
      }
    }

    // 7e. Smart ground & amphibious assaults (Capital > Easy Capture > High Economy!)
    let attacksLeft = 3;
    for (const p of warFrontProvs) {
      if (attacksLeft <= 0) break;
      const avail = getAvailableTroopsToMove(p);
      if (avail < 55) continue;

      const targets = p.neighbors
        .map((nid) => state.provinces[nid])
        .filter((t): t is Province => Boolean(t && activeEnemies.includes(t.ownerId)))
        .map((target) => {
          const def = state.nations[target.ownerId];
          const isSea = p.seaNeighbors.includes(target.id);
          const atkEst = calcArmyAttackPower(p.army, target, nation, isSea) * 0.88;
          const defEst = calcArmyDefensePower(target, def, p.army.artileri);
          const winRatio = atkEst / Math.max(1, defEst);
          const strategicVal =
            (target.isCapital ? 300 : 0) +
            (target.resourceType === 'langka' ? 160 : target.resourceType === 'minyak' ? 120 : target.resourceType === 'besi' ? 90 : 30) +
            target.economy * 0.6 +
            (winRatio >= 1.6 ? 120 : 0) -
            target.buildings.benteng * 35;
          return { target, def, winRatio, strategicVal };
        })
        .filter((x) => x.winRatio >= 1.12)
        .sort((a, b) => b.strategicVal - a.strategicVal);

      if (targets.length > 0) {
        const best = targets[0];
        const sendRatio = best.winRatio >= 1.9 ? 0.68 : 0.84;
        const res = moveOrAttack(state, p.id, best.target.id, avail, false, sendRatio);
        if (res.ok && res.fx && (best.def?.isPlayer || res.captured)) {
          battleFxOut.push(res.fx);
        }
        attacksLeft -= 1;
      }
    }
  } else if (state.turn > 4 && !inDeficit && nation.treasury > 120 && Math.random() < nation.aggression * 0.045) {
    // 8. OPPORTUNISTIC WAR DECLARATION (Respects alliances, pacts, truces & defender's allies!)
    const candidates = Array.from(neighborIds)
      .map((id) => state.nations[id])
      .filter((other): other is Nation => {
        if (!other || !other.alive) return false;
        const rel = getRelation(state, nation.id, other.id);
        if (rel.status === 'aliansi' || rel.status === 'pakta' || rel.status === 'perang') return false;
        if (rel.truceUntilTurn > state.turn) return false;
        if (rel.score >= 30) return false; // won't blindly backstab a friend!
        if (other.isPlayer && state.turn < 7) return false;
        // Count target's strongest ally as deterrence!
        const theirAllies = getNationAllies(state, other.id).map((aid) => state.nations[aid]).filter(Boolean);
        const allyDeter = theirAllies.reduce((sum, al) => sum + al.totalTroops * 0.55, 0);
        const targetDistracted = getNationActiveEnemies(state, other.id).length > 0 ? 0.72 : 1.0;
        const effectiveEnemy = (other.totalTroops + allyDeter) * targetDistracted;
        return nation.totalTroops > effectiveEnemy * 1.35;
      })
      .sort((a, b) => a.totalTroops - b.totalTroops);

    if (candidates.length > 0) {
      performDiplomacy(state, nation.id, candidates[0].id, 'war');
    }
  }

  // 9. SMART AI RESOURCE TRADING, MARKET & SANCTIONS (skip for terrorist factions!)
  if (nation.factionType !== 'teroris') {
    for (const rt of RESOURCE_ORDER) {
      const netR = (nation.resourceIncome[rt] || 0) - (nation.resourceUpkeep[rt] || 0);
      if ((nation.resources[rt] || 0) < 8 && netR < 0 && nation.treasury > 180) {
        buyResource(state, nation.id, rt, 6);
        break;
      }
      if ((nation.resources[rt] || 0) > 120 && nation.treasury < 150) {
        sellResource(state, nation.id, rt, 15);
        break;
      }
    }
    // AI signs bilateral trade deals with friendly nations OR embargoes high-infamy aggressors!
    if (Math.random() < 0.14 && nation.diplomacyPoints >= 12) {
      const highInfamyRival = Array.from(neighborIds)
        .map((id) => state.nations[id])
        .find((o) => o && o.alive && (o.infamy || 0) >= 38 && !getRelation(state, nation.id, o.id).embargoBy?.includes(nation.id));
      if (highInfamyRival && getRelation(state, nation.id, highInfamyRival.id).status !== 'aliansi') {
        performDiplomacy(state, nation.id, highInfamyRival.id, 'embargo');
      } else {
        const tradeFriend = Array.from(neighborIds)
          .map((id) => state.nations[id])
          .find((o) => {
            if (!o || !o.alive || o.isPlayer || o.factionType === 'teroris') return false;
            const r = getRelation(state, nation.id, o.id);
            return r.status !== 'perang' && !r.tradeActive && r.score >= 12 && !r.embargoBy?.length;
          });
        if (tradeFriend) performDiplomacy(state, nation.id, tradeFriend.id, 'trade');
      }
    }
  }

  // 10. SMART AI CITIZEN POLICY & WELFARE TUNING
  const pol = nation.policies || getDefaultCitizenPolicy(nation.ideology);
  const cStats = nation.citizens;
  if (cStats) {
    const atWar = getNationActiveEnemies(state, nation.id).length > 0;
    const foodLow = (nation.resources.pangan || 0) < 12 || nation.shortages.includes('pangan');
    if (cStats.unrest >= 52 || cStats.approval < 42) {
      pol.taxRate = 'rendah';
      pol.welfareLevel = nation.treasury > 140 ? 'sejahtera' : 'standar';
      if (foodLow) pol.rationLevel = 'hemat';
      else pol.rationLevel = 'melimpah';
      if (nation.treasury > getSocialProgramCost(nation, 'subsidi_pangan') + 90) {
        runSocialProgram(state, nation.id, foodLow ? 'subsidi_pangan' : 'festival_rakyat');
      }
    } else if (atWar) {
      pol.conscription = nation.totalTroops < 500 ? 'wajib' : 'terbatas';
      pol.taxRate = nation.treasury < 120 ? 'tinggi' : 'normal';
      pol.rationLevel = foodLow ? 'hemat' : 'normal';
    } else {
      pol.conscription = 'sukarela';
      pol.taxRate = nation.treasury < 80 ? 'tinggi' : nation.treasury > 600 ? 'rendah' : 'normal';
      pol.rationLevel = foodLow ? 'hemat' : 'normal';
      pol.welfareLevel = nation.treasury > 260 ? 'sejahtera' : 'standar';
    }
    nation.policies = pol;
  }
}

export function endTurn(state: GameState): { battleFx: PendingBattleFx[] } {
  const battleFx: PendingBattleFx[] = [];

  state.turn += 1;
  state.month += 1;
  if (state.month > 12) {
    state.month = 1;
    state.year += 1;
  }

  // Passive trust growth for honored pacts, trade deals & alliances!
  let globalWars = 0;
  for (const rel of Object.values(state.relations)) {
    if (rel.status === 'perang') globalWars += 1;
    if (rel.status === 'aliansi') {
      rel.trust = Math.min(100, (rel.trust ?? 0) + 2);
      rel.score = Math.min(100, rel.score + 1);
    } else if (rel.status === 'pakta') {
      rel.trust = Math.min(100, (rel.trust ?? 0) + 1);
    }
    if (rel.tradeActive && rel.status !== 'perang') {
      rel.trust = Math.min(100, (rel.trust ?? 0) + 1);
    }
  }

  // Update dynamic Global Resource Prices based on global wars & demand!
  const prevPrices = state.globalPrices || createBaseMarketPrices();
  const warPremium = 1 + Math.min(0.65, globalWars * 0.045);
  state.globalPrices = {
    minyak: Math.round(RESOURCE_CATALOG.minyak.basePrice * warPremium * (0.94 + Math.random() * 0.12)),
    besi: Math.round(RESOURCE_CATALOG.besi.basePrice * (1 + Math.min(0.5, globalWars * 0.032)) * (0.95 + Math.random() * 0.1)),
    pangan: Math.round(RESOURCE_CATALOG.pangan.basePrice * (0.94 + Math.random() * 0.12)),
    langka: Math.round(RESOURCE_CATALOG.langka.basePrice * (1 + Math.min(0.55, globalWars * 0.038)) * (0.95 + Math.random() * 0.12)),
  };
  void prevPrices;

  recalculateNationStats(state);
  const warCounts = new Map<string, number>();
  for (const [key, rel] of Object.entries(state.relations)) {
    if (rel.status === 'perang') {
      const sep = key.indexOf('|');
      if (sep > 0) {
        const a = key.slice(0, sep);
        const b = key.slice(sep + 1);
        if (!state.nations[a]?.alive || !state.nations[b]?.alive) continue;
        warCounts.set(a, (warCounts.get(a) || 0) + 1);
        warCounts.set(b, (warCounts.get(b) || 0) + 1);
      }
    }
  }
  for (const n of Object.values(state.nations)) {
    if (!n.alive) continue;
    const net = n.totalIncome - n.totalUpkeep;
    n.treasury = Math.max(-250, Math.round(n.treasury + net));
    n.researchPoints = Math.round((n.researchPoints + n.totalResearch) * 10) / 10;
    n.diplomacyPoints = Math.min(100, n.diplomacyPoints + 12);

    // Apply net Strategic Resource flows!
    for (const rt of RESOURCE_ORDER) {
      const delta = (n.resourceIncome[rt] || 0) - (n.resourceUpkeep[rt] || 0);
      n.resources[rt] = Math.max(0, Math.min(9999, Math.round(((n.resources[rt] || 0) + delta) * 10) / 10));
    }

    // Update War Exhaustion & Infamy!
    const warsCount = warCounts.get(n.id) || 0;
    if (warsCount > 0) {
      const exGain = warsCount * 2.2 + (n.shortages.length > 0 ? 2.5 : 0);
      n.warExhaustion = Math.min(100, Math.round(((n.warExhaustion || 0) + exGain) * 10) / 10);
      n.infamy = Math.max(0, Math.round(((n.infamy || 0) - 0.5) * 10) / 10);
    } else {
      n.warExhaustion = Math.max(0, Math.round(((n.warExhaustion || 0) - 4) * 10) / 10);
      n.infamy = Math.max(0, Math.round(((n.infamy || 0) - 2) * 10) / 10);
    }

    if (n.isPlayer && n.shortages.length > 0) {
      pushEvent(
        state,
        `KRISIS SUMBER DAYA: Kekurangan ${n.shortages.map((s) => RESOURCE_CATALOG[s].shortName).join(', ')}! Beli di Pasar Global atau buka Dagang.`,
        'war'
      );
    }
  }

  for (const p of Object.values(state.provinces)) {
    const n = state.nations[p.ownerId];
    if (!n) continue;
    p.troopsMovedThisTurn = 0;
    p.attackedThisTurn = false;

    const popTech = 1 + (n.tech.populasi - 1) * 0.1;
    const growthMod = n.citizens?.popGrowthMod ?? 1.0;
    const growth = (0.008 + p.buildings.pertanian * 0.004 + p.buildings.kota * 0.002) * growthMod;
    p.population = Math.round(p.population * (1 + growth * popTech));
    const prodMod = n.citizens?.productivity ?? 1.0;
    p.economy = Math.round(p.economy + (1 + p.buildings.pabrik * 2.5 + p.buildings.pelabuhan * 1.5) * prodMod);

    const approval = n.citizens?.approval ?? 70;
    const targetStab =
      82 * IDEOLOGY_META[n.ideology].stabMod -
      (n.warExhaustion || 0) * 0.25 +
      (approval - 60) * 0.22;
    if (p.stability < targetStab) {
      p.stability = Math.min(100, Math.round(p.stability + 2.5));
    } else if (approval < 42 && p.stability > 20) {
      p.stability = Math.max(12, Math.round(p.stability - 2.2));
    }
    if (n.shortages.includes('pangan')) {
      p.stability = Math.max(15, p.stability - 2);
    }
    if ((n.warExhaustion || 0) >= 50) {
      p.stability = Math.max(15, p.stability - 1);
    }

    // Local Unrest & Terrorist/Rebel Cell evolution!
    let localUnrest = p.unrest || 0;
    let insLevel = p.insurgencyLevel || 0;
    const nearTerror = p.neighbors.some((nid) => state.nations[state.provinces[nid]?.ownerId]?.factionType === 'teroris');

    if (n.factionType === 'teroris') {
      // Spread destabilization into bordering peaceful provinces!
      for (const nid of p.neighbors) {
        const nb = state.provinces[nid];
        if (!nb || nb.ownerId === n.id) continue;
        nb.unrest = Math.min(100, Math.round(((nb.unrest || 0) + 4) * 10) / 10);
        nb.insurgencyLevel = Math.min(100, Math.round(((nb.insurgencyLevel || 0) + 5) * 10) / 10);
      }
      localUnrest = Math.max(20, localUnrest - 2);
      insLevel = 100;
    } else if (approval >= 62 && p.stability >= 65 && !n.shortages.includes('pangan') && !nearTerror) {
      localUnrest = Math.max(0, localUnrest - 5);
      insLevel = Math.max(0, insLevel - 6);
    } else {
      const gain =
        Math.max(0, (52 - approval) * 0.18) +
        (p.stability < 45 ? 4 : p.stability < 60 ? 1.5 : 0) +
        (n.shortages.includes('pangan') ? 4.5 : 0) +
        (p.ownerId !== p.coreOwnerId ? 2 : 0) +
        ((n.warExhaustion || 0) >= 55 ? 2 : 0) +
        (nearTerror ? 3.5 : 0);
      localUnrest = Math.min(100, Math.round((localUnrest + gain) * 10) / 10);
      const insGain =
        (localUnrest >= 50 ? 5.5 : 0) +
        (p.stability < 45 ? 4 : 0) +
        (nearTerror ? 4.5 : 0) +
        (p.troops < 60 && p.ownerId !== p.coreOwnerId ? 3 : 0);
      insLevel = Math.min(100, Math.round((insLevel + insGain) * 10) / 10);
    }
    p.unrest = localUnrest;
    p.insurgencyLevel = insLevel;

    // Trigger real Breakaway Separatist States, Terrorist Takeovers, or Riots!
    if (n.factionType !== 'teroris' && !p.isCapital && n.totalProvinces >= 2) {
      if (insLevel >= 88 && p.troops < 130 && Math.random() < 0.42) {
        // Militant / Terrorist takeover!
        spawnBreakawayNation(state, p, 'teroris', n);
        continue;
      } else if (localUnrest >= 78 && Math.random() < 0.34) {
        if (p.ownerId !== p.coreOwnerId && state.nations[p.coreOwnerId] && state.nations[p.coreOwnerId].alive && p.troops < 100) {
          // Liberate occupied province back to homeland!
          const oldOwnerName = n.name;
          p.ownerId = p.coreOwnerId;
          p.stability = 65;
          p.unrest = 18;
          p.insurgencyLevel = 0;
          p.insurgentKind = null;
          p.army.infanteri = Math.max(40, p.army.infanteri + 55);
          syncProvinceTroops(p);
          pushEvent(
            state,
            `PEMBERONTAKAN! Warga ${p.name} memisahkan diri dari ${oldOwnerName} dan kembali ke ${state.nations[p.coreOwnerId].name}!`,
            'war',
            p.id
          );
        } else if (p.troops < 120) {
          // Citizens rebel and FOUND A BRAND-NEW INDEPENDENT SEPARATIST COUNTRY!
          spawnBreakawayNation(state, p, 'separatis', n);
          continue;
        }
      }
    }

    if (n.factionType !== 'teroris' && localUnrest >= 76 && Math.random() < 0.25) {
      // Worker strike / civil riot damages local economy & garrison
      p.economy = Math.max(40, Math.round(p.economy * 0.92));
      p.army.infanteri = Math.max(10, Math.round(p.army.infanteri * 0.93));
      p.unrest = Math.max(35, localUnrest - 22);
      syncProvinceTroops(p);
      if (n.isPlayer) {
        pushEvent(
          state,
          `MOGOK & KERUSUHAN di ${p.name}! Kebutuhan rakyat tidak terpenuhi — ekonomi & pasukan terdampak.`,
          'war',
          p.id
        );
      }
    }

    if (n.treasury < -80 && p.army.infanteri > 20) {
      p.army.infanteri = Math.max(15, Math.round(p.army.infanteri * 0.94));
      syncProvinceTroops(p);
    }
  }

  // Ambient global flashpoint after turn 5: ensure war-torn unstable regions can spawn rebel/terrorist uprisings
  if (state.turn >= 5 && Math.random() < 0.12) {
    const volatile = Object.values(state.provinces).filter((p) => {
      const ow = state.nations[p.ownerId];
      return ow && ow.alive && ow.factionType !== 'teroris' && !p.isCapital && ow.totalProvinces >= 3 && (p.stability < 68 || (ow.warExhaustion || 0) >= 12 || (p.unrest || 0) >= 35);
    });
    if (volatile.length > 0) {
      const pick = volatile[Math.floor(Math.random() * volatile.length)];
      const ow = state.nations[pick.ownerId];
      if (ow) {
        pick.unrest = Math.min(100, (pick.unrest || 0) + 18);
        pick.insurgencyLevel = Math.min(100, (pick.insurgencyLevel || 0) + 22);
        if (pick.insurgencyLevel >= 72 && Math.random() < 0.45) {
          spawnBreakawayNation(state, pick, Math.random() < 0.5 ? 'teroris' : 'separatis', ow);
        }
      }
    }
  }

  // Batch AI turns with deferred stats recalculation + pre-grouped province map (~50-100x faster on Redmi A2!)
  const aiNations = Object.values(state.nations).filter((n) => n.alive && !n.isPlayer);
  _aiOwnedCache = new Map<string, Province[]>();
  for (const p of Object.values(state.provinces)) {
    let list = _aiOwnedCache.get(p.ownerId);
    if (!list) {
      list = [];
      _aiOwnedCache.set(p.ownerId, list);
    }
    list.push(p);
  }
  _deferRecalc = true;
  try {
    for (const n of aiNations) {
      runAiForNation(state, n, battleFx);
    }
  } finally {
    _deferRecalc = false;
    _aiOwnedCache = null;
  }

  // Run integrated living citizen welfare BEFORE governance so Mayors & Governors react to real crises!
  if (state.nations[state.playerNationId]?.alive) {
    runWelfareTurn(state, state.playerNationId);
    runGovernanceTurn(state, state.playerNationId);
  }

  recalculateNationStats(state);

  const player = state.nations[state.playerNationId];
  if (player && !player.alive) {
    state.phase = 'DEFEAT';
    state.winnerId = null;
    state.victoryReason = 'Seluruh wilayah negara Anda telah jatuh ke tangan kekuatan asing.';
  } else if (player && !state.sandboxContinued) {
    const totalProvs = Object.keys(state.provinces).length;
    const totalWorldEcon = Object.values(state.nations).reduce((s, n) => s + n.totalEconomy, 0);
    const provShare = player.totalProvinces / Math.max(1, totalProvs);
    const econShare = player.totalEconomy / Math.max(1, totalWorldEcon);
    if (provShare >= 0.45) {
      state.phase = 'VICTORY';
      state.winnerId = player.id;
      state.victoryReason = `Dominasi Teritorial! Anda menguasai ${Math.round(provShare * 100)}% provinsi dunia.`;
    } else if (econShare >= 0.42) {
      state.phase = 'VICTORY';
      state.winnerId = player.id;
      state.victoryReason = `Hegemoni Ekonomi Global! Anda menguasai ${Math.round(econShare * 100)}% ekonomi dunia.`;
    }
  }

  return { battleFx };
}

export function getSortedRankings(state: GameState): Nation[] {
  return Object.values(state.nations)
    .filter((n) => n.alive)
    .sort((a, b) => b.score - a.score);
}

// === SAVE / LOAD (Backward compatible with v1 saves!) ===

export function hasSavedGame(): boolean {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function saveGame(state: GameState): boolean {
  try {
    const payload = {
      scenario: state.scenario,
      turn: state.turn,
      year: state.year,
      month: state.month,
      playerNationId: state.playerNationId,
      nations: state.nations,
      provinces: state.provinces,
      relations: state.relations,
      events: state.events.slice(0, 25),
      sandboxContinued: state.sandboxContinued,
      globalPrices: state.globalPrices,
      assistant: state.assistant,
      stats: state.stats,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.nations || !data.provinces || !data.playerNationId) return null;

    // Migrate older saves that didn't have `army`, `resources`, `warExhaustion`, etc.
    for (const p of Object.values(data.provinces) as Province[]) {
      if (!p.army) {
        p.army = createEmptyArmy();
        p.army.infanteri = Math.max(0, Math.round(p.troops || 0));
      }
      if (p.attackedThisTurn === undefined) p.attackedThisTurn = false;
      if (!p.resourceType) {
        p.resourceType = p.terrain === 'gurun' ? 'minyak' : p.terrain === 'pegunungan' ? 'besi' : 'pangan';
        p.resourceYield = p.isCapital ? 5 : 3;
      }
      if (p.unrest === undefined) p.unrest = 0;
      if (p.insurgencyLevel === undefined) p.insurgencyLevel = 0;
      if (p.insurgentKind === undefined) p.insurgentKind = null;
      syncProvinceTroops(p);
    }
    for (const n of Object.values(data.nations) as Nation[]) {
      if (!n.totalArmy) n.totalArmy = createEmptyArmy();
      if (!n.resources) n.resources = { minyak: 35, besi: 40, pangan: 70, langka: 12 };
      if (!n.resourceIncome) n.resourceIncome = createEmptyResources();
      if (!n.resourceUpkeep) n.resourceUpkeep = createEmptyResources();
      if (!n.shortages) n.shortages = [];
      if (n.warExhaustion === undefined) n.warExhaustion = 0;
      if (n.infamy === undefined) n.infamy = 0;
      if (!n.policies) n.policies = getDefaultCitizenPolicy(n.ideology);
    }

    const state: GameState = {
      phase: 'PLAYING',
      scenario: data.scenario || 'modern_2026',
      turn: data.turn || 1,
      year: data.year || 2026,
      month: data.month || 1,
      playerNationId: data.playerNationId,
      nations: data.nations,
      provinces: data.provinces,
      relations: data.relations || {},
      events: data.events || [],
      selectedProvinceId: data.nations[data.playerNationId]?.capitalProvinceId || null,
      commandMode: 'none',
      moveAmount: 0,
      mapMode: 'political',
      sandboxContinued: Boolean(data.sandboxContinued),
      winnerId: null,
      victoryReason: null,
      globalPrices: data.globalPrices || createBaseMarketPrices(),
      assistant: data.assistant,
      stats: {
        battlesWon: data.stats?.battlesWon || 0,
        battlesLost: data.stats?.battlesLost || 0,
        citiesFounded: data.stats?.citiesFounded || 0,
        provincesConquered: data.stats?.provincesConquered || 0,
        warsDeclared: data.stats?.warsDeclared || 0,
        missilesFired: data.stats?.missilesFired || 0,
        airstrikesFlown: data.stats?.airstrikesFlown || 0,
        shipsSunk: data.stats?.shipsSunk || 0,
      },
    };
    ensureNationGovernance(state, state.playerNationId);
    ensureNationWelfare(state, state.playerNationId);
    recalculateNationStats(state);
    return state;
  } catch {
    return null;
  }
}
