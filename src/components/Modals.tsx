import React, { useMemo, useState } from 'react';
import {
  X,
  FlaskConical,
  Globe,
  Trophy,
  Search,
  Save,
  RotateCcw,
  Home,
  Volume2,
  VolumeX,
  Swords,
  Crown,
  Shield,
  Landmark,
} from 'lucide-react';
import {
  AssistantProfile,
  CitizenPolicy,
  GameState,
  IDEOLOGY_META,
  IdeologyType,
  SocialProgramType,
  TECH_CATALOG,
  TechType,
  UNIT_CATALOG,
  UNIT_ORDER,
  ResourceType,
} from '../game/types';
import { DIPLO_COOLDOWN, DiplomacyAction, getRelation, getSortedRankings, getTechCost } from '../game/engine';
import { AssistantCommand } from '../game/assistant';
import { UNIT_ACCENT_COLOR, UnitIcon } from './UnitIcons';
import { ResourceModal } from './ResourceModal';
import { CitizensModal } from './CitizensModal';
import { AssistantModal } from './AssistantModal';
import { GovernanceActions, GovernanceModal } from './GovernanceModal';

export type ActiveModal = 'none' | 'assistant' | 'government' | 'military' | 'resources' | 'citizens' | 'tech' | 'diplomacy' | 'rankings' | 'search' | 'menu';

interface ModalsProps {
  state: GameState;
  activeModal: ActiveModal;
  onClose: () => void;
  onResearch: (tech: TechType) => void;
  onChangeIdeology: (ideology: IdeologyType) => void;
  onDiplomacy: (targetNationId: string, action: DiplomacyAction) => void;
  onBuyResource: (resource: ResourceType, amount: number) => void;
  onSellResource: (resource: ResourceType, amount: number) => void;
  onSetCitizenPolicy: (patch: Partial<CitizenPolicy>) => void;
  onSetStapleSubsidy?: (pct: number) => void;
  onRunSocialProgram: (program: SocialProgramType) => void;
  onAssistantCommand: (cmd: AssistantCommand) => void;
  onUpdateAssistant: (profile: Pick<AssistantProfile, 'name' | 'personality' | 'ideology'>) => void;
  governanceActions: GovernanceActions;
  govFocusProvinceId?: string | null;
  onJumpToProvince: (provinceId: string) => void;
  onSave: () => void;
  onLoad: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onContinueSandbox: () => void;
  onMobilize: () => void;
  hasSave: boolean;
  muted: boolean;
  onToggleMute: () => void;
}

const ModalShell: React.FC<{
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, icon, onClose, maxWidth = 'max-w-2xl', children }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#071018]/78"
    onClick={onClose}
  >
    <div
      className={`w-full ${maxWidth} max-h-[84vh] flex flex-col rounded-xl bg-[#101c28] border border-[#d4b06a]/35 text-[#eef2f5] shadow-2xl overflow-hidden`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[#d4b06a] shrink-0">{icon}</span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white truncate">{title}</h2>
            {subtitle && <div className="text-xs text-[#9fb2c4] truncate">{subtitle}</div>}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          aria-label="Tutup jendela"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 overflow-y-auto atlas-scroll flex-1">{children}</div>
    </div>
  </div>
);

export const Modals: React.FC<ModalsProps> = ({
  state,
  activeModal,
  onClose,
  onResearch,
  onChangeIdeology,
  onDiplomacy,
  onBuyResource,
  onSellResource,
  onSetCitizenPolicy,
  onSetStapleSubsidy,
  onRunSocialProgram,
  onAssistantCommand,
  onUpdateAssistant,
  governanceActions,
  govFocusProvinceId,
  onJumpToProvince,
  onSave,
  onLoad,
  onRestart,
  onReturnTitle,
  onContinueSandbox,
  onMobilize,
  hasSave,
  muted,
  onToggleMute,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [rankSort, setRankSort] = useState<'score' | 'totalEconomy' | 'totalPopulation' | 'totalTroops' | 'totalProvinces'>('score');
  const [dipFilter, setDipFilter] = useState<'all' | 'war' | 'ally'>('all');

  const player = state.nations[state.playerNationId];

  const rankings = useMemo(() => {
    const list = getSortedRankings(state);
    return [...list].sort((a, b) => b[rankSort] - a[rankSort]);
  }, [state, rankSort]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const provs = Object.values(state.provinces);
    const nats = Object.values(state.nations).filter((n) => n.alive);
    if (!q) {
      return {
        nations: nats.slice(0, 12),
        provinces: provs.filter((p) => p.isCapital).slice(0, 16),
      };
    }
    return {
      nations: nats.filter((n) => n.name.toLowerCase().includes(q) || n.code.toLowerCase().includes(q)).slice(0, 16),
      provinces: provs.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 28),
    };
  }, [state, searchQuery]);

  // Victory / Defeat overlays take priority
  if (state.phase === 'VICTORY' || state.phase === 'DEFEAT') {
    const isWin = state.phase === 'VICTORY';
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071018]/82">
        <div className="w-full max-w-md rounded-xl bg-[#101c28] border border-[#d4b06a]/50 p-6 text-center shadow-2xl">
          <div className="flex justify-center mb-3">
            <Crown className={`w-12 h-12 ${isWin ? 'text-[#f5d06c]' : 'text-[#c95c4e]'}`} />
          </div>
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            {isWin ? 'KEMENANGAN BESAR' : 'NEGARA RUNTUH'}
          </h2>
          <p className="mt-2 text-sm text-[#b9c8d6] leading-relaxed">{state.victoryReason}</p>
          <div className="grid grid-cols-3 gap-2 my-5 py-3 border-y border-white/10">
            <div>
              <div className="text-[11px] text-[#8ea2b5]">Giliran</div>
              <div className="text-base font-mono-num font-bold text-white">{state.turn}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8ea2b5]">Kota Didirikan</div>
              <div className="text-base font-mono-num font-bold text-[#f5d98e]">{state.stats.citiesFounded}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#8ea2b5]">Penaklukan</div>
              <div className="text-base font-mono-num font-bold text-[#74de9e]">{state.stats.provincesConquered}</div>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {isWin && (
              <button
                type="button"
                onClick={onContinueSandbox}
                className="px-4 py-2.5 rounded-lg bg-[#244e69] hover:bg-[#2d6285] text-white text-xs font-semibold cursor-pointer"
              >
                Lanjut Mode Bebas
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="px-5 py-2.5 rounded-lg bg-[#d4b06a] hover:bg-[#e1c07d] text-[#0d1924] text-xs font-semibold cursor-pointer"
            >
              Main Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeModal === 'none' || !player) return null;

  // === KINGDOM GOVERNANCE MODAL ===
  if (activeModal === 'government') {
    return (
      <ModalShell
        title="Istana & Pemerintahan Kerajaan"
        subtitle={`${player.name} · Raja memimpin Menteri, Gubernur Provinsi & Wali Kota`}
        icon={<Landmark className="w-5 h-5" />}
        onClose={onClose}
        maxWidth="max-w-5xl"
      >
        <GovernanceModal
          state={state}
          initialProvinceId={govFocusProvinceId}
          actions={governanceActions}
        />
      </ModalShell>
    );
  }

  // === RESOURCES & GLOBAL MARKET MODAL ===
  if (activeModal === 'resources') {
    return (
      <ResourceModal
        state={state}
        onClose={onClose}
        onBuyResource={onBuyResource}
        onSellResource={onSellResource}
        onJumpToProvince={onJumpToProvince}
      />
    );
  }

  // === ASSISTANT COMMAND MODAL ===
  if (activeModal === 'assistant') {
    return (
      <AssistantModal
        state={state}
        onClose={onClose}
        onExecute={onAssistantCommand}
        onUpdateAssistant={onUpdateAssistant}
      />
    );
  }

  // === CITIZENS & WELFARE MODAL ===
  if (activeModal === 'citizens') {
    return (
      <CitizensModal
        state={state}
        onClose={onClose}
        onSetPolicy={onSetCitizenPolicy}
        onSetStapleSubsidy={onSetStapleSubsidy}
        onRunProgram={onRunSocialProgram}
        onJumpToProvince={onJumpToProvince}
      />
    );
  }

  // === MILITARY HQ MODAL ===
  if (activeModal === 'military') {
    const ownedProvs = Object.values(state.provinces)
      .filter((p) => p.ownerId === player.id)
      .sort((a, b) => b.troops - a.troops);

    return (
      <ModalShell
        title="Markas Besar Militer"
        subtitle={`Total Kekuatan: ${player.totalTroops.toLocaleString('id-ID')} · Biaya Rawat: ${player.totalUpkeep.toLocaleString('id-ID')} emas/giliran`}
        icon={<Shield className="w-5 h-5" />}
        onClose={onClose}
        maxWidth="max-w-3xl"
      >
        {/* 7-Unit National Arsenal */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          {UNIT_ORDER.map((u) => {
            const meta = UNIT_CATALOG[u];
            const total = player.totalArmy?.[u] || 0;
            const upkeepTotal = Math.round(total * meta.upkeep);
            return (
              <div
                key={u}
                className="p-3 rounded-lg bg-[#0b151f] border border-white/10"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span style={{ color: UNIT_ACCENT_COLOR[u] }}>
                    <UnitIcon type={u} className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-semibold text-white truncate">{meta.shortName}</span>
                </div>
                <div className="text-lg font-mono-num font-bold text-[#f5d98e]">
                  {total.toLocaleString('id-ID')}
                </div>
                <div className="text-[10px] text-[#8ea2b5] font-mono-num">
                  Rawat {upkeepTotal}/g
                </div>
              </div>
            );
          })}

          {/* General Mobilization Card */}
          <div className="p-3 rounded-lg bg-[#192c3b] border border-[#d4b06a]/35 flex flex-col justify-between">
            <div className="text-xs font-semibold text-[#f7e7c0]">Mobilisasi Umum</div>
            <p className="text-[10px] text-[#b9cad8] leading-snug my-1">
              Kerahkan tentara di seluruh provinsi perbatasan sekaligus.
            </p>
            <button
              type="button"
              disabled={player.treasury < 60}
              onClick={onMobilize}
              className="w-full py-1.5 rounded text-xs font-semibold bg-[#d4b06a] hover:bg-[#e1c07d] disabled:bg-white/10 disabled:text-[#7f92a3] text-[#0d1924] transition-colors cursor-pointer"
            >
              Kerahkan
            </button>
          </div>
        </div>

        {/* Combat Statistics */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4 py-2.5 border-y border-white/10 text-center">
          <div>
            <div className="text-[10px] text-[#8ea2b5]">Menang</div>
            <div className="text-sm font-mono-num font-bold text-[#6ee0a4]">{state.stats.battlesWon}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8ea2b5]">Kalah</div>
            <div className="text-sm font-mono-num font-bold text-[#eb7565]">{state.stats.battlesLost}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8ea2b5]">Serangan Udara</div>
            <div className="text-sm font-mono-num font-bold text-[#80d4ff]">{state.stats.airstrikesFlown || 0}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8ea2b5]">Rudal Diluncurkan</div>
            <div className="text-sm font-mono-num font-bold text-[#ff7a45]">{state.stats.missilesFired || 0}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8ea2b5]">Kapal Tenggelam</div>
            <div className="text-sm font-mono-num font-bold text-[#4ea8de]">{state.stats.shipsSunk || 0}</div>
          </div>
        </div>

        {/* Garrison Bases List */}
        <div>
          <div className="text-xs font-semibold text-white mb-2">
            Pangkalan &amp; Kota Militer ({ownedProvs.length} provinsi)
          </div>
          <div className="space-y-1.5 max-h-60 overflow-y-auto atlas-scroll pr-1">
            {ownedProvs.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onJumpToProvince(p.id);
                  onClose();
                }}
                className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0b151f] hover:bg-white/8 border border-white/8 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {p.isCapital && <Crown className="w-3.5 h-3.5 text-[#f5d06c] shrink-0" />}
                  <span className="text-xs font-semibold text-white truncate">{p.name}</span>
                  {p.isCoastal && <span className="text-[10px] text-[#6cc4eb]">Pesisir</span>}
                </div>
                <div className="flex items-center gap-2.5 text-[11px] font-mono-num shrink-0">
                  <span className="text-[#e5d8b8]">Inf {p.army.infanteri}</span>
                  {p.army.tank > 0 && <span className="text-[#e0a64b]">Tnk {p.army.tank}</span>}
                  {p.army.artileri > 0 && <span className="text-[#e07a47]">Art {p.army.artileri}</span>}
                  {p.army.kapal > 0 && <span className="text-[#4ea8de]">Kpl {p.army.kapal}</span>}
                  {p.army.pesawat > 0 && <span className="text-[#80d4ff]">Psw {p.army.pesawat}</span>}
                  {p.army.rudal > 0 && <span className="text-[#ff5e47]">Rdl {p.army.rudal}</span>}
                  {p.army.pertahanan_udara > 0 && <span className="text-[#6ee0a4]">SAM {p.army.pertahanan_udara}</span>}
                </div>
              </button>
            ))}
          </div>
        </div>
      </ModalShell>
    );
  }

  // === TECH & GOVERNMENT MODAL ===
  if (activeModal === 'tech') {
    return (
      <ModalShell
        title="Teknologi & Pemerintahan"
        subtitle={`Poin Riset: ${player.researchPoints.toFixed(1)} (+${player.totalResearch.toFixed(1)}/giliran)`}
        icon={<FlaskConical className="w-5 h-5" />}
        onClose={onClose}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {(Object.keys(TECH_CATALOG) as TechType[]).map((tKey) => {
            const meta = TECH_CATALOG[tKey];
            const lvl = player.tech[tKey];
            const maxed = lvl >= 10;
            const cost = maxed ? 0 : getTechCost(tKey, lvl);
            const canBuy = !maxed && player.researchPoints >= cost;
            return (
              <div
                key={tKey}
                className="p-3.5 rounded-lg bg-[#0b151f] border border-white/10 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{meta.name}</span>
                    <span className="text-xs font-mono-num text-[#d4b06a]">Lv {lvl}/10</span>
                  </div>
                  <p className="mt-1 text-xs text-[#9fb2c4]">{meta.shortDesc}</p>
                  <div className="mt-1 text-xs text-[#74de9e]">{meta.bonusPerLevel}</div>
                  <div className="mt-2 h-1.5 w-full rounded bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#d4b06a]"
                      style={{ width: `${(lvl / 10) * 100}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onResearch(tKey)}
                  className="w-full py-1.5 rounded text-xs font-semibold bg-[#285675] hover:bg-[#346d94] disabled:bg-white/8 disabled:text-[#6e8194] text-white transition-colors cursor-pointer disabled:cursor-not-allowed font-mono-num"
                >
                  {maxed ? 'Level Maksimal' : `Riset (${cost} poin)`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-white/10">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-sm font-semibold text-white">Bentuk Pemerintahan</h3>
            <span className="text-xs text-[#9fb2c4]">Biaya ubah: 250 emas</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {(Object.keys(IDEOLOGY_META) as IdeologyType[]).map((iKey) => {
              const info = IDEOLOGY_META[iKey];
              const active = player.ideology === iKey;
              return (
                <button
                  key={iKey}
                  type="button"
                  disabled={active || player.treasury < 250}
                  onClick={() => onChangeIdeology(iKey)}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-default ${
                    active
                      ? 'bg-[#d4b06a]/18 border-[#d4b06a] text-white'
                      : 'bg-[#0b151f] border-white/10 hover:border-[#d4b06a]/45 text-[#d4dfe9] disabled:opacity-50'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between">
                    {info.name}
                    {active && <span className="text-[10px] text-[#f5d06c]">Aktif</span>}
                  </div>
                  <div className="mt-1 text-[11px] text-[#9fb2c4] leading-snug">{info.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </ModalShell>
    );
  }

  // === GLOBAL DIPLOMACY MODAL ===
  if (activeModal === 'diplomacy') {
    const others = Object.values(state.nations)
      .filter((n) => n.alive && n.id !== player.id)
      .sort((a, b) => b.score - a.score)
      .filter((n) => {
        const rel = getRelation(state, player.id, n.id);
        if (dipFilter === 'war') return rel.status === 'perang';
        if (dipFilter === 'ally') return rel.status === 'aliansi' || rel.status === 'pakta';
        return true;
      });

    return (
      <ModalShell
        title="Diplomasi Dunia"
        subtitle={`Poin: ${player.diplomacyPoints}/100 · Reputasi Agresor: ${Math.round(player.infamy || 0)}/100 · Kelelahan Perang: ${Math.round(player.warExhaustion || 0)}/100`}
        icon={<Globe className="w-5 h-5" />}
        onClose={onClose}
        maxWidth="max-w-3xl"
      >
        <div className="flex items-center gap-1.5 mb-3">
          {([
            ['all', 'Semua Negara'],
            ['war', 'Sedang Perang'],
            ['ally', 'Sekutu & Pakta'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setDipFilter(k)}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                dipFilter === k ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          {others.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#8ea2b5]">Tidak ada negara dalam kategori ini.</div>
          ) : (
            others.slice(0, 60).map((n) => {
              const rel = getRelation(state, player.id, n.id);
              return (
                <div
                  key={n.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0b151f] border border-white/8"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToProvince(n.capitalProvinceId);
                      onClose();
                    }}
                    className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer hover:opacity-85"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-xs shrink-0 border border-white/25"
                      style={{ backgroundColor: n.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{n.name}</span>
                        {n.factionType === 'teroris' && (
                          <span className="text-[9px] font-bold text-[#ff6b6b] uppercase shrink-0">Teroris</span>
                        )}
                        {n.factionType === 'separatis' && (
                          <span className="text-[9px] font-bold text-[#5eead4] uppercase shrink-0">Separatis</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8ea2b5]">
                        {n.totalProvinces} prov · {n.totalTroops.toLocaleString('id-ID')} pasukan
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-mono-num font-semibold ${
                        rel.status === 'perang'
                          ? 'text-[#eb7565]'
                          : rel.status === 'aliansi'
                            ? 'text-[#6ee0a4]'
                            : rel.score >= 20
                              ? 'text-[#9ee0b8]'
                              : 'text-[#c7d4e0]'
                      }`}
                    >
                      {rel.status === 'perang'
                        ? 'PERANG'
                        : rel.status === 'aliansi'
                          ? 'ALIANSI'
                          : rel.status === 'pakta'
                            ? 'PAKTA'
                            : rel.score > 0
                              ? `+${rel.score}`
                              : rel.score}
                    </span>
                    <button
                      type="button"
                      disabled={
                        player.diplomacyPoints < 15 ||
                        rel.status === 'perang' ||
                        (rel.lastImproveTurn ?? -99) + DIPLO_COOLDOWN.improve > state.turn ||
                        (rel.status === 'netral' && rel.score >= 55 && (rel.improveCount ?? 0) >= 3)
                      }
                      onClick={() => onDiplomacy(n.id, 'improve')}
                      className="px-2 py-1 rounded text-[11px] bg-white/8 hover:bg-emerald-900/50 disabled:opacity-40 text-white cursor-pointer disabled:cursor-not-allowed"
                      title="Kirim utusan diplomatik (15 poin, jeda 3 giliran)"
                    >
                      {(rel.lastImproveTurn ?? -99) + DIPLO_COOLDOWN.improve > state.turn
                        ? `G.${(rel.lastImproveTurn ?? 0) + DIPLO_COOLDOWN.improve}`
                        : rel.status === 'netral' && rel.score >= 55 && (rel.improveCount ?? 0) >= 3
                          ? 'Maks'
                          : 'Utusan'}
                    </button>
                    {rel.status !== 'perang' && (
                      <button
                        type="button"
                        onClick={() => onDiplomacy(n.id, 'trade')}
                        className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                          rel.tradeActive ? 'bg-emerald-800/70 text-[#b6f7d0]' : 'bg-white/8 hover:bg-[#254d66] text-[#c7d4e0]'
                        }`}
                        title="Perjanjian Dagang (+8% pajak & pasokan sumber daya)"
                      >
                        {rel.tradeActive ? 'Dagang ✓' : 'Dagang'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDiplomacy(n.id, 'embargo')}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                        rel.embargoBy?.includes(player.id)
                          ? 'bg-amber-700/80 text-white'
                          : 'bg-white/8 hover:bg-amber-900/60 text-[#d4dfe9]'
                      }`}
                      title="Embargo ekonomi memblokir dagang & memahalkan impor mereka"
                    >
                      {rel.embargoBy?.includes(player.id) ? 'Buka Emb.' : 'Embargo'}
                    </button>
                    {rel.status === 'perang' ? (
                      <button
                        type="button"
                        disabled={(rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.peace > state.turn}
                        onClick={() => onDiplomacy(n.id, 'peace')}
                        className="px-2.5 py-1 rounded text-[11px] bg-[#d4b06a] disabled:opacity-40 text-[#0d1924] font-semibold cursor-pointer disabled:cursor-not-allowed"
                      >
                        {(rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.peace > state.turn
                          ? `G.${(rel.lastOfferTurn ?? 0) + DIPLO_COOLDOWN.peace}`
                          : 'Damai'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={rel.truceUntilTurn > state.turn}
                        onClick={() => onDiplomacy(n.id, 'war')}
                        className="px-2.5 py-1 rounded text-[11px] bg-[#8c322c] hover:bg-[#ad3e36] disabled:opacity-40 text-white cursor-pointer flex items-center gap-1"
                      >
                        <Swords className="w-3 h-3" />
                        Perang
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ModalShell>
    );
  }

  // === WORLD RANKINGS MODAL ===
  if (activeModal === 'rankings') {
    const playerRank = rankings.findIndex((n) => n.id === player.id) + 1;
    return (
      <ModalShell
        title="Peringkat Negara Dunia"
        subtitle={`Posisi ${player.name}: #${playerRank} dari ${rankings.length} negara aktif`}
        icon={<Trophy className="w-5 h-5" />}
        onClose={onClose}
        maxWidth="max-w-3xl"
      >
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {([
            ['score', 'Skor Total'],
            ['totalEconomy', 'Ekonomi'],
            ['totalTroops', 'Militer'],
            ['totalPopulation', 'Populasi'],
            ['totalProvinces', 'Provinsi'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRankSort(k)}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                rankSort === k ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c7d4e0] hover:bg-white/14'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#8ea2b5] border-b border-white/10">
              <tr>
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Negara</th>
                <th className="py-2 px-2 text-right">Prov</th>
                <th className="py-2 px-2 text-right">Ekonomi</th>
                <th className="py-2 px-2 text-right">Pasukan</th>
                <th className="py-2 px-2 text-right">Populasi</th>
                <th className="py-2 pl-2 text-right">Skor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {rankings.slice(0, 50).map((n, idx) => (
                <tr
                  key={n.id}
                  onClick={() => {
                    onJumpToProvince(n.capitalProvinceId);
                    onClose();
                  }}
                  className={`cursor-pointer transition-colors ${
                    n.id === player.id ? 'bg-[#d4b06a]/15' : 'hover:bg-white/5'
                  }`}
                >
                  <td className="py-2 pr-2 font-mono-num text-[#9fb2c4]">{idx + 1}</td>
                  <td className="py-2 pr-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-xs shrink-0 border border-white/20"
                        style={{ backgroundColor: n.color }}
                      />
                      <span className="font-medium text-white truncate max-w-[150px]">{n.name}</span>
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right font-mono-num">{n.totalProvinces}</td>
                  <td className="py-2 px-2 text-right font-mono-num">{n.totalEconomy.toLocaleString('id-ID')}</td>
                  <td className="py-2 px-2 text-right font-mono-num text-[#f5d98e]">{n.totalTroops.toLocaleString('id-ID')}</td>
                  <td className="py-2 px-2 text-right font-mono-num">{(n.totalPopulation / 1000).toFixed(1)}jt</td>
                  <td className="py-2 pl-2 text-right font-mono-num font-semibold text-white">{n.score.toLocaleString('id-ID')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ModalShell>
    );
  }

  // === SEARCH MODAL ===
  if (activeModal === 'search') {
    return (
      <ModalShell
        title="Cari Kota & Negara"
        subtitle="Lompat kamera langsung ke wilayah mana saja di seluruh dunia"
        icon={<Search className="w-5 h-5" />}
        onClose={onClose}
        maxWidth="max-w-lg"
      >
        <input
          autoFocus
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari Jakarta, Tokyo, Paris, Indonesia, Brasil..."
          className="w-full px-3.5 py-2.5 mb-4 rounded-lg bg-[#0a141e] border border-[#d4b06a]/40 text-sm text-white placeholder-[#7f92a3] focus:border-[#d4b06a]"
        />

        {searchResults.nations.length > 0 && (
          <div className="mb-4">
            <div className="text-[11px] text-[#8ea2b5] mb-1.5">Negara</div>
            <div className="grid grid-cols-2 gap-1.5">
              {searchResults.nations.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onJumpToProvince(n.capitalProvinceId);
                    onClose();
                  }}
                  className="flex items-center gap-2 px-2.5 py-2 rounded bg-[#0b151f] hover:bg-white/10 text-left text-xs cursor-pointer transition-colors"
                >
                  <span className="w-3 h-3 rounded-xs shrink-0" style={{ backgroundColor: n.color }} />
                  <span className="truncate text-white">{n.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="text-[11px] text-[#8ea2b5] mb-1.5">Kota & Provinsi</div>
          <div className="grid grid-cols-2 gap-1.5">
            {searchResults.provinces.map((p) => {
              const owner = state.nations[p.ownerId];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onJumpToProvince(p.id);
                    onClose();
                  }}
                  className="flex flex-col px-2.5 py-1.5 rounded bg-[#0b151f] hover:bg-white/10 text-left text-xs cursor-pointer transition-colors"
                >
                  <span className="text-white font-medium truncate">{p.name}</span>
                  <span className="text-[10px] text-[#8ea2b5] truncate">{owner?.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </ModalShell>
    );
  }

  // === MENU / PAUSE MODAL ===
  return (
    <ModalShell
      title="Menu Permainan"
      subtitle={`Giliran ${state.turn} · ${player.name}`}
      icon={<Home className="w-5 h-5" />}
      onClose={onClose}
      maxWidth="max-w-sm"
    >
      <div className="space-y-2">
        <button
          type="button"
          onClick={onSave}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#d4b06a] hover:bg-[#e1c07d] text-[#0d1924] text-sm font-semibold cursor-pointer transition-colors"
        >
          <Save className="w-4 h-4" />
          Simpan Permainan
        </button>
        {hasSave && (
          <button
            type="button"
            onClick={onLoad}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-white text-sm font-medium cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Muat Simpanan Terakhir
          </button>
        )}
        <button
          type="button"
          onClick={onToggleMute}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-white text-sm font-medium cursor-pointer transition-colors"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          {muted ? 'Suara: Mati' : 'Suara: Aktif'}
        </button>
        <div className="pt-2 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-lg bg-[#244e69] hover:bg-[#2d6285] text-white text-sm font-medium cursor-pointer transition-colors"
          >
            Mulai Ulang Skenario
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-lg bg-[#6e302b] hover:bg-[#8a3c35] text-white text-sm font-medium cursor-pointer transition-colors"
          >
            Kembali ke Layar Utama
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
