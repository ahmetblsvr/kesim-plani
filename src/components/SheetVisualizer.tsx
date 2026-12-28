import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  Grid2x2,
  Grid3x3,
  Layers,
  ListOrdered,
  Maximize2,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  Scissors,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { GroupedSheetPlan, PlacedPart, SheetPlan, Unit, WasteRect } from '../types/cutting';
import {
  formatDim,
  formatEdgeBandingShort,
  formatNumber,
  sideLabelTR,
} from '../utils/calculations';
import { downloadDXFFile, getGrooveRect, getHingePoints } from '../utils/dxfExport';

interface SheetVisualizerProps {
  sheets: SheetPlan[];
  groupedSheets: GroupedSheetPlan[];
  unit: Unit;
  viewMode: 'grid' | 'detail';
  onChangeViewMode: (mode: 'grid' | 'detail') => void;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  cutDoneIds: Set<string>;
  onToggleCutDone: (instanceId: string) => void;
  onSaveRemnantToStock: (sheet: SheetPlan, waste: WasteRect) => void;
}

const BAND_STROKE_COLOR: Record<number, string> = {
  0: 'transparent',
  0.4: '#0284c7',
  0.8: '#059669',
  1: '#d97706',
  2: '#e11d48',
};

interface SheetSVGProps {
  sheet: SheetPlan;
  unit: Unit;
  compact?: boolean;
  showCuts: boolean;
  showBanding: boolean;
  showWasteLabels: boolean;
  selectedPartId: string | null;
  hoveredPartId?: string | null;
  activeCutStep: number | null;
  cutDoneIds: Set<string>;
  onPartClick?: (part: PlacedPart) => void;
  onPartHover?: (part: PlacedPart | null) => void;
}

const SheetSVG: React.FC<SheetSVGProps> = ({
  sheet,
  unit,
  compact = false,
  showCuts,
  showBanding,
  showWasteLabels,
  selectedPartId,
  hoveredPartId,
  activeCutStep,
  cutDoneIds,
  onPartClick,
  onPartHover,
}) => {
  const padLeft = compact ? 55 : 115;
  const padTop = compact ? 50 : 95;
  const padRight = compact ? 25 : 60;
  const padBottom = compact ? 25 : 65;
  const vbWidth = sheet.sheetLength + padLeft + padRight;
  const vbHeight = sheet.sheetWidth + padTop + padBottom;
  const uid = sheet.id.replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <svg viewBox={`0 0 ${vbWidth} ${vbHeight}`} className="w-full h-auto select-none">
      <defs>
        <pattern
          id={`trimHatch-${uid}`}
          width="24"
          height="24"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <rect width="24" height="24" fill="#e7e5e4" />
          <line x1="0" y1="0" x2="0" y2="24" stroke="#a8a29e" strokeWidth="6" />
        </pattern>

        <pattern
          id={`scrapHatch-${uid}`}
          width="36"
          height="36"
          patternTransform="rotate(-45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <rect width="36" height="36" fill="#f5f5f4" />
          <line x1="0" y1="0" x2="0" y2="36" stroke="#d6d3d1" strokeWidth="5" />
        </pattern>

        <pattern
          id={`usableRemnant-${uid}`}
          width="44"
          height="44"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <rect width="44" height="44" fill="#ecfdf5" />
          <line x1="0" y1="0" x2="0" y2="44" stroke="#a7f3d0" strokeWidth="4" />
        </pattern>
      </defs>

      {/* Outer Dimension Rulers */}
      {!compact ? (
        <>
          <g stroke="#78716c" strokeWidth="3">
            <line x1={padLeft} y1={padTop - 42} x2={padLeft + sheet.sheetLength} y2={padTop - 42} />
            <line x1={padLeft} y1={padTop - 58} x2={padLeft} y2={padTop - 24} />
            <line
              x1={padLeft + sheet.sheetLength}
              y1={padTop - 58}
              x2={padLeft + sheet.sheetLength}
              y2={padTop - 24}
            />
          </g>
          <rect
            x={padLeft + sheet.sheetLength / 2 - 190}
            y={padTop - 68}
            width="380"
            height="48"
            rx="10"
            fill="#f8f7f4"
          />
          <text
            x={padLeft + sheet.sheetLength / 2}
            y={padTop - 34}
            textAnchor="middle"
            fill="#292524"
            fontSize="44"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            BOY: {formatDim(sheet.sheetLength, unit)} {unit}
          </text>

          <g stroke="#78716c" strokeWidth="3">
            <line x1={padLeft - 45} y1={padTop} x2={padLeft - 45} y2={padTop + sheet.sheetWidth} />
            <line x1={padLeft - 62} y1={padTop} x2={padLeft - 26} y2={padTop} />
            <line
              x1={padLeft - 62}
              y1={padTop + sheet.sheetWidth}
              x2={padLeft - 26}
              y2={padTop + sheet.sheetWidth}
            />
          </g>
          <text
            x={padLeft - 64}
            y={padTop + sheet.sheetWidth / 2}
            textAnchor="middle"
            fill="#292524"
            fontSize="44"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            transform={`rotate(-90 ${padLeft - 64} ${padTop + sheet.sheetWidth / 2})`}
          >
            EN: {formatDim(sheet.sheetWidth, unit)} {unit}
          </text>
        </>
      ) : (
        <>
          <text
            x={padLeft + sheet.sheetLength / 2}
            y={34}
            textAnchor="middle"
            fill="#57534e"
            fontSize="46"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {formatDim(sheet.sheetLength, unit)} {unit}
          </text>
          <text
            x={36}
            y={padTop + sheet.sheetWidth / 2}
            textAnchor="middle"
            fill="#57534e"
            fontSize="46"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            transform={`rotate(-90 36 ${padTop + sheet.sheetWidth / 2})`}
          >
            {formatDim(sheet.sheetWidth, unit)} {unit}
          </text>
        </>
      )}

      {/* Board Body */}
      <g transform={`translate(${padLeft}, ${padTop})`}>
        <rect
          x={0}
          y={0}
          width={sheet.sheetLength}
          height={sheet.sheetWidth}
          fill={`url(#trimHatch-${uid})`}
          stroke="#44403c"
          strokeWidth={compact ? '10' : '6'}
        />

        <rect
          x={sheet.usableArea.x}
          y={sheet.usableArea.y}
          width={sheet.usableArea.length}
          height={sheet.usableArea.width}
          fill="#ffffff"
          stroke="#78716c"
          strokeWidth="3"
          strokeDasharray="16 10"
        />

        {/* Waste & Usable Remnants */}
        {sheet.wasteRects.map((w) => {
          const showText =
            showWasteLabels &&
            w.length >= (compact ? 240 : 160) &&
            w.width >= (compact ? 160 : 110);
          const fontSize = Math.max(
            compact ? 38 : 26,
            Math.min(compact ? 64 : 46, Math.min(w.length / 6.5, w.width / 3))
          );
          return (
            <g key={w.id}>
              <rect
                x={w.x}
                y={w.y}
                width={w.length}
                height={w.width}
                fill={w.isUsable ? `url(#usableRemnant-${uid})` : `url(#scrapHatch-${uid})`}
                stroke={w.isUsable ? '#10b981' : '#d6d3d1'}
                strokeWidth={w.isUsable ? (compact ? '7' : '4') : '2'}
                strokeDasharray={w.isUsable ? '18 10' : undefined}
              />
              {showText && (
                <g pointerEvents="none">
                  <text
                    x={w.x + w.length / 2}
                    y={w.y + w.width / 2 - (!compact && w.isUsable ? fontSize * 0.3 : 0)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={w.isUsable ? '#047857' : '#78716c'}
                    fontSize={fontSize}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatDim(w.length, unit)}×{formatDim(w.width, unit)}
                  </text>
                  {!compact && w.isUsable && w.width >= 180 && (
                    <text
                      x={w.x + w.length / 2}
                      y={w.y + w.width / 2 + fontSize * 0.85}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#059669"
                      fontSize={fontSize * 0.72}
                      fontWeight="700"
                    >
                      KULLANILABİLİR ARTIK
                    </text>
                  )}
                </g>
              )}
            </g>
          );
        })}

        {/* Placed Parts + PVC Banding + Grooves + Hinges */}
        {sheet.placedParts.map((part) => {
          const isSelected = selectedPartId === part.partId;
          const isHovered = hoveredPartId === part.instanceId;
          const isCutDone = cutDoneIds.has(part.instanceId);
          const minSide = Math.min(part.length, part.width);
          const codeFontSize = Math.max(
            compact ? 34 : 24,
            Math.min(compact ? 72 : 54, minSide * 0.28, part.length * 0.16)
          );
          const dimFontSize = Math.max(
            compact ? 28 : 20,
            Math.min(compact ? 54 : 40, minSide * 0.21, part.length * 0.12)
          );
          const eb = part.placedEdgeBanding;
          const bandWidth = (t: number) =>
            compact ? (t >= 2 ? 20 : t >= 1 ? 15 : 11) : t >= 2 ? 14 : t >= 1 ? 11 : t >= 0.8 ? 9 : 7;

          const grooveRect = getGrooveRect(part);
          const hingePoints = getHingePoints(part);

          return (
            <g
              key={part.instanceId}
              onClick={(e) => {
                if (!onPartClick) return;
                e.stopPropagation();
                onPartClick(part);
              }}
              onMouseEnter={() => onPartHover?.(part)}
              onMouseLeave={() => onPartHover?.(null)}
              className={onPartClick ? 'cursor-pointer' : undefined}
              opacity={isCutDone ? 0.55 : 1}
            >
              <rect
                x={part.x}
                y={part.y}
                width={part.length}
                height={part.width}
                fill={isCutDone ? '#dcfce7' : part.color}
                stroke={
                  isSelected
                    ? '#d97706'
                    : isCutDone
                      ? '#16a34a'
                      : isHovered
                        ? '#1c1917'
                        : '#334155'
                }
                strokeWidth={isSelected ? '12' : isHovered ? '8' : compact ? '5.5' : '3.5'}
              />

              {/* Arkalık Kanalı (Groove / Lamba) */}
              {grooveRect && (
                <rect
                  x={grooveRect.x}
                  y={grooveRect.y}
                  width={grooveRect.length}
                  height={grooveRect.width}
                  fill="#2563eb"
                  fillOpacity="0.28"
                  stroke="#1d4ed8"
                  strokeWidth={compact ? '4' : '2.5'}
                  strokeDasharray="12 6"
                  pointerEvents="none"
                />
              )}

              {/* Menteşe Delikleri (35mm Tas Menteşe) */}
              {hingePoints.length > 0 && (
                <g pointerEvents="none">
                  {hingePoints.map((pt, i) => (
                    <circle
                      key={i}
                      cx={pt.cx}
                      cy={pt.cy}
                      r={compact ? 22 : 17.5}
                      fill="#f5d0fe"
                      stroke="#9333ea"
                      strokeWidth={compact ? '5' : '3.5'}
                    />
                  ))}
                </g>
              )}

              {/* PVC Edge Banding */}
              {showBanding && (
                <g pointerEvents="none">
                  {eb.top > 0 && (
                    <line
                      x1={part.x + 3}
                      y1={part.y + bandWidth(eb.top) / 2 + 2}
                      x2={part.x + part.length - 3}
                      y2={part.y + bandWidth(eb.top) / 2 + 2}
                      stroke={BAND_STROKE_COLOR[eb.top]}
                      strokeWidth={bandWidth(eb.top)}
                    />
                  )}
                  {eb.bottom > 0 && (
                    <line
                      x1={part.x + 3}
                      y1={part.y + part.width - bandWidth(eb.bottom) / 2 - 2}
                      x2={part.x + part.length - 3}
                      y2={part.y + part.width - bandWidth(eb.bottom) / 2 - 2}
                      stroke={BAND_STROKE_COLOR[eb.bottom]}
                      strokeWidth={bandWidth(eb.bottom)}
                    />
                  )}
                  {eb.left > 0 && (
                    <line
                      x1={part.x + bandWidth(eb.left) / 2 + 2}
                      y1={part.y + 3}
                      x2={part.x + bandWidth(eb.left) / 2 + 2}
                      y2={part.y + part.width - 3}
                      stroke={BAND_STROKE_COLOR[eb.left]}
                      strokeWidth={bandWidth(eb.left)}
                    />
                  )}
                  {eb.right > 0 && (
                    <line
                      x1={part.x + part.length - bandWidth(eb.right) / 2 - 2}
                      y1={part.y + 3}
                      x2={part.x + part.length - bandWidth(eb.right) / 2 - 2}
                      y2={part.y + part.width - 3}
                      stroke={BAND_STROKE_COLOR[eb.right]}
                      strokeWidth={bandWidth(eb.right)}
                    />
                  )}
                </g>
              )}

              {/* Part Labels */}
              <g pointerEvents="none">
                {minSide >= (compact ? 95 : 75) && (
                  <>
                    <text
                      x={part.x + part.length / 2}
                      y={part.y + part.width / 2 - dimFontSize * 0.62}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={isCutDone ? '#15803d' : '#0f172a'}
                      fontSize={codeFontSize}
                      fontWeight="800"
                      fontFamily="Inter, sans-serif"
                    >
                      {isCutDone ? '✓ ' : ''}
                      {part.code}
                      {part.rotated ? ' ↻' : ''}
                      {!compact && part.grain !== 'free' ? (part.rotated ? ' ↕' : ' ↔') : ''}
                    </text>

                    <text
                      x={part.x + part.length / 2}
                      y={part.y + part.width / 2 + dimFontSize * 0.58}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#334155"
                      fontSize={dimFontSize}
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {formatDim(part.length, unit)}×{formatDim(part.width, unit)}
                    </text>

                    {!compact && part.width >= 230 && part.length >= 260 && (
                      <text
                        x={part.x + part.length / 2}
                        y={part.y + part.width / 2 + dimFontSize * 1.75}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#475569"
                        fontSize={Math.max(20, dimFontSize * 0.72)}
                        fontWeight="500"
                      >
                        {part.name.length > 22 ? `${part.name.slice(0, 21)}…` : part.name}
                      </text>
                    )}
                  </>
                )}
              </g>
            </g>
          );
        })}

        {/* Guillotine Cut Lines */}
        {showCuts &&
          sheet.cutLines.map((cut) => {
            if (compact && cut.isTrim) return null;
            const isActive = activeCutStep === cut.step;
            const isPast = activeCutStep !== null && cut.step < activeCutStep;
            const isFuture = activeCutStep !== null && cut.step > activeCutStep;

            if (isFuture) return null;

            return (
              <g key={cut.id} pointerEvents="none">
                <line
                  x1={cut.x1}
                  y1={cut.y1}
                  x2={cut.x2}
                  y2={cut.y2}
                  stroke={
                    isActive
                      ? '#dc2626'
                      : cut.isTrim
                        ? '#a8a29e'
                        : isPast
                          ? '#0284c7'
                          : '#ef4444'
                  }
                  strokeWidth={isActive ? '12' : cut.isTrim ? '3' : compact ? '6' : '4.5'}
                  strokeDasharray={isActive ? '24 12' : cut.isTrim ? '10 10' : '14 8'}
                  opacity={isActive ? 1 : cut.isTrim ? 0.65 : 0.72}
                />
                {isActive && (
                  <g>
                    <rect
                      x={(cut.x1 + cut.x2) / 2 - 90}
                      y={(cut.y1 + cut.y2) / 2 - 34}
                      width="180"
                      height="64"
                      rx="14"
                      fill="#dc2626"
                    />
                    <text
                      x={(cut.x1 + cut.x2) / 2}
                      y={(cut.y1 + cut.y2) / 2 + 4}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#ffffff"
                      fontSize="38"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      K{cut.step}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
      </g>
    </svg>
  );
};

export const SheetVisualizer: React.FC<SheetVisualizerProps> = ({
  sheets,
  groupedSheets,
  unit,
  viewMode,
  onChangeViewMode,
  selectedPartId,
  onSelectPart,
  cutDoneIds,
  onToggleCutDone,
  onSaveRemnantToStock,
}) => {
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [gridCols, setGridCols] = useState<1 | 2 | 3>(2);
  const [groupIdentical, setGroupIdentical] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [showCuts, setShowCuts] = useState(true);
  const [showBanding, setShowBanding] = useState(true);
  const [showWasteLabels, setShowWasteLabels] = useState(true);
  const [checkMode, setCheckMode] = useState(false);
  const [showCutListTable, setShowCutListTable] = useState(true);
  const [hoveredPart, setHoveredPart] = useState<PlacedPart | null>(null);

  const [activeCutStep, setActiveCutStep] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const safeIdx = Math.min(activeSheetIdx, Math.max(0, sheets.length - 1));
  const sheet = sheets[safeIdx];

  useEffect(() => {
    setActiveCutStep(null);
    setIsPlaying(false);
  }, [safeIdx, sheets.length, viewMode]);

  useEffect(() => {
    if (!isPlaying || !sheet) return;
    const total = sheet.cutLines.length;
    if (total === 0) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setActiveCutStep((prev) => {
        if (prev === null) return 1;
        if (prev >= total) {
          setIsPlaying(false);
          return total;
        }
        return prev + 1;
      });
    }, 1250);
    return () => window.clearInterval(timer);
  }, [isPlaying, sheet]);

  if (!sheet) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white py-20 text-center">
        <Scissors className="h-10 w-10 text-stone-300 mb-3" />
        <h3 className="text-sm font-bold text-stone-700">Henüz Kesim Planı Oluşmadı</h3>
        <p className="mt-1 max-w-sm text-xs text-stone-500">
          Sol taraftan parça ölçülerini girdiğinizde minimum fireli giyotin kesim şeması burada
          otomatik çizilecektir.
        </p>
      </div>
    );
  }

  const hasDuplicateSheets = groupedSheets.length < sheets.length;

  // GRID VIEW: Show ALL sheets simultaneously (with optional identical-sheet grouping!)
  if (viewMode === 'grid') {
    const gridClass =
      gridCols === 1
        ? 'grid-cols-1'
        : gridCols === 3
          ? 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-3'
          : 'grid-cols-1 md:grid-cols-2';

    const itemsToRender =
      groupIdentical && hasDuplicateSheets
        ? groupedSheets.map((g) => ({
            key: g.groupId,
            sheet: g.representative,
            targetIdx: g.allSheetArrayIndices[0],
            count: g.count,
            sheetNumbers: g.sheetIndices,
          }))
        : sheets.map((s, idx) => ({
            key: s.id,
            sheet: s,
            targetIdx: idx,
            count: 1,
            sheetNumbers: [s.sheetIndex],
          }));

    return (
      <div className="space-y-3">
        {/* Top Controls for All-Sheets Grid */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-stone-900">
              {groupIdentical && hasDuplicateSheets
                ? `${groupedSheets.length} Farklı Plan (Toplam ${sheets.length} Tabaka)`
                : `Toplam ${sheets.length} Tabaka`}
            </span>
            {hasDuplicateSheets && (
              <button
                type="button"
                onClick={() => setGroupIdentical((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                  groupIdentical
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-stone-200 bg-white text-stone-600'
                }`}
              >
                <Layers className="h-3 w-3" />
                {groupIdentical ? 'Aynılar Gruplu' : 'Tümünü Ayır'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => downloadDXFFile(sheets, `tum-tabakalar-cnc.dxf`)}
              title="Tüm tabakaları CNC/AutoCAD DXF olarak indir"
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-900 hover:text-white transition"
            >
              <Download className="h-3 w-3" />
              Tümünü DXF
            </button>

            <button
              type="button"
              onClick={() => setShowCuts((v) => !v)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                showCuts
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-stone-200 bg-white text-stone-500'
              }`}
            >
              Kesim Çizgisi
            </button>
            <button
              type="button"
              onClick={() => setShowBanding((v) => !v)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                showBanding
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-stone-200 bg-white text-stone-500'
              }`}
            >
              PVC Bant
            </button>

            <div className="hidden md:block mx-0.5 h-4 w-px bg-stone-200" />

            <div className="hidden md:flex items-center rounded-lg border border-stone-200 bg-stone-100 p-0.5">
              <button
                type="button"
                onClick={() => setGridCols(1)}
                title="Tek sütun (Büyük)"
                className={`rounded p-1 transition ${
                  gridCols === 1 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                <Square className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setGridCols(2)}
                title="2'li yan yana görünüm"
                className={`rounded p-1 transition ${
                  gridCols === 2 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setGridCols(3)}
                title="3'lü çoklu görünüm"
                className={`rounded p-1 transition ${
                  gridCols === 3 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                <Grid3x3 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* All Sheets Grid */}
        <div className={`grid gap-3 ${gridClass}`}>
          {itemsToRender.map(({ key, sheet: s, targetIdx, count, sheetNumbers }) => {
            const doneCount = s.placedParts.filter((p) => cutDoneIds.has(p.instanceId)).length;
            const usableCount = s.wasteRects.filter((w) => w.isUsable).length;
            return (
              <div
                key={key}
                onClick={() => {
                  setActiveSheetIdx(targetIdx);
                  onChangeViewMode('detail');
                }}
                className="group cursor-pointer rounded-xl border border-stone-200 bg-white shadow-xs transition hover:border-amber-500 hover:shadow-md overflow-hidden flex flex-col"
              >
                <div className="flex items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/80 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3.5 w-3.5 rounded-xs border border-black/20 shrink-0"
                      style={{ backgroundColor: s.materialColor }}
                    />
                    <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                      {count > 1 && (
                        <span className="rounded bg-amber-500 px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-stone-950">
                          ×{count} AYNI
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-stone-900">
                        {s.isRemnant
                          ? `Artık #${s.sheetIndex}`
                          : count > 1
                            ? `Tabaka #${sheetNumbers.join(', #')}`
                            : `Tabaka #${s.sheetIndex}`}
                      </span>
                      <span className="truncate text-[11px] font-medium text-stone-600">
                        {s.materialName}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono-num text-[11px] font-bold shrink-0 ${
                      s.efficiencyPercent >= 80
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.efficiencyPercent >= 60
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    %{formatNumber(s.efficiencyPercent, 1)}
                  </span>
                </div>

                <div className="bg-[#f8f7f4] p-2.5 flex-1 flex items-center justify-center">
                  <SheetSVG
                    sheet={s}
                    unit={unit}
                    compact={gridCols !== 1}
                    showCuts={showCuts}
                    showBanding={showBanding}
                    showWasteLabels={showWasteLabels}
                    selectedPartId={selectedPartId}
                    activeCutStep={null}
                    cutDoneIds={cutDoneIds}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-stone-100 bg-white px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5 text-stone-600 font-mono-num">
                    <span>{s.placedParts.length} parça</span>
                    <span>•</span>
                    <span>{s.fenceChanges} ayar</span>
                    {s.fenceReturns === 0 && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        0 dönüş
                      </span>
                    )}
                    {doneCount > 0 && (
                      <span className="font-semibold text-emerald-700">
                        • {doneCount}/{s.placedParts.length} ✓
                      </span>
                    )}
                    {usableCount > 0 && (
                      <span className="hidden sm:inline rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        +{usableCount} artık
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadDXFFile([s], `tabaka-${s.sheetIndex}-${s.materialName}.dxf`);
                      }}
                      title="Bu tabakayı CNC DXF indir"
                      className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 hover:bg-stone-900 hover:text-white"
                    >
                      DXF
                    </button>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 group-hover:text-amber-900">
                      <Maximize2 className="h-3 w-3" />
                      Kesim Sırası
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // DETAIL VIEW: Single Sheet Full Interactive Blueprint + Part-Named Step-by-Step Saw Player
  const activeCut =
    activeCutStep !== null ? sheet.cutLines.find((c) => c.step === activeCutStep) || null : null;
  const usableRemnants = sheet.wasteRects.filter((w) => w.isUsable);
  const sheetDoneCount = sheet.placedParts.filter((p) => cutDoneIds.has(p.instanceId)).length;

  return (
    <div className="rounded-xl border border-stone-200 bg-white shadow-xs overflow-hidden flex flex-col">
      {/* Sheet Tabs Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-2.5 sm:px-3 py-2">
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1 pb-0.5">
          {sheets.map((s, idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition shrink-0 ${
                  isActive
                    ? 'border-stone-900 bg-stone-900 text-white shadow-xs'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-amber-400'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-xs border border-black/20 shrink-0"
                  style={{ backgroundColor: s.materialColor }}
                />
                <div className="leading-tight">
                  <div className="text-[11px] font-bold flex items-center gap-1">
                    <span>
                      {s.isRemnant ? `Artık #${s.sheetIndex}` : `Tabaka #${s.sheetIndex}`}
                    </span>
                    <span
                      className={`rounded px-1 py-0.2 font-mono-num text-[10px] ${
                        isActive
                          ? 'bg-amber-400 text-stone-950'
                          : s.efficiencyPercent >= 80
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      %{formatNumber(s.efficiencyPercent, 1)}
                    </span>
                  </div>
                  <div
                    className={`text-[9px] truncate max-w-[120px] ${
                      isActive ? 'text-stone-300' : 'text-stone-400'
                    }`}
                  >
                    {s.materialName}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onChangeViewMode('grid')}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 shrink-0"
        >
          <Grid2x2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Tümünü Gör ({sheets.length})</span>
          <span className="sm:hidden">Tümü ({sheets.length})</span>
        </button>
      </div>

      {/* Sheet Meta & Layer/Zoom Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-white px-3.5 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-bold text-stone-900">{sheet.materialName}</span>
          <span className="font-mono-num text-stone-600">
            Brüt: <strong>{formatDim(sheet.sheetLength, unit)}×{formatDim(sheet.sheetWidth, unit)}</strong>
          </span>
          <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-stone-700">
            Siper: {sheet.fenceChanges} ayar
          </span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono-num text-[11px] font-bold ${
              sheet.fenceReturns === 0
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {sheet.fenceReturns === 0 ? '✓ 0 geri dönüş' : `${sheet.fenceReturns} geri dönüş`}
          </span>
          <span className="hidden 2xl:inline-block rounded bg-stone-50 border border-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
            {sheet.strategyUsed}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => downloadDXFFile([sheet], `tabaka-${sheet.sheetIndex}-${sheet.materialName}.dxf`)}
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-900 hover:text-white transition"
            title="Bu tabakayı CNC / AutoCAD 1:1 mm DXF olarak indir"
          >
            <Download className="h-3 w-3" />
            DXF İndir
          </button>

          <button
            type="button"
            onClick={() => setCheckMode((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
              checkMode
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:border-emerald-400'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              Kesildi {sheetDoneCount > 0 ? `(${sheetDoneCount}/${sheet.placedParts.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCuts((v) => !v)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              showCuts
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-stone-200 bg-white text-stone-500'
            }`}
          >
            Kesim Çizgisi
          </button>
          <button
            type="button"
            onClick={() => setShowBanding((v) => !v)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              showBanding
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-stone-200 bg-white text-stone-500'
            }`}
          >
            PVC Bant
          </button>
          <button
            type="button"
            onClick={() => setShowWasteLabels((v) => !v)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              showWasteLabels
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-stone-200 bg-white text-stone-500'
            }`}
          >
            Fire
          </button>

          <div className="mx-0.5 h-4 w-px bg-stone-200" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.2) * 10) / 10))}
            className="rounded-md border border-stone-200 bg-white p-1 text-stone-600 hover:bg-stone-100"
            title="Uzaklaştır"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-9 text-center font-mono-num text-[11px] font-semibold text-stone-600">
            %{Math.round(zoom * 100)}
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Math.round((z + 0.2) * 10) / 10))}
            className="rounded-md border border-stone-200 bg-white p-1 text-stone-600 hover:bg-stone-100"
            title="Yakınlaştır"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="rounded-md border border-stone-200 bg-white p-1 text-stone-600 hover:bg-stone-100"
              title="Sıfırla"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative overflow-auto bg-[#f8f7f4] p-2 sm:p-4 min-h-[240px] sm:min-h-[360px] max-h-[560px]">
        {checkMode && (
          <div className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-center text-xs font-medium text-emerald-800">
            Atölye Takip Modu Açık: Kestiğiniz parçanın üzerine tıklayarak <strong>✓ Kesildi</strong> işaretleyin.
          </div>
        )}
        <div
          style={{
            width: `${zoom * 100}%`,
            minWidth: zoom > 1 ? `${Math.round(zoom * 540)}px` : undefined,
            transition: 'width 150ms ease',
          }}
          className="mx-auto md:min-w-[540px] drop-shadow-xs"
        >
          <SheetSVG
            sheet={sheet}
            unit={unit}
            compact={false}
            showCuts={showCuts}
            showBanding={showBanding}
            showWasteLabels={showWasteLabels}
            selectedPartId={selectedPartId}
            hoveredPartId={hoveredPart?.instanceId}
            activeCutStep={activeCutStep}
            cutDoneIds={cutDoneIds}
            onPartClick={(part) => {
              if (checkMode) {
                onToggleCutDone(part.instanceId);
              } else {
                onSelectPart(selectedPartId === part.partId ? null : part.partId);
              }
            }}
            onPartHover={setHoveredPart}
          />
        </div>

        {/* Floating Hover Inspector Pill */}
        {hoveredPart && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-xl border border-stone-200 bg-stone-900/95 px-3.5 py-2 text-xs text-white shadow-lg">
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-stone-950">
                {hoveredPart.code}
              </span>
              <span className="font-semibold">{hoveredPart.name}</span>
              {hoveredPart.rotated && (
                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                  90° Döndürüldü
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 font-mono-num text-[11px] text-stone-300">
              <span>
                Kesim:{' '}
                <strong className="text-white">
                  {formatDim(hoveredPart.cutLength, unit)}×{formatDim(hoveredPart.cutWidth, unit)}
                </strong>
              </span>
              {(hoveredPart.netLength !== hoveredPart.cutLength ||
                hoveredPart.netWidth !== hoveredPart.cutWidth) && (
                <span>
                  Net:{' '}
                  <strong className="text-amber-300">
                    {formatDim(hoveredPart.netLength, unit)}×{formatDim(hoveredPart.netWidth, unit)}
                  </strong>
                </span>
              )}
              <span>Bant: {formatEdgeBandingShort(hoveredPart.edgeBanding)}</span>
              {hoveredPart.groove && hoveredPart.groove.side !== 'none' && (
                <span className="text-sky-300">
                  Kanal: {sideLabelTR(hoveredPart.groove.side)} ({hoveredPart.groove.offsetMm}mm /{' '}
                  {hoveredPart.groove.widthMm}×{hoveredPart.groove.depthMm})
                </span>
              )}
              {hoveredPart.hinge && hoveredPart.hinge.side !== 'none' && hoveredPart.hinge.count > 0 && (
                <span className="text-fuchsia-300">
                  Menteşe: {sideLabelTR(hoveredPart.hinge.side)} ({hoveredPart.hinge.count} adet)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Step-by-Step Saw Cut Sequence Player Bar */}
      <div className="border-t border-stone-200 bg-stone-50 px-4 py-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Scissors className="h-4 w-4 text-red-600 shrink-0" />
            <span className="text-xs font-bold text-stone-800">Kesim Sırası:</span>

            <button
              type="button"
              onClick={() => {
                if (activeCutStep === null) {
                  setActiveCutStep(1);
                  setIsPlaying(true);
                } else if (isPlaying) {
                  setIsPlaying(false);
                } else {
                  if (activeCutStep >= sheet.cutLines.length) setActiveCutStep(1);
                  setIsPlaying(true);
                }
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-stone-900 px-2.5 text-[11px] font-semibold text-white hover:bg-stone-800"
            >
              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{isPlaying ? 'Duraklat' : 'Oynat'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveCutStep((prev) =>
                  prev === null ? sheet.cutLines.length : Math.max(1, prev - 1)
                );
              }}
              className="rounded-md border border-stone-200 bg-white p-1 text-stone-700 hover:bg-stone-100"
              title="Önceki kesim"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <span className="min-w-[68px] text-center font-mono-num text-[11px] font-bold text-stone-700">
              {activeCutStep === null
                ? `Tümü (${sheet.cutLines.length})`
                : `${activeCutStep} / ${sheet.cutLines.length}`}
            </span>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveCutStep((prev) =>
                  prev === null ? 1 : Math.min(sheet.cutLines.length, prev + 1)
                );
              }}
              className="rounded-md border border-stone-200 bg-white p-1 text-stone-700 hover:bg-stone-100"
              title="Sonraki kesim"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            {activeCutStep !== null && (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveCutStep(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
              >
                <Eye className="h-3 w-3" />
                Tümü
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCutListTable((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
          >
            <ListOrdered className="h-3.5 w-3.5 text-amber-600" />
            <span>Kesim Listesi ({sheet.cutLines.length})</span>
            {showCutListTable ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>

        {/* Active Cut Callout Banner with Exact Part Names */}
        {activeCut && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-950">
            <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-white">
              K{activeCut.step}
            </span>
            <span>{activeCut.label}</span>
          </div>
        )}

        {/* Clickable Part-Named Cut Sequence Table */}
        {showCutListTable && (
          <div className="max-h-56 overflow-y-auto rounded-lg border border-stone-200 bg-white">
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 bg-stone-100 text-[10px] font-bold uppercase text-stone-500">
                <tr>
                  <th className="py-1.5 px-1.5 sm:px-2 w-9 sm:w-10">Adım</th>
                  <th className="py-1.5 px-1.5 sm:px-2 w-12 sm:w-16">Yön</th>
                  <th className="py-1.5 px-1.5 sm:px-2 w-16 sm:w-20 text-right">Siper</th>
                  <th className="py-1.5 px-1.5 sm:px-2">Hangi Parça / İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {sheet.cutLines.map((c) => {
                  const isCurrent = activeCutStep === c.step;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => {
                        setIsPlaying(false);
                        setActiveCutStep(isCurrent ? null : c.step);
                      }}
                      className={`cursor-pointer transition ${
                        isCurrent ? 'bg-red-50 font-bold text-red-950' : 'hover:bg-amber-50/50'
                      }`}
                    >
                      <td className="py-1.5 px-1.5 sm:px-2 font-mono-num font-bold align-top">
                        <span
                          className={`rounded px-1 sm:px-1.5 py-0.5 text-[10px] ${
                            isCurrent
                              ? 'bg-red-600 text-white'
                              : c.isTrim
                                ? 'bg-stone-200 text-stone-600'
                                : 'bg-stone-900 text-amber-300'
                          }`}
                        >
                          K{c.step}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 sm:px-2 text-stone-600 whitespace-nowrap align-top text-[10px] sm:text-[11px]">
                        {c.isTrim ? 'Traş' : c.orientation === 'H' ? 'Boy ↔' : 'En ↕'}
                      </td>
                      <td className="py-1.5 px-1.5 sm:px-2 text-right font-mono-num font-bold text-stone-900 whitespace-nowrap align-top">
                        <div>
                          {formatDim(c.cutOffset, unit)} {unit}
                        </div>
                        {!c.isTrim && c.sameFenceAsPrev && (
                          <div className="font-sans text-[9px] font-bold text-emerald-700">
                            ↳ Ayarı bozma
                          </div>
                        )}
                        {!c.isTrim && !c.sameFenceAsPrev && (c.fenceGroupSize || 1) > 1 && (
                          <div className="font-sans text-[9px] font-bold text-amber-700">
                            🔒 ×{c.fenceGroupSize} aynı ayar
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-1.5 sm:px-2 text-stone-800 leading-snug align-top">
                        {c.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Usable Remnants Quick-Save to Persistent Warehouse */}
        {usableRemnants.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-200/80 pt-2">
            <span className="text-[11px] font-semibold text-emerald-800">
              Kullanılabilir artıklar:
            </span>
            {usableRemnants.map((rem) => (
              <button
                key={rem.id}
                type="button"
                onClick={() => onSaveRemnantToStock(sheet, rem)}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-emerald-800 hover:bg-emerald-600 hover:text-white transition"
              >
                <PlusCircle className="h-3 w-3" />
                {formatDim(rem.length, unit)}×{formatDim(rem.width, unit)} {unit} — Depoya Kaydet
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
