import React, { useState } from 'react';
import { AlertTriangle, Boxes, Flame, Handshake, ShieldAlert, TrendingUp, X } from 'lucide-react';
import {
  GameState,
  RESOURCE_CATALOG,
  RESOURCE_ORDER,
  ResourceType,
} from '../game/types';
import {
  countActiveTrades,
  countEmbargoesAgainst,
  createBaseMarketPrices,
} from '../game/engine';

interface ResourceModalProps {
  state: GameState;
  onClose: () => void;
  onBuyResource: (resource: ResourceType, amount: number) => void;
  onSellResource: (resource: ResourceType, amount: number) => void;
  onJumpToProvince: (provinceId: string) => void;
}

export const ResourceModal: React.FC<ResourceModalProps> = ({
  state,
  onClose,
  onBuyResource,
  onSellResource,
  onJumpToProvince,
}) => {
  const [filterRes, setFilterRes] = useState<'all' | ResourceType>('all');
  const player = state.nations[state.playerNationId];
  if (!player) return null;

  const prices = state.globalPrices || createBaseMarketPrices();
  const tradeCount = countActiveTrades(state, player.id);
  const embargoCount = countEmbargoesAgainst(state, player.id);
  const surcharge = 1 + Math.min(0.85, embargoCount * 0.18);
  const sellPenalty = Math.max(0.45, 1 - embargoCount * 0.14);

  const myProvs = Object.values(state.provinces)
    .filter((p) => p.ownerId === player.id)
    .filter((p) => filterRes === 'all' || p.resourceType === filterRes)
    .sort((a, b) => (b.resourceYield || 0) - (a.resourceYield || 0));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#071018]/72"
      role="dialog"
      aria-modal="true"
      aria-label="Pasar dan Sumber Daya"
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
              <Boxes className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white leading-tight">Pasar &amp; Sumber Daya Strategis</h2>
              <p className="text-xs text-[#9fb2c4] truncate">
                Kas Emas: <span className="font-mono-num text-[#f5d06c]">{player.treasury.toLocaleString('id-ID')}</span> · Dagang Aktif: {tradeCount} · Sanksi Embargo: {embargoCount}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto atlas-scroll flex-1 space-y-4">
          {/* Global Interconnected War / Diplomacy / Economy Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                <Flame className="w-3 h-3 text-[#f97316]" /> Kelelahan Perang
              </div>
              <div className={`text-sm font-mono-num font-bold mt-0.5 ${(player.warExhaustion || 0) >= 40 ? 'text-[#eb7565]' : 'text-white'}`}>
                {Math.round(player.warExhaustion || 0)}/100
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                <ShieldAlert className="w-3 h-3 text-[#ef4444]" /> Reputasi Agresor
              </div>
              <div className={`text-sm font-mono-num font-bold mt-0.5 ${(player.infamy || 0) >= 35 ? 'text-[#eb7565]' : 'text-white'}`}>
                {Math.round(player.infamy || 0)}/100
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                <Handshake className="w-3 h-3 text-[#6ee0a4]" /> Bonus Dagang
              </div>
              <div className="text-sm font-mono-num font-bold text-[#6ee0a4] mt-0.5">
                +{Math.min(40, tradeCount * 8)}% Pajak
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#0b151f] border border-white/10">
              <div className="text-[10px] text-[#8ea2b5] flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-[#f5d06c]" /> Dampak Embargo
              </div>
              <div className={`text-sm font-mono-num font-bold mt-0.5 ${embargoCount > 0 ? 'text-[#eb7565]' : 'text-[#9fb2c4]'}`}>
                {embargoCount > 0 ? `+${Math.round((surcharge - 1) * 100)}% Impor` : 'Normal'}
              </div>
            </div>
          </div>

          {player.shortages.length > 0 && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-950/55 border border-red-500/45 text-xs text-[#ffd4cf] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#f87171]" />
              <span>
                <strong>Krisis Logistik!</strong> Kekurangan{' '}
                {player.shortages.map((s) => RESOURCE_CATALOG[s].shortName).join(', ')} — daya tempur &amp; stabilitas negara menurun! Segera beli pasokan di pasar atau buka perjanjian dagang.
              </span>
            </div>
          )}

          {/* 4 Strategic Resources Market Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {RESOURCE_ORDER.map((rt) => {
              const meta = RESOURCE_CATALOG[rt];
              const stock = Math.floor(player.resources?.[rt] || 0);
              const inc = player.resourceIncome?.[rt] || 0;
              const upk = player.resourceUpkeep?.[rt] || 0;
              const net = Math.round((inc - upk) * 10) / 10;
              const isShort = player.shortages.includes(rt);
              const batch = rt === 'langka' ? 5 : 10;
              const buyPrice = Math.ceil(prices[rt] * batch * surcharge);
              const sellGain = Math.max(1, Math.floor(prices[rt] * batch * 0.82 * sellPenalty));

              return (
                <div
                  key={rt}
                  className={`p-3.5 rounded-lg bg-[#0b151f] border space-y-2.5 ${
                    isShort ? 'border-red-500/60' : 'border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                        <span className="text-sm font-semibold text-white">{meta.name}</span>
                      </div>
                      <p className="text-[11px] text-[#8ea2b5] mt-0.5 leading-snug">{meta.desc}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-mono-num font-bold text-white leading-tight">{stock}</div>
                      <div className={`text-[11px] font-mono-num ${net >= 0 ? 'text-[#6ee0a4]' : 'text-[#eb7565]'}`}>
                        {net >= 0 ? `+${net}` : net}/g
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[#9fb2c4] pt-1 border-t border-white/8">
                    <span>Produksi +{inc}</span>
                    <span title="Total konsumsi (Rakyat + Militer)">
                      Konsumsi -{upk}
                      {(player.citizens?.civilianUpkeep?.[rt] || 0) > 0 && (
                        <span className="text-[#7f92a3]"> (sipil {player.citizens!.civilianUpkeep[rt]})</span>
                      )}
                    </span>
                    <span>Harga {prices[rt]}e</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={player.treasury < buyPrice}
                      onClick={() => onBuyResource(rt, batch)}
                      className="py-1.5 rounded text-xs font-semibold font-mono-num bg-[#275946] hover:bg-[#317058] disabled:bg-white/8 disabled:text-[#6e8194] text-white cursor-pointer disabled:cursor-not-allowed"
                    >
                      Beli +{batch} ({buyPrice}e)
                    </button>
                    <button
                      type="button"
                      disabled={stock < batch}
                      onClick={() => onSellResource(rt, batch)}
                      className="py-1.5 rounded text-xs font-semibold font-mono-num bg-[#254d66] hover:bg-[#2f6282] disabled:bg-white/8 disabled:text-[#6e8194] text-white cursor-pointer disabled:cursor-not-allowed"
                    >
                      Jual {batch} (+{sellGain}e)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Resource-producing provinces list */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="text-xs font-semibold text-white">Provinsi Penghasil Sumber Daya ({myProvs.length})</div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFilterRes('all')}
                  className={`px-2 py-1 rounded text-[10px] cursor-pointer ${
                    filterRes === 'all' ? 'bg-[#d4b06a] text-[#0d1924] font-semibold' : 'bg-white/8 text-[#c7d4e0]'
                  }`}
                >
                  Semua
                </button>
                {RESOURCE_ORDER.map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => setFilterRes(rt)}
                    className={`px-2 py-1 rounded text-[10px] cursor-pointer ${
                      filterRes === rt ? 'bg-[#d4b06a] text-[#0d1924] font-semibold' : 'bg-white/8 text-[#c7d4e0]'
                    }`}
                  >
                    {RESOURCE_CATALOG[rt].shortName}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto atlas-scroll pr-1">
              {myProvs.map((p) => {
                const rt = p.resourceType || 'pangan';
                const rm = RESOURCE_CATALOG[rt];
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
                    <span className="font-mono-num shrink-0 flex items-center gap-1.5" style={{ color: rm.color }}>
                      {rm.shortName} +{p.resourceYield || 2}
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
