import { useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { EvaluatedHazard } from '../types/hazard';

interface CorridorMapProps {
  hazards: EvaluatedHazard[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  monsoonActive: boolean;
}

// Geographic bounding box covering Bengaluru Outer Ring Road (Hebbal -> KR Puram -> Marathahalli -> Bellandur -> Silk Board)
const BOUNDS = {
  minLat: 12.902,
  maxLat: 13.068,
  minLng: 77.578,
  maxLng: 77.726,
};

function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 100;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 100;
  return { x, y };
}

// Real coordinate approximations for Bengaluru ORR corridor backbone
const ORR_COORDS: Array<[number, number]> = [
  [13.0358, 77.5971], // Hebbal
  [13.0446, 77.6148], // Veerannapalya
  [13.0454, 77.6209], // Nagavara
  [13.0289, 77.6382], // Hennur Cross
  [13.0203, 77.6481], // Kalyan Nagar
  [13.0112, 77.6584], // Banaswadi
  [13.0054, 77.6695], // Kasturi Nagar
  [13.0022, 77.6845], // KR Puram
  [12.9854, 77.6948], // Mahadevapura
  [12.9718, 77.6996], // Karthik Nagar
  [12.9569, 77.7011], // Marathahalli
  [12.9364, 77.6915], // Kadubeesanahalli
  [12.9275, 77.6762], // Bellandur
  [12.9212, 77.6648], // Iblur
  [12.9215, 77.6442], // Agara
  [12.9177, 77.6238], // Silk Board
];

const ARTERIAL_FEEDERS: Array<Array<[number, number]>> = [
  // Bellary / Airport Rd (north-south into Hebbal)
  [[13.060, 77.592], [13.0358, 77.5971], [12.990, 77.586]],
  // Thanisandra / Nagavara feeder
  [[13.062, 77.628], [13.0454, 77.6209], [13.010, 77.623]],
  // Old Madras Rd (west-east through Tin Factory & KR Puram)
  [[12.985, 77.632], [12.9964, 77.6688], [13.0022, 77.6845], [13.008, 77.720]],
  // Old Airport Rd / Marathahalli Bridge Rd
  [[12.960, 77.642], [12.958, 77.675], [12.9569, 77.7011], [12.954, 77.720]],
  // Sarjapur Rd through Iblur
  [[12.932, 77.638], [12.9212, 77.6648], [12.908, 77.692]],
  // Hosur Rd through Silk Board
  [[12.950, 77.610], [12.9177, 77.6238], [12.906, 77.626]],
];

const LAKES: Array<{ name: string; points: Array<[number, number]> }> = [
  {
    name: 'Hebbal Lake',
    points: [
      [13.048, 77.584],
      [13.051, 77.592],
      [13.043, 77.595],
      [13.039, 77.587],
    ],
  },
  {
    name: 'Nagavara Lake',
    points: [
      [13.048, 77.606],
      [13.050, 77.616],
      [13.042, 77.617],
      [13.041, 77.607],
    ],
  },
  {
    name: 'Bellandur Lake',
    points: [
      [12.943, 77.650],
      [12.944, 77.673],
      [12.933, 77.681],
      [12.927, 77.669],
      [12.930, 77.652],
    ],
  },
  {
    name: 'Agara Lake',
    points: [
      [12.924, 77.636],
      [12.925, 77.646],
      [12.918, 77.647],
      [12.917, 77.637],
    ],
  },
];

const SECTOR_LABELS: Array<{ label: string; lat: number; lng: number }> = [
  { label: 'Hebbal', lat: 13.028, lng: 77.589 },
  { label: 'Nagavara', lat: 13.054, lng: 77.624 },
  { label: 'Kalyan Nagar', lat: 13.016, lng: 77.638 },
  { label: 'KR Puram', lat: 13.008, lng: 77.690 },
  { label: 'Marathahalli', lat: 12.958, lng: 77.710 },
  { label: 'Bellandur', lat: 12.934, lng: 77.699 },
  { label: 'Silk Board', lat: 12.911, lng: 77.614 },
];

function coordsToSvgPoints(coords: Array<[number, number]>): string {
  return coords
    .map(([lat, lng]) => {
      const { x, y } = project(lat, lng);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
}

export function CorridorMap({
  hazards,
  selectedId,
  onSelect,
  monsoonActive,
}: CorridorMapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const orrPoints = useMemo(() => coordsToSvgPoints(ORR_COORDS), []);
  const feederPoints = useMemo(() => ARTERIAL_FEEDERS.map(coordsToSvgPoints), []);
  const lakePolygons = useMemo(
    () => LAKES.map((lake) => ({ name: lake.name, points: coordsToSvgPoints(lake.points) })),
    []
  );

  const transformPoint = (xPct: number, yPct: number) => {
    const cx = 50;
    const cy = 50;
    const tx = (xPct - cx) * zoom + cx + pan.x;
    const ty = (yPct - cy) * zoom + cy + pan.y;
    return { tx, ty };
  };

  // Deterministic lightweight repulsion so adjacent pins (e.g. Nagavara HZ-103 / HZ-104) stay legible at 100% zoom
  const pinPositions = useMemo(() => {
    const items = hazards.map((h) => {
      const base = project(h.lat, h.lng);
      const cx = 50;
      const cy = 50;
      const tx = (base.x - cx) * zoom + cx + pan.x;
      const ty = (base.y - cy) * zoom + cy + pan.y;
      return { id: h.id, x: tx, y: ty };
    });
    if (zoom < 1.6) {
      const minDx = 4.6;
      const minDy = 6.2;
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < items.length; i++) {
          for (let j = i + 1; j < items.length; j++) {
            const dx = items[j].x - items[i].x;
            const dy = items[j].y - items[i].y;
            if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
              const pushX = (dx === 0 ? 1 : Math.sign(dx)) * ((minDx - Math.abs(dx)) * 0.55);
              const pushY = (dy === 0 ? (j % 2 === 0 ? -1 : 1) : Math.sign(dy)) * ((minDy - Math.abs(dy)) * 0.55);
              items[i].x -= pushX;
              items[j].x += pushX;
              items[i].y -= pushY;
              items[j].y += pushY;
            }
          }
        }
      }
    }
    return new Map(items.map((it) => [it.id, { tx: it.x, ty: it.y }]));
  }, [hazards, zoom, pan.x, pan.y]);

  const hoveredHazard = hazards.find((h) => h.id === hoveredId) ?? null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragRef.current.startX) / Math.max(1, rect.width)) * 100;
    const dyPct = ((e.clientY - dragRef.current.startY) / Math.max(1, rect.height)) * 100;
    setPan({
      x: Math.max(-45, Math.min(45, dragRef.current.originX + dxPct)),
      y: Math.max(-45, Math.min(45, dragRef.current.originY + dyPct)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const zoomIn = () => setZoom((z) => Math.min(2.6, Number((z + 0.3).toFixed(2))));
  const zoomOut = () => setZoom((z) => Math.max(0.85, Number((z - 0.3).toFixed(2))));
  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const getPinClasses = (score: number, isSelected: boolean, isResolved: boolean) => {
    if (isResolved) {
      return isSelected
        ? 'bg-slate-600 border-slate-200 text-slate-50 ring-2 ring-slate-300/70'
        : 'bg-slate-700/80 border-slate-500 text-slate-300';
    }
    if (score >= 70) {
      return isSelected
        ? 'bg-red-600 border-white text-white ring-4 ring-red-500/40'
        : 'bg-red-600/95 border-red-200/80 text-white hover:bg-red-500';
    }
    if (score >= 40) {
      return isSelected
        ? 'bg-amber-500 border-white text-slate-950 ring-4 ring-amber-400/40'
        : 'bg-amber-500/95 border-amber-200/80 text-slate-950 hover:bg-amber-400';
    }
    return isSelected
      ? 'bg-emerald-600 border-white text-white ring-4 ring-emerald-500/40'
      : 'bg-emerald-600/90 border-emerald-200/80 text-white hover:bg-emerald-500';
  };

  const latGrid = [13.05, 13.02, 12.99, 12.96, 12.93];
  const lngGrid = [77.60, 77.63, 77.66, 77.69, 77.71];

  return (
    <div className="border border-slate-800 bg-[#0b1019] flex flex-col h-full min-h-[420px]">
      {/* Map Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800 bg-[#0f1520]">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Bengaluru Arterial Corridor Risk Map
          </h2>
          <p className="text-xs text-slate-400">
            Outer Ring Road · Hebbal to Silk Board · Click any pin for risk breakdown
          </p>
        </div>

        <div className="flex items-center gap-4">
          {/* Risk Legend (explicit color + label) */}
          <div className="hidden sm:flex items-center gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-red-500 border border-red-300/60" aria-hidden="true" />
              Critical 70–100
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-amber-500 border border-amber-300/60" aria-hidden="true" />
              Moderate 40–69
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-500 border border-emerald-300/60" aria-hidden="true" />
              Low 0–39
            </span>
          </div>

          <div className="flex items-center border border-slate-700 bg-[#0b0f17]">
            <button
              type="button"
              onClick={zoomOut}
              aria-label="Zoom out corridor map"
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset corridor map view"
              className="px-2 py-1 text-[11px] font-mono tabular-nums text-slate-300 hover:text-white hover:bg-slate-800 border-x border-slate-700 cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={zoomIn}
              aria-label="Zoom in corridor map"
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Re-center corridor map"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 border-l border-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Map Canvas */}
      <div
        ref={containerRef}
        data-testid="corridor-map"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 min-h-[380px] overflow-hidden select-none cursor-grab active:cursor-grabbing ${
          monsoonActive ? 'bg-[#09131f]' : 'bg-[#0b1019]'
        }`}
      >
        {/* Subtle monsoon surface tint when simulated */}
        {monsoonActive && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none bg-sky-500/[0.04]"
          />
        )}

        {/* Base Tactical Vector Layer */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <g
            transform={`translate(${50 + pan.x}, ${50 + pan.y}) scale(${zoom}) translate(-50, -50)`}
          >
            {/* Graticule grid */}
            {latGrid.map((lat) => {
              const { y } = project(lat, BOUNDS.minLng);
              return (
                <line
                  key={`lat-${lat}`}
                  x1={-20}
                  y1={y}
                  x2={120}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth={0.18}
                  strokeDasharray="1 1.2"
                />
              );
            })}
            {lngGrid.map((lng) => {
              const { x } = project(BOUNDS.minLat, lng);
              return (
                <line
                  key={`lng-${lng}`}
                  x1={x}
                  y1={-20}
                  x2={x}
                  y2={120}
                  stroke="#1e293b"
                  strokeWidth={0.18}
                  strokeDasharray="1 1.2"
                />
              );
            })}

            {/* Lakes / water bodies */}
            {lakePolygons.map((lake) => (
              <polygon
                key={lake.name}
                points={lake.points}
                fill={monsoonActive ? '#0c2a42' : '#0f2030'}
                stroke="#1d405c"
                strokeWidth={0.28}
              />
            ))}

            {/* Arterial feeder roads */}
            {feederPoints.map((pts, idx) => (
              <polyline
                key={`feeder-${idx}`}
                points={pts}
                fill="none"
                stroke="#253247"
                strokeWidth={0.55}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Outer Ring Road primary corridor casing */}
            <polyline
              points={orrPoints}
              fill="none"
              stroke="#1e293b"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={orrPoints}
              fill="none"
              stroke="#475569"
              strokeWidth={0.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>

        {/* Crisp HTML Sector Labels (don't distort with aspect ratio) */}
        {SECTOR_LABELS.map((sector) => {
          const base = project(sector.lat, sector.lng);
          const pos = transformPoint(base.x, base.y);
          if (pos.tx < -5 || pos.tx > 105 || pos.ty < -5 || pos.ty > 105) return null;
          return (
            <span
              key={sector.label}
              aria-hidden="true"
              className="absolute pointer-events-none text-[11px] font-medium text-slate-400/90 tracking-tight -translate-x-1/2 -translate-y-1/2 whitespace-nowrap"
              style={{ left: `${pos.tx}%`, top: `${pos.ty}%` }}
            >
              {sector.label}
            </span>
          );
        })}

        {/* Coordinate Axis Labels */}
        <div
          aria-hidden="true"
          className="absolute left-2 bottom-2 pointer-events-none text-[10px] font-mono text-slate-500 tabular-nums"
        >
          12.91°N–13.05°N · 77.59°E–77.71°E
        </div>
        <div
          aria-hidden="true"
          className="absolute right-2.5 top-2.5 pointer-events-none text-[11px] font-mono text-slate-400 border border-slate-800 bg-[#0b0f17]/90 px-1.5 py-0.5"
        >
          N ↑
        </div>

        {/* Interactive Hazard Pins */}
        {hazards.map((hazard) => {
          const base = project(hazard.lat, hazard.lng);
          const pos = pinPositions.get(hazard.id) ?? transformPoint(base.x, base.y);
          if (pos.tx < -4 || pos.tx > 104 || pos.ty < -4 || pos.ty > 104) return null;
          const isSelected = hazard.id === selectedId;
          const isResolved = hazard.status === 'Resolved';
          const sizeClass = isSelected
            ? 'w-9 h-9 text-xs z-30'
            : hazard.risk_score >= 70 && !isResolved
              ? 'w-7 h-7 text-[11px] z-20'
              : 'w-6 h-6 text-[10px] z-10';

          return (
            <button
              key={hazard.id}
              type="button"
              onClick={() => onSelect(hazard.id)}
              onMouseEnter={() => setHoveredId(hazard.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === hazard.id ? null : prev))}
              onFocus={() => setHoveredId(hazard.id)}
              onBlur={() => setHoveredId((prev) => (prev === hazard.id ? null : prev))}
              aria-label={`${hazard.id} ${hazard.location_name}, ${hazard.hazard_type}, Risk Score ${hazard.risk_score}, ${hazard.risk_band}`}
              aria-pressed={isSelected}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center font-mono font-semibold tabular-nums border transition-transform duration-150 cursor-pointer focus-visible:outline-none ${sizeClass} ${getPinClasses(
                hazard.risk_score,
                isSelected,
                isResolved
              )} ${isSelected ? 'scale-110' : 'hover:scale-110'}`}
              style={{ left: `${pos.tx}%`, top: `${pos.ty}%` }}
            >
              {hazard.risk_score}
            </button>
          );
        })}

        {/* Hover Preview Callout */}
        {hoveredHazard && (
          <div
            role="status"
            aria-live="polite"
            className="absolute left-3 top-3 z-40 pointer-events-none max-w-[260px] border border-slate-700 bg-[#0b0f17]/95 px-3 py-2 shadow-lg"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
              <span>{hoveredHazard.id}</span>
              <span
                className={
                  hoveredHazard.risk_score >= 70
                    ? 'text-red-400 font-semibold'
                    : hoveredHazard.risk_score >= 40
                      ? 'text-amber-400 font-semibold'
                      : 'text-emerald-400 font-semibold'
                }
              >
                {hoveredHazard.risk_score} · {hoveredHazard.risk_band}
              </span>
            </div>
            <p className="text-xs font-medium text-slate-100 mt-0.5 truncate">
              {hoveredHazard.location_name}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {hoveredHazard.hazard_type} · {hoveredHazard.assigned_agency}
            </p>
          </div>
        )}

        {/* Empty filter overlay inside map */}
        {hazards.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0b0f17]/80 z-30">
            <div className="text-center px-6 py-4 border border-slate-800 bg-[#0f1520]">
              <p className="text-sm font-medium text-slate-200">No hazards match the active filter</p>
              <p className="text-xs text-slate-400 mt-1">
                Clear your search or choose a different hazard type.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
