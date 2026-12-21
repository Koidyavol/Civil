import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlaskConical,
  Globe,
  Trophy,
  Search,
  Volume2,
  VolumeX,
  Menu,
  ChevronRight,
  Plus,
  Minus,
  Maximize2,
  Play,
  Pause,
  Crosshair,
  Shield,
  Boxes,
  Users,
} from 'lucide-react';
import { WorldMapCanvas, WorldMapHandle } from './components/WorldMapCanvas';
import { TitleScreen } from './components/TitleScreen';
import { ProvincePanel } from './components/ProvincePanel';
import { ActiveModal, Modals } from './components/Modals';
import {
  buyResource,
  changeIdeology,
  cloneState,
  constructBuilding,
  counterInsurgency,
  createNewGame,
  DiplomacyAction,
  endTurn,
  executeRangedStrike,
  foundOrRenameCity,
  generalMobilization,
  getAvailableTroopsToMove,
  hasSavedGame,
  investProvince,
  loadGame,
  moveCapital,
  moveOrAttack,
  performDiplomacy,
  recruitUnit,
  researchTech,
  runSocialProgram,
  saveGame,
  sellResource,
  setCitizenPolicy,
  stabilizeProvince,
} from './game/engine';
import {
  BuildingType,
  CitizenPolicy,
  CommandMode,
  GameState,
  IdeologyType,
  MapMode,
  MONTH_NAMES_ID,
  PendingBattleFx,
  ResourceType,
  ScenarioId,
  SocialProgramType,
  TechType,
  UNIT_CATALOG,
  UnitType,
} from './game/types';
import { sound } from './game/sound';

const MAP_MODE_LABELS: Array<{ id: MapMode; label: string }> = [
  { id: 'political', label: 'Politik' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'population', label: 'Populasi' },
  { id: 'diplomacy', label: 'Diplomasi' },
  { id: 'terrain', label: 'Medan' },
];

export default function App() {
  const mapRef = useRef<WorldMapHandle | null>(null);
  const [scenario, setScenario] = useState<ScenarioId>('modern_2026');
  const [previewNationId, setPreviewNationId] = useState<string>('indonesia');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [battleFx, setBattleFx] = useState<PendingBattleFx[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [savedAvailable, setSavedAvailable] = useState(() => hasSavedGame());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const pushFx = useCallback((items: PendingBattleFx[]) => {
    if (items.length === 0) return;
    setBattleFx((prev) => {
      const now = performance.now();
      const fresh = prev.filter((x) => now - x.createdAt < 2000);
      return [...fresh, ...items].slice(-18);
    });
  }, []);

  const focusProvince = useCallback((state: GameState, pid: string | null, zoom = 2.6) => {
    if (!pid) return;
    const p = state.provinces[pid];
    if (p && mapRef.current) {
      mapRef.current.flyTo(p.x, p.y, zoom);
    }
  }, []);

  const handleStartGame = useCallback(() => {
    const next = createNewGame(scenario, previewNationId);
    sound.playVictory();
    setGameState(next);
    setActiveModal('none');
    setAutoPlay(false);
    setBattleFx([]);
    setTimeout(() => {
      const cap = next.nations[next.playerNationId]?.capitalProvinceId;
      focusProvince(next, cap, 2.35);
    }, 60);
  }, [scenario, previewNationId, focusProvince]);

  const handleContinueGame = useCallback(() => {
    const loaded = loadGame();
    if (!loaded) {
      showToast('Data simpanan tidak ditemukan.');
      return;
    }
    sound.playTurn();
    setGameState(loaded);
    setActiveModal('none');
    setAutoPlay(false);
    setTimeout(() => {
      const cap = loaded.nations[loaded.playerNationId]?.capitalProvinceId;
      focusProvince(loaded, cap, 2.35);
    }, 60);
  }, [focusProvince, showToast]);

  const handleEndTurn = useCallback(() => {
    setGameState((prev) => {
      if (!prev || prev.phase !== 'PLAYING') return prev;
      const next = cloneState(prev);
      const { battleFx: aiFx } = endTurn(next);
      sound.playTurn();
      if (aiFx.length > 0) pushFx(aiFx);
      // Surface latest important event as subtle toast
      const latest = next.events[0];
      if (latest && latest.turn === next.turn && (latest.kind === 'war' || latest.kind === 'capture' || latest.kind === 'peace')) {
        showToast(latest.text);
      }
      return next;
    });
  }, [pushFx, showToast]);

  // Auto-simulate turns cleanly when enabled
  useEffect(() => {
    if (!autoPlay || !gameState || gameState.phase !== 'PLAYING' || activeModal !== 'none') return;
    const id = window.setInterval(() => {
      handleEndTurn();
    }, 1150);
    return () => window.clearInterval(id);
  }, [autoPlay, gameState?.phase, activeModal, handleEndTurn]);

  // Global keyboard shortcuts (Space end turn, Enter start, / search, Esc close)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (!gameState || gameState.phase === 'TITLE') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartGame();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (activeModal !== 'none') setActiveModal('none');
        else if (gameState.commandMode !== 'none') {
          setGameState((s) => (s ? { ...s, commandMode: 'none' } : s));
        } else if (gameState.selectedProvinceId) {
          setGameState((s) => (s ? { ...s, selectedProvinceId: null } : s));
        }
        return;
      }

      if (e.key === '/' || (e.key.toLowerCase() === 'f' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        setActiveModal('search');
        return;
      }

      if (e.key === ' ' && activeModal === 'none' && gameState.phase === 'PLAYING') {
        e.preventDefault();
        handleEndTurn();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, activeModal, handleStartGame, handleEndTurn]);

  // Province click handler (works on Title preview too!)
  const handleProvinceClick = useCallback(
    (pid: string) => {
      if (!gameState || gameState.phase === 'TITLE') {
        sound.playSelect();
        const baseCountry = pid.split('__')[0];
        if (baseCountry) setPreviewNationId(baseCountry);
        return;
      }

      setGameState((prev) => {
        if (!prev || prev.phase !== 'PLAYING') return prev;

        // Ranged weapon strike modes (Artillery, Airstrike, Missile, Naval Bombardment)
        if (
          (prev.commandMode === 'artillery' ||
            prev.commandMode === 'airstrike' ||
            prev.commandMode === 'missile' ||
            prev.commandMode === 'naval') &&
          prev.selectedProvinceId &&
          prev.selectedProvinceId !== pid
        ) {
          const mode = prev.commandMode;
          const from = prev.provinces[prev.selectedProvinceId];
          if (from && from.ownerId === prev.playerNationId && prev.provinces[pid]?.ownerId !== prev.playerNationId) {
            const next = cloneState(prev);
            const res = executeRangedStrike(next, prev.selectedProvinceId, pid, mode, true);
            if (!res.ok) {
              showToast(res.reason || 'Target tidak valid.');
              sound.playSelect();
              return prev;
            }
            if (res.intercepted) sound.playIntercept();
            else if (mode === 'missile') sound.playMissileLaunch();
            else if (mode === 'airstrike') sound.playAirstrike();
            else if (mode === 'naval') sound.playNavalCannon();
            else sound.playArtillery();
            if (res.declaredWar) sound.playWarHorn();
            if (res.fx) pushFx([res.fx]);
            next.commandMode = 'none';
            showToast(res.report || 'Serangan diluncurkan!');
            return next;
          }
        }

        // Active ground/amphibious move or attack mode
        if (prev.commandMode === 'move' && prev.selectedProvinceId && prev.selectedProvinceId !== pid) {
          const from = prev.provinces[prev.selectedProvinceId];
          if (from && from.ownerId === prev.playerNationId && from.neighbors.includes(pid)) {
            const next = cloneState(prev);
            const res = moveOrAttack(next, prev.selectedProvinceId, pid, prev.moveAmount, true);
            if (!res.ok) {
              showToast(res.reason || 'Aksi gagal.');
              sound.playSelect();
              return prev;
            }
            if (res.declaredWar) sound.playWarHorn();
            else if (res.captured) sound.playCapture();
            else if (prev.provinces[pid]?.ownerId !== prev.playerNationId) sound.playBattle();
            else sound.playMarch();

            if (res.fx) pushFx([res.fx]);
            next.commandMode = 'none';
            if (res.captured || next.provinces[pid]?.ownerId === next.playerNationId) {
              next.selectedProvinceId = pid;
            }
            showToast(res.report || `${next.provinces[pid]?.name}: ${res.fx?.label || 'Berhasil'}`);
            return next;
          }
        }

        sound.playSelect();
        return {
          ...prev,
          selectedProvinceId: pid,
          commandMode: 'none',
        };
      });
    },
    [gameState, pushFx, showToast]
  );

  const handleRecruitUnit = (provinceId: string, unit: UnitType, amount: number) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = recruitUnit(next, provinceId, unit, amount);
      if (!res.ok) {
        showToast(res.reason || 'Gagal merekrut.');
        return prev;
      }
      if (unit === 'kapal') sound.playNavalCannon();
      else if (unit === 'pesawat') sound.playAirstrike();
      else if (unit === 'rudal') sound.playBuild();
      else sound.playRecruit();
      showToast(`+${amount} ${UNIT_CATALOG[unit].shortName} disiagakan di ${next.provinces[provinceId].name}.`);
      return next;
    });
  };

  const handleMobilize = () => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = generalMobilization(next, next.playerNationId);
      if (!res.ok) {
        showToast(res.reason || 'Mobilisasi gagal.');
        return prev;
      }
      sound.playRecruit();
      showToast(`Mobilisasi Umum! +${res.recruited.toLocaleString('id-ID')} tentara (-${res.spent} emas).`);
      return next;
    });
  };

  const handleAttackOrMoveNeighbor = (fromId: string, toId: string, amount: number) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = moveOrAttack(next, fromId, toId, amount, true);
      if (!res.ok) {
        showToast(res.reason || 'Tidak bisa mengirim pasukan.');
        return prev;
      }
      if (res.declaredWar) sound.playWarHorn();
      else if (res.captured) sound.playCapture();
      else if (prev.provinces[toId]?.ownerId !== prev.playerNationId) sound.playBattle();
      else sound.playMarch();
      if (res.fx) pushFx([res.fx]);
      next.commandMode = 'none';
      if (res.captured) next.selectedProvinceId = toId;
      showToast(res.report || `${next.provinces[toId].name}: ${res.fx?.label || 'Berhasil'}`);
      return next;
    });
  };

  const handleBuild = (provinceId: string, type: BuildingType) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = constructBuilding(next, provinceId, type);
      if (!res.ok) {
        showToast(res.reason || 'Gagal membangun.');
        return prev;
      }
      sound.playBuild();
      showToast(`Pembangunan selesai di ${next.provinces[provinceId].name}!`);
      return next;
    });
  };

  const handleFoundCity = (provinceId: string, name: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = foundOrRenameCity(next, provinceId, name);
      if (!res.ok) {
        showToast(res.reason || 'Gagal mendirikan kota.');
        return prev;
      }
      sound.playBuild();
      showToast(`Kota "${name.trim()}" resmi diresmikan!`);
      return next;
    });
  };

  const handleInvest = (provinceId: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = investProvince(next, provinceId);
      if (!res.ok) {
        showToast(res.reason || 'Gagal berinvestasi.');
        return prev;
      }
      sound.playCoin();
      showToast(`Ekonomi ${next.provinces[provinceId].name} meningkat.`);
      return next;
    });
  };

  const handleStabilize = (provinceId: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = stabilizeProvince(next, provinceId);
      if (!res.ok) {
        showToast(res.reason || 'Gagal menstabilkan.');
        return prev;
      }
      sound.playCoin();
      showToast(`Stabilitas ${next.provinces[provinceId].name} pulih.`);
      return next;
    });
  };

  const handleCounterInsurgency = (provinceId: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = counterInsurgency(next, provinceId);
      if (!res.ok) {
        showToast(res.reason || 'Operasi Anti-Teror gagal.');
        return prev;
      }
      sound.playBattle();
      showToast(res.reason || 'Operasi Anti-Teror selesai.');
      return next;
    });
  };

  const handleMoveCapital = (provinceId: string) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = moveCapital(next, provinceId);
      if (!res.ok) {
        showToast(res.reason || 'Gagal memindahkan ibu kota.');
        return prev;
      }
      sound.playVictory();
      showToast(`Ibu kota dipindahkan ke ${next.provinces[provinceId].name}.`);
      return next;
    });
  };

  const handleDiplomacy = (targetNationId: string, action: DiplomacyAction) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = performDiplomacy(next, next.playerNationId, targetNationId, action);
      if (!res.ok) {
        sound.playSelect();
        showToast(res.reason || 'Aksi diplomasi gagal.');
        return res.rejected ? next : prev;
      }
      if (action === 'war' || action === 'embargo') sound.playWarHorn();
      else if (action === 'peace' || action === 'peace_reparations' || action === 'peace_cede' || action === 'alliance') sound.playVictory();
      else sound.playCoin();
      showToast(res.reason || 'Aksi diplomasi berhasil.');
      return next;
    });
  };

  const handleBuyResource = (resource: ResourceType, amount: number) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = buyResource(next, next.playerNationId, resource, amount);
      if (!res.ok) {
        showToast(res.reason || 'Gagal membeli sumber daya.');
        return prev;
      }
      sound.playCoin();
      showToast(res.reason || 'Pembelian berhasil.');
      return next;
    });
  };

  const handleSellResource = (resource: ResourceType, amount: number) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = sellResource(next, next.playerNationId, resource, amount);
      if (!res.ok) {
        showToast(res.reason || 'Gagal menjual sumber daya.');
        return prev;
      }
      sound.playCoin();
      showToast(res.reason || 'Penjualan berhasil.');
      return next;
    });
  };

  const handleSetCitizenPolicy = (patch: Partial<CitizenPolicy>) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = setCitizenPolicy(next, next.playerNationId, patch);
      if (!res.ok) return prev;
      sound.playSelect();
      showToast(res.reason || 'Kebijakan rakyat diperbarui.');
      return next;
    });
  };

  const handleRunSocialProgram = (program: SocialProgramType) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = runSocialProgram(next, next.playerNationId, program);
      if (!res.ok) {
        showToast(res.reason || 'Program gagal dijalankan.');
        return prev;
      }
      sound.playVictory();
      showToast(res.reason || 'Program kesejahteraan selesai.');
      return next;
    });
  };

  const handleResearch = (tech: TechType) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = researchTech(next, next.playerNationId, tech);
      if (!res.ok) {
        showToast(res.reason || 'Riset gagal.');
        return prev;
      }
      sound.playTech();
      showToast(`Riset selesai! Level teknologi meningkat.`);
      return next;
    });
  };

  const handleChangeIdeology = (ideology: IdeologyType) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = cloneState(prev);
      const res = changeIdeology(next, next.playerNationId, ideology);
      if (!res.ok) {
        showToast(res.reason || 'Gagal mengubah pemerintahan.');
        return prev;
      }
      sound.playTurn();
      showToast(`Bentuk pemerintahan berhasil diperbarui.`);
      return next;
    });
  };

  const handleJumpToProvince = (pid: string) => {
    if (!gameState) return;
    setGameState((prev) => (prev ? { ...prev, selectedProvinceId: pid, commandMode: 'none' } : prev));
    focusProvince(gameState, pid, 2.8);
  };

  const handleSave = () => {
    if (!gameState) return;
    const ok = saveGame(gameState);
    if (ok) {
      setSavedAvailable(true);
      sound.playCoin();
      showToast('Permainan berhasil disimpan di browser.');
      setActiveModal('none');
    } else {
      showToast('Gagal menyimpan permainan.');
    }
  };

  const handleToggleMute = () => {
    const m = sound.toggleMute();
    setMuted(m);
  };

  const player = gameState ? gameState.nations[gameState.playerNationId] : null;
  const netIncome = player ? player.totalIncome - player.totalUpkeep : 0;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1b27]">
      {/* Isolated Full-Viewport Real World Map Canvas */}
      <WorldMapCanvas
        ref={mapRef}
        gameState={gameState}
        previewHighlightNationId={previewNationId}
        battleFx={battleFx}
        onProvinceClick={handleProvinceClick}
      />

      {/* TITLE SCREEN */}
      {(!gameState || gameState.phase === 'TITLE') && (
        <TitleScreen
          scenario={scenario}
          onScenarioChange={setScenario}
          selectedNationId={previewNationId}
          onSelectNation={setPreviewNationId}
          hasSave={savedAvailable}
          onStart={handleStartGame}
          onContinue={handleContinueGame}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* ACTIVE GAME HUD (Low-occlusion perimeter strips keeping 85%+ of map clear) */}
      {gameState && player && gameState.phase !== 'TITLE' && (
        <>
          {/* Top Perimeter Status & Action Strip */}
          <header className="fixed top-2.5 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
            {/* Left: Nation Emblem & Live Economy/Population/Tech */}
            <div className="pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-lg bg-[#0f1b26]/94 border border-[#d4b06a]/30 min-w-0">
              <button
                type="button"
                onClick={() => focusProvince(gameState, player.capitalProvinceId, 2.4)}
                className="flex items-center gap-2 shrink-0 cursor-pointer hover:opacity-85"
                title="Fokus ke ibu kota"
              >
                <span
                  className="w-5 h-3.5 rounded-xs border border-white/30 shrink-0"
                  style={{ backgroundColor: player.color }}
                />
                <span className="text-sm font-semibold text-white whitespace-nowrap hidden sm:inline">
                  {player.name}
                </span>
              </button>

              <span className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />

              <div className="flex items-center gap-3 text-xs font-mono-num whitespace-nowrap overflow-x-auto">
                <div title="Kas Emas & Pendapatan Bersih">
                  <span className="text-[#f5d06c] font-semibold">
                    {player.treasury.toLocaleString('id-ID')}
                  </span>
                  <span className={`ml-1 text-[11px] ${netIncome >= 0 ? 'text-[#74de9e]' : 'text-[#eb7565]'}`}>
                    {netIncome >= 0 ? `+${netIncome}` : netIncome}
                  </span>
                </div>
                <span className="hidden md:inline text-white/20">·</span>
                <div className="hidden md:block" title="Total Pasukan">
                  <span className="text-[#9fb2c4] mr-1 font-sans">Pasukan</span>
                  <span className="text-white">{player.totalTroops.toLocaleString('id-ID')}</span>
                </div>
                <span className="hidden lg:inline text-white/20">·</span>
                <div className="hidden lg:block" title="Provinsi & Kota">
                  <span className="text-[#9fb2c4] mr-1 font-sans">Prov</span>
                  <span className="text-white">{player.totalProvinces}</span>
                </div>
                <span className="hidden xl:inline text-white/20">·</span>
                <div className="hidden xl:block" title="Poin Riset">
                  <span className="text-[#9fb2c4] mr-1 font-sans">Riset</span>
                  <span className="text-[#8ac8ed]">{Math.floor(player.researchPoints)}</span>
                </div>
              </div>
            </div>

            {/* Right: Icon Quick Buttons + Turn Control */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <div className="flex items-center bg-[#0f1b26]/94 border border-[#d4b06a]/30 rounded-lg p-1 gap-0.5">
                <button
                  type="button"
                  onClick={() => setActiveModal('military')}
                  className="w-8 h-8 flex items-center justify-center rounded text-[#f5d98e] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Markas Besar Militer"
                  aria-label="Markas Besar Militer"
                >
                  <Shield className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('resources')}
                  className="relative w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Pasar & Sumber Daya Strategis"
                  aria-label="Pasar dan Sumber Daya"
                >
                  <Boxes className="w-4 h-4" />
                  {player.shortages.length > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('citizens')}
                  className="relative w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Rakyat & Kesejahteraan Sosial"
                  aria-label="Rakyat dan Kesejahteraan"
                >
                  <Users className="w-4 h-4" />
                  {player.citizens && (player.citizens.approval < 45 || player.citizens.unrest >= 55) && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('tech')}
                  className="w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Teknologi & Pemerintahan"
                  aria-label="Teknologi dan Pemerintahan"
                >
                  <FlaskConical className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('diplomacy')}
                  className="w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Diplomasi Dunia"
                  aria-label="Diplomasi Dunia"
                >
                  <Globe className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('rankings')}
                  className="w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Peringkat Dunia"
                  aria-label="Peringkat Dunia"
                >
                  <Trophy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('search')}
                  className="w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Cari Kota & Negara (/)"
                  aria-label="Cari Kota dan Negara"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-8 h-8 hidden sm:flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title={muted ? 'Aktifkan suara' : 'Bisukan suara'}
                  aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('menu')}
                  className="w-8 h-8 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Menu & Simpan"
                  aria-label="Menu dan Simpan"
                >
                  <Menu className="w-4 h-4" />
                </button>
              </div>

              {/* Date + Auto + Next Turn */}
              <div className="flex items-center bg-[#0f1b26]/94 border border-[#d4b06a]/38 rounded-lg p-1 gap-1">
                <div className="px-2 hidden sm:block text-right leading-tight">
                  <div className="text-[11px] font-semibold text-white whitespace-nowrap">
                    {MONTH_NAMES_ID[gameState.month - 1]} {gameState.year}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#9fb2c4]">G.{gameState.turn}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoPlay((v) => !v)}
                  className={`w-8 h-8 flex items-center justify-center rounded transition-colors cursor-pointer ${
                    autoPlay
                      ? 'bg-[#2c5e4b] text-white'
                      : 'text-[#b9c8d6] hover:bg-white/10 hover:text-white'
                  }`}
                  title={autoPlay ? 'Hentikan Auto-Giliran' : 'Auto-Simulasi Giliran'}
                  aria-label="Toggle auto giliran"
                >
                  {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleEndTurn}
                  className="flex items-center gap-1 px-3 h-8 rounded bg-[#d4b06a] hover:bg-[#e1c07d] text-[#0d1924] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Giliran
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </header>

          {/* Subtle command-mode banner for move or ranged weapon strikes */}
          {gameState.commandMode !== 'none' && gameState.selectedProvinceId && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-lg bg-[#d4b06a] text-[#0d1924] text-xs font-semibold shadow-lg flex items-center gap-2 pointer-events-auto whitespace-nowrap">
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              {gameState.commandMode === 'move'
                ? `Serang/Pindah (${gameState.moveAmount} dari ${gameState.provinces[gameState.selectedProvinceId]?.name})`
                : gameState.commandMode === 'artillery'
                  ? `Bombardemen Artileri — klik tetangga musuh`
                  : gameState.commandMode === 'airstrike'
                    ? `Serangan Udara — klik kota musuh dalam lingkaran biru`
                    : gameState.commandMode === 'missile'
                      ? `Luncurkan Rudal Balistik — klik target dalam lingkaran merah`
                      : `Tembakan Armada Laut — klik kota pesisir dalam jangkauan`}
              <button
                type="button"
                onClick={() => setGameState((s) => (s ? { ...s, commandMode: 'none' } : s))}
                className="ml-1 underline cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}

          {/* Transient World Event Toast */}
          {toast && (
            <div
              role="status"
              className="fixed top-16 right-3 z-30 max-w-xs px-3.5 py-2 rounded-lg bg-[#101c28]/96 border border-[#d4b06a]/45 text-xs text-[#f2eee4] shadow-xl pointer-events-none"
            >
              {toast}
            </div>
          )}

          {/* Bottom-Right Map Modes + Zoom Cluster */}
          <div className="fixed bottom-3 right-3 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
            {/* Zoom Controls */}
            <div className="pointer-events-auto flex items-center gap-1 p-1 rounded-lg bg-[#0f1b26]/92 border border-[#d4b06a]/28">
              <button
                type="button"
                onClick={() => mapRef.current?.zoomBy(1.35)}
                className="w-7 h-7 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Perbesar peta"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => mapRef.current?.zoomBy(0.75)}
                className="w-7 h-7 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Perkecil peta"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => mapRef.current?.resetView()}
                className="w-7 h-7 flex items-center justify-center rounded text-[#d4dfe9] hover:text-white hover:bg-white/10 cursor-pointer"
                title="Lihat seluruh dunia"
                aria-label="Reset pandangan peta"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Map Mode Switcher */}
            <div className="pointer-events-auto flex items-center gap-0.5 p-1 rounded-lg bg-[#0f1b26]/92 border border-[#d4b06a]/28">
              {MAP_MODE_LABELS.map((m) => {
                const active = gameState.mapMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      sound.playSelect();
                      setGameState((prev) => (prev ? { ...prev, mapMode: m.id } : prev));
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'bg-[#d4b06a] text-[#0d1924]' : 'text-[#b5c4d2] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual Selected Province Drawer */}
          {gameState.selectedProvinceId && (
            <ProvincePanel
              state={gameState}
              provinceId={gameState.selectedProvinceId}
              onClose={() => setGameState((prev) => (prev ? { ...prev, selectedProvinceId: null, commandMode: 'none' } : prev))}
              onRecruitUnit={handleRecruitUnit}
              onSetCommandMode={(mode: CommandMode, moveAmount?: number) =>
                setGameState((prev) => {
                  if (!prev || !prev.selectedProvinceId) return prev;
                  if (mode === 'move') {
                    const max = getAvailableTroopsToMove(prev.provinces[prev.selectedProvinceId]);
                    if (max <= 0) {
                      showToast('Tidak ada pasukan siap gerak.');
                      return prev;
                    }
                    return { ...prev, commandMode: 'move', moveAmount: Math.min(max, moveAmount ?? max) };
                  }
                  return { ...prev, commandMode: mode };
                })
              }
              onAttackOrMoveNeighbor={handleAttackOrMoveNeighbor}
              onBuild={handleBuild}
              onFoundCity={handleFoundCity}
              onInvest={handleInvest}
              onStabilize={handleStabilize}
              onCounterInsurgency={handleCounterInsurgency}
              onMoveCapital={handleMoveCapital}
              onDiplomacy={handleDiplomacy}
              onJumpToProvince={handleJumpToProvince}
            />
          )}

          {/* Modals */}
          <Modals
            state={gameState}
            activeModal={activeModal}
            onClose={() => setActiveModal('none')}
            onResearch={handleResearch}
            onChangeIdeology={handleChangeIdeology}
            onDiplomacy={handleDiplomacy}
            onBuyResource={handleBuyResource}
            onSellResource={handleSellResource}
            onSetCitizenPolicy={handleSetCitizenPolicy}
            onRunSocialProgram={handleRunSocialProgram}
            onJumpToProvince={handleJumpToProvince}
            onSave={handleSave}
            onLoad={handleContinueGame}
            onRestart={handleStartGame}
            onReturnTitle={() => {
              setAutoPlay(false);
              setActiveModal('none');
              setGameState(null);
            }}
            onContinueSandbox={() =>
              setGameState((prev) => (prev ? { ...prev, phase: 'PLAYING', sandboxContinued: true } : prev))
            }
            onMobilize={handleMobilize}
            hasSave={savedAvailable}
            muted={muted}
            onToggleMute={handleToggleMute}
          />
        </>
      )}
    </div>
  );
}
