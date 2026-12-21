import React from 'react';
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
} from 'lucide-react';
import {
  CitizenMood,
  CitizenPolicy,
  CONSCRIPTION_POLICY_META,
  ConscriptionPolicy,
  GameState,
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

interface CitizensModalProps {
  state: GameState;
  onClose: () => void;
  onSetPolicy: (patch: Partial<CitizenPolicy>) => void;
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
  onRunProgram,
  onJumpToProvince,
}) => {
  const player = state.nations[state.playerNationId];
  if (!player) return null;

  const pol = player.policies || getDefaultCitizenPolicy(player.ideology);
  const c = player.citizens;
  if (!c) return null;

  const moodInfo = MOOD_LABEL[c.mood];
  const prodPct = Math.round((c.productivity - 1) * 100);
  const growthPct = Math.round((c.popGrowthMod - 1) * 100);

  const hotspotProvs = Object.values(state.provinces)
    .filter((p) => p.ownerId === player.id)
    .sort((a, b) => (b.unrest || 0) - (a.unrest || 0) || a.stability - b.stability)
    .slice(0, 6);

  const programs: Array<{ id: SocialProgramType; name: string; desc: string }> = [
    {
      id: 'subsidi_pangan',
      name: 'Bantuan Pangan',
      desc: `+${Math.round(14 + player.totalProvinces * 3.5)} Pangan & turunkan kerusuhan`,
    },
    {
      id: 'festival_rakyat',
      name: 'Festival Rakyat',
      desc: '+11 Stabilitas & redam gelisah nasional',
    },
    {
      id: 'dialog_damai',
      name: 'Dialog Publik',
      desc: '-14 Kelelahan Perang & -18 kerusuhan',
    },
    {
      id: 'fasilitas_umum',
      name: 'Klinik & Sekolah',
      desc: '+Perkembangan wilayah lemah & +10 Riset',
    },
  ];

  const civFood = c.civilianUpkeep.pangan || 0;
  const civOil = c.civilianUpkeep.minyak || 0;
  const civSteel = c.civilianUpkeep.besi || 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#071018]/74"
      role="dialog"
      aria-modal="true"
      aria-label="Rakyat dan Kesejahteraan"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl bg-[#101c28] border border-[#d4b06a]/38 text-[#edf1f5] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[#d4b06a] shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white leading-tight">
                Rakyat &amp; Kesejahteraan Sosial
              </h2>
              <p className="text-xs text-[#9fb2c4] truncate">
                Populasi: <span className="font-mono-num text-white">{(player.totalPopulation / 1000).toFixed(2)} jt jiwa</span> · Status:{' '}
                <span className="font-semibold" style={{ color: moodInfo.color }}>
                  {moodInfo.text}
                </span>{' '}
                · Kas: <span className="font-mono-num text-[#f5d06c]">{player.treasury.toLocaleString('id-ID')}e</span>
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

        <div className="p-5 overflow-y-auto atlas-scroll flex-1 space-y-4">
          {/* Top KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                <Smile className="w-3 h-3 text-[#6ee0a4]" /> Kepuasan Rakyat
              </div>
              <div className="text-base font-mono-num font-bold mt-0.5" style={{ color: moodInfo.color }}>
                {c.approval}%
              </div>
            </div>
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
              <div className="text-[10px] text-[#8ea2b5]">Biaya Layanan Sosial</div>
              <div className="text-base font-mono-num font-bold text-[#f5d06c] mt-0.5">
                -{c.welfareCost}e/g
              </div>
            </div>
          </div>

          {/* Unrest / Crisis Banner */}
          {(c.approval < 45 || c.unrest >= 55) && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-950/55 border border-red-500/45 text-xs text-[#ffd4cf] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#f87171]" />
              <span>
                <strong>Rakyat Gelisah!</strong> Risiko mogok kerja &amp; pemberontakan meningkat. Turunkan pajak, tingkatkan jaminan sosial, cukupi pangan/BBM, atau jalankan program bantuan cepat.
              </span>
            </div>
          )}

          {/* 6 Citizen Needs Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-white">6 Kebutuhan Dasar Rakyat</h3>
              <span className="text-[11px] font-mono-num text-[#9fb2c4]">
                Pertumbuhan penduduk: <strong className={growthPct >= 0 ? 'text-[#6ee0a4]' : 'text-[#eb7565]'}>{growthPct >= 0 ? `+${growthPct}%` : `${growthPct}%`}</strong>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {NEED_ORDER.map((nt) => {
                const meta = NEED_META[nt];
                const val = c.needs[nt];
                const st = NEED_STATUS(val);
                return (
                  <div key={nt} className="p-3 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <span style={{ color: meta.color }}>{NEED_ICON[nt]}</span>
                        {meta.name}
                      </span>
                      <span className="text-xs font-mono-num font-bold" style={{ color: st.color }}>
                        {val}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded bg-white/10 overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${val}%`, backgroundColor: meta.color }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#8ea2b5] truncate pr-1">{meta.desc}</span>
                      <span className="font-semibold shrink-0" style={{ color: st.color }}>
                        {st.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Civilian Resource Consumption Strip */}
          <div className="px-3.5 py-2.5 rounded-lg bg-[#0b151f] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#9fb2c4] font-medium">Konsumsi Sipil per Giliran:</span>
            <div className="flex flex-wrap items-center gap-3 font-mono-num">
              <span style={{ color: RESOURCE_CATALOG.pangan.color }}>
                Pangan -{civFood}
                <span className="text-[#7f92a3]"> (total -{player.resourceUpkeep.pangan})</span>
              </span>
              <span style={{ color: RESOURCE_CATALOG.minyak.color }}>
                Minyak -{civOil}
                <span className="text-[#7f92a3]"> (total -{player.resourceUpkeep.minyak})</span>
              </span>
              <span style={{ color: RESOURCE_CATALOG.besi.color }}>
                Baja -{civSteel}
                <span className="text-[#7f92a3]"> (total -{player.resourceUpkeep.besi})</span>
              </span>
            </div>
          </div>

          {/* Government Social Policies */}
          <div className="space-y-2.5 pt-1 border-t border-white/10">
            <h3 className="text-xs font-semibold text-white">Kebijakan Negara terhadap Rakyat</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Tax Rate */}
              <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Tarif Pajak Rakyat</span>
                  <span className="text-[10px] text-[#9fb2c4]">{TAX_POLICY_META[pol.taxRate].desc}</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['rendah', 'normal', 'tinggi', 'perang'] as TaxPolicy[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onSetPolicy({ taxRate: k })}
                      className={`py-1.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                        pol.taxRate === k
                          ? 'bg-[#d4b06a] text-[#0d1924]'
                          : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                      }`}
                    >
                      {TAX_POLICY_META[k].name.replace('Pajak ', '')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ration Level */}
              <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Jatah Pangan &amp; Energi</span>
                  <span className="text-[10px] text-[#9fb2c4]">{RATION_POLICY_META[pol.rationLevel].desc}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['hemat', 'normal', 'melimpah'] as RationPolicy[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onSetPolicy({ rationLevel: k })}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                        pol.rationLevel === k
                          ? 'bg-[#d4b06a] text-[#0d1924]'
                          : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                      }`}
                    >
                      {RATION_POLICY_META[k].name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Welfare Level */}
              <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Jaminan Sosial &amp; Layanan</span>
                  <span className="text-[10px] text-[#9fb2c4]">{WELFARE_POLICY_META[pol.welfareLevel].desc}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['minim', 'standar', 'sejahtera'] as WelfarePolicy[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onSetPolicy({ welfareLevel: k })}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                        pol.welfareLevel === k
                          ? 'bg-[#d4b06a] text-[#0d1924]'
                          : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                      }`}
                    >
                      {WELFARE_POLICY_META[k].name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Conscription */}
              <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Sistem Wajib Militer</span>
                  <span className="text-[10px] text-[#9fb2c4]">{CONSCRIPTION_POLICY_META[pol.conscription].desc}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['sukarela', 'terbatas', 'wajib'] as ConscriptionPolicy[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onSetPolicy({ conscription: k })}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                        pol.conscription === k
                          ? 'bg-[#d4b06a] text-[#0d1924]'
                          : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
                      }`}
                    >
                      {CONSCRIPTION_POLICY_META[k].name.replace(' Militer', '')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Civic Programs */}
          <div className="pt-1 border-t border-white/10">
            <h3 className="text-xs font-semibold text-white mb-2">Program Cepat Kesejahteraan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {programs.map((pr) => {
                const cost = getSocialProgramCost(player, pr.id);
                const canAfford = player.treasury >= cost;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onRunProgram(pr.id)}
                    className="p-2.5 rounded-lg bg-[#162838] hover:bg-[#1e374d] disabled:bg-white/5 disabled:opacity-50 border border-white/10 text-left flex flex-col justify-between gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{pr.name}</div>
                      <div className="text-[10px] text-[#9fb2c4] leading-snug mt-0.5">{pr.desc}</div>
                    </div>
                    <div className="text-[11px] font-mono-num font-bold text-[#f5d06c]">
                      {cost} emas
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active World Breakaway States & Terrorist Factions */}
          {(() => {
            const rebels = Object.values(state.nations).filter(
              (x) => x.alive && (x.factionType === 'separatis' || x.factionType === 'teroris')
            );
            return (
              <div className="pt-1 border-t border-white/10">
                <div className="text-xs font-semibold text-white mb-2">
                  Negara Separatis &amp; Wilayah Teroris Aktif ({rebels.length})
                </div>
                {rebels.length === 0 ? (
                  <div className="text-[11px] text-[#8ea2b5] py-2 px-3 rounded bg-[#0b151f] border border-white/8">
                    Belum ada negara separatisme atau wilayah yang dikuasai teroris saat ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {rebels.map((rb) => (
                      <button
                        key={rb.id}
                        type="button"
                        onClick={() => {
                          onJumpToProvince(rb.capitalProvinceId);
                          onClose();
                        }}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#0b151f] hover:bg-white/8 border border-white/8 text-xs text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/25"
                            style={{ backgroundColor: rb.color }}
                          />
                          <span className="truncate text-white font-medium">{rb.name}</span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold shrink-0 ${
                            rb.factionType === 'teroris' ? 'text-[#f87171]' : 'text-[#5eead4]'
                          }`}
                        >
                          {rb.factionType === 'teroris' ? `Teroris (${rb.totalProvinces})` : `Separatis (${rb.totalProvinces})`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Unrest Hotspots */}
          <div>
            <div className="text-xs font-semibold text-white mb-2">
              Provinsi Paling Rawan / Butuh Perhatian
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {hotspotProvs.map((p) => {
                const u = Math.round(p.unrest || 0);
                const ins = Math.round(p.insurgencyLevel || 0);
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
                      <span className={p.stability < 55 ? 'text-[#eb7565]' : 'text-[#9fb2c4]'}>
                        Stab {p.stability}%
                      </span>
                      <span className={u >= 60 ? 'text-[#f87171] font-bold' : u >= 30 ? 'text-[#fbbf24]' : 'text-[#6ee0a4]'}>
                        Rusuh {u}
                      </span>
                      {ins >= 20 && (
                        <span className="text-[#ff8787]">Sel {ins}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
