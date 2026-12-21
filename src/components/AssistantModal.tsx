import React, { useMemo, useState } from 'react';
import {
  Bot,
  Building2,
  History,
  Pencil,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  ASSISTANT_PERSONALITY_META,
  AssistantPersonality,
  AssistantProfile,
  BUILDING_CATALOG,
  BuildingType,
  GameState,
  IDEOLOGY_META,
  IdeologyType,
  UNIT_CATALOG,
  UNIT_ORDER,
  UnitType,
} from '../game/types';
import {
  AssistantCommand,
  generateAssistantAdvice,
  getAssistantGreeting,
  getDefaultAssistant,
} from '../game/assistant';
import { getRelation } from '../game/engine';

interface AssistantModalProps {
  state: GameState;
  onClose: () => void;
  onExecute: (cmd: AssistantCommand) => void;
  onUpdateAssistant: (profile: Pick<AssistantProfile, 'name' | 'personality' | 'ideology'>) => void;
}

type TabKey = 'saran' | 'perintah' | 'riwayat';

const PRIORITY_STYLE = {
  darurat: { bg: 'bg-red-950/60 border-red-500/50', label: 'DARURAT', color: '#f87171' },
  tinggi: { bg: 'bg-amber-950/45 border-amber-500/40', label: 'PENTING', color: '#fbbf24' },
  normal: { bg: 'bg-[#0b151f] border-white/10', label: 'SARAN', color: '#93c5fd' },
} as const;

export const AssistantModal: React.FC<AssistantModalProps> = ({
  state,
  onClose,
  onExecute,
  onUpdateAssistant,
}) => {
  const player = state.nations[state.playerNationId];
  const assistant = state.assistant || getDefaultAssistant('Arya', 'militaris', player?.ideology || 'republik');

  const [tab, setTab] = useState<TabKey>('saran');
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(assistant.name);
  const [editPers, setEditPers] = useState<AssistantPersonality>(assistant.personality);
  const [editIdeo, setEditIdeo] = useState<IdeologyType>(assistant.ideology);

  // Order controls
  const [attackTargetId, setAttackTargetId] = useState('');
  const [rebelTargetId, setRebelTargetId] = useState('');
  const [recruitUnit, setRecruitUnit] = useState<'auto' | UnitType>('auto');
  const [recruitProvId, setRecruitProvId] = useState('auto');
  const [buildType, setBuildType] = useState<'auto' | BuildingType>('auto');
  const [buildProvId, setBuildProvId] = useState('auto');

  const advice = useMemo(() => generateAssistantAdvice(state), [state]);
  const greeting = useMemo(() => getAssistantGreeting(state), [state]);
  const meta = ASSISTANT_PERSONALITY_META[assistant.personality];

  const myProvs = useMemo(
    () =>
      Object.values(state.provinces)
        .filter((p) => p.ownerId === state.playerNationId)
        .sort((a, b) => b.economy - a.economy),
    [state]
  );

  const foreignNations = useMemo(
    () =>
      Object.values(state.nations)
        .filter((n) => n.alive && n.id !== state.playerNationId)
        .sort((a, b) => {
          const rwA = getRelation(state, state.playerNationId, a.id).status === 'perang' ? 0 : 1;
          const rwB = getRelation(state, state.playerNationId, b.id).status === 'perang' ? 0 : 1;
          if (rwA !== rwB) return rwA - rwB;
          if ((a.factionType === 'teroris') !== (b.factionType === 'teroris')) {
            return a.factionType === 'teroris' ? -1 : 1;
          }
          return a.name.localeCompare(b.name, 'id');
        }),
    [state]
  );

  if (!player) return null;

  const chosenAtk = attackTargetId || foreignNations[0]?.id || '';
  const chosenRebel = rebelTargetId || foreignNations[0]?.id || '';

  const saveEdit = () => {
    onUpdateAssistant({
      name: editName.trim() || 'Arya',
      personality: editPers,
      ideology: editIdeo,
    });
    setEditing(false);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#071018]/74"
      role="dialog"
      aria-modal="true"
      aria-label="Asisten Negara"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl bg-[#101c28] border border-[#d4b06a]/42 text-[#edf1f5] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center border border-white/20 shrink-0"
              style={{ backgroundColor: `${meta.color}26`, color: meta.color }}
            >
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                  {assistant.name}
                </h2>
                <span className="text-[11px] font-semibold" style={{ color: meta.color }}>
                  {meta.name}
                </span>
                <span className="text-[11px] text-[#9fb2c4]">
                  · {IDEOLOGY_META[assistant.ideology].name}
                </span>
              </div>
              <div className="text-[11px] text-[#9fb2c4] truncate">{meta.title}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditName(assistant.name);
                setEditPers(assistant.personality);
                setEditIdeo(assistant.ideology);
                setEditing((v) => !v);
              }}
              className="px-2.5 py-1.5 rounded-md bg-white/8 hover:bg-white/15 text-xs text-[#e2e8f0] flex items-center gap-1 cursor-pointer"
              title="Ubah nama, sifat, atau ideologi asisten"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ubah</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Tutup asisten"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Edit Assistant Form */}
        {editing && (
          <div className="px-5 py-3 bg-[#0b151f] border-b border-white/10 space-y-2.5 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                maxLength={22}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Nama asisten..."
                className="px-3 py-1.5 rounded bg-[#101c28] border border-white/15 text-xs text-white focus:border-[#d4b06a]"
              />
              <select
                value={editPers}
                onChange={(e) => setEditPers(e.target.value as AssistantPersonality)}
                className="px-2.5 py-1.5 rounded bg-[#101c28] border border-white/15 text-xs text-white"
              >
                {(Object.keys(ASSISTANT_PERSONALITY_META) as AssistantPersonality[]).map((k) => (
                  <option key={k} value={k}>
                    Sifat: {ASSISTANT_PERSONALITY_META[k].name}
                  </option>
                ))}
              </select>
              <select
                value={editIdeo}
                onChange={(e) => setEditIdeo(e.target.value as IdeologyType)}
                className="px-2.5 py-1.5 rounded bg-[#101c28] border border-white/15 text-xs text-white"
              >
                {(Object.keys(IDEOLOGY_META) as IdeologyType[]).map((k) => (
                  <option key={k} value={k}>
                    Ideologi: {IDEOLOGY_META[k].name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-3 py-1 rounded text-xs bg-white/8 text-[#c7d4e0] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="px-3.5 py-1 rounded text-xs font-semibold bg-[#d4b06a] text-[#0d1924] cursor-pointer"
              >
                Simpan Asisten
              </button>
            </div>
          </div>
        )}

        {/* Live Advisor Briefing + 1-Click Auto Manage */}
        <div className="px-5 py-3 bg-[#0d1822] border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-[#d6e0e9] leading-relaxed italic">
            “{greeting}”
          </p>
          <button
            type="button"
            onClick={() => onExecute({ kind: 'auto_manage_turn' })}
            className="px-3.5 py-2 rounded-lg bg-[#d4b06a] hover:bg-[#e2c07d] text-[#0d1924] text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            Kelola Otomatis (1 Klik)
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#0b151f] border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setTab('saran')}
            className={`py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'saran' ? 'bg-[#1f3a4f] text-white' : 'text-[#9fb2c4] hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Saran ({advice.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('perintah')}
            className={`py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'perintah' ? 'bg-[#1f3a4f] text-white' : 'text-[#9fb2c4] hover:text-white'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            Beri Perintah
          </button>
          <button
            type="button"
            onClick={() => setTab('riwayat')}
            className={`py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'riwayat' ? 'bg-[#1f3a4f] text-white' : 'text-[#9fb2c4] hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Riwayat
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto atlas-scroll flex-1">
          {tab === 'saran' && (
            <div className="space-y-2.5">
              {advice.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#8ea2b5]">
                  Negara dalam kondisi mantap! Gunakan tab <strong>Beri Perintah</strong> untuk menyuruh {assistant.name} menyerang, membangun, atau merekrut.
                </div>
              ) : (
                advice.map((tip) => {
                  const st = PRIORITY_STYLE[tip.priority];
                  return (
                    <div
                      key={tip.id}
                      className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${st.bg}`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[10px] font-bold tracking-wider" style={{ color: st.color }}>
                            {st.label}
                          </span>
                          <span className="text-sm font-semibold text-white truncate">{tip.title}</span>
                        </div>
                        <p className="text-xs text-[#b5c4d2] leading-snug">{tip.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onExecute(tip.command)}
                        className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#275946] hover:bg-[#317058] text-white shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        {tip.actionLabel}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'perintah' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Order 1: Attack Target Nation */}
              <div className="p-3.5 rounded-lg bg-[#161214] border border-red-500/35 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#fca5a5]">
                  <Swords className="w-4 h-4" />
                  Suruh Serang Negara Target
                </div>
                <p className="text-[11px] text-[#b5c4d2] leading-snug">
                  {assistant.name} otomatis menembakkan artileri/udara/rudal/kapal lalu menggerakkan pasukan darat di seluruh perbatasan!
                </p>
                <select
                  value={chosenAtk}
                  onChange={(e) => setAttackTargetId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded bg-[#0a141e] border border-white/15 text-xs text-white"
                >
                  {foreignNations.map((n) => {
                    const rel = getRelation(state, player.id, n.id);
                    const tag =
                      rel.status === 'perang'
                        ? '[PERANG] '
                        : n.factionType === 'teroris'
                          ? '[TERORIS] '
                          : n.factionType === 'separatis'
                            ? '[SEPARATIS] '
                            : '';
                    return (
                      <option key={n.id} value={n.id}>
                        {tag}{n.name} ({n.totalTroops} pas)
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  disabled={!chosenAtk}
                  onClick={() => onExecute({ kind: 'attack_nation', targetNationId: chosenAtk })}
                  className="w-full py-2 rounded text-xs font-semibold bg-[#a83832] hover:bg-[#c2443d] disabled:opacity-45 text-white cursor-pointer"
                >
                  Jalankan Serangan!
                </button>
              </div>

              {/* Order 2: Recruit Army */}
              <div className="p-3.5 rounded-lg bg-[#0b151f] border border-white/12 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#f5d06c]">
                  <Shield className="w-4 h-4" />
                  Suruh Rekrut Pasukan
                </div>
                <select
                  value={recruitUnit}
                  onChange={(e) => setRecruitUnit(e.target.value as 'auto' | UnitType)}
                  className="w-full px-2.5 py-2 rounded bg-[#101c28] border border-white/15 text-xs text-white"
                >
                  <option value="auto">Otomatis (terbaik menurut {assistant.name})</option>
                  {UNIT_ORDER.map((u) => (
                    <option key={u} value={u}>
                      {UNIT_CATALOG[u].name}
                    </option>
                  ))}
                </select>
                <select
                  value={recruitProvId}
                  onChange={(e) => setRecruitProvId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded bg-[#101c28] border border-white/15 text-xs text-white"
                >
                  <option value="auto">Otomatis di Perbatasan Terpenting</option>
                  {myProvs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Pop {(p.population / 1000).toFixed(1)}jt)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onExecute({
                      kind: 'recruit_army',
                      unit: recruitUnit === 'auto' ? undefined : recruitUnit,
                      provinceId: recruitProvId === 'auto' ? undefined : recruitProvId,
                      focus: 'perbatasan',
                    })
                  }
                  className="w-full py-2 rounded text-xs font-semibold bg-[#275946] hover:bg-[#317058] text-white cursor-pointer"
                >
                  Rekrut Sekarang
                </button>
              </div>

              {/* Order 3: Construct Building */}
              <div className="p-3.5 rounded-lg bg-[#0b151f] border border-white/12 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#93c5fd]">
                  <Building2 className="w-4 h-4" />
                  Suruh Bangun Fasilitas
                </div>
                <select
                  value={buildType}
                  onChange={(e) => setBuildType(e.target.value as 'auto' | BuildingType)}
                  className="w-full px-2.5 py-2 rounded bg-[#101c28] border border-white/15 text-xs text-white"
                >
                  <option value="auto">Otomatis (sesuai sifat {meta.name})</option>
                  {(Object.keys(BUILDING_CATALOG) as BuildingType[]).map((b) => (
                    <option key={b} value={b}>
                      {BUILDING_CATALOG[b].name}
                    </option>
                  ))}
                </select>
                <select
                  value={buildProvId}
                  onChange={(e) => setBuildProvId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded bg-[#101c28] border border-white/15 text-xs text-white"
                >
                  <option value="auto">Otomatis di Provinsi Terbaik</option>
                  {myProvs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Ekon {Math.round(p.economy)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onExecute({
                      kind: 'build_best',
                      buildingType: buildType === 'auto' ? undefined : buildType,
                      provinceId: buildProvId === 'auto' ? undefined : buildProvId,
                    })
                  }
                  className="w-full py-2 rounded text-xs font-semibold bg-[#254d66] hover:bg-[#316382] text-white cursor-pointer"
                >
                  Bangun Sekarang
                </button>
              </div>

              {/* Order 4: Covert Rebel Funding */}
              <div className="p-3.5 rounded-lg bg-[#101d1c] border border-emerald-500/30 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#6ee7b7]">
                  <Sparkles className="w-4 h-4" />
                  Suruh Danai Pemberontak Musuh
                </div>
                <p className="text-[11px] text-[#b5c4d2] leading-snug">
                  Pilih negara rival — {assistant.name} membidik provinsi terlemahnya untuk memicu revolusi sekutu!
                </p>
                <select
                  value={chosenRebel}
                  onChange={(e) => setRebelTargetId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded bg-[#0a141e] border border-white/15 text-xs text-white"
                >
                  {foreignNations.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.totalProvinces} prov)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!chosenRebel}
                  onClick={() => onExecute({ kind: 'fund_rebels', targetNationId: chosenRebel })}
                  className="w-full py-2 rounded text-xs font-semibold bg-[#1b5241] hover:bg-[#236b55] disabled:opacity-45 text-white cursor-pointer"
                >
                  Kirim Dana &amp; Senjata
                </button>
              </div>
            </div>
          )}

          {tab === 'riwayat' && (
            <div className="space-y-1.5">
              {(assistant.lastLog || []).length === 0 ? (
                <div className="py-10 text-center text-sm text-[#8ea2b5]">
                  Belum ada perintah yang dilaksanakan {assistant.name}.
                </div>
              ) : (
                assistant.lastLog.map((line, i) => (
                  <div
                    key={`${i}_${line.slice(0, 8)}`}
                    className="px-3 py-2 rounded bg-[#0b151f] border border-white/8 text-xs text-[#d6e0e9]"
                  >
                    {line}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
