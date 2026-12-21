import React, { useMemo, useState } from 'react';
import { Play, RotateCcw, Shuffle, Search, Volume2, VolumeX, Globe, X, ChevronRight, Bot } from 'lucide-react';
import { getBuiltWorldMap } from '../game/mapBuilder';
import {
  ASSISTANT_PERSONALITY_META,
  AssistantPersonality,
  IDEOLOGY_META,
  IdeologyType,
  SCENARIO_META,
  ScenarioId,
} from '../game/types';

export interface AssistantDraft {
  name: string;
  personality: AssistantPersonality;
  ideology: IdeologyType;
}

interface TitleScreenProps {
  scenario: ScenarioId;
  onScenarioChange: (s: ScenarioId) => void;
  selectedNationId: string;
  onSelectNation: (id: string) => void;
  assistantConfig: AssistantDraft;
  onAssistantConfigChange: (cfg: AssistantDraft) => void;
  hasSave: boolean;
  onStart: () => void;
  onContinue: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const FEATURED_IDS = [
  'indonesia',
  'japan',
  'china',
  'united_states_of_america',
  'united_kingdom',
  'france',
  'germany',
  'russia',
  'india',
  'brazil',
  'turkey',
  'egypt',
  'saudi_arabia',
  'south_korea',
];

const CONTINENT_FILTERS = [
  'Semua',
  'Asia',
  'Eropa',
  'Afrika',
  'Amerika Utara',
  'Amerika Selatan',
  'Oseania',
] as const;

export const TitleScreen: React.FC<TitleScreenProps> = ({
  scenario,
  onScenarioChange,
  selectedNationId,
  onSelectNation,
  assistantConfig,
  onAssistantConfigChange,
  hasSave,
  onStart,
  onContinue,
  muted,
  onToggleMute,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState<string>('Semua');

  const nations = useMemo(() => {
    const world = getBuiltWorldMap();
    return Object.values(world.baseNations).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, []);

  const selectedNation = useMemo(
    () => nations.find((n) => n.id === selectedNationId) || nations.find((n) => n.id === 'indonesia') || nations[0],
    [nations, selectedNationId]
  );

  const filteredNations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nations.filter((n) => {
      if (continent !== 'Semua' && n.continent !== continent) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.code.toLowerCase().includes(q) ||
        n.continent.toLowerCase().includes(q)
      );
    });
  }, [nations, query, continent]);

  const featuredNations = useMemo(
    () => FEATURED_IDS.map((id) => nations.find((n) => n.id === id)).filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [nations]
  );

  const pickRandom = () => {
    const pick = nations[Math.floor(Math.random() * nations.length)];
    if (pick) onSelectNation(pick.id);
  };

  const handleChooseNation = (id: string) => {
    onSelectNation(id);
    setPickerOpen(false);
    setQuery('');
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-8 pointer-events-none">
      {/* Dark atmospheric left scrim for clear reading while keeping the live world map visible */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(100deg, rgba(8,16,24,0.92) 0%, rgba(10,20,30,0.72) 42%, rgba(10,20,30,0.12) 78%, rgba(8,16,24,0.35) 100%)',
        }}
      />

      {/* Top row: mute control only */}
      <div className="relative z-10 flex items-center justify-end shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto flex items-center justify-center w-9 h-9 rounded-lg bg-[#111d29]/90 border border-[#d4b06a]/30 text-[#eef2f5] hover:border-[#d4b06a] transition-colors cursor-pointer"
          aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
          title={muted ? 'Aktifkan suara' : 'Bisukan suara'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Compact left launcher — guaranteed visible start button on all screen heights */}
      <div className="relative z-10 max-w-sm w-full my-auto py-2 pointer-events-auto">
        {/* Bespoke inline SVG Title Lockup */}
        <div className="mb-5">
          <svg
            viewBox="0 0 420 92"
            className="w-full max-w-[330px] h-auto"
            role="img"
            aria-label="Atlas Kekuasaan"
          >
            <g transform="translate(4,12)">
              <circle cx="32" cy="32" r="29" fill="none" stroke="#d4b06a" strokeWidth="1.6" opacity="0.85" />
              <circle cx="32" cy="32" r="22" fill="rgba(212,176,106,0.08)" stroke="#d4b06a" strokeWidth="0.9" strokeDasharray="3 3" />
              <path d="M32 7 L37 27 L57 32 L37 37 L32 57 L27 37 L7 32 L27 27 Z" fill="#d4b06a" />
              <circle cx="32" cy="32" r="4.2" fill="#0e1b27" />
            </g>
            <text
              x="80"
              y="44"
              fill="#f4efe3"
              fontFamily="Cinzel, Georgia, serif"
              fontSize="32"
              fontWeight="700"
              letterSpacing="2"
            >
              ATLAS
            </text>
            <text
              x="81"
              y="72"
              fill="#d4b06a"
              fontFamily="Cinzel, Georgia, serif"
              fontSize="24"
              fontWeight="600"
              letterSpacing="3.8"
            >
              KEKUASAAN
            </text>
          </svg>
          <p className="mt-1 text-xs sm:text-sm text-[#c4d0db] leading-relaxed">
            Peta dunia asli dengan ratusan kota nyata, diplomasi, pembangunan peradaban, dan penaklukan global.
          </p>
        </div>

        {/* Scenario Selector */}
        <div className="mb-3.5">
          <div className="text-[11px] text-[#9eb0c0] mb-1.5">Skenario</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(SCENARIO_META) as ScenarioId[]).map((sid) => {
              const active = scenario === sid;
              return (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onScenarioChange(sid)}
                  className={`px-2 py-2 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap truncate ${
                    active
                      ? 'bg-[#d4b06a]/18 border-[#d4b06a] text-[#f7e7c0]'
                      : 'bg-[#111d29]/85 border-white/12 text-[#b9c8d6] hover:border-[#d4b06a]/50 hover:text-white'
                  }`}
                >
                  {sid === 'modern_2026' ? 'Modern 2026' : sid === 'imperial_1815' ? 'Imperium 1815' : 'Terpecah'}
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 text-[11px] text-[#9eb0c0] line-clamp-2">{SCENARIO_META[scenario].desc}</div>
        </div>

        {/* Compact Nation Picker Trigger (opens searchable modal/tab) */}
        <div className="mb-2.5 flex items-stretch gap-1.5">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="flex-1 min-w-0 flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg bg-[#101c28]/94 border border-[#d4b06a]/35 hover:border-[#d4b06a] text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-7 h-5 rounded-xs shrink-0 border border-white/25 inline-block"
                style={{ backgroundColor: selectedNation?.color || '#a63333' }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-[10px] text-[#9eb0c0] leading-none mb-1">Pilih Negara</div>
                <div className="text-sm font-semibold text-white truncate leading-none">
                  {selectedNation?.name || 'Indonesia'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#d4b06a] shrink-0" />
          </button>

          <button
            type="button"
            onClick={pickRandom}
            className="px-3 rounded-lg bg-[#101c28]/94 border border-white/15 hover:border-[#d4b06a]/60 text-[#d8e2eb] hover:text-white transition-colors cursor-pointer flex items-center justify-center shrink-0"
            title="Pilih negara acak"
            aria-label="Pilih negara acak"
          >
            <Shuffle className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Assistant Setup Trigger */}
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          className="w-full mb-4 flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg bg-[#101c28]/90 border border-white/15 hover:border-[#d4b06a]/60 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-6 rounded flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `${ASSISTANT_PERSONALITY_META[assistantConfig.personality].color}25`,
                color: ASSISTANT_PERSONALITY_META[assistantConfig.personality].color,
              }}
            >
              <Bot className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] text-[#9eb0c0] leading-none mb-0.5">Asisten Negara</div>
              <div className="text-xs font-semibold text-white truncate leading-tight">
                {assistantConfig.name || 'Arya'} · {ASSISTANT_PERSONALITY_META[assistantConfig.personality].name} · {IDEOLOGY_META[assistantConfig.ideology].name}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#d4b06a] shrink-0" />
        </button>

        {/* Primary Actions — Always cleanly visible above the fold */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStart}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#d4b06a] hover:bg-[#e1c07d] text-[#0d1924] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Mulai Permainan
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={onContinue}
              className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg bg-[#142331]/94 hover:bg-[#1c3042] border border-[#d4b06a]/35 text-[#f0e6d2] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Lanjutkan
            </button>
          )}
        </div>
      </div>

      {/* Bottom single flat control hint */}
      <div className="relative z-10 text-xs text-[#9db0c2] tracking-wide shrink-0">
        Seret / WASD Geser Peta · Scroll Zoom · Klik Negara di Peta atau Tombol Pilih Negara
      </div>

      {/* Dedicated Searchable Nation Picker Overlay */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060f17]/80 pointer-events-auto"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl bg-[#101c28] border border-[#d4b06a]/40 text-[#eef2f5] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Globe className="w-5 h-5 text-[#d4b06a] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white truncate">Pilih Negara</h2>
                  <div className="text-xs text-[#9fb2c4]">{nations.length} negara asli tersedia dari seluruh dunia</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Tutup daftar negara"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search & Continent Tabs */}
            <div className="px-5 pt-3.5 pb-3 border-b border-white/10 space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8ea2b5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama negara, kode (IDN, JPN, USA), atau benua..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#09131c] border border-[#d4b06a]/35 text-sm text-white placeholder-[#7f92a3] focus:border-[#d4b06a]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {CONTINENT_FILTERS.map((c) => {
                  const active = continent === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setContinent(c)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active ? 'bg-[#d4b06a] text-[#0d1924]' : 'bg-white/7 text-[#c2d1de] hover:bg-white/14 hover:text-white'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>

              {/* Popular quick picks when no search active */}
              {!query.trim() && continent === 'Semua' && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-[#8ea2b5] mr-1">Populer:</span>
                  {featuredNations.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleChooseNation(n.id)}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer flex items-center gap-1 ${
                        n.id === selectedNationId
                          ? 'bg-[#d4b06a] text-[#0d1924] font-semibold'
                          : 'bg-white/8 text-[#d4dfe9] hover:bg-white/16'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: n.id === selectedNationId ? '#0d1924' : n.color }}
                      />
                      {n.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Full Country Grid */}
            <div className="p-4 overflow-y-auto atlas-scroll flex-1">
              {filteredNations.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#8ea2b5]">
                  Negara tidak ditemukan untuk "{query}".
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {filteredNations.map((n) => {
                    const active = n.id === selectedNationId;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleChooseNation(n.id)}
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#d4b06a]/20 border-[#d4b06a] text-white'
                            : 'bg-[#0b151f] border-white/8 hover:border-[#d4b06a]/50 hover:bg-white/8 text-[#dce6ef]'
                        }`}
                      >
                        <span
                          className="w-5 h-3.5 rounded-xs shrink-0 border border-white/25"
                          style={{ backgroundColor: n.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{n.name}</div>
                          <div className="text-[10px] text-[#8ea2b5] truncate">
                            {n.continent} · {n.code}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assistant Designer Overlay */}
      {assistantOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060f17]/82 pointer-events-auto"
          onClick={() => setAssistantOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[84vh] flex flex-col rounded-xl bg-[#101c28] border border-[#d4b06a]/45 text-[#eef2f5] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Bot className="w-5 h-5 text-[#d4b06a] shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-white">Rancang Asisten Negara</h2>
                  <div className="text-xs text-[#9fb2c4]">Pilih nama, kepribadian, dan ideologi penasihat pribadimu</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-md text-[#9fb2c4] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto atlas-scroll flex-1 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#c7d4e0] mb-1.5">Nama Asisten</label>
                <input
                  type="text"
                  maxLength={22}
                  value={assistantConfig.name}
                  onChange={(e) => onAssistantConfigChange({ ...assistantConfig, name: e.target.value })}
                  placeholder="Contoh: Arya, Sinta, Bima, Kartika..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#09131c] border border-[#d4b06a]/35 text-sm text-white focus:border-[#d4b06a]"
                />
              </div>

              <div>
                <div className="text-xs font-semibold text-[#c7d4e0] mb-1.5">Kepribadian / Sifat</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(ASSISTANT_PERSONALITY_META) as AssistantPersonality[]).map((k) => {
                    const m = ASSISTANT_PERSONALITY_META[k];
                    const active = assistantConfig.personality === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onAssistantConfigChange({ ...assistantConfig, personality: k })}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#d4b06a]/15 border-[#d4b06a] text-white'
                            : 'bg-[#0b151f] border-white/10 hover:border-white/25 text-[#d4dfe9]'
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center justify-between">
                          <span style={{ color: m.color }}>{m.name}</span>
                          <span className="text-[10px] text-[#9fb2c4]">{m.title}</span>
                        </div>
                        <div className="text-[11px] text-[#9fb2c4] mt-0.5 leading-snug">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#c7d4e0] mb-1.5">Ideologi / Haluan Asisten</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {(Object.keys(IDEOLOGY_META) as IdeologyType[]).map((ik) => {
                    const active = assistantConfig.ideology === ik;
                    return (
                      <button
                        key={ik}
                        type="button"
                        onClick={() => onAssistantConfigChange({ ...assistantConfig, ideology: ik })}
                        className={`py-2 px-1.5 rounded text-xs font-medium border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#d4b06a] text-[#0d1924] border-[#d4b06a] font-bold'
                            : 'bg-[#0b151f] border-white/12 text-[#c7d4e0] hover:border-white/30'
                        }`}
                      >
                        {IDEOLOGY_META[ik].name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#09131c] border border-white/10 text-xs text-[#d6e0e9] italic">
                “{ASSISTANT_PERSONALITY_META[assistantConfig.personality].sampleQuote}”
              </div>

              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="w-full py-2.5 rounded-lg bg-[#d4b06a] hover:bg-[#e1c07d] text-[#0d1924] text-sm font-semibold cursor-pointer"
              >
                Gunakan Asisten {assistantConfig.name.trim() || 'Arya'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
