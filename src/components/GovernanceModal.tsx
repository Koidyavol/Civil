import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Award,
  Building2,
  Coins,
  Crown,
  FileText,
  Landmark,
  MapPin,
  Search,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  BuildingType,
  GameState,
  MINISTER_PORTFOLIO_META,
  MINISTER_PORTFOLIO_ORDER,
  MinisterPortfolio,
  MONTH_NAMES_ID,
  OFFICIAL_TRAIT_META,
  Official,
  OfficialRole,
  PROVINCE_PRIORITY_META,
  ProvincePriority,
  RESOURCE_CATALOG,
} from '../game/types';
import {
  getMinisterBonuses,
  getOfficialScore,
  isProvinceCity,
} from '../game/governance';

type GovTab = 'istana' | 'wilayah' | 'pejabat' | 'laporan';

export interface GovernanceActions {
  onToggleAutoGov: (enabled: boolean) => void;
  onSetDefaultBudgetShare: (share: number) => void;
  onUpdateProvinceGov: (provinceId: string, patch: { budgetShare?: number; priority?: ProvincePriority }) => void;
  onGrantAid: (provinceId: string, amount: number, dismissOnly?: boolean) => void;
  onOrderProject: (provinceId: string, building: BuildingType) => void;
  onRewardOfficial: (officialId: string) => void;
  onReprimandOfficial: (officialId: string) => void;
  onDismissOfficial: (officialId: string) => void;
  onPromoteOfficial: (officialId: string, targetPortfolio?: MinisterPortfolio) => void;
  onAppointOfficial: (role: OfficialRole, targetId: string, officialOrCandidateId: string) => void;
  onJumpToProvince: (provinceId: string) => void;
}

interface GovernanceModalProps {
  state: GameState;
  initialProvinceId?: string | null;
  actions: GovernanceActions;
}

function fmtNum(v: number): string {
  return Math.round(v).toLocaleString('id-ID');
}

function statColor(v: number, invert = false): string {
  const eff = invert ? 100 - v : v;
  if (eff >= 72) return 'text-emerald-300';
  if (eff >= 48) return 'text-[#f5d06c]';
  return 'text-rose-400';
}

export const GovernanceModal: React.FC<GovernanceModalProps> = ({
  state,
  initialProvinceId,
  actions,
}) => {
  const player = state.nations[state.playerNationId];
  const [tab, setTab] = useState<GovTab>(initialProvinceId ? 'wilayah' : 'istana');
  const [searchQ, setSearchQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<'semua' | 'menteri' | 'gubernur' | 'wali_kota' | 'bermasalah'>('semua');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [appointTarget, setAppointTarget] = useState<string>('');
  const [appointRole, setAppointRole] = useState<OfficialRole>('gubernur');
  const [promotePortfolio, setPromotePortfolio] = useState<MinisterPortfolio>('ekonomi');

  const ownedProvs = useMemo(
    () =>
      Object.values(state.provinces)
        .filter((p) => p.ownerId === state.playerNationId)
        .sort((a, b) => {
          if (initialProvinceId) {
            if (a.id === initialProvinceId) return -1;
            if (b.id === initialProvinceId) return 1;
          }
          return (b.isCapital ? 1 : 0) - (a.isCapital ? 1 : 0) || b.economy - a.economy;
        }),
    [state.provinces, state.playerNationId, initialProvinceId]
  );

  const filteredProvs = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return ownedProvs;
    return ownedProvs.filter((p) => {
      const gov = p.governorId ? player?.officials?.[p.governorId] : undefined;
      const mayor = p.mayorId ? player?.officials?.[p.mayorId] : undefined;
      return (
        p.name.toLowerCase().includes(q) ||
        (gov?.name || '').toLowerCase().includes(q) ||
        (mayor?.name || '').toLowerCase().includes(q)
      );
    });
  }, [ownedProvs, searchQ, player?.officials]);

  const allOfficials = useMemo(() => {
    const list = Object.values(player?.officials || {});
    return list.filter((o) => {
      if (roleFilter === 'bermasalah') {
        return o.corruption >= 42 || o.loyalty < 45 || o.traits.includes('korup') || o.traits.includes('tidak_kompeten');
      }
      if (roleFilter !== 'semua' && o.role !== roleFilter) return false;
      const q = searchQ.trim().toLowerCase();
      if (!q) return true;
      return o.name.toLowerCase().includes(q);
    });
  }, [player?.officials, roleFilter, searchQ]);

  if (!player) return null;

  const bonuses = getMinisterBonuses(player);
  const autoGov = player.autoGovEnabled !== false;
  const defaultShare = player.defaultBudgetShare ?? 0.3;

  let totalRegionalTreasury = 0;
  let totalTaxToCrown = 0;
  let totalCorruption = 0;
  let totalDebt = 0;
  let avgSatisfaction = 0;
  const pendingRequests = ownedProvs.filter((p) => Boolean(p.gov?.pendingAidRequest));

  for (const p of ownedProvs) {
    if (!p.gov) continue;
    totalRegionalTreasury += Math.max(0, p.gov.provincialTreasury + p.gov.cityTreasury);
    totalTaxToCrown += p.gov.taxToCrown;
    totalCorruption += p.gov.corruptionLoss;
    totalDebt += p.gov.debt;
    avgSatisfaction += p.gov.satisfaction;
  }
  avgSatisfaction = ownedProvs.length > 0 ? Math.round(avgSatisfaction / ownedProvs.length) : 0;

  const candidates = player.candidatePool || [];
  const activeCandId = selectedCandidateId || candidates[0]?.id || '';

  const renderTraitBadges = (o: Official) => (
    <div className="flex flex-wrap gap-1">
      {o.traits.map((t) => {
        const meta = OFFICIAL_TRAIT_META[t];
        return (
          <span
            key={t}
            title={meta.desc}
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded border"
            style={{
              color: meta.color,
              borderColor: `${meta.color}45`,
              backgroundColor: `${meta.color}16`,
            }}
          >
            {meta.name}
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <div className="p-2.5 rounded-lg bg-[#0b151f] border border-[#d4b06a]/30">
          <div className="text-[10px] uppercase tracking-wide text-[#9fb2c4] flex items-center gap-1">
            <Crown className="w-3 h-3 text-[#d4b06a]" /> Kas Kerajaan
          </div>
          <div className="text-sm font-bold text-[#f5d06c] font-mono mt-0.5">{fmtNum(player.treasury)}</div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
          <div className="text-[10px] uppercase tracking-wide text-[#9fb2c4] flex items-center gap-1">
            <Coins className="w-3 h-3 text-emerald-400" /> Kas Daerah
          </div>
          <div className="text-sm font-bold text-emerald-300 font-mono mt-0.5">{fmtNum(totalRegionalTreasury)}</div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
          <div className="text-[10px] uppercase tracking-wide text-[#9fb2c4]">Setoran Pajak</div>
          <div className="text-sm font-bold text-sky-300 font-mono mt-0.5">+{fmtNum(totalTaxToCrown)}/g</div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
          <div className="text-[10px] uppercase tracking-wide text-[#9fb2c4]">Kebocoran Korupsi</div>
          <div className={`text-sm font-bold font-mono mt-0.5 ${totalCorruption > 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
            -{fmtNum(totalCorruption)}/g
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 col-span-2 sm:col-span-1">
          <div className="text-[10px] uppercase tracking-wide text-[#9fb2c4]">Kepuasan Wilayah</div>
          <div className={`text-sm font-bold font-mono mt-0.5 ${statColor(avgSatisfaction)}`}>{avgSatisfaction}%</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-2.5">
        {[
          { id: 'istana' as GovTab, label: 'Menteri & Istana', icon: <Landmark className="w-3.5 h-3.5" />, badge: pendingRequests.length },
          { id: 'wilayah' as GovTab, label: `Provinsi & Kota (${ownedProvs.length})`, icon: <Building2 className="w-3.5 h-3.5" />, badge: 0 },
          { id: 'pejabat' as GovTab, label: `Pejabat & Politik (${Object.keys(player.officials || {}).length})`, icon: <Users className="w-3.5 h-3.5" />, badge: 0 },
          { id: 'laporan' as GovTab, label: 'Laporan Berkala', icon: <FileText className="w-3.5 h-3.5" />, badge: 0 },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              tab === item.id
                ? 'bg-[#d4b06a]/20 text-[#f5d06c] border border-[#d4b06a]/60'
                : 'bg-[#0b151f] text-[#b4c4d4] border border-white/10 hover:border-white/25'
            }`}
          >
            {item.icon}
            {item.label}
            {item.badge > 0 && (
              <span className="ml-0.5 px-1.5 py-0 rounded-full text-[10px] bg-rose-500 text-white font-bold">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: ISTANA & 6 MENTERI */}
      {tab === 'istana' && (
        <div className="space-y-4">
          {/* Raja Kingdom Controls */}
          <div className="p-3.5 rounded-lg bg-[#0b151f] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-[#d4b06a]" /> Kebijakan Pemerintahan Kerajaan
              </div>
              <div className="text-[11px] text-[#9fb2c4]">
                Otomatisasi membiarkan Gubernur & Wali Kota membangun, mengatur anggaran, & membantu rakyat secara mandiri.
                {totalDebt > 0 && <span className="text-rose-400 font-semibold"> Total utang daerah: {fmtNum(totalDebt)} Emas.</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <label className="flex items-center gap-2 text-xs text-[#dce5ee] cursor-pointer">
                <span>Porsi Kas Daerah:</span>
                <select
                  value={Math.round(defaultShare * 100)}
                  onChange={(e) => actions.onSetDefaultBudgetShare(Number(e.target.value) / 100)}
                  className="px-2 py-1 rounded bg-[#101c28] border border-white/15 text-[#f5d06c] font-mono text-xs"
                >
                  {[20, 25, 30, 35, 40, 50].map((pct) => (
                    <option key={pct} value={pct}>{pct}%</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => actions.onToggleAutoGov(!autoGov)}
                className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer border transition-colors ${
                  autoGov
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                    : 'bg-white/5 border-white/15 text-[#9fb2c4]'
                }`}
              >
                {autoGov ? 'Otomatis: AKTIF' : 'Otomatis: MANUAL'}
              </button>
            </div>
          </div>

          {/* Pending Aid Requests from Provinces */}
          {pendingRequests.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-500/40 space-y-2">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Permintaan Bantuan Daerah ({pendingRequests.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pendingRequests.map((p) => {
                  const req = p.gov!.pendingAidRequest!;
                  return (
                    <div key={p.id} className="p-2.5 rounded bg-[#0b151f] border border-amber-500/25 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{p.name}</div>
                        <div className="text-[11px] text-[#9fb2c4] truncate">{req.reason}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => actions.onGrantAid(p.id, req.amount)}
                          className="px-2 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Bantu {req.amount}
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.onGrantAid(p.id, 0, true)}
                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[#b4c4d4] text-[10px] font-semibold cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6 Cabinet Ministers */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#d4b06a] mb-2">
              Kabinet Menteri Kerajaan
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {MINISTER_PORTFOLIO_ORDER.map((port) => {
                const meta = MINISTER_PORTFOLIO_META[port];
                const mid = player.ministers?.[port];
                const m = mid ? player.officials?.[mid] : undefined;
                const bonusText =
                  port === 'keuangan'
                    ? `Pajak ${Math.round((bonuses.taxMod - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.taxMod - 1) * 100)}% · Anti-korupsi ${Math.round(bonuses.corruptionResist * 100)}%`
                    : port === 'ekonomi'
                      ? `Ekonomi ${Math.round((bonuses.econMod - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.econMod - 1) * 100)}%`
                      : port === 'pertanian'
                        ? `Produksi pangan ${Math.round((bonuses.agriMod - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.agriMod - 1) * 100)}%`
                        : port === 'perdagangan'
                          ? `Dagang ${Math.round((bonuses.tradeBonus - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.tradeBonus - 1) * 100)}%`
                          : port === 'kesehatan'
                            ? `Kesehatan & sanitasi ${Math.round((bonuses.healthMod - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.healthMod - 1) * 100)}%`
                            : port === 'pendidikan'
                              ? `Pendidikan ${Math.round((bonuses.eduMod - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.eduMod - 1) * 100)}%`
                              : port === 'pembangunan'
                                ? `Biaya proyek ${Math.round((bonuses.buildCostMult - 1) * 100)}%`
                                : port === 'penelitian'
                                  ? `Riset ${Math.round((bonuses.researchMod - 1) * 100) >= 0 ? '+' : ''}${Math.round((bonuses.researchMod - 1) * 100)}%`
                                  : `Biaya militer ${Math.round((bonuses.upkeepMult - 1) * 100)}%`;

                return (
                  <div key={port} className="p-3 rounded-lg bg-[#0b151f] border border-white/10 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: meta.color }}>
                          {meta.title}
                        </div>
                        <div className="text-sm font-bold text-white">{m?.name || 'Kosong'}</div>
                        <div className="text-[10px] text-emerald-300 font-mono">{bonusText}</div>
                      </div>
                      {m && (
                        <div className="text-right shrink-0">
                          <div className="text-[10px] text-[#9fb2c4]">Nilai Kinerja</div>
                          <div className={`text-sm font-bold font-mono ${statColor(getOfficialScore(m))}`}>
                            {getOfficialScore(m)}
                          </div>
                        </div>
                      )}
                    </div>
                    {m && (
                      <>
                        {renderTraitBadges(m)}
                        <div className="grid grid-cols-4 gap-1 text-[10px] font-mono bg-[#101c28] rounded p-1.5">
                          <div><span className="text-[#9fb2c4]">Adm:</span> <span className={statColor(m.administration)}>{m.administration}</span></div>
                          <div><span className="text-[#9fb2c4]">Pmp:</span> <span className={statColor(m.leadership)}>{m.leadership}</span></div>
                          <div><span className="text-[#9fb2c4]">Loy:</span> <span className={statColor(m.loyalty)}>{Math.round(m.loyalty)}</span></div>
                          <div><span className="text-[#9fb2c4]">Kor:</span> <span className={statColor(m.corruption, true)}>{m.corruption}</span></div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => actions.onRewardOfficial(m.id)}
                            className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Award className="w-3 h-3" /> Penghargaan (60)
                          </button>
                          <button
                            type="button"
                            onClick={() => actions.onReprimandOfficial(m.id)}
                            className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldAlert className="w-3 h-3" /> Tegur
                          </button>
                          <button
                            type="button"
                            onClick={() => actions.onDismissOfficial(m.id)}
                            className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" /> Ganti
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROVINSI & KOTA REPORT */}
      {tab === 'wilayah' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#9fb2c4] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Cari nama provinsi, kota, gubernur, atau wali kota..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0b151f] border border-white/15 text-xs text-white placeholder-[#7f96aa] focus:outline-none focus:border-[#d4b06a]/60"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredProvs.map((p) => {
              const g = p.gov;
              const gov = p.governorId ? player.officials?.[p.governorId] : undefined;
              const mayor = p.mayorId ? player.officials?.[p.mayorId] : undefined;
              const hasCity = isProvinceCity(p);
              const totalBld =
                p.buildings.kota +
                p.buildings.pabrik +
                p.buildings.pertanian +
                p.buildings.benteng +
                p.buildings.universitas +
                p.buildings.pelabuhan;
              const rMeta = p.resourceType ? RESOURCE_CATALOG[p.resourceType] : null;
              const isFocus = initialProvinceId === p.id;

              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-lg bg-[#0b151f] border space-y-2.5 ${
                    isFocus ? 'border-[#d4b06a]/70' : 'border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-white">{p.name}</span>
                        {p.isCapital && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#d4b06a]/20 text-[#f5d06c] border border-[#d4b06a]/50 font-semibold">
                            Ibu Kota
                          </span>
                        )}
                        {hasCity && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/40 font-semibold">
                            Kota Lv.{p.buildings.kota}
                          </span>
                        )}
                        {rMeta && (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded border font-semibold"
                            style={{ color: rMeta.color, borderColor: `${rMeta.color}40`, backgroundColor: `${rMeta.color}12` }}
                          >
                            {rMeta.shortName} +{p.resourceYield || 2}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#9fb2c4] mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>
                          Gubernur: <strong className="text-[#dce5ee]">{gov?.name || '-'}</strong>{' '}
                          {gov && <span className={`font-mono ${statColor(gov.loyalty)}`}>(Loy {Math.round(gov.loyalty)})</span>}
                        </span>
                        {hasCity && (
                          <span>
                            Wali Kota: <strong className="text-[#dce5ee]">{mayor?.name || '-'}</strong>{' '}
                            {mayor && <span className={`font-mono ${statColor(mayor.loyalty)}`}>(Loy {Math.round(mayor.loyalty)})</span>}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => actions.onJumpToProvince(p.id)}
                      className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 border border-white/15 text-[10px] text-[#dce5ee] flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <MapPin className="w-3 h-3 text-[#d4b06a]" /> Peta
                    </button>
                  </div>

                  {/* Detailed Real Metrics Grid */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[10px] font-mono bg-[#101c28] rounded p-2">
                    <div>
                      <div className="text-[#7f96aa]">Penduduk</div>
                      <div className="text-white font-bold">{fmtNum(p.population)}</div>
                    </div>
                    <div>
                      <div className="text-[#7f96aa]">Kemakmuran</div>
                      <div className={`font-bold ${statColor(g?.prosperity ?? 50)}`}>{g?.prosperity ?? 50}%</div>
                    </div>
                    <div>
                      <div className="text-[#7f96aa]">Kepuasan</div>
                      <div className={`font-bold ${statColor(g?.satisfaction ?? 60)}`}>{g?.satisfaction ?? 60}%</div>
                    </div>
                    <div>
                      <div className="text-[#7f96aa]">Kas Prov{hasCity ? '/Kota' : ''}</div>
                      <div className={`font-bold ${(g?.provincialTreasury ?? 0) < 0 ? 'text-rose-400' : 'text-[#f5d06c]'}`}>
                        {fmtNum(g?.provincialTreasury ?? 0)}{hasCity ? ` / ${fmtNum(g?.cityTreasury ?? 0)}` : ''}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#7f96aa]">Masuk/Keluar</div>
                      <div className="text-sky-300 font-bold">
                        +{fmtNum(g?.localIncome ?? 0)} / -{fmtNum(g?.localExpense ?? 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#7f96aa]">Bgn / Infra</div>
                      <div className="text-emerald-300 font-bold">{totalBld} / {p.development.toFixed(2)}x</div>
                    </div>
                  </div>

                  {/* Project, Trade Links, Issues */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-[#9fb2c4]">
                      Proyek: <strong className="text-[#dce5ee]">{g?.activeProject || 'Menunggu siklus berikutnya'}</strong>
                    </span>
                    {g && g.tradePartners.length > 0 && (
                      <span className="text-sky-300 text-[10px]">
                        · Dagang domestik: {g.tradePartners.length} kota
                      </span>
                    )}
                    {g?.lastAidSentTo && (
                      <span className="text-emerald-300 text-[10px]">
                        · Bantu pangan ke {g.lastAidSentTo}
                      </span>
                    )}
                  </div>

                  {g && g.issues.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {g.issues.map((iss, idx) => (
                        <span key={idx} className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/35 text-rose-300">
                          {iss}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Raja Per-Province Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/5">
                    <label className="text-[10px] text-[#9fb2c4] flex items-center gap-1">
                      Prioritas:
                      <select
                        value={g?.priority || 'seimbang'}
                        onChange={(e) => actions.onUpdateProvinceGov(p.id, { priority: e.target.value as ProvincePriority })}
                        className="px-1.5 py-1 rounded bg-[#101c28] border border-white/15 text-white text-[10px]"
                      >
                        {(Object.keys(PROVINCE_PRIORITY_META) as ProvincePriority[]).map((pk) => (
                          <option key={pk} value={pk}>{PROVINCE_PRIORITY_META[pk].name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[10px] text-[#9fb2c4] flex items-center gap-1">
                      Anggaran:
                      <select
                        value={Math.round((g?.budgetShare ?? 0.3) * 100)}
                        onChange={(e) => actions.onUpdateProvinceGov(p.id, { budgetShare: Number(e.target.value) / 100 })}
                        className="px-1.5 py-1 rounded bg-[#101c28] border border-white/15 text-[#f5d06c] font-mono text-[10px]"
                      >
                        {[15, 20, 25, 30, 35, 40, 50, 60].map((pct) => (
                          <option key={pct} value={pct}>{pct}%</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[10px] text-[#9fb2c4] flex items-center gap-1">
                      Perintah Bangun:
                      <select
                        value={g?.directedProject || ''}
                        onChange={(e) => {
                          if (e.target.value) actions.onOrderProject(p.id, e.target.value as BuildingType);
                        }}
                        className="px-1.5 py-1 rounded bg-[#101c28] border border-white/15 text-emerald-300 text-[10px]"
                      >
                        <option value="">Otomatis</option>
                        {(Object.keys(BUILDING_CATALOG) as BuildingType[])
                          .filter((bt) => bt !== 'pelabuhan' || p.isCoastal)
                          .filter((bt) => p.buildings[bt] < 5)
                          .map((bt) => (
                            <option key={bt} value={bt}>{BUILDING_CATALOG[bt].name}</option>
                          ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => actions.onGrantAid(p.id, 100)}
                      className="ml-auto px-2 py-1 rounded bg-[#d4b06a]/15 hover:bg-[#d4b06a]/25 border border-[#d4b06a]/45 text-[#f5d06c] text-[10px] font-bold cursor-pointer"
                    >
                      Bantu +100 Emas
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PEJABAT, KANDIDAT & POLITIK */}
      {tab === 'pejabat' && (
        <div className="space-y-4">
          {/* Appoint Candidate Panel */}
          <div className="p-3 rounded-lg bg-[#0b151f] border border-[#d4b06a]/30 space-y-2.5">
            <div className="text-xs font-bold text-[#f5d06c] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" /> Lantik Kandidat Baru ({candidates.length} tersedia)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={activeCandId}
                onChange={(e) => setSelectedCandidateId(e.target.value)}
                className="px-2 py-1.5 rounded bg-[#101c28] border border-white/15 text-xs text-white"
              >
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Nilai {getOfficialScore(c)} · {c.traits.map((t) => OFFICIAL_TRAIT_META[t].name).join('/')})
                  </option>
                ))}
              </select>
              <select
                value={appointRole}
                onChange={(e) => {
                  const r = e.target.value as OfficialRole;
                  setAppointRole(r);
                  setAppointTarget(r === 'menteri' ? 'keuangan' : ownedProvs[0]?.id || '');
                }}
                className="px-2 py-1.5 rounded bg-[#101c28] border border-white/15 text-xs text-white"
              >
                <option value="menteri">Jabatan Menteri</option>
                <option value="gubernur">Jabatan Gubernur</option>
                <option value="wali_kota">Jabatan Wali Kota</option>
              </select>
              <div className="flex gap-1.5">
                <select
                  value={appointTarget || (appointRole === 'menteri' ? 'keuangan' : ownedProvs[0]?.id || '')}
                  onChange={(e) => setAppointTarget(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1.5 rounded bg-[#101c28] border border-white/15 text-xs text-white"
                >
                  {appointRole === 'menteri'
                    ? MINISTER_PORTFOLIO_ORDER.map((port) => (
                        <option key={port} value={port}>{MINISTER_PORTFOLIO_META[port].title}</option>
                      ))
                    : ownedProvs
                        .filter((p) => appointRole !== 'wali_kota' || isProvinceCity(p))
                        .map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const target = appointTarget || (appointRole === 'menteri' ? 'keuangan' : ownedProvs[0]?.id || '');
                    if (activeCandId && target) actions.onAppointOfficial(appointRole, target, activeCandId);
                  }}
                  className="px-3 py-1.5 rounded bg-[#d4b06a] hover:bg-[#e2c27f] text-[#0b151f] font-bold text-xs cursor-pointer shrink-0"
                >
                  Lantik
                </button>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              ['semua', 'Semua'],
              ['menteri', 'Menteri'],
              ['gubernur', 'Gubernur'],
              ['wali_kota', 'Wali Kota'],
              ['bermasalah', 'Korup/Bermasalah'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRoleFilter(id)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer border ${
                  roleFilter === id
                    ? 'bg-[#d4b06a]/20 border-[#d4b06a]/60 text-[#f5d06c]'
                    : 'bg-[#0b151f] border-white/10 text-[#b4c4d4]'
                }`}
              >
                {label}
              </button>
            ))}
            <select
              value={promotePortfolio}
              onChange={(e) => setPromotePortfolio(e.target.value as MinisterPortfolio)}
              className="ml-auto px-2 py-1 rounded bg-[#0b151f] border border-white/15 text-[10px] text-[#dce5ee]"
              title="Portfolio tujuan saat mempromosikan Gubernur menjadi Menteri"
            >
              {MINISTER_PORTFOLIO_ORDER.map((port) => (
                <option key={port} value={port}>Promosi → {MINISTER_PORTFOLIO_META[port].title}</option>
              ))}
            </select>
          </div>

          {/* Official Roster */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {allOfficials.map((o) => {
              const roleLabel =
                o.role === 'menteri' && o.portfolio
                  ? MINISTER_PORTFOLIO_META[o.portfolio].title
                  : o.role === 'gubernur'
                    ? `Gubernur ${o.assignedProvinceId ? state.provinces[o.assignedProvinceId]?.name || '' : '(Cadangan)'}`
                    : `Wali Kota ${o.assignedProvinceId ? state.provinces[o.assignedProvinceId]?.name || '' : '(Cadangan)'}`;
              const friendNames = o.friendIds.map((id) => player.officials?.[id]?.name).filter(Boolean);
              const rivalNames = o.rivalIds.map((id) => player.officials?.[id]?.name).filter(Boolean);

              return (
                <div key={o.id} className="p-3 rounded-lg bg-[#0b151f] border border-white/10 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {o.name} <span className="text-[10px] font-normal text-[#9fb2c4]">({o.age} th)</span>
                      </div>
                      <div className="text-[10px] text-[#d4b06a] truncate">{roleLabel}</div>
                    </div>
                    <div className={`text-xs font-bold font-mono px-1.5 py-0.5 rounded bg-[#101c28] ${statColor(getOfficialScore(o))}`}>
                      {getOfficialScore(o)}
                    </div>
                  </div>
                  {renderTraitBadges(o)}
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono bg-[#101c28] rounded p-1.5">
                    <div><span className="text-[#7f96aa]">Adm:</span> <span className={statColor(o.administration)}>{o.administration}</span></div>
                    <div><span className="text-[#7f96aa]">Pmp:</span> <span className={statColor(o.leadership)}>{o.leadership}</span></div>
                    <div><span className="text-[#7f96aa]">Pgl:</span> <span className={statColor(o.experience)}>{o.experience}</span></div>
                    <div><span className="text-[#7f96aa]">Loy:</span> <span className={statColor(o.loyalty)}>{Math.round(o.loyalty)}</span></div>
                    <div><span className="text-[#7f96aa]">Amb:</span> <span className="text-purple-300">{o.ambition}</span></div>
                    <div><span className="text-[#7f96aa]">Kor:</span> <span className={statColor(o.corruption, true)}>{o.corruption}</span></div>
                  </div>
                  {(friendNames.length > 0 || rivalNames.length > 0) && (
                    <div className="text-[10px] text-[#9fb2c4] space-y-0.5">
                      {friendNames.length > 0 && <div>Sekutu politik: <span className="text-emerald-300">{friendNames.join(', ')}</span></div>}
                      {rivalNames.length > 0 && <div>Rival politik: <span className="text-rose-300">{rivalNames.join(', ')}</span></div>}
                    </div>
                  )}
                  <div className="text-[10px] text-[#9fb2c4] italic truncate">
                    {o.lastAction || 'Menjalankan tugas rutin.'} · Prestasi: {o.achievements}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {o.role !== 'menteri' && (
                      <button
                        type="button"
                        onClick={() => actions.onPromoteOfficial(o.id, promotePortfolio)}
                        className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowUpCircle className="w-3 h-3" /> Promosi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => actions.onRewardOfficial(o.id)}
                      className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 text-[10px] font-semibold cursor-pointer"
                    >
                      Hargai
                    </button>
                    <button
                      type="button"
                      onClick={() => actions.onReprimandOfficial(o.id)}
                      className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 text-[10px] font-semibold cursor-pointer"
                    >
                      Tegur
                    </button>
                    <button
                      type="button"
                      onClick={() => actions.onDismissOfficial(o.id)}
                      className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-300 text-[10px] font-semibold cursor-pointer"
                    >
                      Berhentikan
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: LAPORAN BERKALA */}
      {tab === 'laporan' && (
        <div className="space-y-2.5">
          {(!player.governanceReports || player.governanceReports.length === 0) ? (
            <div className="p-6 rounded-lg bg-[#0b151f] border border-white/10 text-center text-xs text-[#9fb2c4]">
              Belum ada laporan berkala. Klik tombol <strong className="text-[#f5d06c]">Giliran</strong> untuk menerima laporan pertama dari Gubernur & Menteri.
            </div>
          ) : (
            player.governanceReports.map((rep) => (
              <div key={rep.turn} className="p-3.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#f5d06c] flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" /> Laporan Giliran {rep.turn} ({MONTH_NAMES_ID[rep.month - 1] || rep.month} {rep.year})
                  </div>
                  <div className="text-[10px] font-mono text-[#9fb2c4]">
                    Proyek: <span className="text-emerald-300 font-bold">{rep.projectsCompleted}</span> · Kepuasan: <span className={statColor(rep.avgSatisfaction)}>{rep.avgSatisfaction}%</span>
                  </div>
                </div>
                <div className="text-xs text-[#dce5ee]">{rep.summary}</div>
                {rep.highlights.length > 0 && (
                  <ul className="text-[11px] text-emerald-300 space-y-0.5 list-disc list-inside">
                    {rep.highlights.map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                )}
                {rep.warnings.length > 0 && (
                  <ul className="text-[11px] text-rose-300 space-y-0.5 list-disc list-inside">
                    {rep.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
