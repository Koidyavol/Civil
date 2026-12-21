import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Flame,
  HeartPulse,
  Home,
  GraduationCap,
  Shield,
  Smile,
  TrendingUp,
  Users,
  Utensils,
  Zap,
  X,
  ShoppingBasket,
  Building2,
  UserCircle2,
  MapPin,
} from 'lucide-react';
import {
  CITIZEN_JOB_META,
  CitizenMood,
  CitizenPolicy,
  CONSCRIPTION_POLICY_META,
  ConscriptionPolicy,
  CRISIS_META,
  GameState,
  LIFE_NEED_META,
  LIFE_NEED_ORDER,
  MARKET_GOOD_META,
  MARKET_GOOD_ORDER,
  NEED_META,
  NEED_ORDER,
  NeedType,
  RATION_POLICY_META,
  RationPolicy,
  RESOURCE_CATALOG,
  SocialProgramType,
  TAX_POLICY_META,
  TaxPolicy,
  WELFARE_POLICY_META,
  WelfarePolicy,
} from '../game/types';
import { getDefaultCitizenPolicy, getSocialProgramCost } from '../game/engine';
import { getStapleSubsidyCost } from '../game/welfare';

type CitTab = 'ringkasan' | 'pasar' | 'wilayah' | 'warga';

interface CitizensModalProps {
  state: GameState;
  onClose: () => void;
  onSetPolicy: (patch: Partial<CitizenPolicy>) => void;
  onSetStapleSubsidy?: (pct: number) => void;
  onRunProgram: (program: SocialProgramType) => void;
  onJumpToProvince: (provinceId: string) => void;
}

const NEED_ICON: Record<NeedType, React.ReactNode> = {
  pangan: <Utensils className="w-3.5 h-3.5" />,
  energi: <Zap className="w-3.5 h-3.5" />,
  kesehatan: <HeartPulse className="w-3.5 h-3.5" />,
  pendidikan: <GraduationCap className="w-3.5 h-3.5" />,
  perumahan: <Home className="w-3.5 h-3.5" />,
  keamanan: <Shield className="w-3.5 h-3.5" />,
};

const MOOD_LABEL: Record<CitizenMood, { text: string; color: string }> = {
  makmur: { text: 'Makmur', color: '#4ade80' },
  puas: { text: 'Puas', color: '#86efac' },
  waspada: { text: 'Waspada', color: '#f5d06c' },
  gelisah: { text: 'Gelisah', color: '#fb923c' },
  krisis: { text: 'Krisis', color: '#f87171' },
};

const TIER_META = {
  sejahtera: { label: 'Sejahtera', color: '#4ade80' },
  cukup: { label: 'Cukup', color: '#38bdf8' },
  rentan: { label: 'Rentan', color: '#fbbf24' },
  miskin: { label: 'Miskin', color: '#f87171' },
};

const NEED_STATUS = (v: number): { label: string; color: string } => {
  if (v >= 80) return { label: 'Terpenuhi', color: '#4ade80' };
  if (v >= 60) return { label: 'Cukup', color: '#93c5fd' };
  if (v >= 40) return { label: 'Kurang', color: '#f59e0b' };
  return { label: 'Krisis', color: '#f87171' };
};

export const CitizensModal: React.FC<CitizensModalProps> = ({
  state,
  onClose,
  onSetPolicy,
  onSetStapleSubsidy,
  onRunProgram,
  onJumpToProvince,
}) => {
  const player = state.nations[state.playerNationId];
  const [tab, setTab] = useState<CitTab>('ringkasan');
  const [selectedProvId, setSelectedProvId] = useState<string>('');
  const [sortMode, setSortMode] = useState<'miskin' | 'pengangguran' | 'pangan' | 'puas'>('miskin');

  const ownedProvs = useMemo(
    () => Object.values(state.provinces).filter((p) => p.ownerId === state.playerNationId),
    [state.provinces, state.playerNationId]
  );

  const sortedProvs = useMemo(() => {
    return [...ownedProvs].sort((a, b) => {
      const wa = a.welfare;
      const wb = b.welfare;
      if (sortMode === 'miskin') return (wb?.povertyRate || 0) - (wa?.povertyRate || 0);
      if (sortMode === 'pengangguran') return (wb?.unemploymentRate || 0) - (wa?.unemploymentRate || 0);
      if (sortMode === 'pangan') return (wa?.foodAvailability || 50) - (wb?.foodAvailability || 50);
      return (wa?.avgSatisfaction || 50) - (wb?.avgSatisfaction || 50);
    });
  }, [ownedProvs, sortMode]);

  if (!player) return null;

  const pol = player.policies || getDefaultCitizenPolicy(player.ideology);
  const c = player.citizens;
  if (!c) return null;

  const moodInfo = MOOD_LABEL[c.mood];
  const prodPct = Math.round((c.productivity - 1) * 100);
  const growthPct = Math.round((c.popGrowthMod - 1) * 100);

  // Kingdom welfare averages computed directly from living individuals across provinces/cities
  const provCount = Math.max(1, ownedProvs.length);
  const kPoverty = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.povertyRate ?? 0), 0) / provCount);
  const kUnemp = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.unemploymentRate ?? 0), 0) / provCount);
  const kFood = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.foodAvailability ?? c.needs.pangan), 0) / provCount);
  const kWater = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.waterAccess ?? 65), 0) / provCount);
  const kHealth = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.healthAccess ?? c.needs.kesehatan), 0) / provCount);
  const kEdu = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.educationAccess ?? c.needs.pendidikan), 0) / provCount);
  const kSat = Math.round(ownedProvs.reduce((s, p) => s + (p.welfare?.avgSatisfaction ?? c.approval), 0) / provCount);
  const kPriceIdx = ownedProvs[0]?.welfare?.priceIndex ?? 100;
  const subPct = player.stapleSubsidy || 0;
  const subCost = getStapleSubsidyCost(player);

  const activeProv = state.provinces[selectedProvId] || sortedProvs[0];

  const hotspotProvs = [...ownedProvs]
    .sort((a, b) => (b.unrest || 0) - (a.unrest || 0) || a.stability - b.stability)
    .slice(0, 6);

  const programs: Array<{ id: SocialProgramType; name: string; desc: string }> = [
    { id: 'subsidi_pangan', name: 'Bantuan Pangan', desc: `+${Math.round(14 + player.totalProvinces * 3.5)} Pangan & turunkan kerusuhan` },
    { id: 'festival_rakyat', name: 'Festival Rakyat', desc: '+11 Stabilitas & redam gelisah nasional' },
    { id: 'dialog_damai', name: 'Dialog Publik', desc: '-14 Kelelahan Perang & -18 kerusuhan' },
    { id: 'fasilitas_umum', name: 'Klinik & Sekolah', desc: '+Perkembangan wilayah lemah & +10 Riset' },
  ];

  const civFood = c.civilianUpkeep.pangan || 0;
  const civOil = c.civilianUpkeep.minyak || 0;
  const civSteel = c.civilianUpkeep.besi || 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-[#071018]/78"
      role="dialog"
      aria-modal="true"
      aria-label="Rakyat dan Kesejahteraan"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-xl bg-[#101c28] border border-[#d4b06a]/38 text-[#edf1f5] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[#d4b06a] shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                Rakyat &amp; Kesejahteraan Terintegrasi
              </h2>
              <p className="text-[11px] sm:text-xs text-[#9fb2c4] truncate">
                Populasi: <span className="font-mono-num text-white">{(player.totalPopulation / 1000).toFixed(2)} jt</span> · Status:{' '}
                <span className="font-semibold" style={{ color: moodInfo.color }}>{moodInfo.text}</span> · Indeks Harga:{' '}
                <span className={`font-mono-num font-semibold ${kPriceIdx >= 120 ? 'text-rose-400' : 'text-emerald-300'}`}>{kPriceIdx}%</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Tutup modal rakyat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto atlas-scroll flex-1 space-y-4">
          {/* Kingdom-wide Welfare KPI Strip */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            <div className="p-2 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5]">Kepuasan</div>
              <div className="text-sm font-mono-num font-bold" style={{ color: moodInfo.color }}>{kSat}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5]">Kemiskinan</div>
              <div className={`text-sm font-mono-num font-bold ${kPoverty >= 25 ? 'text-rose-400' : 'text-[#f5d06c]'}`}>{kPoverty}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5]">Pengangguran</div>
              <div className={`text-sm font-mono-num font-bold ${kUnemp >= 20 ? 'text-amber-400' : 'text-emerald-300'}`}>{kUnemp}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5]">Makanan</div>
              <div className="text-sm font-mono-num font-bold text-emerald-300">{kFood}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5]">Air Bersih</div>
              <div className="text-sm font-mono-num font-bold text-sky-300">{kWater}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5]">Sehat / Didik</div>
              <div className="text-sm font-mono-num font-bold text-indigo-300">{kHealth}/{kEdu}</div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-2.5">
            {[
              { id: 'ringkasan' as CitTab, label: 'Ringkasan & Kebijakan', icon: <Smile className="w-3.5 h-3.5" /> },
              { id: 'pasar' as CitTab, label: 'Pasar & Harga Pokok', icon: <ShoppingBasket className="w-3.5 h-3.5" /> },
              { id: 'wilayah' as CitTab, label: `Provinsi & Kota (${ownedProvs.length})`, icon: <Building2 className="w-3.5 h-3.5" /> },
              { id: 'warga' as CitTab, label: 'Warga & 14 Kebutuhan', icon: <UserCircle2 className="w-3.5 h-3.5" /> },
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
              </button>
            ))}
          </div>

          {/* TAB 1: RINGKASAN & KEBIJAKAN */}
          {tab === 'ringkasan' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
                  <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                    <Flame className="w-3 h-3 text-[#f97316]" /> Risiko Kerusuhan
                  </div>
                  <div className={`text-base font-mono-num font-bold mt-0.5 ${c.unrest >= 55 ? 'text-[#f87171]' : c.unrest >= 30 ? 'text-[#fbbf24]' : 'text-white'}`}>
                    {c.unrest}/100
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
                  <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-[#38bdf8]" /> Produktivitas Kerja
                  </div>
                  <div className={`text-base font-mono-num font-bold mt-0.5 ${prodPct >= 0 ? 'text-[#6ee0a4]' : 'text-[#eb7565]'}`}>
                    {prodPct >= 0 ? `+${prodPct}%` : `${prodPct}%`}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
                  <div className="text-[10px] text-[#8ea2b5]">Pertumbuhan Penduduk</div>
                  <div className={`text-base font-mono-num font-bold mt-0.5 ${growthPct >= 0 ? 'text-[#6ee0a4]' : 'text-[#eb7565]'}`}>
                    {growthPct >= 0 ? `+${growthPct}%` : `${growthPct}%`}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
                  <div className="text-[10px] text-[#8ea2b5]">Layanan Sosial + Subsidi</div>
                  <div className="text-base font-mono-num font-bold text-[#f5d06c] mt-0.5">
                    -{c.welfareCost + subCost}e/g
                  </div>
                </div>
              </div>

              {(c.approval < 45 || c.unrest >= 55 || kPoverty >= 30) && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-950/55 border border-red-500/45 text-xs text-[#ffd4cf] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#f87171]" />
                  <span>
                    <strong>Peringatan Kesejahteraan!</strong> Warga menghadapi tekanan hidup. Turunkan pajak, aktifkan <strong>Subsidi Pokok</strong>, tingkatkan jaminan sosial, atau bangun pertanian/pabrik.
                  </span>
                </div>
              )}

              {/* Staple Subsidy Control */}
              {onSetStapleSubsidy && (
                <div className="p-3 rounded-lg bg-[#0b151f] border border-[#d4b06a]/30 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#f5d06c]">Subsidi Kebutuhan Pokok Kerajaan</div>
                    <div className="text-[11px] text-[#9fb2c4]">
                      Menurunkan harga beras, daging, ikan, sayur, buah, pakaian &amp; air bersih bagi seluruh rakyat.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[0, 15, 30].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => onSetStapleSubsidy(pct)}
                        className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer border transition-colors ${
                          subPct === pct
                            ? 'bg-[#d4b06a] text-[#0d1924] border-[#d4b06a]'
                            : 'bg-[#101c28] text-[#dce5ee] border-white/15 hover:bg-white/10'
                        }`}
                      >
                        {pct === 0 ? 'Tanpa Subsidi' : `Subsidi ${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 6 National Core Needs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {NEED_ORDER.map((nt) => {
                  const meta = NEED_META[nt];
                  const val = c.needs[nt];
                  const st = NEED_STATUS(val);
                  return (
                    <div key={nt} className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <span style={{ color: meta.color }}>{NEED_ICON[nt]}</span>
                          {meta.name}
                        </span>
                        <span className="text-xs font-mono-num font-bold" style={{ color: st.color }}>{val}%</span>
                      </div>
                      <div className="h-1.5 rounded bg-white/10 overflow-hidden">
                        <div className="h-full transition-all" style={{ width: `${val}%`, backgroundColor: meta.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Civilian Resource Consumption */}
              <div className="px-3 py-2 rounded-lg bg-[#0b151f] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#9fb2c4] font-medium">Konsumsi Sipil per Giliran:</span>
                <div className="flex flex-wrap items-center gap-3 font-mono-num">
                  <span style={{ color: RESOURCE_CATALOG.pangan.color }}>Pangan -{civFood}</span>
                  <span style={{ color: RESOURCE_CATALOG.minyak.color }}>Minyak -{civOil}</span>
                  <span style={{ color: RESOURCE_CATALOG.besi.color }}>Baja -{civSteel}</span>
                </div>
              </div>

              {/* Government Policies */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-white/10">
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Tarif Pajak</span>
                    <span className="text-[10px] text-[#9fb2c4]">{TAX_POLICY_META[pol.taxRate].desc}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['rendah', 'normal', 'tinggi', 'perang'] as TaxPolicy[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSetPolicy({ taxRate: k })}
                        className={`py-1.5 rounded text-[10px] font-semibold cursor-pointer ${
                          pol.taxRate === k ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                        }`}
                      >
                        {TAX_POLICY_META[k].name.replace('Pajak ', '')}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Jatah Pangan</span>
                    <span className="text-[10px] text-[#9fb2c4]">{RATION_POLICY_META[pol.rationLevel].desc}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['hemat', 'normal', 'melimpah'] as RationPolicy[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSetPolicy({ rationLevel: k })}
                        className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                          pol.rationLevel === k ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                        }`}
                      >
                        {RATION_POLICY_META[k].name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Jaminan Sosial</span>
                    <span className="text-[10px] text-[#9fb2c4]">{WELFARE_POLICY_META[pol.welfareLevel].desc}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['minim', 'standar', 'sejahtera'] as WelfarePolicy[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSetPolicy({ welfareLevel: k })}
                        className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                          pol.welfareLevel === k ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                        }`}
                      >
                        {WELFARE_POLICY_META[k].name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Wajib Militer</span>
                    <span className="text-[10px] text-[#9fb2c4]">{CONSCRIPTION_POLICY_META[pol.conscription].desc}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['sukarela', 'terbatas', 'wajib'] as ConscriptionPolicy[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSetPolicy({ conscription: k })}
                        className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                          pol.conscription === k ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                        }`}
                      >
                        {CONSCRIPTION_POLICY_META[k].name.replace(' Militer', '')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Civic Programs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-white/10">
                {programs.map((pr) => {
                  const cost = getSocialProgramCost(player, pr.id);
                  const canAfford = player.treasury >= cost;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onRunProgram(pr.id)}
                      className="p-2.5 rounded-lg bg-[#162838] hover:bg-[#1e374d] disabled:bg-white/5 disabled:opacity-50 border border-white/10 text-left flex flex-col justify-between gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{pr.name}</div>
                        <div className="text-[10px] text-[#9fb2c4] leading-snug mt-0.5">{pr.desc}</div>
                      </div>
                      <div className="text-[11px] font-mono-num font-bold text-[#f5d06c]">{cost} emas</div>
                    </button>
                  );
                })}
              </div>

              {/* Unrest Hotspots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {hotspotProvs.map((p) => {
                  const u = Math.round(p.unrest || 0);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onJumpToProvince(p.id);
                        onClose();
                      }}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#0b151f] hover:bg-white/8 border border-white/8 text-xs text-left cursor-pointer"
                    >
                      <span className="truncate text-white font-medium">{p.name}</span>
                      <span className="font-mono-num shrink-0 flex items-center gap-2 text-[11px]">
                        <span className={p.stability < 55 ? 'text-[#eb7565]' : 'text-[#9fb2c4]'}>Stab {p.stability}%</span>
                        <span className={u >= 60 ? 'text-[#f87171] font-bold' : u >= 30 ? 'text-[#fbbf24]' : 'text-[#6ee0a4]'}>Rusuh {u}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: PASAR BAHAN POKOK & HARGA DINAMIS */}
          {tab === 'pasar' && (
            <div className="space-y-3">
              <div className="text-xs text-[#9fb2c4]">
                Harga barang berubah otomatis mengikuti produksi nyata dari <strong>Petani, Peternak, Nelayan, Pekerja</strong> serta bangunan &amp; kebijakan <strong>Subsidi Pokok ({subPct}%)</strong>.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {MARKET_GOOD_ORDER.map((gk) => {
                  const meta = MARKET_GOOD_META[gk];
                  const data = player.marketGoods?.[gk];
                  if (!data) return null;
                  const net = Math.round((data.production - data.demand) * 10) / 10;
                  const pctPrice = Math.round((data.price / data.basePrice) * 100);
                  return (
                    <div key={gk} className="p-3 rounded-lg bg-[#0b151f] border border-white/10 space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-sm font-bold" style={{ color: meta.color }}>{meta.name}</div>
                          <div className="text-[10px] text-[#9fb2c4]">Produsen: {meta.producer}</div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-sm font-bold text-white">{data.price}e</div>
                          <div className={`text-[10px] font-semibold ${pctPrice >= 120 ? 'text-rose-400' : pctPrice <= 90 ? 'text-emerald-300' : 'text-[#9fb2c4]'}`}>
                            {pctPrice}% normal
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-1 text-[10px] font-mono-num bg-[#101c28] rounded p-1.5">
                        <div>
                          <div className="text-[#7f96aa]">Stok</div>
                          <div className="text-white font-bold">{Math.round(data.stock)}</div>
                        </div>
                        <div>
                          <div className="text-[#7f96aa]">Produksi</div>
                          <div className="text-emerald-300 font-bold">+{data.production}</div>
                        </div>
                        <div>
                          <div className="text-[#7f96aa]">Neraca</div>
                          <div className={`font-bold ${net >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                            {net >= 0 ? `+${net}` : net}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: LAPORAN KESEJAHTERAAN PROVINSI & KOTA */}
          {tab === 'wilayah' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#9fb2c4] mr-1">Urutkan:</span>
                {([
                  ['miskin', 'Kemiskinan Tertinggi'],
                  ['pengangguran', 'Pengangguran Tertinggi'],
                  ['pangan', 'Pangan Terendah'],
                  ['puas', 'Kepuasan Terendah'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSortMode(id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer border ${
                      sortMode === id
                        ? 'bg-[#d4b06a]/20 border-[#d4b06a]/60 text-[#f5d06c]'
                        : 'bg-[#0b151f] border-white/10 text-[#b4c4d4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {sortedProvs.map((p) => {
                  const w = p.welfare;
                  const gov = p.governorId ? player.officials?.[p.governorId] : undefined;
                  const mayor = p.mayorId ? player.officials?.[p.mayorId] : undefined;
                  return (
                    <div key={p.id} className="p-3 rounded-lg bg-[#0b151f] border border-white/10 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-white">{p.name}</div>
                          <div className="text-[11px] text-[#9fb2c4]">
                            Gubernur: <strong className="text-[#dce5ee]">{gov?.name || '-'}</strong>
                            {mayor && <> · Wali Kota: <strong className="text-[#dce5ee]">{mayor.name}</strong></>}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProvId(p.id);
                              setTab('warga');
                            }}
                            className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-[10px] font-semibold cursor-pointer"
                          >
                            Lihat Warga ({w?.residents.length || 0})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToProvince(p.id);
                              onClose();
                            }}
                            className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 border border-white/15 text-[#dce5ee] text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            <MapPin className="w-3 h-3 text-[#d4b06a]" /> Peta
                          </button>
                        </div>
                      </div>
                      {w && (
                        <>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[10px] font-mono-num bg-[#101c28] rounded p-2">
                            <div><div className="text-[#7f96aa]">Pendapatan</div><div className="text-[#f5d06c] font-bold">{w.avgIncome}e</div></div>
                            <div><div className="text-[#7f96aa]">Miskin</div><div className={w.povertyRate >= 25 ? 'text-rose-400 font-bold' : 'text-white font-bold'}>{w.povertyRate}%</div></div>
                            <div><div className="text-[#7f96aa]">Nganggur</div><div className={w.unemploymentRate >= 20 ? 'text-amber-400 font-bold' : 'text-white font-bold'}>{w.unemploymentRate}%</div></div>
                            <div><div className="text-[#7f96aa]">Pangan/Air</div><div className="text-emerald-300 font-bold">{w.foodAvailability}/{w.waterAccess}</div></div>
                            <div><div className="text-[#7f96aa]">Sehat/Didik</div><div className="text-indigo-300 font-bold">{w.healthAccess}/{w.educationAccess}</div></div>
                            <div><div className="text-[#7f96aa]">Kepuasan</div><div className={w.avgSatisfaction >= 65 ? 'text-emerald-300 font-bold' : 'text-rose-400 font-bold'}>{w.avgSatisfaction}%</div></div>
                          </div>
                          {w.activeCrises.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {w.activeCrises.map((code) => (
                                <span
                                  key={code}
                                  title={CRISIS_META[code].fix}
                                  className="text-[10px] px-1.5 py-0.5 rounded border font-semibold"
                                  style={{
                                    color: CRISIS_META[code].color,
                                    borderColor: `${CRISIS_META[code].color}45`,
                                    backgroundColor: `${CRISIS_META[code].color}16`,
                                  }}
                                >
                                  {CRISIS_META[code].name}
                                </span>
                              ))}
                            </div>
                          )}
                          {w.lastResponse && (
                            <div className="text-[10px] text-emerald-300 italic">Tindakan pejabat: {w.lastResponse}</div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: WARGA INDIVIDU & 14 KEBUTUHAN HIDUP */}
          {tab === 'warga' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs text-[#9fb2c4] flex items-center gap-2">
                  Pilih Provinsi / Kota:
                  <select
                    value={activeProv?.id || ''}
                    onChange={(e) => setSelectedProvId(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-[#0b151f] border border-white/15 text-xs text-white"
                  >
                    {ownedProvs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Puas {p.welfare?.avgSatisfaction ?? 60}% · Miskin {p.welfare?.povertyRate ?? 0}%)
                      </option>
                    ))}
                  </select>
                </label>
                {activeProv?.welfare && (
                  <span className="text-[11px] font-mono-num text-[#9fb2c4]">
                    {activeProv.welfare.residents.length} warga sampel · Pendapatan rata-rata <strong className="text-[#f5d06c]">{activeProv.welfare.avgIncome}e</strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {(activeProv?.welfare?.residents || []).map((r) => {
                  const jMeta = CITIZEN_JOB_META[r.job];
                  const tMeta = TIER_META[r.tier];
                  return (
                    <div key={r.id} className="p-3 rounded-lg bg-[#0b151f] border border-white/10 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {r.name} <span className="text-[10px] font-normal text-[#9fb2c4]">({r.age} th · Kel. {r.familySize})</span>
                          </div>
                          <div className="text-[10px] font-semibold" style={{ color: jMeta.color }}>
                            {jMeta.name} · Penghasilan {r.income}e · Tabungan {r.savings}e
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono-num font-bold" style={{ color: tMeta.color }}>{r.satisfaction}%</div>
                          <div className="text-[10px]" style={{ color: tMeta.color }}>{tMeta.label}</div>
                        </div>
                      </div>
                      <div className="text-[10px] text-[#9fb2c4] italic">{r.routine}</div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] bg-[#101c28] rounded p-2">
                        {LIFE_NEED_ORDER.map((lk) => {
                          const lm = LIFE_NEED_META[lk];
                          const val = r.needs[lk];
                          return (
                            <div key={lk} className="flex items-center justify-between gap-1">
                              <span className="text-[#9fb2c4] truncate">{lm.name}</span>
                              <span className={`font-mono-num font-bold ${val >= 70 ? 'text-emerald-300' : val >= 48 ? 'text-[#f5d06c]' : 'text-rose-400'}`}>
                                {val}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
