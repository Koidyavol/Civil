import { geoNaturalEarth1, geoPath, GeoPermissibleObjects } from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Polygon, MultiPolygon, Position } from 'geojson';
import worldData from 'world-atlas/countries-50m.json';
import {
  CITY_SEEDS,
  COUNTRY_CATALOG,
  FALLBACK_PALETTE,
  SEA_LANE_PAIRS,
  SKIP_TERRITORIES,
} from './worldCatalog';
import { ArmyComposition, Province, Nation, TerrainType, IdeologyType, ResourceStock, ResourceType, UNIT_CATALOG } from './types';

function emptyResources(): ResourceStock {
  return { minyak: 0, besi: 0, pangan: 0, langka: 0 };
}

const OIL_COUNTRIES = new Set([
  'saudi_arabia', 'russia', 'united_states_of_america', 'iran', 'iraq', 'united_arab_emirates',
  'kuwait', 'qatar', 'venezuela', 'canada', 'norway', 'nigeria', 'libya', 'algeria', 'indonesia',
  'brazil', 'kazakhstan', 'mexico', 'oman', 'angola', 'azerbaijan',
]);
const RARE_COUNTRIES = new Set([
  'kazakhstan', 'canada', 'australia', 'russia', 'china', 'united_states_of_america',
  'south_africa', 'dem_rep_congo', 'brazil', 'indonesia', 'india', 'france', 'ukraine', 'namibia', 'niger',
]);
const IRON_COUNTRIES = new Set([
  'australia', 'brazil', 'china', 'india', 'russia', 'united_states_of_america', 'ukraine',
  'sweden', 'germany', 'japan', 'south_korea', 'canada', 'south_africa', 'turkey', 'france', 'indonesia',
]);

function assignProvinceResource(
  countryId: string,
  terrain: TerrainType,
  coastal: boolean,
  isCap: boolean,
  idx: number,
  tier: number
): { resourceType: ResourceType; resourceYield: number } {
  let h = 0;
  const key = `${countryId}_${idx}`;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const roll = h % 100;

  let resourceType: ResourceType = 'pangan';
  if (RARE_COUNTRIES.has(countryId) && (roll < 16 || (isCap && tier >= 5 && roll < 30))) {
    resourceType = 'langka';
  } else if (OIL_COUNTRIES.has(countryId) && (terrain === 'gurun' || coastal || roll < 36)) {
    resourceType = 'minyak';
  } else if (IRON_COUNTRIES.has(countryId) && (terrain === 'pegunungan' || roll < 44)) {
    resourceType = 'besi';
  } else if (terrain === 'gurun' && roll < 48) {
    resourceType = 'minyak';
  } else if (terrain === 'pegunungan' && roll < 68) {
    resourceType = 'besi';
  } else if (terrain === 'tundra') {
    resourceType = roll < 40 ? 'minyak' : roll < 75 ? 'besi' : 'langka';
  } else if (terrain === 'dataran' || terrain === 'hutan' || terrain === 'pulau') {
    resourceType = roll < 62 ? 'pangan' : roll < 84 ? 'besi' : roll < 94 ? 'minyak' : 'langka';
  } else if (terrain === 'metropolis') {
    resourceType = roll < 45 ? 'besi' : roll < 72 ? 'minyak' : roll < 90 ? 'pangan' : 'langka';
  } else if (coastal) {
    resourceType = roll < 48 ? 'pangan' : roll < 78 ? 'minyak' : 'besi';
  }

  const baseYield =
    resourceType === 'langka' ? 1.8 : resourceType === 'minyak' ? 3.2 : resourceType === 'besi' ? 3.8 : 5.5;
  const mult = (isCap ? 1.3 : 1.0) * (0.75 + tier * 0.14);
  return {
    resourceType,
    resourceYield: Math.max(1, Math.round(baseYield * mult)),
  };
}

function createEmptyArmy(): ArmyComposition {
  return {
    infanteri: 0,
    tank: 0,
    artileri: 0,
    kapal: 0,
    pesawat: 0,
    rudal: 0,
    pertahanan_udara: 0,
  };
}

function calcStrength(army: ArmyComposition): number {
  let total = 0;
  for (const key of Object.keys(UNIT_CATALOG) as (keyof ArmyComposition)[]) {
    total += (army[key] || 0) * UNIT_CATALOG[key].strengthEquiv;
  }
  return Math.round(total);
}

function createInitialArmy(tier: number, isCap: boolean, coastal: boolean): ArmyComposition {
  const scale = 0.6 + tier * 0.25;
  const army = createEmptyArmy();
  army.infanteri = Math.round((isCap ? 260 : 120) * scale);
  if (isCap && tier >= 2) {
    army.tank = Math.max(1, tier - 1);
    army.artileri = Math.max(1, Math.floor(tier * 0.8));
    army.pertahanan_udara = tier >= 3 ? Math.max(1, tier - 2) : 0;
  } else if (tier >= 4) {
    army.tank = 1;
    army.artileri = 1;
  }
  if (coastal && (isCap || tier >= 4)) {
    army.kapal = isCap ? Math.max(1, Math.floor(tier * 0.7)) : 1;
  }
  if (isCap && tier >= 3) {
    army.pesawat = Math.max(1, Math.floor((tier - 1) * 0.8));
  }
  if (isCap && tier >= 4) {
    army.rudal = tier >= 5 ? 3 : 2;
  }
  return army;
}

export const WORLD_WIDTH = 2200;
export const WORLD_HEIGHT = 1120;

export interface ProjectedRing {
  pts: [number, number][];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CountryGeometry {
  id: string;            // Normalized unique slug key
  rawName: string;       // Original world-atlas name
  path2d: Path2D;
  bounds: [number, number, number, number]; // minX, minY, maxX, maxY
  rings: ProjectedRing[]; // Outer rings for accurate point-in-polygon
  centroid: [number, number];
  area: number;
  provinceIds: string[];
  provinceBounds: Record<string, Path2D>; // Voronoi cell Path2D clipped to country bbox
  neighborCountryIds: string[];
}

export interface BuiltWorldMap {
  projection: ReturnType<typeof geoNaturalEarth1>;
  countries: Record<string, CountryGeometry>;
  countryList: CountryGeometry[];
  antarcticaPath: Path2D | null;
  baseProvinces: Record<string, Province>;
  baseNations: Record<string, Nation>;
  seaLaneEdges: Array<{ aId: string; bId: string; ax: number; ay: number; bx: number; by: number }>;
  hitTestProvince: (wx: number, wy: number) => string | null;
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function hashColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PALETTE[h % FALLBACK_PALETTE.length];
}

function pointInRing(x: number, y: number, ring: ProjectedRing): boolean {
  if (x < ring.minX || x > ring.maxX || y < ring.minY || y > ring.maxY) return false;
  let inside = false;
  const pts = ring.pts;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function guessTerrainFromLat(lat: number, coastal: boolean): TerrainType {
  const absLat = Math.abs(lat);
  if (absLat > 60) return 'tundra';
  if (absLat >= 15 && absLat <= 32) return coastal ? 'pesisir' : 'gurun';
  if (absLat < 15) return coastal ? 'pesisir' : 'hutan';
  return coastal ? 'pesisir' : 'dataran';
}

function buildRingPath(ring: Position[], project: (p: [number, number]) => [number, number] | null): ProjectedRing | null {
  const pts: [number, number][] = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const c = project([ring[i][0], ring[i][1]]);
    if (!c || Number.isNaN(c[0]) || Number.isNaN(c[1])) continue;
    // Skip antimeridian jump artifacts
    if (pts.length > 0 && Math.abs(c[0] - pts[pts.length - 1][0]) > WORLD_WIDTH * 0.45) {
      continue;
    }
    pts.push(c);
    if (c[0] < minX) minX = c[0];
    if (c[1] < minY) minY = c[1];
    if (c[0] > maxX) maxX = c[0];
    if (c[1] > maxY) maxY = c[1];
  }
  if (pts.length < 3) return null;
  return { pts, minX, minY, maxX, maxY };
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function bboxDistance(a: [number, number, number, number], b: [number, number, number, number]): number {
  const dx = Math.max(0, a[0] - b[2], b[0] - a[2]);
  const dy = Math.max(0, a[1] - b[3], b[1] - a[3]);
  return Math.hypot(dx, dy);
}

let cachedWorld: BuiltWorldMap | null = null;

export function getBuiltWorldMap(): BuiltWorldMap {
  if (cachedWorld) return cachedWorld;

  const topology = worldData as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const fc = feature(topology, topology.objects.countries) as FeatureCollection<Polygon | MultiPolygon, { name: string }>;

  const projection = geoNaturalEarth1().fitExtent(
    [
      [18, 24],
      [WORLD_WIDTH - 18, WORLD_HEIGHT - 24],
    ],
    fc
  );

  // Use string path generator for Path2D construction
  const pathGen = geoPath(projection);
  const projectFn = (ll: [number, number]) => projection(ll);

  let antarcticaPath: Path2D | null = null;
  const countries: Record<string, CountryGeometry> = {};
  const countryList: CountryGeometry[] = [];
  const baseNations: Record<string, Nation> = {};
  const baseProvinces: Record<string, Province> = {};

  // Index city seeds by raw country name
  const seedsByCountry = new Map<string, typeof CITY_SEEDS>();
  for (const s of CITY_SEEDS) {
    const arr = seedsByCountry.get(s.country) || [];
    arr.push(s);
    seedsByCountry.set(s.country, arr);
  }

  for (const feat of fc.features as Feature<Polygon | MultiPolygon, { name: string }>[]) {
    const rawName = feat.properties?.name || 'Unknown';
    if (rawName === 'Antarctica') {
      const d = pathGen(feat as GeoPermissibleObjects);
      if (d) antarcticaPath = new Path2D(d);
      continue;
    }
    if (SKIP_TERRITORIES.has(rawName)) continue;

    const id = slugify(rawName);
    if (!id || countries[id]) continue;

    const svgD = pathGen(feat as GeoPermissibleObjects);
    if (!svgD) continue;
    const path2d = new Path2D(svgD);

    const boundsRaw = pathGen.bounds(feat as GeoPermissibleObjects);
    const bounds: [number, number, number, number] = [
      boundsRaw[0][0],
      boundsRaw[0][1],
      boundsRaw[1][0],
      boundsRaw[1][1],
    ];
    const area = pathGen.area(feat as GeoPermissibleObjects);
    // Filter microscopic ocean specks that break hit-testing or clutter UI
    if (area < 0.8 && !COUNTRY_CATALOG[rawName]) continue;

    const centroidRaw = pathGen.centroid(feat as GeoPermissibleObjects);
    const centroid: [number, number] = [
      Number.isFinite(centroidRaw[0]) ? centroidRaw[0] : (bounds[0] + bounds[2]) / 2,
      Number.isFinite(centroidRaw[1]) ? centroidRaw[1] : (bounds[1] + bounds[3]) / 2,
    ];

    // Extract projected outer rings for accurate point-in-polygon tests
    const rings: ProjectedRing[] = [];
    if (feat.geometry.type === 'Polygon') {
      const r = buildRingPath(feat.geometry.coordinates[0], projectFn);
      if (r) rings.push(r);
    } else if (feat.geometry.type === 'MultiPolygon') {
      for (const poly of feat.geometry.coordinates) {
        const r = buildRingPath(poly[0], projectFn);
        if (r) rings.push(r);
      }
    }
    if (rings.length === 0) continue;

    const cat = COUNTRY_CATALOG[rawName];
    const nationName = cat?.name || rawName;
    const code = cat?.code || rawName.slice(0, 3).toUpperCase();
    const continent = cat?.continent || 'Dunia';
    const color = cat?.color || hashColor(id);
    const accent = cat?.accent || '#f5f0e6';
    const ideology: IdeologyType = cat?.ideology || 'republik';
    const tier = cat?.tier || (area > 400 ? 3 : area > 80 ? 2 : 1);

    // Build provinces from real CITY_SEEDS or fallback centroid province
    const seeds = seedsByCountry.get(rawName) || [];
    const provinceIds: string[] = [];
    const provincePoints: [number, number][] = [];

    if (seeds.length > 0) {
      seeds.forEach((s, idx) => {
        const proj = projectFn([s.lon, s.lat]);
        if (!proj) return;
        const pid = `${id}__${slugify(s.name)}_${idx}`;
        const isCap = Boolean(s.isCapital);
        const popBase = Math.round((850 + tier * 520) * (s.popWeight ?? 1));
        const econBase = Math.round((120 + tier * 68) * (s.econWeight ?? 1));
        const cityLvl = isCap ? Math.min(4, Math.max(2, Math.ceil(tier * 0.75))) : s.terrain === 'metropolis' ? 3 : s.econWeight && s.econWeight >= 1.4 ? 2 : 1;

        const initArmy = createInitialArmy(tier, isCap, Boolean(s.coastal));
        const resInfo = assignProvinceResource(id, s.terrain, Boolean(s.coastal), isCap, idx, tier);
        baseProvinces[pid] = {
          id: pid,
          baseCountryId: id,
          ownerId: id,
          coreOwnerId: id,
          name: s.name,
          hasCity: true,
          isCapital: isCap,
          terrain: s.terrain,
          lon: s.lon,
          lat: s.lat,
          x: proj[0],
          y: proj[1],
          isCoastal: Boolean(s.coastal),
          population: popBase,
          economy: econBase,
          development: isCap ? 1.35 : s.terrain === 'metropolis' ? 1.25 : 1.0,
          stability: 88,
          troops: calcStrength(initArmy),
          army: initArmy,
          troopsMovedThisTurn: 0,
          attackedThisTurn: false,
          resourceType: resInfo.resourceType,
          resourceYield: resInfo.resourceYield,
          buildings: {
            kota: cityLvl,
            pabrik: isCap ? Math.max(1, tier - 2) : econBase > 400 ? 1 : 0,
            pertanian: 1,
            benteng: isCap ? 1 : 0,
            universitas: isCap && tier >= 4 ? 1 : 0,
            pelabuhan: s.coastal && (isCap || econBase > 380) ? 1 : 0,
          },
          neighbors: [],
          seaNeighbors: [],
        };
        provinceIds.push(pid);
        provincePoints.push(proj);
      });
    }

    if (provinceIds.length === 0) {
      // Single province for smaller/unseeded country
      const pid = `${id}__cap_0`;
      const approxLat = projection.invert ? (projection.invert(centroid)?.[1] ?? 10) : 10;
      const approxLon = projection.invert ? (projection.invert(centroid)?.[0] ?? 0) : 0;
      const isCoastal = rings.length > 0 && area < 850;
      const terrain = guessTerrainFromLat(approxLat, isCoastal);
      const initArmy = createInitialArmy(tier, true, isCoastal);
      const resInfo = assignProvinceResource(id, terrain, isCoastal, true, 0, tier);
      baseProvinces[pid] = {
        id: pid,
        baseCountryId: id,
        ownerId: id,
        coreOwnerId: id,
        name: nationName,
        hasCity: true,
        isCapital: true,
        terrain,
        lon: approxLon,
        lat: approxLat,
        x: centroid[0],
        y: centroid[1],
        isCoastal,
        population: Math.round(450 + tier * 380 + Math.min(1800, area * 2.2)),
        economy: Math.round(70 + tier * 58 + Math.min(260, area * 0.35)),
        development: 1.0,
        stability: 85,
        troops: calcStrength(initArmy),
        army: initArmy,
        troopsMovedThisTurn: 0,
        attackedThisTurn: false,
        resourceType: resInfo.resourceType,
        resourceYield: resInfo.resourceYield,
        buildings: {
          kota: Math.max(1, Math.min(3, tier - 1)),
          pabrik: tier >= 3 ? 1 : 0,
          pertanian: 1,
          benteng: tier >= 3 ? 1 : 0,
          universitas: 0,
          pelabuhan: isCoastal && tier >= 2 ? 1 : 0,
        },
        neighbors: [],
        seaNeighbors: [],
      };
      provinceIds.push(pid);
      provincePoints.push(centroid);
    }

    // Ensure at least one capital province
    if (!provinceIds.some((pid) => baseProvinces[pid].isCapital)) {
      baseProvinces[provinceIds[0]].isCapital = true;
    }

    // Compute Voronoi cell Path2D for every province inside this country
    const provinceBounds: Record<string, Path2D> = {};
    const pad = 6;
    const vx0 = bounds[0] - pad;
    const vy0 = bounds[1] - pad;
    const vx1 = bounds[2] + pad;
    const vy1 = bounds[3] + pad;

    if (provinceIds.length === 1) {
      provinceBounds[provinceIds[0]] = path2d;
    } else {
      const delaunay = Delaunay.from(provincePoints);
      const voronoi = delaunay.voronoi([vx0, vy0, vx1, vy1]);
      provinceIds.forEach((pid, idx) => {
        const cellPoly = voronoi.cellPolygon(idx);
        if (cellPoly && cellPoly.length >= 3) {
          const p2d = new Path2D();
          p2d.moveTo(cellPoly[0][0], cellPoly[0][1]);
          for (let k = 1; k < cellPoly.length; k++) {
            p2d.lineTo(cellPoly[k][0], cellPoly[k][1]);
          }
          p2d.closePath();
          provinceBounds[pid] = p2d;
        } else {
          provinceBounds[pid] = path2d;
        }
        // Connect internal Delaunay Voronoi neighbors
        for (const nbIdx of delaunay.neighbors(idx)) {
          const nbPid = provinceIds[nbIdx];
          if (nbPid && nbPid !== pid && !baseProvinces[pid].neighbors.includes(nbPid)) {
            baseProvinces[pid].neighbors.push(nbPid);
          }
        }
      });
    }

    const capPid = provinceIds.find((pid) => baseProvinces[pid].isCapital) || provinceIds[0];

    const cGeo: CountryGeometry = {
      id,
      rawName,
      path2d,
      bounds,
      rings,
      centroid,
      area,
      provinceIds,
      provinceBounds,
      neighborCountryIds: [],
    };
    countries[id] = cGeo;
    countryList.push(cGeo);

    baseNations[id] = {
      id,
      name: nationName,
      code,
      continent,
      color,
      accentColor: accent,
      ideology,
      treasury: Math.round(280 + tier * 240 + provinceIds.length * 40),
      researchPoints: Math.round(tier * 25),
      tech: {
        pajak: Math.max(1, Math.min(3, Math.floor(tier * 0.55))),
        industri: Math.max(1, Math.min(3, Math.floor(tier * 0.55))),
        populasi: 1,
        militer: Math.max(1, Math.min(3, Math.floor(tier * 0.55))),
        fortifikasi: 1,
        riset: Math.max(1, Math.min(3, Math.floor(tier * 0.5))),
      },
      diplomacyPoints: 100,
      capitalProvinceId: capPid,
      aggression: tier >= 4 ? 0.58 : tier === 3 ? 0.44 : 0.32,
      alive: true,
      isPlayer: false,
      totalIncome: 0,
      totalUpkeep: 0,
      totalEconomy: 0,
      totalPopulation: 0,
      totalTroops: 0,
      totalArmy: createEmptyArmy(),
      totalProvinces: 0,
      totalCities: 0,
      totalResearch: 0,
      score: 0,
      resources: {
        minyak: Math.round(18 + tier * 10),
        besi: Math.round(22 + tier * 12),
        pangan: Math.round(45 + tier * 16),
        langka: Math.round(6 + tier * 4),
      },
      resourceIncome: emptyResources(),
      resourceUpkeep: emptyResources(),
      shortages: [],
      warExhaustion: 0,
      infamy: 0,
      policies: {
        taxRate: 'normal',
        rationLevel: 'normal',
        welfareLevel: ideology === 'sosialis' || ideology === 'demokrasi' ? 'sejahtera' : 'standar',
        conscription: ideology === 'otoriter' ? 'terbatas' : 'sukarela',
      },
    };
  }

  // Ensure every province inside a multi-province country is connected internally
  // (also fixes any island-chain countries like Indonesia / Japan / Philippines)
  for (const c of countryList) {
    if (c.provinceIds.length > 1) {
      for (const pid of c.provinceIds) {
        const p = baseProvinces[pid];
        // Make sure every province has at least 1 neighbor in same country
        if (p.neighbors.length === 0) {
          let bestId = '';
          let bestD = Infinity;
          for (const oid of c.provinceIds) {
            if (oid === pid) continue;
            const d = distSq(p.x, p.y, baseProvinces[oid].x, baseProvinces[oid].y);
            if (d < bestD) {
              bestD = d;
              bestId = oid;
            }
          }
          if (bestId) {
            p.neighbors.push(bestId);
            if (!baseProvinces[bestId].neighbors.includes(pid)) {
              baseProvinces[bestId].neighbors.push(pid);
            }
          }
        }
      }
    }
  }

  // Build inter-country land proximity connections so neighboring nations can march & fight!
  for (let i = 0; i < countryList.length; i++) {
    const a = countryList[i];
    for (let j = i + 1; j < countryList.length; j++) {
      const b = countryList[j];
      const bDist = bboxDistance(a.bounds, b.bounds);
      if (bDist > 26) continue;

      // Find closest province pairs across border
      let bestPair: [string, string, number] | null = null;
      const crossPairs: Array<[string, string, number]> = [];
      for (const apid of a.provinceIds) {
        const ap = baseProvinces[apid];
        for (const bpid of b.provinceIds) {
          const bp = baseProvinces[bpid];
          const d = Math.hypot(ap.x - bp.x, ap.y - bp.y);
          if (!bestPair || d < bestPair[2]) {
            bestPair = [apid, bpid, d];
          }
          if (d < 92) {
            crossPairs.push([apid, bpid, d]);
          }
        }
      }

      if (bestPair && bestPair[2] < 185) {
        // Connect country neighbors
        if (!a.neighborCountryIds.includes(b.id)) a.neighborCountryIds.push(b.id);
        if (!b.neighborCountryIds.includes(a.id)) b.neighborCountryIds.push(a.id);

        // Connect closest pair unconditionally
        const addEdge = (p1: string, p2: string, isSea: boolean) => {
          if (!baseProvinces[p1].neighbors.includes(p2)) baseProvinces[p1].neighbors.push(p2);
          if (!baseProvinces[p2].neighbors.includes(p1)) baseProvinces[p2].neighbors.push(p1);
          if (isSea) {
            if (!baseProvinces[p1].seaNeighbors.includes(p2)) baseProvinces[p1].seaNeighbors.push(p2);
            if (!baseProvinces[p2].seaNeighbors.includes(p1)) baseProvinces[p2].seaNeighbors.push(p1);
          }
        };

        const isVeryClose = bestPair[2] < 65 || bDist < 2.2;
        addEdge(bestPair[0], bestPair[1], !isVeryClose && baseProvinces[bestPair[0]].isCoastal && baseProvinces[bestPair[1]].isCoastal);

        // Also connect additional close border pairs so long borders feel realistic
        crossPairs.sort((p, q) => p[2] - q[2]);
        for (const [p1, p2] of crossPairs.slice(0, 4)) {
          addEdge(p1, p2, false);
        }
      }
    }
  }

  // Add curated global maritime sea-lanes (Indonesia, Japan, Europe, Atlantic, Pacific, etc.)
  const provinceByName = new Map<string, Province>();
  for (const p of Object.values(baseProvinces)) {
    provinceByName.set(p.name.toLowerCase(), p);
  }
  const seaLaneEdges: Array<{ aId: string; bId: string; ax: number; ay: number; bx: number; by: number }> = [];
  const addedSeaKeys = new Set<string>();

  for (const [nameA, nameB] of SEA_LANE_PAIRS) {
    const pA = provinceByName.get(nameA.toLowerCase());
    const pB = provinceByName.get(nameB.toLowerCase());
    if (!pA || !pB || pA.id === pB.id) continue;
    const key = pA.id < pB.id ? `${pA.id}|${pB.id}` : `${pB.id}|${pA.id}`;
    if (addedSeaKeys.has(key)) continue;
    addedSeaKeys.add(key);

    if (!pA.neighbors.includes(pB.id)) pA.neighbors.push(pB.id);
    if (!pB.neighbors.includes(pA.id)) pB.neighbors.push(pA.id);
    if (!pA.seaNeighbors.includes(pB.id)) pA.seaNeighbors.push(pB.id);
    if (!pB.seaNeighbors.includes(pA.id)) pB.seaNeighbors.push(pA.id);
    pA.isCoastal = true;
    pB.isCoastal = true;

    seaLaneEdges.push({
      aId: pA.id,
      bId: pB.id,
      ax: pA.x,
      ay: pA.y,
      bx: pB.x,
      by: pB.y,
    });
  }

  // Fallback check: ensure literally zero isolated provinces globally
  for (const p of Object.values(baseProvinces)) {
    if (p.neighbors.length === 0) {
      let best: Province | null = null;
      let bestD = Infinity;
      for (const q of Object.values(baseProvinces)) {
        if (q.id === p.id) continue;
        const d = distSq(p.x, p.y, q.x, q.y);
        if (d < bestD) {
          bestD = d;
          best = q;
        }
      }
      if (best) {
        p.neighbors.push(best.id);
        best.neighbors.push(p.id);
        p.seaNeighbors.push(best.id);
        best.seaNeighbors.push(p.id);
        p.isCoastal = true;
        seaLaneEdges.push({ aId: p.id, bId: best.id, ax: p.x, ay: p.y, bx: best.x, by: best.y });
      }
    }
  }

  // Accurate hit-test: check country bbox -> exact ring point-in-polygon (smallest country wins for enclaves!) -> nearest Voronoi seed inside country
  const sortedByArea = [...countryList].sort((a, b) => a.area - b.area);

  const hitTestProvince = (wx: number, wy: number): string | null => {
    for (let i = 0; i < sortedByArea.length; i++) {
      const c = sortedByArea[i];
      if (wx < c.bounds[0] || wx > c.bounds[2] || wy < c.bounds[1] || wy > c.bounds[3]) continue;
      let inside = false;
      for (let r = 0; r < c.rings.length; r++) {
        if (pointInRing(wx, wy, c.rings[r])) {
          inside = true;
          break;
        }
      }
      if (!inside) continue;

      if (c.provinceIds.length === 1) return c.provinceIds[0];
      let bestPid = c.provinceIds[0];
      let bestD = Infinity;
      for (let k = 0; k < c.provinceIds.length; k++) {
        const pid = c.provinceIds[k];
        const p = baseProvinces[pid];
        const d = distSq(wx, wy, p.x, p.y);
        if (d < bestD) {
          bestD = d;
          bestPid = pid;
        }
      }
      return bestPid;
    }

    // Small tolerance snap for tiny islands (like Singapore / Fiji / city markers)
    let snapId: string | null = null;
    let snapD = 11 * 11;
    for (const p of Object.values(baseProvinces)) {
      const d = distSq(wx, wy, p.x, p.y);
      if (d < snapD) {
        snapD = d;
        snapId = p.id;
      }
    }
    return snapId;
  };

  cachedWorld = {
    projection,
    countries,
    countryList,
    antarcticaPath,
    baseProvinces,
    baseNations,
    seaLaneEdges,
    hitTestProvince,
  };
  return cachedWorld;
}
