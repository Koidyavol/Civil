import {
  ASSISTANT_PERSONALITY_META,
  AssistantPersonality,
  AssistantProfile,
  BUILDING_CATALOG,
  BuildingType,
  CitizenPolicy,
  GameState,
  IDEOLOGY_META,
  IdeologyType,
  PendingBattleFx,
  Province,
  RESOURCE_CATALOG,
  ResourceType,
  SocialProgramType,
  TECH_CATALOG,
  TechType,
  UNIT_CATALOG,
  UnitType,
} from './types';
import {
  buyResource,
  constructBuilding,
  counterInsurgency,
  DiplomacyAction,
  executeRangedStrike,
  fundRebels,
  getAvailableTroopsToMove,
  getBuildingCost,
  getMaxRecruitable,
  getRelation,
  getSocialProgramCost,
  getTechCost,
  getUnitCost,
  getUnitResourceCost,
  getUnitUnlockStatus,
  getValidRangedTargets,
  moveOrAttack,
  performDiplomacy,
  recruitUnit,
  researchTech,
  runSocialProgram,
  setCitizenPolicy,
} from './engine';

export type AssistantCommand =
  | { kind: 'attack_nation'; targetNationId: string }
  | { kind: 'recruit_army'; unit?: UnitType; provinceId?: string; focus?: 'perbatasan' | 'ibukota' }
  | { kind: 'build_best'; buildingType?: BuildingType; provinceId?: string }
  | { kind: 'buy_resource'; resource: ResourceType; amount: number }
  | { kind: 'social_program'; program: SocialProgramType }
  | { kind: 'set_policy'; patch: Partial<CitizenPolicy> }
  | { kind: 'counter_terror'; provinceId: string }
  | { kind: 'fund_rebels'; targetNationId: string; provinceId?: string }
  | { kind: 'diplomacy'; targetNationId: string; action: DiplomacyAction }
  | { kind: 'research_best' }
  | { kind: 'auto_manage_turn' };

export interface AssistantAdvice {
  id: string;
  priority: 'darurat' | 'tinggi' | 'normal';
  title: string;
  reason: string;
  actionLabel: string;
  command: AssistantCommand;
}

export function getDefaultAssistant(
  name = 'Arya',
  personality: AssistantPersonality = 'militaris',
  ideology: IdeologyType = 'republik'
): AssistantProfile {
  return {
    name: name.trim() || 'Arya',
    personality,
    ideology,
    lastLog: [],
  };
}

function logAction(state: GameState, text: string): void {
  if (!state.assistant) {
    state.assistant = getDefaultAssistant();
  }
  state.assistant.lastLog = [`[G.${state.turn}] ${text}`, ...(state.assistant.lastLog || [])].slice(0, 20);
}

export function getAssistantGreeting(state: GameState): string {
  const player = state.nations[state.playerNationId];
  const a = state.assistant || getDefaultAssistant('Arya', 'militaris', player?.ideology || 'republik');
  if (!player) return 'Siap menerima perintah, Tuan.';

  const enemies = Object.values(state.nations).filter(
    (n) => n.alive && n.id !== player.id && getRelation(state, player.id, n.id).status === 'perang'
  );
  const ideologyNote =
    a.ideology !== player.ideology
      ? ` (Sebagai penganut ${IDEOLOGY_META[a.ideology].name}, saya memberi sudut pandang berbeda dari sistem ${IDEOLOGY_META[player.ideology].name} Anda.)`
      : '';

  if (player.shortages.length > 0) {
    const names = player.shortages.map((s) => RESOURCE_CATALOG[s].shortName).join(', ');
    if (a.personality === 'ekonom') {
      return `Darurat logistik! Stok ${names} habis — izinkan saya membeli di pasar global atau membuka jalur dagang segera.${ideologyNote}`;
    }
    if (a.personality === 'militaris') {
      return `Pasukan kita terancam lumpuh karena kekurangan ${names}! Segera atasi pasokan atau rebut wilayah kaya sumber daya.${ideologyNote}`;
    }
    return `Kita sedang kekurangan ${names}. Saya sudah siapkan langkah pemulihan cepat untuk Anda.${ideologyNote}`;
  }

  if (player.citizens && (player.citizens.unrest >= 55 || player.citizens.approval < 45)) {
    if (a.personality === 'populis') {
      return `Rakyat mulai resah (Kepuasan ${player.citizens.approval}%). Mari turunkan pajak, naikkan jaminan sosial, atau gelar bantuan pangan sekarang!${ideologyNote}`;
    }
    if (a.personality === 'militaris') {
      return `Keresahan warga naik (${player.citizens.unrest}/100). Kirim operasi anti-teror atau selesaikan masalah pangan sebelum memicu pemberontakan.${ideologyNote}`;
    }
    return `Stabilitas dalam negeri goyah (Risiko Rusuh ${player.citizens.unrest}/100). Segera ambil keputusan sebelum ada wilayah yang memisahkan diri.${ideologyNote}`;
  }

  if (enemies.length > 0) {
    if (a.personality === 'militaris') {
      return `Kita sedang berperang melawan ${enemies.map((e) => e.name).join(', ')}! Perintahkan saya dan pasukan akan langsung menggempur.${ideologyNote}`;
    }
    if (a.personality === 'diplomat') {
      return `Perang melawan ${enemies.map((e) => e.name).join(', ')} menguras tenaga negara. Bila unggul, mari tuntut damai yang menguntungkan.${ideologyNote}`;
    }
    if (a.personality === 'klandestin') {
      return `Saat perang terbuka berkecamuk, danai pemberontak di belakang garis ${enemies[0].name} agar mereka hancur dari dalam!${ideologyNote}`;
    }
  }

  return `${ASSISTANT_PERSONALITY_META[a.personality].sampleQuote}${ideologyNote}`;
}

function getPreferredTechOrder(p: AssistantPersonality, ideo: IdeologyType): TechType[] {
  if (p === 'militaris') return ['militer', 'fortifikasi', 'industri', 'pajak', 'populasi', 'riset'];
  if (p === 'ekonom') return ['industri', 'pajak', 'riset', 'populasi', 'militer', 'fortifikasi'];
  if (p === 'diplomat') return ['riset', 'pajak', 'industri', 'populasi', 'fortifikasi', 'militer'];
  if (p === 'populis') return ['populasi', 'industri', 'pajak', 'riset', 'fortifikasi', 'militer'];
  if (ideo === 'demokrasi') return ['riset', 'pajak', 'industri', 'populasi', 'fortifikasi', 'militer'];
  if (ideo === 'otoriter') return ['militer', 'industri', 'fortifikasi', 'pajak', 'populasi', 'riset'];
  return ['militer', 'riset', 'industri', 'pajak', 'populasi', 'fortifikasi'];
}

function getPreferredBuilding(p: AssistantPersonality, player: NonNullable<GameState['nations'][string]>, prov: Province): BuildingType {
  if (player.shortages.includes('pangan') || (player.citizens?.needs.pangan ?? 80) < 55) return 'pertanian';
  if (p === 'militaris') return prov.buildings.pabrik < 2 ? 'pabrik' : 'benteng';
  if (p === 'ekonom') return prov.isCoastal && prov.buildings.pelabuhan < 2 ? 'pelabuhan' : 'pabrik';
  if (p === 'diplomat') return prov.buildings.universitas < 2 ? 'universitas' : 'kota';
  if (p === 'populis') return prov.buildings.pertanian < 3 ? 'pertanian' : 'kota';
  return prov.buildings.universitas < 2 ? 'universitas' : 'pabrik';
}

function findWeakNeighbor(state: GameState, playerId: string, onlyAtWar = false): Province | null {
  const player = state.nations[playerId];
  if (!player) return null;
  const candidates: Array<{ prov: Province; owner: NonNullable<GameState['nations'][string]>; score: number }> = [];
  const seen = new Set<string>();
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId !== playerId) continue;
    for (const nid of p.neighbors) {
      const nb = state.provinces[nid];
      if (!nb || nb.ownerId === playerId || seen.has(nb.ownerId)) continue;
      const o = state.nations[nb.ownerId];
      if (!o || !o.alive) continue;
      const rel = getRelation(state, playerId, o.id);
      if (onlyAtWar && rel.status !== 'perang') continue;
      if (!onlyAtWar && (rel.status === 'aliansi' || rel.status === 'pakta' || rel.truceUntilTurn > state.turn)) continue;
      seen.add(nb.ownerId);
      const terrorBonus = o.factionType === 'teroris' ? 1000 : 0;
      const warBonus = rel.status === 'perang' ? 600 : 0;
      const weakScore = (player.totalTroops - o.totalTroops) * 0.5 + warBonus + terrorBonus;
      candidates.push({ prov: nb, owner: o, score: weakScore });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.prov || null;
}

export function generateAssistantAdvice(state: GameState): AssistantAdvice[] {
  const player = state.nations[state.playerNationId];
  if (!player) return [];
  const a = state.assistant || getDefaultAssistant('Arya', 'militaris', player.ideology);
  const tips: AssistantAdvice[] = [];
  const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === player.id);

  // 1. Emergency: Strategic Resource Shortages
  if (player.shortages.length > 0) {
    const rt = player.shortages[0];
    const batch = rt === 'langka' ? 5 : 10;
    tips.push({
      id: `shortage_${rt}`,
      priority: 'darurat',
      title: `Atasi Krisis ${RESOURCE_CATALOG[rt].shortName}`,
      reason:
        a.personality === 'militaris'
          ? `Kekurangan ${RESOURCE_CATALOG[rt].shortName} melemahkan serangan pasukan kita!`
          : `Stok ${RESOURCE_CATALOG[rt].shortName} habis dan mengancam ekonomi serta stabilitas warga.`,
      actionLabel: `Beli +${batch} ${RESOURCE_CATALOG[rt].shortName}`,
      command: { kind: 'buy_resource', resource: rt, amount: batch },
    });
  }

  // 2. Emergency: Unrest / Insurgency Hotspots
  const hotspot = [...ownedProvs]
    .filter((p) => (p.insurgencyLevel || 0) >= 40 || (p.unrest || 0) >= 50)
    .sort((a1, b1) => (b1.insurgencyLevel || 0) + (b1.unrest || 0) - ((a1.insurgencyLevel || 0) + (a1.unrest || 0)))[0];
  if (hotspot) {
    tips.push({
      id: `unrest_${hotspot.id}`,
      priority: 'darurat',
      title: `Redam Gejolak di ${hotspot.name}`,
      reason: `Kerusuhan ${Math.round(hotspot.unrest || 0)} & sel militan ${Math.round(hotspot.insurgencyLevel || 0)}. Bisa memicu negara separatisme atau teroris!`,
      actionLabel: 'Anti-Teror (90e)',
      command: { kind: 'counter_terror', provinceId: hotspot.id },
    });
  }

  // 3. Emergency/High: Citizen happiness or food deficit
  if (player.citizens && (player.citizens.approval < 55 || player.citizens.unrest >= 42)) {
    const isFood = player.citizens.needs.pangan < 55;
    if (a.personality === 'populis' || a.ideology === 'sosialis' || player.citizens.approval < 42) {
      tips.push({
        id: 'welfare_boost',
        priority: player.citizens.approval < 42 ? 'darurat' : 'tinggi',
        title: isFood ? 'Salurkan Bantuan Pangan Rakyat' : 'Gelar Festival & Redakan Ketegangan',
        reason: `Kepuasan warga baru ${player.citizens.approval}%. ${
          a.personality === 'populis'
            ? 'Rakyat harus jadi prioritas utama kita!'
            : 'Tanpa dukungan rakyat, produktivitas & stabilitas bakal anjlok.'
        }`,
        actionLabel: isFood ? 'Bantuan Pangan' : 'Festival Rakyat',
        command: { kind: 'social_program', program: isFood ? 'subsidi_pangan' : 'festival_rakyat' },
      });
    }
    if (player.policies?.taxRate === 'tinggi' || player.policies?.taxRate === 'perang') {
      tips.push({
        id: 'lower_tax',
        priority: 'tinggi',
        title: 'Turunkan Tarif Pajak Rakyat',
        reason: `Pajak terlalu mencekik saat rakyat gelisah. Menurunkannya langsung mengangkat moral.`,
        actionLabel: 'Ubah ke Normal',
        command: { kind: 'set_policy', patch: { taxRate: 'normal' } },
      });
    }
  }

  // 4. Tech Research Ready
  const prefTechs = getPreferredTechOrder(a.personality, a.ideology);
  const readyTech = prefTechs.find((t) => player.tech[t] < 10 && player.researchPoints >= getTechCost(t, player.tech[t]));
  if (readyTech) {
    tips.push({
      id: `tech_${readyTech}`,
      priority: 'tinggi',
      title: `Riset ${TECH_CATALOG[readyTech].name}`,
      reason: `Poin riset cukup (${Math.floor(player.researchPoints)}). Sesuai gaya ${ASSISTANT_PERSONALITY_META[a.personality].name} & haluan ${IDEOLOGY_META[a.ideology].name}.`,
      actionLabel: `Riset Lv ${player.tech[readyTech] + 1}`,
      command: { kind: 'research_best' },
    });
  }

  // 5. Personality-Specific Strategic Moves
  const warTargetProv = findWeakNeighbor(state, player.id, true);
  const peaceTargetProv = findWeakNeighbor(state, player.id, false);

  if (a.personality === 'militaris' || a.ideology === 'otoriter') {
    if (warTargetProv) {
      const wn = state.nations[warTargetProv.ownerId];
      tips.push({
        id: `atk_war_${wn.id}`,
        priority: 'tinggi',
        title: `Gempur ${wn.name} Sekarang`,
        reason: `Pasukan kita sedang dalam status perang. Izinkan saya memimpin serangan gabungan artileri, udara & darat!`,
        actionLabel: `Serang ${wn.name}`,
        command: { kind: 'attack_nation', targetNationId: wn.id },
      });
    } else if (peaceTargetProv && player.treasury >= 120) {
      const pn = state.nations[peaceTargetProv.ownerId];
      tips.push({
        id: `atk_opp_${pn.id}`,
        priority: 'normal',
        title: pn.factionType === 'teroris' ? `Tumpas Teroris ${pn.name}` : `Ekspansi ke ${pn.name}`,
        reason:
          pn.factionType === 'teroris'
            ? `Faksi teroris mengancam perbatasan dan menaikkan kerusuhan. Hancurkan untuk -8 Infamy!`
            : `Pertahanan ${pn.name} terlihat rapuh dibanding kekuatan kita.`,
        actionLabel: `Serbu ${pn.name}`,
        command: { kind: 'attack_nation', targetNationId: pn.id },
      });
    }
    tips.push({
      id: 'rec_front',
      priority: 'normal',
      title: 'Perkuat Barisan Perbatasan',
      reason: 'Rekrut unit tempur terbaik yang tersedia langsung ke garis depan.',
      actionLabel: 'Rekrut Otomatis',
      command: { kind: 'recruit_army', focus: 'perbatasan' },
    });
  }

  if (a.personality === 'klandestin') {
    const rival = peaceTargetProv ? state.nations[peaceTargetProv.ownerId] : warTargetProv ? state.nations[warTargetProv.ownerId] : null;
    if (rival && rival.totalProvinces >= 2) {
      tips.push({
        id: `fund_${rival.id}`,
        priority: 'tinggi',
        title: `Danai Pemberontak di ${rival.name}`,
        reason: `Memecah ${rival.name} dari dalam jauh lebih murah — pemberontak yang meletus otomatis bersekutu dengan kita!`,
        actionLabel: 'Danai Pemberontak',
        command: { kind: 'fund_rebels', targetNationId: rival.id },
      });
    }
  }

  if (a.personality === 'diplomat' || a.ideology === 'demokrasi') {
    const friend = Object.values(state.nations).find((n) => {
      if (!n.alive || n.id === player.id || n.factionType === 'teroris') return false;
      const r = getRelation(state, player.id, n.id);
      return r.status !== 'perang' && !r.tradeActive && r.score >= 0 && !r.embargoBy?.length;
    });
    if (friend && player.diplomacyPoints >= 12) {
      tips.push({
        id: `trade_${friend.id}`,
        priority: 'normal',
        title: `Buka Dagang dengan ${friend.name}`,
        reason: 'Meningkatkan +8% pendapatan pajak sekaligus menambah pasokan sumber daya strategis.',
        actionLabel: 'Buka Dagang',
        command: { kind: 'diplomacy', targetNationId: friend.id, action: 'trade' },
      });
    } else if (player.diplomacyPoints >= 15) {
      const neutral = Object.values(state.nations).find((n) => {
        if (!n.alive || n.id === player.id || n.factionType === 'teroris') return false;
        const r = getRelation(state, player.id, n.id);
        return r.status === 'netral' && (r.lastImproveTurn ?? -99) + 3 <= state.turn;
      });
      if (neutral) {
        tips.push({
          id: `env_${neutral.id}`,
          priority: 'normal',
          title: `Kirim Utusan ke ${neutral.name}`,
          reason: 'Membangun kepercayaan jangka panjang menuju Pakta dan Aliansi strategis.',
          actionLabel: 'Kirim Utusan',
          command: { kind: 'diplomacy', targetNationId: neutral.id, action: 'improve' },
        });
      }
    }
  }

  // 6. Economic Building Suggestion (always helpful)
  if (ownedProvs.length > 0 && player.treasury >= 130) {
    const targetProv = [...ownedProvs].sort((x, y) => y.economy - x.economy)[0];
    const bType = getPreferredBuilding(a.personality, player, targetProv);
    const bCost = getBuildingCost(bType, targetProv.buildings[bType]);
    if (targetProv.buildings[bType] < 5 && player.treasury >= bCost) {
      tips.push({
        id: `bld_${targetProv.id}_${bType}`,
        priority: a.personality === 'ekonom' ? 'tinggi' : 'normal',
        title: `Bangun ${BUILDING_CATALOG[bType].name} di ${targetProv.name}`,
        reason:
          a.personality === 'ekonom'
            ? `Investasi dengan imbal hasil tinggi untuk memperkuat kas negara (${bCost}e).`
            : `Meningkatkan kapasitas wilayah utama (${bCost}e).`,
        actionLabel: `Bangun (${bCost}e)`,
        command: { kind: 'build_best', buildingType: bType, provinceId: targetProv.id },
      });
    }
  }

  return tips.slice(0, 6);
}

export function executeAssistantCommand(
  state: GameState,
  cmd: AssistantCommand
): { ok: boolean; summary: string; fx: PendingBattleFx[] } {
  const player = state.nations[state.playerNationId];
  if (!player) return { ok: false, summary: 'Negara pemain tidak ditemukan.', fx: [] };
  const a = state.assistant || getDefaultAssistant('Arya', 'militaris', player.ideology);
  const ownedProvs = Object.values(state.provinces).filter((p) => p.ownerId === player.id);
  const fx: PendingBattleFx[] = [];

  if (cmd.kind === 'buy_resource') {
    const res = buyResource(state, player.id, cmd.resource, cmd.amount);
    const msg = res.reason || (res.ok ? `Membeli ${cmd.amount} ${cmd.resource}.` : 'Pembelian gagal.');
    if (res.ok) logAction(state, `${a.name}: ${msg}`);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'social_program') {
    const res = runSocialProgram(state, player.id, cmd.program);
    const msg = res.reason || (res.ok ? 'Program rakyat dijalankan.' : 'Program gagal.');
    if (res.ok) logAction(state, `${a.name}: ${msg}`);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'set_policy') {
    const res = setCitizenPolicy(state, player.id, cmd.patch);
    const msg = `${a.name} menyesuaikan kebijakan negara untuk rakyat.`;
    if (res.ok) logAction(state, msg);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'counter_terror') {
    const res = counterInsurgency(state, cmd.provinceId);
    const msg = res.reason || (res.ok ? 'Operasi Anti-Teror berhasil.' : 'Gagal.');
    if (res.ok) logAction(state, `${a.name}: ${msg}`);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'diplomacy') {
    const res = performDiplomacy(state, player.id, cmd.targetNationId, cmd.action);
    const msg = res.reason || (res.ok ? 'Aksi diplomasi selesai.' : 'Aksi diplomasi gagal.');
    if (res.ok) logAction(state, `${a.name}: ${msg}`);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'research_best') {
    const order = getPreferredTechOrder(a.personality, a.ideology);
    const tech = order.find((t) => player.tech[t] < 10 && player.researchPoints >= getTechCost(t, player.tech[t]));
    if (!tech) return { ok: false, summary: 'Poin riset belum cukup untuk teknologi apa pun.', fx };
    const res = researchTech(state, player.id, tech);
    const msg = res.ok
      ? `${a.name} meriset ${TECH_CATALOG[tech].name} ke Level ${player.tech[tech]}!`
      : res.reason || 'Riset gagal.';
    if (res.ok) logAction(state, msg);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'fund_rebels') {
    const target = state.nations[cmd.targetNationId];
    if (!target || !target.alive) return { ok: false, summary: 'Negara target tidak valid.', fx };
    let pid = cmd.provinceId;
    if (!pid) {
      const targetProvs = Object.values(state.provinces)
        .filter((p) => p.ownerId === cmd.targetNationId)
        .sort((x, y) => {
          // Prefer non-capital unstable provinces!
          if (x.isCapital !== y.isCapital) return x.isCapital ? 1 : -1;
          return (y.insurgencyLevel || 0) + (y.unrest || 0) - ((x.insurgencyLevel || 0) + (x.unrest || 0));
        });
      pid = targetProvs[0]?.id;
    }
    if (!pid) return { ok: false, summary: 'Tidak ada provinsi target.', fx };
    const res = fundRebels(state, player.id, pid);
    const msg = res.reason || 'Operasi selesai.';
    if (res.ok) logAction(state, `${a.name}: ${msg}`);
    return { ok: res.ok, summary: msg, fx };
  }

  if (cmd.kind === 'build_best') {
    const candidates = cmd.provinceId && state.provinces[cmd.provinceId]?.ownerId === player.id
      ? [state.provinces[cmd.provinceId]]
      : [...ownedProvs].sort((x, y) => y.economy - x.economy);
    for (const prov of candidates) {
      const bType = cmd.buildingType || getPreferredBuilding(a.personality, player, prov);
      if (bType === 'pelabuhan' && !prov.isCoastal) continue;
      if (prov.buildings[bType] >= 5) continue;
      const res = constructBuilding(state, prov.id, bType);
      if (res.ok) {
        const msg = `${a.name} membangun ${BUILDING_CATALOG[bType].name} Lv ${prov.buildings[bType]} di ${prov.name}!`;
        logAction(state, msg);
        return { ok: true, summary: msg, fx };
      }
      if (cmd.provinceId) return { ok: false, summary: res.reason || 'Gagal membangun.', fx };
    }
    return { ok: false, summary: 'Tidak ada kas emas atau slot bangunan yang cocok saat ini.', fx };
  }

  if (cmd.kind === 'recruit_army') {
    const borderProvs = ownedProvs.filter((p) => p.neighbors.some((nid) => state.provinces[nid]?.ownerId !== player.id));
    const orderedProvs =
      cmd.provinceId && state.provinces[cmd.provinceId]?.ownerId === player.id
        ? [state.provinces[cmd.provinceId]]
        : cmd.focus === 'ibukota' && state.provinces[player.capitalProvinceId]
          ? [state.provinces[player.capitalProvinceId], ...borderProvs]
          : [...borderProvs, ...ownedProvs].sort((x, y) => y.population - x.population);

    const prov = orderedProvs[0];
    if (!prov) return { ok: false, summary: 'Tidak ada provinsi untuk rekrutmen.', fx };

    // Choose unit: explicit OR smart pick for personality
    let chosenUnit: UnitType | undefined = cmd.unit;
    if (!chosenUnit) {
      const prefUnits: UnitType[] =
        a.personality === 'militaris'
          ? ['tank', 'artileri', 'pesawat', 'infanteri']
          : a.personality === 'klandestin'
            ? ['rudal', 'pesawat', 'pertahanan_udara', 'infanteri']
            : ['pertahanan_udara', 'artileri', 'infanteri'];
      chosenUnit = prefUnits.find((u) => {
        const ul = getUnitUnlockStatus(u, prov, player);
        if (!ul.unlocked) return false;
        const c = getUnitCost(u, prov, u === 'infanteri' ? 60 : 1);
        const rc = getUnitResourceCost(u, u === 'infanteri' ? 60 : 1);
        return (
          player.treasury >= c &&
          Object.entries(rc).every(([k, v]) => (player.resources[k as ResourceType] || 0) >= (v || 0))
        );
      }) || 'infanteri';
    }

    const qty = chosenUnit === 'infanteri'
      ? Math.min(getMaxRecruitable(prov, player), Math.max(40, Math.floor((player.treasury * 0.45) / UNIT_CATALOG.infanteri.cost)))
      : 1;
    const res = recruitUnit(state, prov.id, chosenUnit, qty);
    if (!res.ok) {
      // Fallback to small infantry batch if specific unit wasn't affordable
      if (chosenUnit !== 'infanteri') {
        const fbQty = Math.min(getMaxRecruitable(prov, player), Math.floor((player.treasury * 0.4) / UNIT_CATALOG.infanteri.cost));
        if (fbQty >= 20) {
          const fbRes = recruitUnit(state, prov.id, 'infanteri', fbQty);
          if (fbRes.ok) {
            const msg = `${a.name} merekrut +${fbQty} Tentara di ${prov.name} (${UNIT_CATALOG[chosenUnit].shortName} belum siap: ${res.reason}).`;
            logAction(state, msg);
            return { ok: true, summary: msg, fx };
          }
        }
      }
      return { ok: false, summary: res.reason || 'Rekrutmen gagal.', fx };
    }
    const msg = `${a.name} menyiagakan +${qty} ${UNIT_CATALOG[chosenUnit].shortName} di ${prov.name}!`;
    logAction(state, msg);
    return { ok: true, summary: msg, fx };
  }

  if (cmd.kind === 'attack_nation') {
    const target = state.nations[cmd.targetNationId];
    if (!target || !target.alive || target.id === player.id) {
      return { ok: false, summary: 'Negara target tidak valid.', fx };
    }
    const rel = getRelation(state, player.id, target.id);
    if (rel.status !== 'perang') {
      if (rel.truceUntilTurn > state.turn) {
        return { ok: false, summary: `Gencatan senjata dengan ${target.name} aktif s/d G.${rel.truceUntilTurn}.`, fx };
      }
      performDiplomacy(state, player.id, target.id, 'war');
    }

    let strikes = 0;
    let assaults = 0;
    let captures = 0;

    // Step 1: Fire ranged weapons (Artillery / Airstrike / Naval / Missile) first!
    for (const p of ownedProvs) {
      if (p.attackedThisTurn) continue;
      for (const mode of ['missile', 'airstrike', 'artillery', 'naval'] as const) {
        const hasWeapon =
          (mode === 'missile' && p.army.rudal > 0) ||
          (mode === 'airstrike' && p.army.pesawat > 0) ||
          (mode === 'artillery' && p.army.artileri > 0) ||
          (mode === 'naval' && p.isCoastal && p.army.kapal > 0);
        if (!hasWeapon) continue;
        const valid = getValidRangedTargets(state, p.id, mode).filter((tid) => state.provinces[tid]?.ownerId === target.id);
        if (valid.length > 0) {
          const bestTarget = valid.sort((x, y) => state.provinces[y].troops - state.provinces[x].troops)[0];
          const sr = executeRangedStrike(state, p.id, bestTarget, mode, true);
          if (sr.ok) {
            strikes += 1;
            if (sr.fx) fx.push(sr.fx);
            break;
          }
        }
      }
    }

    // Step 2: Launch coordinated ground/amphibious assaults from all bordering provinces!
    const myFront = ownedProvs.filter((p) => p.neighbors.some((nid) => state.provinces[nid]?.ownerId === target.id));
    for (const p of myFront) {
      const avail = getAvailableTroopsToMove(p);
      if (avail < 25) continue;
      const targets = p.neighbors
        .map((nid) => state.provinces[nid])
        .filter((nb): nb is Province => Boolean(nb && nb.ownerId === target.id))
        .sort((x, y) => x.troops - y.troops);
      if (targets.length === 0) continue;
      const res = moveOrAttack(state, p.id, targets[0].id, Math.round(avail * 0.8), true, 0.8);
      if (res.ok) {
        assaults += 1;
        if (res.captured) captures += 1;
        if (res.fx) fx.push(res.fx);
      }
    }

    if (strikes === 0 && assaults === 0) {
      return {
        ok: false,
        summary: `Tidak ada pasukan siap tempur yang berbatasan atau dalam jangkauan tembak ke ${target.name}. Pindahkan/rekrut pasukan terlebih dahulu!`,
        fx,
      };
    }

    const msg = `${a.name} memimpin serangan ke ${target.name}: ${strikes} tembakan jarak jauh, ${assaults} serbuan darat, ${captures} kota direbut!`;
    logAction(state, msg);
    return { ok: true, summary: msg, fx };
  }

  // AUTO MANAGE TURN: Execute top 3 personality-matched advice moves in ONE CLICK!
  const done: string[] = [];
  const advice = generateAssistantAdvice(state).slice(0, 4);
  for (const tip of advice) {
    if (done.length >= 3) break;
    // Avoid surprise war declarations during auto-manage unless against terrorists or already at war!
    if (tip.command.kind === 'attack_nation') {
      const tgt = state.nations[tip.command.targetNationId];
      const alreadyWar = tgt && getRelation(state, player.id, tgt.id).status === 'perang';
      if (!alreadyWar && tgt?.factionType !== 'teroris') continue;
    }
    const r = executeAssistantCommand(state, tip.command);
    if (r.ok) {
      done.push(tip.title);
      fx.push(...r.fx);
    }
  }

  if (done.length === 0) {
    // Fallback: try building or recruiting
    const fb = executeAssistantCommand(state, { kind: 'build_best' });
    if (fb.ok) return fb;
    const fb2 = executeAssistantCommand(state, { kind: 'recruit_army', focus: 'perbatasan' });
    if (fb2.ok) return fb2;
    return { ok: false, summary: `${a.name}: Kondisi negara stabil, simpan kas atau beri perintah khusus di tab Perintah.`, fx };
  }

  const msg = `${a.name} menjalankan ${done.length} langkah otomatis: ${done.join(' · ')}`;
  logAction(state, msg);
  return { ok: true, summary: msg, fx };
}

export { getSocialProgramCost };
