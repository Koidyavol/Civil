import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { getBuiltWorldMap, WORLD_HEIGHT, WORLD_WIDTH } from '../game/mapBuilder';
import { getRelation, getValidRangedTargets } from '../game/engine';
import { GameState, PendingBattleFx, TERRAIN_META, UNIT_CATALOG } from '../game/types';

export interface WorldMapHandle {
  flyTo: (wx: number, wy: number, targetZoom?: number) => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
}

interface WorldMapCanvasProps {
  gameState: GameState | null; // null or phase==='TITLE' still displays live map!
  previewHighlightNationId?: string | null;
  battleFx: PendingBattleFx[];
  onProvinceClick: (provinceId: string) => void;
  onProvinceHover?: (provinceId: string | null) => void;
}

interface Camera {
  cx: number; // world center X
  cy: number; // world center Y
  zoom: number;
  targetCx: number;
  targetCy: number;
  targetZoom: number;
}

const _colorCache = new Map<string, string>();
function adjustHexBrightness(hex: string, factor: number): string {
  const fKey = Math.round(factor * 100);
  const key = `${hex}_${fKey}`;
  const cached = _colorCache.get(key);
  if (cached) return cached;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const f = fKey / 100;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * f)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * f)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * f)));
  const res = `rgb(${r},${g},${b})`;
  if (_colorCache.size < 2000) _colorCache.set(key, res);
  return res;
}

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return (h % 100) / 100;
}

function lerpColor(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number, t: number): string {
  const ct = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(r1 + (r2 - r1) * ct)},${Math.round(g1 + (g2 - g1) * ct)},${Math.round(b1 + (b2 - b1) * ct)})`;
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, rOuter: number, rInner: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawCompassRose(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(212, 176, 106, 0.14)';
  ctx.fillStyle = 'rgba(212, 176, 106, 0.08)';
  ctx.lineWidth = 1.2;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? radius * 1.12 : radius * 0.78;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }

  ctx.font = `600 ${Math.round(radius * 0.24)}px "Cinzel", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(212, 176, 106, 0.24)';
  ctx.fillText('U', 0, -radius * 1.25);
  ctx.fillText('S', 0, radius * 1.25);
  ctx.fillText('T', radius * 1.25, 0);
  ctx.fillText('B', -radius * 1.25, 0);
  ctx.restore();
}

export const WorldMapCanvas = forwardRef<WorldMapHandle, WorldMapCanvasProps>(
  ({ gameState, previewHighlightNationId, battleFx, onProvinceClick, onProvinceHover }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const stateRef = useRef<GameState | null>(gameState);
    const fxRef = useRef<PendingBattleFx[]>(battleFx);
    const previewRef = useRef<string | null | undefined>(previewHighlightNationId);
    const hoveredPidRef = useRef<string | null>(null);
    const clickCbRef = useRef(onProvinceClick);
    const hoverCbRef = useRef(onProvinceHover);

    stateRef.current = gameState;
    fxRef.current = battleFx;
    previewRef.current = previewHighlightNationId;
    clickCbRef.current = onProvinceClick;
    hoverCbRef.current = onProvinceHover;

    const camRef = useRef<Camera>({
      cx: WORLD_WIDTH * 0.56,
      cy: WORLD_HEIGHT * 0.51,
      zoom: 0.78,
      targetCx: WORLD_WIDTH * 0.56,
      targetCy: WORLD_HEIGHT * 0.51,
      targetZoom: 0.78,
    });

    const clampCamera = (cam: Camera, vw: number, vh: number) => {
      const minZoom = Math.max(vw / WORLD_WIDTH, vh / WORLD_HEIGHT) * 0.88;
      const maxZoom = 6.5;
      cam.targetZoom = Math.max(minZoom, Math.min(maxZoom, cam.targetZoom));
      cam.zoom = Math.max(minZoom, Math.min(maxZoom, cam.zoom));

      const marginX = WORLD_WIDTH * 0.08;
      const marginY = WORLD_HEIGHT * 0.08;
      cam.targetCx = Math.max(marginX, Math.min(WORLD_WIDTH - marginX, cam.targetCx));
      cam.targetCy = Math.max(marginY, Math.min(WORLD_HEIGHT - marginY, cam.targetCy));
      cam.cx = Math.max(marginX, Math.min(WORLD_WIDTH - marginX, cam.cx));
      cam.cy = Math.max(marginY, Math.min(WORLD_HEIGHT - marginY, cam.cy));
    };

    useImperativeHandle(ref, () => ({
      flyTo: (wx: number, wy: number, targetZoom = 2.4) => {
        const cam = camRef.current;
        cam.targetCx = wx;
        cam.targetCy = wy;
        cam.targetZoom = targetZoom;
      },
      zoomBy: (factor: number) => {
        camRef.current.targetZoom *= factor;
      },
      resetView: () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.clientWidth || 1280;
        const h = canvas.clientHeight || 720;
        const fitZoom = Math.min(w / WORLD_WIDTH, h / WORLD_HEIGHT) * 1.05;
        const cam = camRef.current;
        cam.targetCx = WORLD_WIDTH * 0.52;
        cam.targetCy = WORLD_HEIGHT * 0.5;
        cam.targetZoom = Math.max(0.55, fitZoom);
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const world = getBuiltWorldMap();

      // Cache ocean gradient across frames (massive gain on low-end GPUs)
      let cachedOceanGrad: CanvasGradient | null = null;
      let cachedW = 0;
      let cachedH = 0;

      // Fit initial view cleanly to viewport (cap DPR at 1.35 for smooth Redmi A2 performance!)
      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cachedW = w;
        cachedH = h;
        const oceanGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.46,
          Math.min(w, h) * 0.1,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.75
        );
        oceanGrad.addColorStop(0, '#1d3b54');
        oceanGrad.addColorStop(0.58, '#142c41');
        oceanGrad.addColorStop(1, '#0b1a28');
        cachedOceanGrad = oceanGrad;
        const cam = camRef.current;
        if (cam.zoom < 0.2) {
          cam.zoom = cam.targetZoom = Math.max(w / WORLD_WIDTH, h / WORLD_HEIGHT) * 0.95;
        }
        clampCamera(cam, w, h);
      };
      resize();
      window.addEventListener('resize', resize);

      // Screen <-> World conversion
      const screenToWorld = (sx: number, sy: number): [number, number] => {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        const cam = camRef.current;
        return [
          (sx - w / 2) / cam.zoom + cam.cx,
          (sy - h / 2) / cam.zoom + cam.cy,
        ];
      };

      // Interaction state
      let dragging = false;
      let dragMoved = false;
      let lastX = 0;
      let lastY = 0;
      let downX = 0;
      let downY = 0;
      let pinchDist = 0;
      const keys = new Set<string>();

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        dragging = true;
        dragMoved = false;
        lastX = downX = e.clientX;
        lastY = downY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      };

      const onPointerMove = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;

        if (dragging) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) {
            dragMoved = true;
          }
          const cam = camRef.current;
          cam.cx -= dx / cam.zoom;
          cam.cy -= dy / cam.zoom;
          cam.targetCx = cam.cx;
          cam.targetCy = cam.cy;
          lastX = e.clientX;
          lastY = e.clientY;
          canvas.style.cursor = 'grabbing';
        } else if (e.pointerType !== 'touch') {
          const [wx, wy] = screenToWorld(sx, sy);
          const pid = world.hitTestProvince(wx, wy);
          if (pid !== hoveredPidRef.current) {
            hoveredPidRef.current = pid;
            hoverCbRef.current?.(pid);
          }
          canvas.style.cursor = pid ? 'pointer' : 'grab';
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!dragging) return;
        dragging = false;
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        canvas.style.cursor = hoveredPidRef.current ? 'pointer' : 'grab';
        if (!dragMoved) {
          const rect = canvas.getBoundingClientRect();
          const [wx, wy] = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
          const pid = world.hitTestProvince(wx, wy);
          if (pid) {
            clickCbRef.current(pid);
          }
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const [wxBefore, wyBefore] = screenToWorld(sx, sy);

        const factor = e.deltaY < 0 ? 1.18 : 0.85;
        const cam = camRef.current;
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        cam.targetZoom *= factor;
        clampCamera(cam, w, h);

        // Anchor zoom smoothly toward cursor
        const newZoom = cam.targetZoom;
        cam.targetCx = wxBefore - (sx - w / 2) / newZoom;
        cam.targetCy = wyBefore - (sy - h / 2) / newZoom;
        clampCamera(cam, w, h);
      };

      const onTouchMove = (e: TouchEvent) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const d = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (pinchDist > 0) {
            camRef.current.targetZoom *= d / pinchDist;
          }
          pinchDist = d;
        }
      };
      const onTouchEnd = () => {
        pinchDist = 0;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        keys.add(e.key.toLowerCase());
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keys.delete(e.key.toLowerCase());
      };
      const onBlur = () => {
        keys.clear();
        dragging = false;
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('touchmove', onTouchMove, { passive: false });
      canvas.addEventListener('touchend', onTouchEnd);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);

      // Build graticule coordinates once
      const graticuleLat = [-60, -40, -20, 0, 20, 40, 60, 80];
      const graticuleLon = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150];

      // Adaptive render loop (full 60fps while moving/animating, ~22fps when idle to save Redmi A2 CPU/GPU/battery!)
      let rafId = 0;
      let prevTime = performance.now();
      let lastDrawTime = 0;
      let titlePhase = 0;
      let cachedProvsRef: GameState['provinces'] | null = null;
      let cachedProvList: ReturnType<typeof Object.values<GameState['provinces'][string]>> = [];
      const jitterCache = new Map<string, number>();

      const render = (now: number) => {
        const cam = camRef.current;
        const gs = stateRef.current;
        const isTitle = !gs || gs.phase === 'TITLE';
        const isMoving =
          dragging ||
          keys.size > 0 ||
          Math.abs(cam.targetCx - cam.cx) > 0.25 ||
          Math.abs(cam.targetCy - cam.cy) > 0.25 ||
          Math.abs(cam.targetZoom - cam.zoom) > 0.002;
        const hasFx = fxRef.current.length > 0;

        // Throttle idle frames on low-end devices while staying instant on interaction!
        if (!isMoving && !hasFx && now - lastDrawTime < (isTitle ? 48 : 55)) {
          rafId = requestAnimationFrame(render);
          return;
        }
        lastDrawTime = now;

        const dt = Math.min((now - prevTime) / 1000, 0.06);
        prevTime = now;

        const w = cachedW || canvas.clientWidth || window.innerWidth;
        const h = cachedH || canvas.clientHeight || window.innerHeight;

        // Keyboard smooth panning
        if (!isTitle) {
          const panSpeed = (520 / cam.zoom) * dt;
          if (keys.has('w') || keys.has('arrowup')) cam.targetCy -= panSpeed;
          if (keys.has('s') || keys.has('arrowdown')) cam.targetCy += panSpeed;
          if (keys.has('a') || keys.has('arrowleft')) cam.targetCx -= panSpeed;
          if (keys.has('d') || keys.has('arrowright')) cam.targetCx += panSpeed;
        } else {
          // Gentle scenic live-map drift on Title screen
          titlePhase += dt * 0.06;
          cam.targetCx = WORLD_WIDTH * 0.56 + Math.sin(titlePhase) * 230;
          cam.targetCy = WORLD_HEIGHT * 0.49 + Math.cos(titlePhase * 0.7) * 55;
          cam.targetZoom = Math.max(w / WORLD_WIDTH, h / WORLD_HEIGHT) * 1.18;
        }

        const ease = 1 - Math.exp(-dt * 11);
        cam.cx += (cam.targetCx - cam.cx) * ease;
        cam.cy += (cam.targetCy - cam.cy) * ease;
        cam.zoom += (cam.targetZoom - cam.zoom) * ease;
        clampCamera(cam, w, h);

        // 1. Cached Deep Maritime Ocean Gradient
        ctx.fillStyle = cachedOceanGrad || '#142c41';
        ctx.fillRect(0, 0, w, h);

        // Enter world camera transform
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-cam.cx, -cam.cy);

        // 2. Cartographic Graticule Grid (Latitude / Longitude)
        ctx.strokeStyle = 'rgba(205, 224, 240, 0.055)';
        ctx.lineWidth = Math.max(0.4, 0.9 / cam.zoom);
        for (const lat of graticuleLat) {
          const p0 = world.projection([-179.9, lat]);
          const p1 = world.projection([179.9, lat]);
          if (p0 && p1) {
            ctx.beginPath();
            ctx.moveTo(p0[0], p0[1]);
            ctx.lineTo(p1[0], p1[1]);
            ctx.stroke();
          }
        }
        for (const lon of graticuleLon) {
          ctx.beginPath();
          let started = false;
          for (let lat = -72; lat <= 80; lat += 6) {
            const p = world.projection([lon, lat]);
            if (!p) continue;
            if (!started) {
              ctx.moveTo(p[0], p[1]);
              started = true;
            } else {
              ctx.lineTo(p[0], p[1]);
            }
          }
          ctx.stroke();
        }

        // Compass rose etched gently into the ocean
        drawCompassRose(ctx, WORLD_WIDTH * 0.14, WORLD_HEIGHT * 0.68, 66);

        // Subtle Antarctica ice sheet
        if (world.antarcticaPath) {
          ctx.fillStyle = 'rgba(195, 212, 226, 0.14)';
          ctx.fill(world.antarcticaPath);
          ctx.strokeStyle = 'rgba(220, 232, 242, 0.18)';
          ctx.lineWidth = 0.8 / cam.zoom;
          ctx.stroke(world.antarcticaPath);
        }

        const provinces = gs ? gs.provinces : world.baseProvinces;
        const nations = gs ? gs.nations : world.baseNations;
        const mapMode = gs ? gs.mapMode : 'political';
        const playerId = gs ? gs.playerNationId : previewRef.current || null;
        const selectedPid = gs?.selectedProvinceId ?? null;
        const selectedProv = selectedPid ? provinces[selectedPid] : null;
        const hoveredPid = isTitle ? null : hoveredPidRef.current;
        const cmdMode = gs?.commandMode || 'none';
        const isRangedMode =
          cmdMode === 'artillery' || cmdMode === 'airstrike' || cmdMode === 'missile' || cmdMode === 'naval';
        const rangedTargetSet =
          gs && selectedProv && isRangedMode
            ? new Set(getValidRangedTargets(gs, selectedProv.id, cmdMode))
            : null;
        const rangedColorRgb =
          cmdMode === 'missile'
            ? '255, 92, 58'
            : cmdMode === 'airstrike'
              ? '96, 192, 255'
              : cmdMode === 'naval'
                ? '64, 196, 214'
                : '245, 174, 66';

        // Visible world bounds for culling labels/details
        const viewLeft = cam.cx - w / (2 * cam.zoom) - 60;
        const viewRight = cam.cx + w / (2 * cam.zoom) + 60;
        const viewTop = cam.cy - h / (2 * cam.zoom) - 60;
        const viewBottom = cam.cy + h / (2 * cam.zoom) + 60;

        // Color resolver for each province cell
        const getProvinceFill = (pid: string): string => {
          const p = provinces[pid];
          if (!p) return '#3b4f60';
          const owner = nations[p.ownerId];
          let jitter = jitterCache.get(pid);
          if (jitter === undefined) {
            jitter = 0.92 + hashSeed(pid) * 0.17;
            jitterCache.set(pid, jitter);
          }

          if (mapMode === 'terrain') {
            return adjustHexBrightness(TERRAIN_META[p.terrain]?.color || '#698a5b', jitter);
          }
          if (mapMode === 'economy') {
            const val = p.economy + p.buildings.pabrik * 85 + p.buildings.kota * 45 + p.buildings.pelabuhan * 60;
            return lerpColor(44, 62, 78, 224, 178, 72, Math.min(1, val / 900));
          }
          if (mapMode === 'population') {
            return lerpColor(48, 70, 82, 198, 78, 66, Math.min(1, p.population / 6500));
          }
          if (mapMode === 'diplomacy' && gs && playerId) {
            if (p.ownerId === playerId) return adjustHexBrightness('#d4b06a', jitter);
            const rel = getRelation(gs, playerId, p.ownerId);
            if (rel.status === 'perang') return adjustHexBrightness('#b83c3c', jitter);
            if (rel.status === 'aliansi') return adjustHexBrightness('#3e8c68', jitter);
            if (rel.status === 'pakta') return adjustHexBrightness('#46829e', jitter);
            if (rel.score > 25) return adjustHexBrightness('#58876d', jitter);
            if (rel.score < -25) return adjustHexBrightness('#8c5347', jitter);
            return adjustHexBrightness('#465866', jitter);
          }
          return adjustHexBrightness(owner?.color || '#52687a', jitter);
        };

        // 3. Coastal drop shadow (makes continents lift off the ocean!)
        ctx.save();
        ctx.fillStyle = 'rgba(5, 14, 24, 0.55)';
        ctx.translate(1.8 / Math.max(0.7, cam.zoom * 0.7), 2.2 / Math.max(0.7, cam.zoom * 0.7));
        for (const c of world.countryList) {
          if (c.bounds[2] < viewLeft || c.bounds[0] > viewRight || c.bounds[3] < viewTop || c.bounds[1] > viewBottom) continue;
          ctx.fill(c.path2d);
        }
        ctx.restore();

        // 4. Draw Countries & Clipped Voronoi Province Cells ("Kotak2 Asli")
        const borderWidth = Math.max(0.55, 1.3 / cam.zoom);
        const cellBorderWidth = Math.max(0.28, 0.65 / cam.zoom);

        for (const c of world.countryList) {
          if (c.bounds[2] < viewLeft || c.bounds[0] > viewRight || c.bounds[3] < viewTop || c.bounds[1] > viewBottom) continue;

          if (c.provinceIds.length === 1) {
            const pid = c.provinceIds[0];
            ctx.fillStyle = getProvinceFill(pid);
            ctx.fill(c.path2d);

            // Highlight selected / hovered / valid move or ranged target
            if (pid === selectedPid) {
              ctx.fillStyle = 'rgba(255, 232, 165, 0.34)';
              ctx.fill(c.path2d);
            } else if (rangedTargetSet && rangedTargetSet.has(pid) && gs?.phase === 'PLAYING') {
              const pulse = 0.22 + 0.12 * Math.sin(now * 0.008);
              ctx.fillStyle = `rgba(${rangedColorRgb}, ${pid === hoveredPid ? pulse + 0.2 : pulse})`;
              ctx.fill(c.path2d);
            } else if (selectedProv && selectedProv.neighbors.includes(pid) && gs?.phase === 'PLAYING' && !isRangedMode) {
              const targetOwner = provinces[pid]?.ownerId;
              const isFriendly = targetOwner === selectedProv.ownerId;
              const isWar = gs && targetOwner && getRelation(gs, selectedProv.ownerId, targetOwner).status === 'perang';
              const pulse = 0.16 + 0.08 * Math.sin(now * 0.006);
              if (cmdMode === 'move' || pid === hoveredPid) {
                ctx.fillStyle = isFriendly
                  ? `rgba(82, 212, 148, ${pulse + 0.06})`
                  : isWar
                    ? `rgba(232, 78, 66, ${pulse + 0.12})`
                    : `rgba(232, 186, 86, ${pulse})`;
                ctx.fill(c.path2d);
              }
            } else if (pid === hoveredPid) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
              ctx.fill(c.path2d);
            }
          } else {
            // Clip to EXACT real coastline/border, then fill each Voronoi province polygon!
            ctx.save();
            ctx.clip(c.path2d);

            const drawCellBorders = cam.zoom >= 0.65;
            if (drawCellBorders) {
              ctx.strokeStyle = 'rgba(12, 20, 28, 0.36)';
              ctx.lineWidth = cellBorderWidth;
            }
            for (const pid of c.provinceIds) {
              const cellPath = c.provinceBounds[pid];
              if (!cellPath) continue;
              ctx.fillStyle = getProvinceFill(pid);
              ctx.fill(cellPath);

              if (pid === selectedPid) {
                ctx.fillStyle = 'rgba(255, 232, 165, 0.36)';
                ctx.fill(cellPath);
              } else if (rangedTargetSet && rangedTargetSet.has(pid) && gs?.phase === 'PLAYING') {
                const pulse = 0.22 + 0.12 * Math.sin(now * 0.008);
                ctx.fillStyle = `rgba(${rangedColorRgb}, ${pid === hoveredPid ? pulse + 0.2 : pulse})`;
                ctx.fill(cellPath);
              } else if (selectedProv && selectedProv.neighbors.includes(pid) && gs?.phase === 'PLAYING' && !isRangedMode) {
                const targetOwner = provinces[pid]?.ownerId;
                const isFriendly = targetOwner === selectedProv.ownerId;
                const isWar = gs && targetOwner && getRelation(gs, selectedProv.ownerId, targetOwner).status === 'perang';
                const pulse = 0.16 + 0.09 * Math.sin(now * 0.006);
                if (cmdMode === 'move' || pid === hoveredPid) {
                  ctx.fillStyle = isFriendly
                    ? `rgba(82, 212, 148, ${pulse + 0.05})`
                    : isWar
                      ? `rgba(232, 78, 66, ${pulse + 0.12})`
                      : `rgba(232, 186, 86, ${pulse})`;
                  ctx.fill(cellPath);
                }
              } else if (pid === hoveredPid) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
                ctx.fill(cellPath);
              }

              // Crisp internal province ("kotak") border when zoomed close enough to read
              if (drawCellBorders) {
                ctx.stroke(cellPath);
              }
            }

            ctx.restore();
          }

          // International / Coastline crisp border
          ctx.strokeStyle = 'rgba(12, 20, 28, 0.78)';
          ctx.lineWidth = borderWidth;
          ctx.stroke(c.path2d);

          // Highlight player's or preview nation's country silhouette in warm antique brass
          if (playerId && c.provinceIds.some((pid) => provinces[pid]?.ownerId === playerId)) {
            ctx.strokeStyle = isTitle ? 'rgba(242, 206, 120, 0.85)' : 'rgba(232, 198, 122, 0.65)';
            ctx.lineWidth = Math.max(1.1, 2.2 / cam.zoom);
            ctx.stroke(c.path2d);
          }
        }

        // 5. Maritime Sea-Lane Connections
        ctx.save();
        if (cam.zoom >= 1.35) {
          ctx.strokeStyle = 'rgba(185, 218, 240, 0.14)';
          ctx.lineWidth = Math.max(0.5, 1 / cam.zoom);
          ctx.setLineDash([4 / cam.zoom, 5 / cam.zoom]);
          for (const edge of world.seaLaneEdges) {
            // Skip trans-Pacific huge jump unless zoomed out or selected
            if (Math.abs(edge.ax - edge.bx) > WORLD_WIDTH * 0.45) continue;
            ctx.beginPath();
            ctx.moveTo(edge.ax, edge.ay);
            ctx.lineTo(edge.bx, edge.by);
            ctx.stroke();
          }
        }

        // Highlight active sea-lanes from currently selected province!
        if (selectedProv && gs?.phase === 'PLAYING') {
          ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
          ctx.lineDashOffset = -(now * 0.025) / cam.zoom;
          for (const nid of selectedProv.seaNeighbors) {
            const target = provinces[nid];
            if (!target) continue;
            if (Math.abs(selectedProv.x - target.x) > WORLD_WIDTH * 0.45) continue;
            const isFriendly = target.ownerId === selectedProv.ownerId;
            const isWar = getRelation(gs, selectedProv.ownerId, target.ownerId).status === 'perang';
            ctx.strokeStyle = isFriendly
              ? 'rgba(110, 232, 168, 0.78)'
              : isWar
                ? 'rgba(244, 100, 88, 0.9)'
                : 'rgba(232, 198, 122, 0.72)';
            ctx.lineWidth = Math.max(1.2, 2.3 / cam.zoom);
            ctx.beginPath();
            const mx = (selectedProv.x + target.x) / 2;
            const my = (selectedProv.y + target.y) / 2 - Math.min(28, Math.hypot(target.x - selectedProv.x, target.y - selectedProv.y) * 0.14);
            ctx.moveTo(selectedProv.x, selectedProv.y);
            ctx.quadraticCurveTo(mx, my, target.x, target.y);
            ctx.stroke();
          }
        }
        ctx.restore();

        // 6. Selected Province pulsing brass ring + Weapon Range Circle
        if (selectedProv && gs?.phase === 'PLAYING') {
          const pulseR = (8 + Math.sin(now * 0.006) * 2) / Math.sqrt(cam.zoom);
          ctx.beginPath();
          ctx.arc(selectedProv.x, selectedProv.y, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = isRangedMode ? `rgb(${rangedColorRgb})` : '#f5d98e';
          ctx.lineWidth = Math.max(1.2, 2.1 / cam.zoom);
          ctx.stroke();

          if (isRangedMode && cmdMode !== 'artillery') {
            const range =
              cmdMode === 'missile'
                ? UNIT_CATALOG.rudal.rangeWorld || 680
                : cmdMode === 'airstrike'
                  ? UNIT_CATALOG.pesawat.rangeWorld || 310
                  : UNIT_CATALOG.kapal.rangeWorld || 240;
            ctx.save();
            ctx.beginPath();
            ctx.arc(selectedProv.x, selectedProv.y, range, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rangedColorRgb}, 0.05)`;
            ctx.fill();
            ctx.setLineDash([8 / cam.zoom, 6 / cam.zoom]);
            ctx.strokeStyle = `rgba(${rangedColorRgb}, 0.72)`;
            ctx.lineWidth = Math.max(1.1, 1.8 / cam.zoom);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 7. Country Labels (Cinzel atlas typography) at macro zoom
        if (cam.zoom < 2.2) {
          const alpha = Math.max(0.25, Math.min(0.88, 1.0 - (cam.zoom - 0.85) * 0.55));
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const c of world.countryList) {
            if (c.area < 45) continue;
            if (c.bounds[2] < viewLeft || c.bounds[0] > viewRight || c.bounds[3] < viewTop || c.bounds[1] > viewBottom) continue;
            // Label primarily original nations with majority ownership or country centroids
            const repOwnerId = provinces[c.provinceIds[0]]?.ownerId;
            const repNation = repOwnerId ? nations[repOwnerId] : undefined;
            if (!repNation) continue;
            const size = Math.max(6.5, Math.min(21, Math.sqrt(c.area) * 0.27));
            if (size * cam.zoom < 8) continue;

            ctx.font = `700 ${size.toFixed(1)}px "Cinzel", Georgia, serif`;
            ctx.strokeStyle = 'rgba(10, 18, 26, 0.72)';
            ctx.lineWidth = Math.max(1.2, size * 0.16);
            ctx.lineJoin = 'round';
            const label = repNation.name.toUpperCase();
            ctx.strokeText(label, c.centroid[0], c.centroid[1]);
            ctx.fillStyle = `rgba(248, 244, 232, ${alpha})`;
            ctx.fillText(label, c.centroid[0], c.centroid[1]);
          }
          ctx.restore();
        }

        // 8. Progressive City Markers, City Names & Troop Badges
        const showAllCities = cam.zoom >= 1.15;
        const showCityNames = cam.zoom >= 1.55;
        const showTroops = cam.zoom >= 1.3 && !isTitle;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (provinces !== cachedProvsRef) {
          cachedProvsRef = provinces;
          cachedProvList = Object.values(provinces);
        }
        for (const p of cachedProvList) {
          if (p.x < viewLeft || p.x > viewRight || p.y < viewTop || p.y > viewBottom) continue;
          const isImportant = p.isCapital || p.buildings.kota >= 3 || p.id === selectedPid || p.id === hoveredPid;
          if (!showAllCities && !isImportant) continue;

          const invZ = 1 / Math.max(0.75, Math.min(3.5, cam.zoom));
          const lvl = p.buildings.kota;

          // Draw city marker silhouette
          if (p.isCapital) {
            drawStar(ctx, p.x, p.y, 6.2 * invZ, 2.9 * invZ);
            ctx.fillStyle = '#f5d06c';
            ctx.fill();
            ctx.strokeStyle = '#121820';
            ctx.lineWidth = 1.2 * invZ;
            ctx.stroke();
          } else if (lvl >= 4) {
            const s = 4.6 * invZ;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - s);
            ctx.lineTo(p.x + s, p.y);
            ctx.lineTo(p.x, p.y + s);
            ctx.lineTo(p.x - s, p.y);
            ctx.closePath();
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#111d29';
            ctx.lineWidth = 1.3 * invZ;
            ctx.stroke();
          } else if (lvl >= 2) {
            const s = (lvl >= 3 ? 6.2 : 4.8) * invZ;
            ctx.fillStyle = '#f4f1e8';
            ctx.strokeStyle = '#111d29';
            ctx.lineWidth = 1.2 * invZ;
            ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
            ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, (lvl >= 1 ? 2.8 : 1.9) * invZ, 0, Math.PI * 2);
            ctx.fillStyle = lvl >= 1 ? '#e8e2d5' : 'rgba(235,235,235,0.6)';
            ctx.fill();
            ctx.strokeStyle = '#111d29';
            ctx.lineWidth = 0.9 * invZ;
            ctx.stroke();
          }

          // Fort micro-indicator ring
          if (p.buildings.benteng >= 1 && cam.zoom >= 1.25) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 7.6 * invZ, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(212, 176, 106, 0.72)';
            ctx.lineWidth = 1.1 * invZ;
            ctx.stroke();
          }

          // Terrorist / Separatist / Insurgency map markers
          const pOwner = nations[p.ownerId];
          if (pOwner?.factionType === 'teroris') {
            ctx.beginPath();
            ctx.arc(p.x, p.y, (8.8 + Math.sin(now * 0.005) * 1.6) * invZ, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.92)';
            ctx.lineWidth = 1.8 * invZ;
            ctx.stroke();
          } else if (pOwner?.factionType === 'separatis' && p.isCapital) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 9.2 * invZ, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.85)';
            ctx.lineWidth = 1.4 * invZ;
            ctx.stroke();
          } else if ((p.insurgencyLevel || 0) >= 60 && cam.zoom >= 1.15) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 7.8 * invZ, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.8)';
            ctx.lineWidth = 1.3 * invZ;
            ctx.stroke();
          }
          if (playerId && p.fundedByNationId === playerId && p.ownerId !== playerId) {
            ctx.save();
            ctx.setLineDash([3 * invZ, 2.5 * invZ]);
            ctx.beginPath();
            ctx.arc(p.x, p.y, 11.2 * invZ, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
            ctx.lineWidth = 1.5 * invZ;
            ctx.stroke();
            ctx.restore();
          }

          // City Name Label
          if ((showCityNames && (lvl >= 1 || p.id === hoveredPid)) || p.id === selectedPid || (p.isCapital && cam.zoom >= 1.18)) {
            const fontSize = (p.isCapital ? 10.5 : 8.8) * invZ;
            ctx.font = `${p.isCapital ? '700' : '600'} ${fontSize.toFixed(1)}px "Plus Jakarta Sans", sans-serif`;
            ctx.strokeStyle = 'rgba(10, 18, 26, 0.85)';
            ctx.lineWidth = 2.6 * invZ;
            ctx.lineJoin = 'round';
            const ly = p.y - 9.5 * invZ;
            ctx.strokeText(p.name, p.x, ly);
            ctx.fillStyle = p.isCapital ? '#fce4a6' : '#f2f5f7';
            ctx.fillText(p.name, p.x, ly);
          }

          // Troop Count Pill on Map (clean compact strategy counter)
          if (showTroops && (p.troops > 0) && (p.ownerId === playerId || p.isCapital || cam.zoom >= 1.85 || p.id === selectedPid || p.id === hoveredPid)) {
            const isPlayerOwned = p.ownerId === playerId;
            const ownerColor = nations[p.ownerId]?.color || '#334155';
            const label = p.troops >= 1000 ? `${(p.troops / 1000).toFixed(1)}k` : `${p.troops}`;
            const fSize = 8.4 * invZ;
            ctx.font = `600 ${fSize.toFixed(1)}px "JetBrains Mono", monospace`;
            const tw = ctx.measureText(label).width;
            const bw = Math.max(20 * invZ, tw + 7 * invZ);
            const bh = 11.5 * invZ;
            const bx = p.x - bw / 2;
            const by = p.y + 6.5 * invZ;

            ctx.fillStyle = isPlayerOwned ? '#0e1d2b' : 'rgba(16, 26, 36, 0.86)';
            ctx.strokeStyle = isPlayerOwned ? '#e5c171' : adjustHexBrightness(ownerColor, 1.35);
            ctx.lineWidth = (isPlayerOwned ? 1.3 : 0.9) * invZ;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, bh, 2.5 * invZ);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = isPlayerOwned ? '#f7e4b2' : '#edf2f6';
            ctx.fillText(label, p.x, by + bh / 2 + 0.4 * invZ);

            // Tiny unit-type indicator dots underneath badge (Tank, Artileri, Kapal, Pesawat, Rudal, SAM)
            if (p.army && cam.zoom >= 1.5) {
              const pips: string[] = [];
              if (p.army.tank > 0) pips.push('#e0a64b');            // Tank
              if (p.army.artileri > 0) pips.push('#d47a46');        // Artileri
              if (p.army.kapal > 0) pips.push('#4ea8de');           // Kapal
              if (p.army.pesawat > 0) pips.push('#80d4ff');         // Pesawat
              if (p.army.rudal > 0) pips.push('#ff5e47');           // Rudal
              if (p.army.pertahanan_udara > 0) pips.push('#6ee0a4');// SAM
              if (pips.length > 0) {
                const pr = 1.65 * invZ;
                const gap = 4.4 * invZ;
                const startX = p.x - ((pips.length - 1) * gap) / 2;
                const py = by + bh + 3 * invZ;
                pips.forEach((col, i) => {
                  ctx.beginPath();
                  ctx.arc(startX + i * gap, py, pr, 0, Math.PI * 2);
                  ctx.fillStyle = col;
                  ctx.fill();
                });
              }
            }
          }
        }

        // 9. Animated Battle, Missile Parabola, Airstrike Jet, Artillery Arc, Naval Tracer & SAM Intercept FX
        const activeFx = fxRef.current;
        for (const fx of activeFx) {
          const age = (now - fx.createdAt) / 1000;
          const totalLife = fx.kind === 'missile' ? 2.4 : 1.85;
          if (age > totalLife) continue;

          const travelDur = fx.kind === 'missile' ? 0.65 : fx.kind === 'airstrike' ? 0.36 : 0.42;
          const t = Math.min(1, age / travelDur);
          const fade = age > totalLife - 0.65 ? Math.max(0, (totalLife - age) / 0.65) : 1;
          const invZ = 1 / Math.max(0.75, Math.min(3.5, cam.zoom));

          const dx = fx.toX - fx.fromX;
          const dy = fx.toY - fx.fromY;
          const dist = Math.hypot(dx, dy);
          const arcLift =
            fx.kind === 'missile'
              ? Math.min(180, Math.max(45, dist * 0.38))
              : fx.kind === 'artillery'
                ? Math.min(60, Math.max(18, dist * 0.28))
                : fx.kind === 'airstrike'
                  ? Math.min(48, Math.max(16, dist * 0.16))
                  : 0;
          const ctrlX = (fx.fromX + fx.toX) / 2;
          const ctrlY = (fx.fromY + fx.toY) / 2 - arcLift;

          const quadPoint = (u: number): [number, number] => [
            (1 - u) * (1 - u) * fx.fromX + 2 * (1 - u) * u * ctrlX + u * u * fx.toX,
            (1 - u) * (1 - u) * fx.fromY + 2 * (1 - u) * u * ctrlY + u * u * fx.toY,
          ];

          const [headX, headY] = quadPoint(t);

          ctx.save();
          ctx.globalAlpha = fade;

          // Draw curved trajectory trail
          ctx.beginPath();
          const steps = 18;
          for (let s = 0; s <= steps; s++) {
            const u = (s / steps) * t;
            const [px, py] = quadPoint(u);
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }

          if (fx.kind === 'missile') {
            ctx.strokeStyle = '#ff6b3d';
            ctx.lineWidth = 3.2 * invZ;
            ctx.stroke();
            ctx.strokeStyle = '#fff0c4';
            ctx.lineWidth = 1.2 * invZ;
            ctx.stroke();
          } else if (fx.kind === 'airstrike') {
            ctx.strokeStyle = 'rgba(118, 206, 255, 0.8)';
            ctx.setLineDash([5 * invZ, 4 * invZ]);
            ctx.lineWidth = 2.0 * invZ;
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (fx.kind === 'naval') {
            ctx.strokeStyle = '#4ea8de';
            ctx.lineWidth = 2.4 * invZ;
            ctx.stroke();
          } else if (fx.kind === 'intercept') {
            ctx.strokeStyle = '#7dd3fc';
            ctx.setLineDash([3 * invZ, 3 * invZ]);
            ctx.lineWidth = 2.2 * invZ;
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = fx.isCapture ? '#f5d06c' : fx.color;
            ctx.lineWidth = 2.8 * invZ;
            ctx.stroke();
          }

          // Moving projectile / jet head
          if (t < 1) {
            const [prevX, prevY] = quadPoint(Math.max(0, t - 0.05));
            const ang = Math.atan2(headY - prevY, headX - prevX);
            ctx.save();
            ctx.translate(headX, headY);
            ctx.rotate(ang);
            if (fx.kind === 'airstrike') {
              ctx.fillStyle = '#e6f6ff';
              ctx.beginPath();
              ctx.moveTo(7 * invZ, 0);
              ctx.lineTo(-5 * invZ, -4.5 * invZ);
              ctx.lineTo(-2.5 * invZ, 0);
              ctx.lineTo(-5 * invZ, 4.5 * invZ);
              ctx.closePath();
              ctx.fill();
            } else if (fx.kind === 'missile') {
              ctx.fillStyle = '#ffecad';
              ctx.beginPath();
              ctx.arc(0, 0, 4.2 * invZ, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Impact detonation / shockwave ring
          if (age >= travelDur * 0.92) {
            const ringT = Math.min(1, (age - travelDur * 0.92) / 0.72);
            const maxR = fx.kind === 'missile' ? 42 : fx.kind === 'artillery' ? 24 : 20;
            ctx.beginPath();
            ctx.arc(fx.toX, fx.toY, (5 + ringT * maxR) * invZ, 0, Math.PI * 2);
            ctx.strokeStyle =
              fx.kind === 'missile'
                ? '#ff7a45'
                : fx.kind === 'intercept'
                  ? '#7dd3fc'
                  : fx.isCapture
                    ? '#f5d06c'
                    : fx.color;
            ctx.lineWidth = (fx.kind === 'missile' ? 3.5 : 2.2) * (1 - ringT) * invZ;
            ctx.stroke();

            if (fx.kind === 'missile') {
              ctx.beginPath();
              ctx.arc(fx.toX, fx.toY, (2 + ringT * 18) * invZ, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(255, 180, 75, ${Math.max(0, 0.55 - ringT * 0.55)})`;
              ctx.fill();
            }

            ctx.font = `700 ${(fx.kind === 'missile' ? 12.5 : 10.5) * invZ}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = 'center';
            ctx.strokeStyle = 'rgba(10, 16, 24, 0.92)';
            ctx.lineWidth = 3 * invZ;
            const fy = fx.toY - (14 + ringT * 14) * invZ;
            ctx.strokeText(fx.label, fx.toX, fy);
            ctx.fillStyle = fx.kind === 'missile' ? '#ffd399' : fx.isCapture ? '#ffe494' : '#ffffff';
            ctx.fillText(fx.label, fx.toX, fy);
          }
          ctx.restore();
        }

        ctx.restore(); // exit world camera transform

        rafId = requestAnimationFrame(render);
      };

      rafId = requestAnimationFrame(render);

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('touchmove', onTouchMove);
        canvas.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        className="w-full h-full block touch-none outline-none"
        aria-label="Peta dunia interaktif Atlas Kekuasaan"
      />
    );
  }
);

WorldMapCanvas.displayName = 'WorldMapCanvas';
