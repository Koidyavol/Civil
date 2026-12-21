import React, { useEffect, useState } from 'react';
import {
  X,
  Swords,
  Building2,
  Handshake,
  Crown,
  Anchor,
  Shield,
  TrendingUp,
  Sparkles,
  Users,
  Navigation,
  PlusCircle,
  Crosshair,
  Flame,
  Radar,
  Landmark,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  BuildingType,
  CITY_TIERS,
  CommandMode,
  GameState,
  IDEOLOGY_META,
  RESOURCE_CATALOG,
  RESOURCE_ORDER,
  TERRAIN_META,
  UNIT_CATALOG,
  UNIT_ORDER,
  UnitType,
} from '../game/types';
import {
  DIPLO_COOLDOWN,
  DiplomacyAction,
  evaluateDiplomacyProposal,
  FUND_REBEL_COST,
  getAvailableTroopsToMove,
  getBuildingCost,
  getDefenseMultiplier,
  getGiftCost,
  getMaxRecruitable,
  getRelation,
  getUnitCost,
  getUnitResourceCost,
  getUnitUnlockStatus,
  getWarScoreFor,
} from '../game/engine';
import { UNIT_ACCENT_COLOR, UnitIcon } from './UnitIcons';

interface ProvincePanelProps {
  state: GameState;
  provinceId: string;
  onClose: () => void;
  onRecruitUnit: (provinceId: string, unit: UnitType, amount: number) => void;
  onSetCommandMode: (mode: CommandMode, moveAmount?: number) => void;
  onAttackOrMoveNeighbor: (fromId: string, toId: string, amount: number) => void;
  onBuild: (provinceId: string, type: BuildingType) => void;
  onFoundCity: (provinceId: string, name: string) => void;
  onInvest: (provinceId: string) => void;
  onStabilize: (provinceId: string) => void;
  onCounterInsurgency: (provinceId: string) => void;
  onFundRebels: (provinceId: string) => void;
  onMoveCapital: (provinceId: string) => void;
  onDiplomacy: (targetNationId: string, action: DiplomacyAction) => void;
  onJumpToProvince: (provinceId: string) => void;
  onOpenGovernance?: (provinceId: string) => void;
}

type TabKey = 'militer' | 'bangun' | 'diplomasi';
type MilSubTab = 'rekrut' | 'operasi';

export const ProvincePanel: React.FC<ProvincePanelProps> = ({
  state,
  provinceId,
  onClose,
  onRecruitUnit,
  onSetCommandMode,
  onAttackOrMoveNeighbor,
  onBuild,
  onFoundCity,
  onInvest,
  onStabilize,
  onCounterInsurgency,
  onFundRebels,
  onMoveCapital,
  onDiplomacy,
  onJumpToProvince,
  onOpenGovernance,
}) => {
  const province = state.provinces[provinceId];
  const owner = province ? state.nations[province.ownerId] : undefined;
  const player = state.nations[state.playerNationId];
  const isOwned = province?.ownerId === state.playerNationId;

  const [tab, setTab] = useState<TabKey>(isOwned ? 'militer' : 'diplomasi');
  const [milSubTab, setMilSubTab] = useState<MilSubTab>('rekrut');
  const [infPct, setInfPct] = useState(35);
  const [movePct, setMovePct] = useState(80);
  const [cityNameInput, setCityNameInput] = useState('');

  useEffect(() => {
    setTab(isOwned ? 'militer' : 'diplomasi');
    setCityNameInput(province?.name || '');
  }, [provinceId, isOwned]);

  if (!province || !owner || !player) return null;

  const terrain = TERRAIN_META[province.terrain];
  const cityTierLabel = CITY_TIERS[Math.min(5, province.buildings.kota)] || 'Wilayah';
  const maxRec = getMaxRecruitable(province, owner);
  const infAmount = Math.max(20, Math.round((maxRec * infPct) / 100));
  const availTroops = getAvailableTroopsToMove(province);
  const moveAmount = Math.max(1, Math.round((availTroops * movePct) / 100));
  const defMult = getDefenseMultiplier(province, owner);
  const rel = !isOwned ? getRelation(state, player.id, owner.id) : null;
  const investCost = Math.round(95 + province.economy * 0.25);

  const neighboringProvs = province.neighbors
    .map((nid) => state.provinces[nid])
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 12);

  const army = province.army || {
    infanteri: province.troops,
    tank: 0,
    artileri: 0,
    kapal: 0,
    pesawat: 0,
    rudal: 0,
    pertahanan_udara: 0,
  };

  return (
    <aside
      className="fixed left-3 bottom-3 z-20 w-[calc(100vw-24px)] sm:w-[366px] max-h-[calc(100vh-80px)] flex flex-col rounded-xl bg-[#101c28]/95 border border-[#d4b06a]/30 text-[#eef2f5] shadow-2xl overflow-hidden pointer-events-auto"
      aria-label={`Panel provinsi ${province.name}`}
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/10 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="w-3.5 h-3.5 rounded-xs border border-white/30 shrink-0"
              style={{ backgroundColor: owner.color }}
              aria-hidden="true"
            />
            <h2 className="text-base font-bold text-white truncate flex items-center gap-1.5">
              {province.isCapital && <Crown className="w-4 h-4 text-[#f5d06c] shrink-0" />}
              {province.name}
            </h2>
          </div>
          <div className="mt-0.5 text-[11px] text-[#9fb2c4] truncate flex items-center gap-1.5 flex-wrap">
            <span>
              {owner.name} · {cityTierLabel} · {terrain.name}
              {province.isCoastal ? ' · Pesisir' : ''}
            </span>
            {owner.factionType === 'teroris' && (
              <span className="text-[10px] font-bold text-[#ff6b6b] uppercase">
                Faksi Teroris
              </span>
            )}
            {owner.factionType === 'separatis' && (
              <span className="text-[10px] font-bold text-[#5eead4] uppercase">
                Negara Separatis
              </span>
            )}
            {province.resourceType && (
              <span
                className="font-mono-num text-[10px] font-semibold"
                style={{ color: RESOURCE_CATALOG[province.resourceType].color }}
              >
                {RESOURCE_CATALOG[province.resourceType].shortName} +{province.resourceYield || 2}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          aria-label="Tutup panel provinsi"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Core Stats Row */}
      <div className="grid grid-cols-4 gap-1 px-3 py-1.5 bg-[#0b151f]/80 border-b border-white/8 text-center shrink-0">
        <div>
          <div className="text-[10px] text-[#8ea2b5]">Kekuatan</div>
          <div className="text-xs font-mono-num font-semibold text-[#f5d98e]">
            {province.troops.toLocaleString('id-ID')}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#8ea2b5]">Ekonomi</div>
          <div className="text-xs font-mono-num font-semibold text-white">
            {Math.round(province.economy + province.buildings.pabrik * 85 + province.buildings.kota * 45).toLocaleString('id-ID')}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#8ea2b5]">Penduduk</div>
          <div className="text-xs font-mono-num font-semibold text-white">
            {(province.population / 1000).toFixed(1)}jt
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#8ea2b5]">Stabilitas</div>
          <div
            className={`text-xs font-mono-num font-semibold ${
              province.stability >= 75
                ? 'text-[#6ee0a4]'
                : province.stability >= 50
                  ? 'text-[#f0c76e]'
                  : 'text-[#eb7565]'
            }`}
          >
            {province.stability}%
          </div>
        </div>
      </div>

      {/* Compact Kingdom Governance Strip for owned provinces */}
      {isOwned && (() => {
        const gov = province.governorId ? owner.officials?.[province.governorId] : undefined;
        const mayor = province.mayorId ? owner.officials?.[province.mayorId] : undefined;
        const pg = province.gov;
        return (
          <div className="px-3 py-1.5 bg-[#0c1a27] border-b border-white/8 flex items-center justify-between gap-2 text-[10px] shrink-0">
            <div className="min-w-0 truncate text-[#b9c8d6]">
              <span className="text-[#d4b06a] font-semibold">Gub:</span>{' '}
              <span className="text-white">{gov?.name || 'Menunggu'}</span>
              {mayor && (
                <>
                  {' '}· <span className="text-sky-300 font-semibold">WK:</span>{' '}
                  <span className="text-white">{mayor.name}</span>
                </>
              )}
              {pg && (
                <span className="text-[#9fb2c4] font-mono ml-1.5">
                  · Kas {Math.round(pg.provincialTreasury + pg.cityTreasury)} · Puas {pg.satisfaction}%
                </span>
              )}
            </div>
            {onOpenGovernance && (
              <button
                type="button"
                onClick={() => onOpenGovernance(province.id)}
                className="px-1.5 py-0.5 rounded bg-[#d4b06a]/15 hover:bg-[#d4b06a]/28 border border-[#d4b06a]/45 text-[#f5d06c] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                title="Kelola pejabat, anggaran & laporan wilayah"
              >
                <Landmark className="w-2.5 h-2.5" /> Kelola
              </button>
            )}
          </div>
        );
      })()}

      {/* Local Unrest & Insurgency Warning (when elevated) */}
      {isOwned && ((province.unrest || 0) >= 25 || (province.insurgencyLevel || 0) >= 20) && (
        <div className="px-3 py-1 bg-amber-950/55 border-b border-amber-500/30 text-[10px] text-[#ffd8a8] flex items-center justify-between gap-2 shrink-0">
          <span className="truncate">
            Rusuh <strong className="font-mono-num">{Math.round(province.unrest || 0)}</strong>
            {(province.insurgencyLevel || 0) >= 20 && (
              <> · Militan <strong className="font-mono-num text-[#ff8787]">{Math.round(province.insurgencyLevel || 0)}</strong></>
            )}
          </span>
          <span className="shrink-0">
            {(province.insurgencyLevel || 0) >= 70
              ? 'Rawan Teroris!'
              : (province.unrest || 0) >= 65
                ? 'Rawan Merdeka!'
                : 'Perlu Tindakan'}
          </span>
        </div>
      )}

      {/* Compact 7-Unit Garrison Strip */}
      <div className="grid grid-cols-7 gap-0.5 px-2 py-1.5 bg-[#09121b] border-b border-white/8 shrink-0">
        {UNIT_ORDER.map((u) => {
          const cnt = army[u] || 0;
          return (
            <div
              key={u}
              className={`flex flex-col items-center py-0.5 rounded ${cnt > 0 ? 'opacity-100' : 'opacity-35'}`}
              title={`${UNIT_CATALOG[u].name}: ${cnt}`}
            >
              <span style={{ color: UNIT_ACCENT_COLOR[u] }}>
                <UnitIcon type={u} className="w-3.5 h-3.5" />
              </span>
              <span className="text-[10px] font-mono-num text-[#e6edf2] leading-tight mt-0.5">
                {cnt >= 1000 ? `${(cnt / 1000).toFixed(1)}k` : cnt}
              </span>
            </div>
          );
        })}
      </div>

      {/* Main Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#0e1924] border-b border-white/10 shrink-0">
        {isOwned ? (
          <>
            <button
              type="button"
              onClick={() => setTab('militer')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'militer' ? 'bg-[#d4b06a] text-[#0e1b27]' : 'text-[#b5c4d2] hover:bg-white/8'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              Militer
            </button>
            <button
              type="button"
              onClick={() => setTab('bangun')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'bangun' ? 'bg-[#d4b06a] text-[#0e1b27]' : 'text-[#b5c4d2] hover:bg-white/8'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Bangun
            </button>
            <button
              type="button"
              onClick={() => setTab('diplomasi')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'diplomasi' ? 'bg-[#d4b06a] text-[#0e1b27]' : 'text-[#b5c4d2] hover:bg-white/8'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              Tetangga
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setTab('diplomasi')}
              className={`col-span-2 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                tab === 'diplomasi' ? 'bg-[#d4b06a] text-[#0e1b27]' : 'text-[#b5c4d2] hover:bg-white/8'
              }`}
            >
              <Handshake className="w-3.5 h-3.5" />
              Diplomasi
            </button>
            <button
              type="button"
              onClick={() => setTab('militer')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                tab === 'militer' ? 'bg-[#d4b06a] text-[#0e1b27]' : 'text-[#b5c4d2] hover:bg-white/8'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Intel
            </button>
          </>
        )}
      </div>

      {/* Body */}
      <div className="p-3 overflow-y-auto atlas-scroll flex-1 space-y-2.5">
        {/* === OWNED: MILITER TAB === */}
        {isOwned && tab === 'militer' && (
          <>
            {/* Sub-tab toggle: Rekrut & Produksi vs Operasi Tempur */}
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#09121b]">
              <button
                type="button"
                onClick={() => setMilSubTab('rekrut')}
                className={`py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  milSubTab === 'rekrut' ? 'bg-[#1f3a4f] text-white' : 'text-[#90a4b6] hover:text-white'
                }`}
              >
                Rekrut &amp; Produksi
              </button>
              <button
                type="button"
                onClick={() => setMilSubTab('operasi')}
                className={`py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  milSubTab === 'operasi' ? 'bg-[#1f3a4f] text-white' : 'text-[#90a4b6] hover:text-white'
                }`}
              >
                Operasi &amp; Serang
              </button>
            </div>

            {milSubTab === 'rekrut' ? (
              <div className="space-y-1.5">
                {UNIT_ORDER.map((u) => {
                  const meta = UNIT_CATALOG[u];
                  const unlock = getUnitUnlockStatus(u, province, owner);
                  const qty = u === 'infanteri' ? infAmount : 1;
                  const cost1 = getUnitCost(u, province, qty);
                  const cost5 = u === 'infanteri' ? 0 : getUnitCost(u, province, 5);
                  const resCost1 = getUnitResourceCost(u, qty);
                  const resCost5 = u === 'infanteri' ? {} : getUnitResourceCost(u, 5);
                  const hasRes1 = RESOURCE_ORDER.every((rt) => (player.resources?.[rt] || 0) >= (resCost1[rt] || 0));
                  const hasRes5 = RESOURCE_ORDER.every((rt) => (player.resources?.[rt] || 0) >= (resCost5[rt] || 0));
                  const can1 = unlock.unlocked && player.treasury >= cost1 && hasRes1;
                  const can5 = unlock.unlocked && u !== 'infanteri' && player.treasury >= cost5 && hasRes5;
                  const resSummary = RESOURCE_ORDER.filter((rt) => (resCost1[rt] || 0) > 0)
                    .map((rt) => `${RESOURCE_CATALOG[rt].shortName} ${resCost1[rt]}`)
                    .join(' · ');
                  return (
                    <div
                      key={u}
                      className={`p-2 rounded-lg bg-[#0b151f] border transition-colors ${
                        unlock.unlocked ? 'border-white/10' : 'border-white/5 opacity-70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className="mt-0.5 shrink-0"
                            style={{ color: UNIT_ACCENT_COLOR[u] }}
                          >
                            <UnitIcon type={u} className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                              <span className="truncate">{meta.shortName}</span>
                              <span className="text-[10px] font-mono-num text-[#d4b06a]">
                                ({army[u] || 0})
                              </span>
                            </div>
                            <div className="text-[10px] text-[#8ea2b5] leading-snug">
                              {unlock.unlocked ? meta.desc : unlock.reason}
                            </div>
                            {unlock.unlocked && resSummary && (
                              <div className="text-[10px] font-mono-num text-[#f5d06c]/85 mt-0.5">
                                Butuh: {resSummary}
                              </div>
                            )}
                          </div>
                        </div>

                        {unlock.unlocked && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!can1}
                              onClick={() => onRecruitUnit(province.id, u, qty)}
                              className="px-2 py-1 rounded text-[10px] font-mono-num font-semibold bg-[#275946] hover:bg-[#317058] disabled:bg-white/8 disabled:text-[#6e8194] text-white cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                              title={`Beli ${qty} (${cost1} emas)`}
                            >
                              +{qty} · {cost1}
                            </button>
                            {u !== 'infanteri' && (
                              <button
                                type="button"
                                disabled={!can5}
                                onClick={() => onRecruitUnit(province.id, u, 5)}
                                className="px-1.5 py-1 rounded text-[10px] font-mono-num font-semibold bg-[#224661] hover:bg-[#2d5d80] disabled:bg-white/8 disabled:text-[#6e8194] text-white cursor-pointer disabled:cursor-not-allowed"
                                title={`Beli 5 (${cost5} emas)`}
                              >
                                +5
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {u === 'infanteri' && unlock.unlocked && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <input
                            type="range"
                            min={10}
                            max={100}
                            step={5}
                            value={infPct}
                            onChange={(e) => setInfPct(Number(e.target.value))}
                            className="flex-1 atlas-range"
                          />
                          <span className="text-[10px] font-mono-num text-[#9fb2c4] shrink-0">
                            Maks {maxRec}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* === OPERASI & SERANG SUB-TAB === */
              <div className="space-y-2.5">
                {/* Active Strike Action Grid */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={availTroops <= 0}
                    onClick={() =>
                      state.commandMode === 'move'
                        ? onSetCommandMode('none')
                        : onSetCommandMode('move', moveAmount)
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
                      state.commandMode === 'move'
                        ? 'bg-[#d4b06a] text-[#0d1924] border-[#f2d28b]'
                        : 'bg-[#132230] text-[#f0e6d2] border-white/12 hover:border-[#d4b06a]/60'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Serang Darat</span>
                  </button>

                  <button
                    type="button"
                    disabled={army.artileri <= 0 || Boolean(province.attackedThisTurn)}
                    onClick={() =>
                      state.commandMode === 'artillery'
                        ? onSetCommandMode('none')
                        : onSetCommandMode('artillery')
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
                      state.commandMode === 'artillery'
                        ? 'bg-[#e07a47] text-white border-[#ffaa7a]'
                        : 'bg-[#132230] text-[#f4cfb5] border-white/12 hover:border-[#e07a47]/70'
                    }`}
                  >
                    <UnitIcon type="artileri" className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Artileri ({army.artileri})</span>
                  </button>

                  <button
                    type="button"
                    disabled={army.pesawat <= 0 || Boolean(province.attackedThisTurn)}
                    onClick={() =>
                      state.commandMode === 'airstrike'
                        ? onSetCommandMode('none')
                        : onSetCommandMode('airstrike')
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
                      state.commandMode === 'airstrike'
                        ? 'bg-[#3689c7] text-white border-[#8ad0ff]'
                        : 'bg-[#132230] text-[#bce2ff] border-white/12 hover:border-[#6ec4ff]/70'
                    }`}
                  >
                    <UnitIcon type="pesawat" className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Udara ({army.pesawat})</span>
                  </button>

                  <button
                    type="button"
                    disabled={army.rudal <= 0}
                    onClick={() =>
                      state.commandMode === 'missile'
                        ? onSetCommandMode('none')
                        : onSetCommandMode('missile')
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
                      state.commandMode === 'missile'
                        ? 'bg-[#c93e2b] text-white border-[#ff927a]'
                        : 'bg-[#132230] text-[#ffc7bc] border-white/12 hover:border-[#ff5e47]/70'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Rudal ({army.rudal})</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!province.isCoastal || army.kapal <= 0 || Boolean(province.attackedThisTurn)}
                  onClick={() =>
                    state.commandMode === 'naval'
                      ? onSetCommandMode('none')
                      : onSetCommandMode('naval')
                  }
                  className={`w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
                    state.commandMode === 'naval'
                      ? 'bg-[#2a8da3] text-white border-[#80e6fa]'
                      : 'bg-[#132230] text-[#bfeef7] border-white/12 hover:border-[#4ea8de]/70'
                  }`}
                >
                  <UnitIcon type="kapal" className="w-4 h-4" />
                  Tembakan Armada Laut ({army.kapal} kapal)
                </button>

                {state.commandMode !== 'none' && (
                  <div className="px-2.5 py-1.5 rounded bg-[#d4b06a]/15 border border-[#d4b06a]/45 text-[11px] text-[#f7e7c0] flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5" />
                      Mode aktif: klik target bercahaya di peta
                    </span>
                    <button
                      type="button"
                      onClick={() => onSetCommandMode('none')}
                      className="underline cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}

                {/* Ground Move Amount Slider */}
                <div className="pt-1 border-t border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#c7d4e0]">Porsi Pasukan Gabungan</span>
                    <span className="font-mono-num text-[#f5d98e]">{movePct}% ({moveAmount})</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={movePct}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setMovePct(v);
                      if (state.commandMode === 'move') {
                        onSetCommandMode('move', Math.max(1, Math.round((availTroops * v) / 100)));
                      }
                    }}
                    className="w-full atlas-range"
                  />
                </div>

                {/* Quick neighbor buttons */}
                <div className="space-y-1">
                  <div className="text-[11px] text-[#8ea2b5]">Kirim langsung ke tetangga:</div>
                  <div className="max-h-28 overflow-y-auto atlas-scroll space-y-1 pr-0.5">
                    {neighboringProvs.map((nb) => {
                      const nbOwner = state.nations[nb.ownerId];
                      const friendly = nb.ownerId === owner.id;
                      const isSea = province.seaNeighbors.includes(nb.id);
                      const isWar = !friendly && getRelation(state, owner.id, nb.ownerId).status === 'perang';
                      return (
                        <button
                          key={nb.id}
                          type="button"
                          disabled={availTroops <= 0}
                          onClick={() => onAttackOrMoveNeighbor(province.id, nb.id, moveAmount)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer disabled:opacity-45 ${
                            friendly
                              ? 'bg-white/6 hover:bg-emerald-900/40 text-[#dce6ef]'
                              : isWar
                                ? 'bg-red-950/55 hover:bg-red-900/70 text-[#ffd4cf]'
                                : 'bg-amber-950/35 hover:bg-amber-900/50 text-[#f5dfb0]'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: nbOwner?.color }}
                            />
                            <span className="truncate">{nb.name}</span>
                            {isSea && <Anchor className="w-3 h-3 text-[#8bc5e8] shrink-0" />}
                          </span>
                          <span className="font-mono-num text-[11px] shrink-0 ml-2 opacity-90">
                            {friendly ? 'Pindah' : isWar ? 'Serang' : 'Perang'} · {nb.troops}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* === OWNED: BANGUN & KOTA TAB === */}
        {isOwned && tab === 'bangun' && (
          <>
            <div className="pb-2.5 border-b border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#e6edf2] flex items-center gap-1.5">
                  <PlusCircle className="w-3.5 h-3.5 text-[#d4b06a]" />
                  {province.buildings.kota >= 1 ? 'Ubah Nama / Kembangkan Kota' : 'Dirikan Kota Baru'}
                </span>
                <span className="font-mono-num text-[#f5d98e]">
                  {province.buildings.kota >= 1 ? '60' : '180'} emas
                </span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={cityNameInput}
                  maxLength={26}
                  onChange={(e) => setCityNameInput(e.target.value)}
                  placeholder="Nama kota..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#0a141e] border border-white/15 text-xs text-white focus:border-[#d4b06a]"
                />
                <button
                  type="button"
                  disabled={player.treasury < (province.buildings.kota >= 1 ? 60 : 180)}
                  onClick={() => onFoundCity(province.id, cityNameInput)}
                  className="px-3 py-1.5 rounded text-xs font-semibold bg-[#d4b06a] hover:bg-[#e1c07d] disabled:bg-white/10 disabled:text-[#7f92a3] text-[#0d1924] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Simpan
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={player.treasury < investCost}
                onClick={() => onInvest(province.id)}
                className="flex flex-col items-start p-2 rounded bg-white/6 hover:bg-white/12 disabled:opacity-45 text-left cursor-pointer transition-colors"
              >
                <span className="text-xs font-semibold text-[#f5d98e] flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> Investasi
                </span>
                <span className="text-[11px] font-mono-num text-[#9fb2c4]">{investCost} emas</span>
              </button>
              <button
                type="button"
                disabled={player.treasury < 75 || province.stability >= 100}
                onClick={() => onStabilize(province.id)}
                className="flex flex-col items-start p-2 rounded bg-white/6 hover:bg-white/12 disabled:opacity-45 text-left cursor-pointer transition-colors"
              >
                <span className="text-xs font-semibold text-[#77dfa7] flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Stabilisasi
                </span>
                <span className="text-[11px] font-mono-num text-[#9fb2c4]">75 emas</span>
              </button>
            </div>

            {((province.unrest || 0) >= 15 || (province.insurgencyLevel || 0) >= 15) && (
              <button
                type="button"
                disabled={player.treasury < 90}
                onClick={() => onCounterInsurgency(province.id)}
                className="w-full py-2 rounded text-xs font-semibold bg-[#7a2424] hover:bg-[#9c2f2f] disabled:opacity-45 text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Shield className="w-3.5 h-3.5 text-[#ffb4b4]" />
                Tumpas Pemberontak / Anti-Teror (90 emas)
              </button>
            )}

            {!province.isCapital && (
              <button
                type="button"
                disabled={player.treasury < 200}
                onClick={() => onMoveCapital(province.id)}
                className="w-full py-1.5 rounded text-xs font-medium bg-white/6 hover:bg-[#d4b06a]/20 border border-white/12 hover:border-[#d4b06a]/50 disabled:opacity-45 text-[#f0e6d2] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Crown className="w-3.5 h-3.5 text-[#f5d06c]" />
                Jadikan Ibu Kota (200 emas)
              </button>
            )}

            <div className="space-y-1.5 pt-1">
              {(Object.keys(BUILDING_CATALOG) as BuildingType[]).map((bKey) => {
                const meta = BUILDING_CATALOG[bKey];
                const lvl = province.buildings[bKey];
                const lockedCoastal = meta.requiresCoastal && !province.isCoastal;
                const maxed = lvl >= 5;
                const cost = maxed ? 0 : getBuildingCost(bKey, lvl);
                const canBuy = !lockedCoastal && !maxed && player.treasury >= cost;
                return (
                  <div
                    key={bKey}
                    className="flex items-center justify-between gap-2 p-2 rounded bg-[#0c1620] border border-white/8"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <span className="truncate">{meta.name}</span>
                        <span className="text-[10px] font-mono-num text-[#d4b06a]">Lv {lvl}/5</span>
                      </div>
                      <div className="text-[11px] text-[#8ea2b5] truncate">
                        {lockedCoastal ? 'Hanya untuk wilayah pesisir' : meta.shortDesc}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => onBuild(province.id, bKey)}
                      className="px-2.5 py-1.5 rounded text-[11px] font-mono-num font-semibold shrink-0 bg-[#2a5473] hover:bg-[#356990] disabled:bg-white/8 disabled:text-[#6f8294] text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      {maxed ? 'Maks' : lockedCoastal ? 'Laut' : `${cost}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* === OWNED: TETANGGA LIST === */}
        {isOwned && tab === 'diplomasi' && (
          <div className="space-y-1.5">
            <div className="text-xs text-[#9fb2c4]">
              Wilayah yang terhubung darat maupun jalur laut dari {province.name}:
            </div>
            {neighboringProvs.map((nb) => {
              const nbOwner = state.nations[nb.ownerId];
              const isSea = province.seaNeighbors.includes(nb.id);
              const friendly = nb.ownerId === owner.id;
              return (
                <button
                  key={nb.id}
                  type="button"
                  onClick={() => onJumpToProvince(nb.id)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded bg-white/5 hover:bg-white/12 text-xs transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: nbOwner?.color }}
                    />
                    <div className="text-left min-w-0">
                      <div className="text-white font-medium truncate flex items-center gap-1">
                        {nb.name}
                        {isSea && <Anchor className="w-3 h-3 text-[#8bc5e8]" />}
                      </div>
                      <div className="text-[11px] text-[#8ea2b5] truncate">
                        {friendly ? 'Milik sendiri' : nbOwner?.name}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#f5d98e] shrink-0 ml-2">
                    {nb.troops}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* === FOREIGN NATION: DIPLOMASI === */}
        {!isOwned && tab === 'diplomasi' && rel && (() => {
          const improveCd = (rel.lastImproveTurn ?? -99) + DIPLO_COOLDOWN.improve;
          const harmCd = (rel.lastHarmTurn ?? -99) + DIPLO_COOLDOWN.harm;
          const giftCd = (rel.lastGiftTurn ?? -99) + DIPLO_COOLDOWN.gift;
          const offerCd = (rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.offer;
          const peaceCd = (rel.lastOfferTurn ?? -99) + DIPLO_COOLDOWN.peace;
          const giftCost = getGiftCost(owner);
          const trust = rel.trust ?? 0;
          const ws = rel.status === 'perang' ? getWarScoreFor(state, player.id, owner.id) : 0;
          const isEmbargoedByMe = Boolean(rel.embargoBy?.includes(player.id));
          const isEmbargoedByThem = Boolean(rel.embargoBy?.includes(owner.id));
          const pactEval = rel.status === 'netral' ? evaluateDiplomacyProposal(state, player.id, owner.id, 'pact') : null;
          const allyEval = rel.status !== 'aliansi' && rel.status !== 'perang' ? evaluateDiplomacyProposal(state, player.id, owner.id, 'alliance') : null;
          const peaceEval = rel.status === 'perang' ? evaluateDiplomacyProposal(state, player.id, owner.id, 'peace') : null;
          const improveCapped = rel.status === 'netral' && rel.score >= 55 && (rel.improveCount ?? 0) >= 3;
          const canUltimatum = rel.status !== 'perang' && rel.truceUntilTurn <= state.turn && player.totalTroops >= owner.totalTroops * 1.5;

          return (
            <div className="space-y-2.5">
              <div className="p-2.5 rounded bg-[#0c1620] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9fb2c4]">Hubungan</span>
                  <span
                    className={`font-mono-num font-semibold ${
                      rel.score >= 25 ? 'text-[#74de9e]' : rel.score <= -25 ? 'text-[#eb7565]' : 'text-[#e5c171]'
                    }`}
                  >
                    {rel.score > 0 ? `+${rel.score}` : rel.score} ·{' '}
                    {rel.status === 'perang'
                      ? 'PERANG'
                      : rel.status === 'aliansi'
                        ? 'ALIANSI'
                        : rel.status === 'pakta'
                          ? 'PAKTA'
                          : 'Netral'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9fb2c4]">Kepercayaan</span>
                  <span className="font-mono-num text-[#80d4ff] font-semibold">{trust}/100</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9fb2c4]">Reputasi Agresor</span>
                  <span className={`font-mono-num font-semibold ${(owner.infamy || 0) >= 35 ? 'text-[#eb7565]' : 'text-[#d4dfe9]'}`}>
                    {Math.round(owner.infamy || 0)}/100
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9fb2c4]">Pemerintahan</span>
                  <span className="text-[#d4dfe9]">{IDEOLOGY_META[owner.ideology].name}</span>
                </div>
                {isEmbargoedByThem && (
                  <div className="text-[10px] text-[#f87171] pt-0.5">
                    Mereka sedang menjatuhkan sanksi embargo padamu!
                  </div>
                )}
                {rel.tradeActive && (
                  <div className="text-[10px] text-[#6ee0a4] pt-0.5">
                    Perjanjian Dagang aktif (+8% pajak &amp; sumber daya).
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-white/8 text-center">
                  <div>
                    <div className="text-[10px] text-[#8ea2b5]">Provinsi</div>
                    <div className="text-xs font-mono-num text-white">{owner.totalProvinces}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8ea2b5]">Ekonomi</div>
                    <div className="text-xs font-mono-num text-white">{owner.totalEconomy.toLocaleString('id-ID')}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8ea2b5]">Kekuatan</div>
                    <div className="text-xs font-mono-num text-[#f5d98e]">{owner.totalTroops.toLocaleString('id-ID')}</div>
                  </div>
                </div>
              </div>

              {/* Active War Score Bar */}
              {rel.status === 'perang' && (
                <div className="p-2 rounded bg-[#1a1314] border border-red-500/35 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#fca5a5] font-semibold">Skor Perang</span>
                    <span className={`font-mono-num font-bold ${ws >= 0 ? 'text-[#6ee0a4]' : 'text-[#f87171]'}`}>
                      {ws > 0 ? `+${ws}` : ws}
                    </span>
                  </div>
                  <div className="h-1.5 rounded bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all ${ws >= 0 ? 'bg-[#4ade80]' : 'bg-[#f87171]'}`}
                      style={{ width: `${Math.max(5, Math.min(100, 50 + ws / 2))}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-[#9fb2c4] flex justify-between">
                    <span>Kelelahanmu: {Math.round(player.warExhaustion || 0)}</span>
                    <span>Musuh: {Math.round(owner.warExhaustion || 0)}</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={player.diplomacyPoints < 15 || improveCd > state.turn || rel.status === 'perang' || improveCapped}
                  onClick={() => onDiplomacy(owner.id, 'improve')}
                  className="py-2 px-2 rounded text-[11px] font-medium bg-[#1f4d3d] hover:bg-[#28634e] disabled:opacity-45 text-white cursor-pointer transition-colors"
                >
                  {improveCd > state.turn
                    ? `Utusan (G.${improveCd})`
                    : improveCapped
                      ? 'Batas Lisan (+55)'
                      : 'Kirim Utusan (15)'}
                </button>
                <button
                  type="button"
                  disabled={player.diplomacyPoints < 12 || harmCd > state.turn}
                  onClick={() => onDiplomacy(owner.id, 'harm')}
                  className="py-2 px-2 rounded text-[11px] font-medium bg-[#4f2e2b] hover:bg-[#693a36] disabled:opacity-45 text-white cursor-pointer transition-colors"
                >
                  {harmCd > state.turn ? `Kecam (G.${harmCd})` : 'Kecam (-20)'}
                </button>
                <button
                  type="button"
                  disabled={player.treasury < giftCost || giftCd > state.turn}
                  onClick={() => onDiplomacy(owner.id, 'gift')}
                  className="py-2 px-2 rounded text-[11px] font-medium bg-white/8 hover:bg-white/15 disabled:opacity-45 text-[#f0e6d2] cursor-pointer transition-colors"
                >
                  {giftCd > state.turn ? `Bantuan (G.${giftCd})` : `Bantuan (${giftCost})`}
                </button>
                <button
                  type="button"
                  disabled={rel.status !== 'netral' || rel.score < 10 || offerCd > state.turn}
                  onClick={() => onDiplomacy(owner.id, 'pact')}
                  className="py-2 px-2 rounded text-[11px] font-medium bg-[#254d66] hover:bg-[#2f6282] disabled:opacity-45 text-white cursor-pointer transition-colors"
                >
                  {rel.status === 'pakta' || rel.status === 'aliansi'
                    ? 'Pakta Aktif'
                    : offerCd > state.turn && rel.status === 'netral'
                      ? `Pakta (G.${offerCd})`
                      : `Pakta (${pactEval?.chance ?? 0}%)`}
                </button>
                <button
                  type="button"
                  disabled={rel.status === 'perang' || (!rel.tradeActive && (rel.score < 0 || player.diplomacyPoints < 12 || isEmbargoedByMe || isEmbargoedByThem))}
                  onClick={() => onDiplomacy(owner.id, 'trade')}
                  className={`py-2 px-2 rounded text-[11px] font-medium disabled:opacity-45 cursor-pointer transition-colors ${
                    rel.tradeActive ? 'bg-emerald-800/75 text-[#c8fce0]' : 'bg-[#1a3e4d] hover:bg-[#235469] text-white'
                  }`}
                >
                  {rel.tradeActive ? 'Hentikan Dagang' : 'Buka Dagang (12)'}
                </button>
                <button
                  type="button"
                  onClick={() => onDiplomacy(owner.id, 'embargo')}
                  className={`py-2 px-2 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    isEmbargoedByMe ? 'bg-amber-700/85 text-white' : 'bg-white/8 hover:bg-amber-900/55 text-[#f0e6d2]'
                  }`}
                >
                  {isEmbargoedByMe ? 'Cabut Embargo' : 'Embargo Sanksi'}
                </button>
              </div>

              {rel.status !== 'perang' && (
                <button
                  type="button"
                  disabled={!canUltimatum || offerCd > state.turn}
                  onClick={() => onDiplomacy(owner.id, 'ultimatum')}
                  className="w-full py-1.5 rounded text-[11px] font-semibold bg-[#4d3720] hover:bg-[#66492b] disabled:bg-white/8 disabled:text-[#7f92a3] text-[#f5d98e] cursor-pointer transition-colors disabled:cursor-not-allowed"
                  title="Tuntut upeti emas & sumber daya (butuh militer ≥ 1.5x lawan)"
                >
                  Ultimatum Upeti {player.totalTroops < owner.totalTroops * 1.5 ? '(Butuh 1.5× kuat)' : ''}
                </button>
              )}

              <div className="space-y-1">
                <button
                  type="button"
                  disabled={
                    rel.status === 'perang' ||
                    rel.status === 'aliansi' ||
                    rel.score < 55 ||
                    trust < 15 ||
                    offerCd > state.turn
                  }
                  onClick={() => onDiplomacy(owner.id, 'alliance')}
                  className="w-full py-2 rounded text-xs font-semibold bg-[#2e6b54] hover:bg-[#388267] disabled:bg-white/8 disabled:text-[#7f92a3] text-white cursor-pointer transition-colors disabled:cursor-not-allowed"
                >
                  {rel.status === 'aliansi'
                    ? 'Sudah Bersekutu'
                    : offerCd > state.turn
                      ? `Proposal Aliansi (G.${offerCd})`
                      : `Ajukan Aliansi (${allyEval?.chance ?? 0}%)`}
                </button>
                {allyEval && rel.status !== 'aliansi' && rel.status !== 'perang' && (
                  <div className="text-[10px] text-[#9fb2c4] leading-snug px-1">
                    {allyEval.blockedReason
                      ? allyEval.blockedReason
                      : allyEval.reasons.length > 0
                        ? `Pertimbangan AI: ${allyEval.reasons.slice(0, 3).join(' · ')}`
                        : 'Pertimbangan AI: Netral'}
                  </div>
                )}
              </div>

              {rel.status === 'perang' ? (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={ws < 25}
                      onClick={() => onDiplomacy(owner.id, 'peace_reparations')}
                      className="py-1.5 px-2 rounded text-[11px] font-semibold bg-[#285947] hover:bg-[#33705a] disabled:bg-white/8 disabled:text-[#7f92a3] text-white cursor-pointer disabled:cursor-not-allowed"
                    >
                      Ganti Rugi (WS≥25)
                    </button>
                    <button
                      type="button"
                      disabled={ws < 40}
                      onClick={() => onDiplomacy(owner.id, 'peace_cede')}
                      className="py-1.5 px-2 rounded text-[11px] font-semibold bg-[#3a4f78] hover:bg-[#496396] disabled:bg-white/8 disabled:text-[#7f92a3] text-white cursor-pointer disabled:cursor-not-allowed"
                    >
                      Ambil Kota (WS≥40)
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={peaceCd > state.turn}
                    onClick={() => onDiplomacy(owner.id, 'peace')}
                    className="w-full py-2.5 rounded text-xs font-semibold bg-[#d4b06a] hover:bg-[#e1c07d] disabled:bg-white/10 disabled:text-[#7f92a3] text-[#0d1924] cursor-pointer transition-colors"
                  >
                    {peaceCd > state.turn
                      ? `Damai (Tunggu G.${peaceCd})`
                      : `Ajukan Damai Putih (${peaceEval?.chance ?? 0}%)`}
                  </button>
                  {peaceEval && peaceEval.reasons.length > 0 && (
                    <div className="text-[10px] text-[#e5c171] px-1">
                      AI: {peaceEval.reasons.slice(0, 2).join(' · ')}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={rel.truceUntilTurn > state.turn}
                  onClick={() => onDiplomacy(owner.id, 'war')}
                  className="w-full py-2.5 rounded text-xs font-semibold bg-[#a83832] hover:bg-[#c2443d] disabled:bg-white/8 disabled:text-[#7f92a3] text-white cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                >
                  <Swords className="w-3.5 h-3.5" />
                  {rel.truceUntilTurn > state.turn
                    ? `Gencatan s/d G.${rel.truceUntilTurn}`
                    : rel.status === 'aliansi' || rel.status === 'pakta'
                      ? 'Khianati & Perang!'
                      : 'Deklarasi Perang'}
                </button>
              )}

              {/* Covert Proxy War: Fund Rebels in Enemy Province */}
              {(() => {
                const canFund =
                  player.treasury >= FUND_REBEL_COST.gold &&
                  player.diplomacyPoints >= FUND_REBEL_COST.diplo &&
                  (player.resources?.besi || 0) >= FUND_REBEL_COST.steel;
                const insVal = Math.round(province.insurgencyLevel || 0);
                const unrVal = Math.round(province.unrest || 0);
                const fundedByMe = province.fundedByNationId === player.id;
                return (
                  <div className="p-2.5 rounded-lg bg-[#141f24] border border-emerald-500/30 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#6ee7b7]">
                        Operasi Klandestin
                      </span>
                      {fundedByMe && (
                        <span className="text-[10px] font-semibold text-[#f5d06c]">Didanai olehmu</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num text-[#b8c9d4]">
                      <span>Rusuh: {unrVal}/100</span>
                      <span>Sel Militan: {insVal}/100</span>
                    </div>
                    <div className="h-1.5 rounded bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{ width: `${Math.min(100, insVal)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!canFund}
                      onClick={() => onFundRebels(province.id)}
                      className="w-full py-2 rounded text-[11px] font-semibold bg-[#1b5241] hover:bg-[#236b55] disabled:bg-white/8 disabled:text-[#7f92a3] text-white cursor-pointer disabled:cursor-not-allowed transition-colors"
                      title={`Kirim dana & senjata ke pemberontak di ${province.name}. Saat meletus, negara baru langsung bersekutu denganmu!`}
                    >
                      Danai Pemberontak ({FUND_REBEL_COST.gold}e · {FUND_REBEL_COST.diplo}D · {FUND_REBEL_COST.steel} Baja)
                    </button>
                    <div className="text-[10px] text-[#9fb2c4] leading-snug">
                      {province.isCapital || owner.totalProvinces < 2
                        ? 'Di ibu kota: melemahkan stabilitas musuh (-12%).'
                        : 'Meletus di Militan ≥78 → membentuk negara baru yang langsung bersekutu denganmu!'}
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {/* === FOREIGN NATION: INTEL MILITER === */}
        {!isOwned && tab === 'militer' && (
          <div className="space-y-2 text-xs text-[#c7d4e0]">
            <div className="flex items-center gap-1.5 text-[#f5d98e] font-semibold">
              <Radar className="w-3.5 h-3.5" />
              Laporan Intelijen Garnisun
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {UNIT_ORDER.map((u) => (
                <div
                  key={u}
                  className="flex items-center justify-between px-2 py-1.5 rounded bg-[#0c1620] border border-white/8"
                >
                  <span className="flex items-center gap-1.5" style={{ color: UNIT_ACCENT_COLOR[u] }}>
                    <UnitIcon type={u} className="w-3.5 h-3.5" />
                    <span className="text-[#d8e3ed] text-[11px]">{UNIT_CATALOG[u].shortName}</span>
                  </span>
                  <span className="font-mono-num text-white font-semibold">{army[u] || 0}</span>
                </div>
              ))}
            </div>
            <div className="pt-1 space-y-1 border-t border-white/10">
              <div className="flex justify-between">
                <span className="text-[#8ea2b5]">Medan</span>
                <span>{terrain.name} (+{Math.round((terrain.defenseBonus - 1) * 100)}%)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8ea2b5]">Benteng</span>
                <span className="font-mono-num">Level {province.buildings.benteng}/5</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8ea2b5]">Total Pertahanan</span>
                <span className="font-mono-num text-[#f5d98e]">×{defMult.toFixed(2)}</span>
              </div>
              <div className="pt-1 flex items-center gap-1.5 text-[11px] text-[#9fb2c4]">
                <Users className="w-3.5 h-3.5" />
                Populasi sekitar {(province.population / 1000).toFixed(2)} juta jiwa
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
