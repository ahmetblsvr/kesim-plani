import {
  AlternativePlanOption,
  CutLine,
  CutPriority,
  GrainDirection,
  GroupedSheetPlan,
  GrooveSpec,
  HingeSpec,
  MaterialGroup,
  MaterialOptimizationSummary,
  OptimizationResult,
  OptimizationSettings,
  PartItem,
  PlacedPart,
  PlanModeId,
  ProjectData,
  RemnantStock,
  SheetPlan,
  TrimSettings,
  UnplacedPart,
  WasteRect,
} from '../types/cutting';
import {
  calculateEdgeBandingSummary,
  getCutDimensions,
  rotateEdgeBandingCW,
  rotateGrooveCW,
  rotateHingeCW,
  round1,
} from '../utils/calculations';

const EPS = 1e-4;

const PART_PALETTE = [
  '#dbeafe', // sky-blue
  '#fef3c7', // warm amber
  '#dcfce7', // mint green
  '#fce7f3', // rose
  '#e0e7ff', // indigo
  '#ffedd5', // peach
  '#ccfbf1', // teal
  '#f3e8ff', // lavender
  '#ecfccb', // lime
  '#fae8ff', // fuchsia
  '#cffafe', // cyan
  '#fee2e2', // soft red
];

interface ExpandedPiece {
  instanceId: string;
  partId: string;
  code: string;
  name: string;
  netLength: number;
  netWidth: number;
  cutLength: number;
  cutWidth: number;
  grain: GrainDirection;
  edgeBanding: PartItem['edgeBanding'];
  groove?: GrooveSpec;
  hinge?: HingeSpec;
  color: string;
  area: number;
}

interface StockContainer {
  length: number;
  width: number;
  trim: TrimSettings;
  isRemnant: boolean;
  remnantNote?: string;
}

interface FreeNode {
  id: string;
  x: number;
  y: number;
  length: number;
  width: number;
  stage: number;
}

interface InternalCut {
  orientation: 'H' | 'V';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  blockX: number;
  blockY: number;
  blockLength: number;
  blockWidth: number;
  cutOffset: number;
  length: number;
  stage: number;
  isTrim?: boolean;
  trimEdge?: 'top' | 'bottom' | 'left' | 'right';
}

interface OpenSheet {
  container: StockContainer;
  usableX: number;
  usableY: number;
  usableLength: number;
  usableWidth: number;
  freeNodes: FreeNode[];
  placedParts: PlacedPart[];
  cuts: InternalCut[];
}

type PlacementHeuristic = 'BSSF' | 'BLSF' | 'BAF' | 'TOP_LEFT' | 'BL_HORIZONTAL' | 'BL_VERTICAL';
type SplitRule = 'SLA' | 'LLA' | 'HORIZONTAL' | 'VERTICAL';
type SortMode =
  | 'AREA_DESC'
  | 'MAX_SIDE_DESC'
  | 'LENGTH_DESC'
  | 'WIDTH_DESC'
  | 'PERIMETER_DESC'
  | 'GROUP_WIDTH_DESC'
  | 'GROUP_LENGTH_DESC'
  | 'MIN_SIDE_DESC';

function getAllowedOrientations(
  piece: ExpandedPiece
): Array<{ length: number; width: number; rotated: boolean }> {
  if (piece.grain === 'length') {
    return [{ length: piece.cutLength, width: piece.cutWidth, rotated: false }];
  }
  if (piece.grain === 'width') {
    return [{ length: piece.cutWidth, width: piece.cutLength, rotated: true }];
  }
  if (Math.abs(piece.cutLength - piece.cutWidth) < EPS) {
    return [{ length: piece.cutLength, width: piece.cutWidth, rotated: false }];
  }
  return [
    { length: piece.cutLength, width: piece.cutWidth, rotated: false },
    { length: piece.cutWidth, width: piece.cutLength, rotated: true },
  ];
}

function canPieceFitInBounds(piece: ExpandedPiece, boundL: number, boundW: number): boolean {
  return getAllowedOrientations(piece).some(
    (o) => o.length <= boundL + EPS && o.width <= boundW + EPS
  );
}

function createOpenSheet(container: StockContainer, kerf: number): OpenSheet {
  const { trim } = container;
  const usableX = round1(trim.left);
  const usableY = round1(trim.top);
  const usableLength = round1(container.length - trim.left - trim.right);
  const usableWidth = round1(container.width - trim.top - trim.bottom);

  const cuts: InternalCut[] = [];
  if (trim.top > EPS) {
    cuts.push({
      orientation: 'H',
      x1: 0,
      y1: trim.top,
      x2: container.length,
      y2: trim.top,
      blockX: 0,
      blockY: 0,
      blockLength: container.length,
      blockWidth: container.width,
      cutOffset: trim.top,
      length: container.length,
      stage: 0,
      isTrim: true,
      trimEdge: 'top',
    });
  }
  if (trim.bottom > EPS) {
    const y = round1(container.width - trim.bottom);
    cuts.push({
      orientation: 'H',
      x1: 0,
      y1: y,
      x2: container.length,
      y2: y,
      blockX: 0,
      blockY: trim.top,
      blockLength: container.length,
      blockWidth: round1(container.width - trim.top),
      cutOffset: trim.bottom,
      length: container.length,
      stage: 0,
      isTrim: true,
      trimEdge: 'bottom',
    });
  }
  if (trim.left > EPS) {
    cuts.push({
      orientation: 'V',
      x1: trim.left,
      y1: usableY,
      x2: trim.left,
      y2: round1(usableY + usableWidth),
      blockX: 0,
      blockY: usableY,
      blockLength: container.length,
      blockWidth: usableWidth,
      cutOffset: trim.left,
      length: usableWidth,
      stage: 0,
      isTrim: true,
      trimEdge: 'left',
    });
  }
  if (trim.right > EPS) {
    const x = round1(container.length - trim.right);
    cuts.push({
      orientation: 'V',
      x1: x,
      y1: usableY,
      x2: x,
      y2: round1(usableY + usableWidth),
      blockX: trim.left,
      blockY: usableY,
      blockLength: round1(container.length - trim.left),
      blockWidth: usableWidth,
      cutOffset: trim.right,
      length: usableWidth,
      stage: 0,
      isTrim: true,
      trimEdge: 'right',
    });
  }

  void kerf;

  return {
    container,
    usableX,
    usableY,
    usableLength,
    usableWidth,
    freeNodes: [
      {
        id: 'root',
        x: usableX,
        y: usableY,
        length: usableLength,
        width: usableWidth,
        stage: 1,
      },
    ],
    placedParts: [],
    cuts,
  };
}

function scoreFreeNode(
  node: FreeNode,
  pw: number,
  ph: number,
  heuristic: PlacementHeuristic
): [number, number] {
  const remX = node.length - pw;
  const remY = node.width - ph;
  const shortSide = Math.min(remX, remY);
  const longSide = Math.max(remX, remY);
  const areaFit = node.length * node.width - pw * ph;
  const exactEdgeBonus = (remX < EPS ? -50000 : 0) + (remY < EPS ? -50000 : 0);

  switch (heuristic) {
    case 'BSSF':
      return [shortSide + exactEdgeBonus * 0.001, longSide];
    case 'BLSF':
      return [longSide + exactEdgeBonus * 0.001, shortSide];
    case 'BAF':
      return [areaFit + exactEdgeBonus, shortSide];
    case 'TOP_LEFT':
      return [node.y * 10000 + node.x, shortSide];
    case 'BL_HORIZONTAL':
      // Prefers laying pieces horizontally (shorter Y height) to form clean horizontal strips
      return [node.y * 10000 + ph * 10 + node.x * 0.01, shortSide];
    case 'BL_VERTICAL':
      // Prefers laying pieces vertically (narrower X width) to form clean vertical strips
      return [node.x * 10000 + pw * 10 + node.y * 0.01, shortSide];
  }
}

function chooseSplitDirection(
  node: FreeNode,
  pw: number,
  ph: number,
  splitRule: SplitRule,
  cutPriority: CutPriority
): 'H' | 'V' {
  if (node.stage === 1) {
    if (cutPriority === 'horizontal_first') return 'H';
    if (cutPriority === 'vertical_first') return 'V';
  }

  if (splitRule === 'HORIZONTAL') return 'H';
  if (splitRule === 'VERTICAL') return 'V';

  const remX = node.length - pw;
  const remY = node.width - ph;

  return splitRule === 'SLA' ? (remX <= remY ? 'H' : 'V') : remX > remY ? 'H' : 'V';
}

function placeIntoNode(
  sheet: OpenSheet,
  nodeIndex: number,
  piece: ExpandedPiece,
  pw: number,
  ph: number,
  rotated: boolean,
  kerf: number,
  splitRule: SplitRule,
  cutPriority: CutPriority
): void {
  const node = sheet.freeNodes[nodeIndex];
  sheet.freeNodes.splice(nodeIndex, 1);

  const placedPart: PlacedPart = {
    instanceId: piece.instanceId,
    partId: piece.partId,
    code: piece.code,
    name: piece.name,
    x: round1(node.x),
    y: round1(node.y),
    length: round1(pw),
    width: round1(ph),
    netLength: piece.netLength,
    netWidth: piece.netWidth,
    cutLength: piece.cutLength,
    cutWidth: piece.cutWidth,
    rotated,
    grain: piece.grain,
    edgeBanding: piece.edgeBanding,
    placedEdgeBanding: rotated ? rotateEdgeBandingCW(piece.edgeBanding) : { ...piece.edgeBanding },
    groove: piece.groove,
    placedGroove: rotated ? rotateGrooveCW(piece.groove) : piece.groove ? { ...piece.groove } : undefined,
    hinge: piece.hinge,
    placedHinge: rotated ? rotateHingeCW(piece.hinge) : piece.hinge ? { ...piece.hinge } : undefined,
    color: piece.color,
  };
  sheet.placedParts.push(placedPart);

  const needH = node.width - ph > EPS;
  const needV = node.length - pw > EPS;
  if (!needH && !needV) return;

  const splitDir =
    needH && needV
      ? chooseSplitDirection(node, pw, ph, splitRule, cutPriority)
      : needH
        ? 'H'
        : 'V';

  if (splitDir === 'H') {
    if (needH) {
      const cutY = round1(node.y + ph);
      sheet.cuts.push({
        orientation: 'H',
        x1: round1(node.x),
        y1: cutY,
        x2: round1(node.x + node.length),
        y2: cutY,
        blockX: round1(node.x),
        blockY: round1(node.y),
        blockLength: round1(node.length),
        blockWidth: round1(node.width),
        cutOffset: round1(ph),
        length: round1(node.length),
        stage: node.stage,
      });

      const bottomH = round1(node.width - ph - kerf);
      if (bottomH > EPS) {
        sheet.freeNodes.push({
          id: `${node.id}-B`,
          x: round1(node.x),
          y: round1(node.y + ph + kerf),
          length: round1(node.length),
          width: bottomH,
          stage: node.stage + 1,
        });
      }
    }

    if (needV) {
      const cutX = round1(node.x + pw);
      sheet.cuts.push({
        orientation: 'V',
        x1: cutX,
        y1: round1(node.y),
        x2: cutX,
        y2: round1(node.y + ph),
        blockX: round1(node.x),
        blockY: round1(node.y),
        blockLength: round1(node.length),
        blockWidth: round1(ph),
        cutOffset: round1(pw),
        length: round1(ph),
        stage: needH ? node.stage + 1 : node.stage,
      });

      const rightL = round1(node.length - pw - kerf);
      if (rightL > EPS) {
        sheet.freeNodes.push({
          id: `${node.id}-R`,
          x: round1(node.x + pw + kerf),
          y: round1(node.y),
          length: rightL,
          width: round1(ph),
          stage: node.stage + (needH ? 2 : 1),
        });
      }
    }
  } else {
    if (needV) {
      const cutX = round1(node.x + pw);
      sheet.cuts.push({
        orientation: 'V',
        x1: cutX,
        y1: round1(node.y),
        x2: cutX,
        y2: round1(node.y + node.width),
        blockX: round1(node.x),
        blockY: round1(node.y),
        blockLength: round1(node.length),
        blockWidth: round1(node.width),
        cutOffset: round1(pw),
        length: round1(node.width),
        stage: node.stage,
      });

      const rightL = round1(node.length - pw - kerf);
      if (rightL > EPS) {
        sheet.freeNodes.push({
          id: `${node.id}-R`,
          x: round1(node.x + pw + kerf),
          y: round1(node.y),
          length: rightL,
          width: round1(node.width),
          stage: node.stage + 1,
        });
      }
    }

    if (needH) {
      const cutY = round1(node.y + ph);
      sheet.cuts.push({
        orientation: 'H',
        x1: round1(node.x),
        y1: cutY,
        x2: round1(node.x + pw),
        y2: cutY,
        blockX: round1(node.x),
        blockY: round1(node.y),
        blockLength: round1(pw),
        blockWidth: round1(node.width),
        cutOffset: round1(ph),
        length: round1(pw),
        stage: needV ? node.stage + 1 : node.stage,
      });

      const bottomH = round1(node.width - ph - kerf);
      if (bottomH > EPS) {
        sheet.freeNodes.push({
          id: `${node.id}-B`,
          x: round1(node.x),
          y: round1(node.y + ph + kerf),
          length: round1(pw),
          width: bottomH,
          stage: node.stage + (needV ? 2 : 1),
        });
      }
    }
  }
}

function sortPieces(pieces: ExpandedPiece[], mode: SortMode): ExpandedPiece[] {
  const arr = [...pieces];
  arr.sort((a, b) => {
    switch (mode) {
      case 'AREA_DESC':
        return b.area - a.area || Math.max(b.cutLength, b.cutWidth) - Math.max(a.cutLength, a.cutWidth);
      case 'MAX_SIDE_DESC':
        return Math.max(b.cutLength, b.cutWidth) - Math.max(a.cutLength, a.cutWidth) || b.area - a.area;
      case 'LENGTH_DESC':
        return b.cutLength - a.cutLength || b.cutWidth - a.cutWidth;
      case 'WIDTH_DESC':
        return b.cutWidth - a.cutWidth || b.cutLength - a.cutLength;
      case 'PERIMETER_DESC':
        return b.cutLength + b.cutWidth - (a.cutLength + a.cutWidth) || b.area - a.area;
      case 'GROUP_WIDTH_DESC': {
        const diffW = b.cutWidth - a.cutWidth;
        if (Math.abs(diffW) > EPS) return diffW;
        return b.cutLength - a.cutLength;
      }
      case 'GROUP_LENGTH_DESC': {
        const diffL = b.cutLength - a.cutLength;
        if (Math.abs(diffL) > EPS) return diffL;
        return b.cutWidth - a.cutWidth;
      }
      case 'MIN_SIDE_DESC':
        return Math.min(b.cutLength, b.cutWidth) - Math.min(a.cutLength, a.cutWidth) || b.area - a.area;
    }
  });
  return arr;
}

function runGuillotinePacker(
  orderedPieces: ExpandedPiece[],
  remnantPool: StockContainer[],
  fullSheetTemplate: StockContainer,
  kerf: number,
  heuristic: PlacementHeuristic,
  splitRule: SplitRule,
  cutPriority: CutPriority,
  bestFitAcrossSheets: boolean
): OpenSheet[] {
  const openSheets: OpenSheet[] = [];
  const availableRemnants = [...remnantPool];

  for (const piece of orderedPieces) {
    const orientations = getAllowedOrientations(piece);
    let bestSheetIdx = -1;
    let bestNodeIdx = -1;
    let bestOrient: { length: number; width: number; rotated: boolean } | null = null;
    let bestScore: [number, number] = [Infinity, Infinity];

    for (let sIdx = 0; sIdx < openSheets.length; sIdx++) {
      const sheet = openSheets[sIdx];
      for (let nIdx = 0; nIdx < sheet.freeNodes.length; nIdx++) {
        const node = sheet.freeNodes[nIdx];
        for (const orient of orientations) {
          if (orient.length <= node.length + EPS && orient.width <= node.width + EPS) {
            const sc = scoreFreeNode(node, orient.length, orient.width, heuristic);
            if (
              sc[0] < bestScore[0] - EPS ||
              (Math.abs(sc[0] - bestScore[0]) <= EPS && sc[1] < bestScore[1])
            ) {
              bestScore = sc;
              bestSheetIdx = sIdx;
              bestNodeIdx = nIdx;
              bestOrient = orient;
            }
          }
        }
      }
      if (!bestFitAcrossSheets && bestSheetIdx !== -1) break;
    }

    if (bestSheetIdx !== -1 && bestOrient) {
      placeIntoNode(
        openSheets[bestSheetIdx],
        bestNodeIdx,
        piece,
        bestOrient.length,
        bestOrient.width,
        bestOrient.rotated,
        kerf,
        splitRule,
        cutPriority
      );
      continue;
    }

    let openedContainer: StockContainer | null = null;
    let chosenRemnantIdx = -1;
    let smallestRemnantArea = Infinity;

    for (let rIdx = 0; rIdx < availableRemnants.length; rIdx++) {
      const rem = availableRemnants[rIdx];
      const remUsableL = rem.length - rem.trim.left - rem.trim.right;
      const remUsableW = rem.width - rem.trim.top - rem.trim.bottom;
      if (canPieceFitInBounds(piece, remUsableL, remUsableW)) {
        const area = rem.length * rem.width;
        if (area < smallestRemnantArea) {
          smallestRemnantArea = area;
          chosenRemnantIdx = rIdx;
        }
      }
    }

    if (chosenRemnantIdx !== -1) {
      openedContainer = availableRemnants.splice(chosenRemnantIdx, 1)[0];
    } else {
      openedContainer = fullSheetTemplate;
    }

    const newSheet = createOpenSheet(openedContainer, kerf);
    let initOrient = orientations[0];
    let initScore: [number, number] = [Infinity, Infinity];
    for (const orient of orientations) {
      if (orient.length <= newSheet.usableLength + EPS && orient.width <= newSheet.usableWidth + EPS) {
        const sc = scoreFreeNode(newSheet.freeNodes[0], orient.length, orient.width, heuristic);
        if (sc[0] < initScore[0]) {
          initScore = sc;
          initOrient = orient;
        }
      }
    }
    placeIntoNode(
      newSheet,
      0,
      piece,
      initOrient.length,
      initOrient.width,
      initOrient.rotated,
      kerf,
      splitRule,
      cutPriority
    );
    openSheets.push(newSheet);
  }

  return openSheets;
}

function runStripGuillotinePacker(
  pieces: ExpandedPiece[],
  remnantPool: StockContainer[],
  fullSheetTemplate: StockContainer,
  kerf: number,
  stripAxis: 'H' | 'V'
): OpenSheet[] {
  const ordered = [...pieces].sort((a, b) => {
    if (stripAxis === 'H') {
      const aDim = a.grain === 'width' ? a.cutLength : a.cutWidth;
      const bDim = b.grain === 'width' ? b.cutLength : b.cutWidth;
      return bDim - aDim || b.area - a.area;
    } else {
      const aDim = a.grain === 'width' ? a.cutWidth : a.cutLength;
      const bDim = b.grain === 'width' ? b.cutWidth : b.cutLength;
      return bDim - aDim || b.area - a.area;
    }
  });

  const splitRule: SplitRule = stripAxis === 'H' ? 'HORIZONTAL' : 'VERTICAL';
  const priority: CutPriority = stripAxis === 'H' ? 'horizontal_first' : 'vertical_first';
  return runGuillotinePacker(
    ordered,
    remnantPool,
    fullSheetTemplate,
    kerf,
    'BSSF',
    splitRule,
    priority,
    true
  );
}

/**
 * Formats a concise, unmistakable Turkish description of the part(s) produced by a cut.
 */
function describeCutParts(
  cut: InternalCut,
  placedParts: PlacedPart[]
): { partCodes: string[]; partNames: string[]; partSummary: string; label: string } {
  if (cut.isTrim) {
    const edgeName =
      cut.trimEdge === 'top'
        ? 'Üst kenar'
        : cut.trimEdge === 'bottom'
          ? 'Alt kenar'
          : cut.trimEdge === 'left'
            ? 'Sol kenar'
            : 'Sağ kenar';
    return {
      partCodes: [],
      partNames: [],
      partSummary: `Tabaka ${edgeName} gönyeleme`,
      label: `Kenar traşı (${edgeName}): ${cut.cutOffset} mm gönyeleme al (${cut.length} mm)`,
    };
  }

  // Find placed parts residing inside the exact cut-off strip separated by this guillotine cut
  const regionMinX = cut.orientation === 'H' ? cut.x1 : cut.blockX;
  const regionMaxX = cut.orientation === 'H' ? cut.x2 : cut.x1;
  const regionMinY = cut.orientation === 'H' ? cut.blockY : cut.y1;
  const regionMaxY = cut.orientation === 'H' ? cut.y1 : cut.y2;

  const affected = placedParts.filter(
    (p) =>
      p.x >= regionMinX - 0.5 &&
      p.x + p.length <= regionMaxX + 0.5 &&
      p.y >= regionMinY - 0.5 &&
      p.y + p.width <= regionMaxY + 0.5
  );

  // Deduplicate and count by code+name for crystal-clear workshop instructions
  const grouped = new Map<string, { code: string; name: string; count: number; sample: PlacedPart }>();
  for (const p of affected) {
    const key = `${p.code}::${p.name}`;
    const existing = grouped.get(key);
    if (existing) existing.count++;
    else grouped.set(key, { code: p.code, name: p.name, count: 1, sample: p });
  }

  const entries = Array.from(grouped.values());
  const partCodes = entries.map((e) => e.code);
  const partNames = entries.map((e) => e.name);

  if (affected.length === 1) {
    const p = affected[0];
    const isFinalPartCut =
      cut.orientation === 'H'
        ? Math.abs(p.length - (cut.x2 - cut.x1)) < 1
        : Math.abs(p.width - (cut.y2 - cut.y1)) < 1;

    const partSummary = `${p.code} — ${p.name} (${p.length}×${p.width})`;
    if (cut.orientation === 'H') {
      const label = isFinalPartCut
        ? `Boyuna kesim: ${p.code} (${p.name}) parçasını ${cut.cutOffset} mm'ye kes → [${p.length}×${p.width} mm]`
        : `Boyuna şerit: ${p.code} (${p.name}) için ${cut.cutOffset} mm şerit ayır (${cut.length} mm)`;
      return { partCodes, partNames, partSummary, label };
    } else {
      const label = isFinalPartCut
        ? `Enine kesim: ${p.code} (${p.name}) parçasını ${cut.cutOffset} mm'ye kes → [${p.length}×${p.width} mm]`
        : `Enine şerit: ${p.code} (${p.name}) için ${cut.cutOffset} mm şerit ayır (${cut.length} mm)`;
      return { partCodes, partNames, partSummary, label };
    }
  }

  if (entries.length > 0) {
    const descList = entries
      .slice(0, 3)
      .map((e) => (e.count > 1 ? `${e.code}×${e.count} (${e.name})` : `${e.code} (${e.name})`))
      .join(', ');
    const more = entries.length > 3 ? ` +${entries.length - 3}` : '';
    const partSummary = `${descList}${more}`;

    const label =
      cut.orientation === 'H'
        ? `Boyuna şerit: ${partSummary} için ${cut.cutOffset} mm şerit ayır (${cut.length} mm)`
        : `Enine şerit: ${partSummary} için ${cut.cutOffset} mm şerit ayır (${cut.length} mm)`;

    return { partCodes, partNames, partSummary, label };
  }

  // Fallback (should rarely happen)
  const fallback =
    cut.orientation === 'H'
      ? `Boyuna kesim: Siper ${cut.cutOffset} mm → ${cut.length} mm kes`
      : `Enine kesim: Siper ${cut.cutOffset} mm → ${cut.length} mm kes`;
  return { partCodes: [], partNames: [], partSummary: 'Blok ayırma', label: fallback };
}

function computeLayoutSignature(sheet: OpenSheet, materialId: string): string {
  const partsKey = [...sheet.placedParts]
    .sort((a, b) => a.x - b.x || a.y - b.y || a.partId.localeCompare(b.partId))
    .map((p) => `${p.partId}:${p.x},${p.y},${p.length}x${p.width},${p.rotated ? 1 : 0}`)
    .join('|');
  return `${materialId}|${sheet.container.isRemnant ? 'R' : 'F'}|${sheet.container.length}x${sheet.container.width}|${partsKey}`;
}

function buildFinalSheetPlan(
  sheet: OpenSheet,
  sheetIndex: number,
  material: MaterialGroup,
  kerf: number,
  minRemnantLong: number,
  minRemnantShort: number,
  strategyUsed: string
): SheetPlan {
  const wasteRects: WasteRect[] = sheet.freeNodes
    .filter((f) => f.length > 1 && f.width > 1)
    .map((f, idx) => {
      const longSide = Math.max(f.length, f.width);
      const shortSide = Math.min(f.length, f.width);
      const isUsable = longSide >= minRemnantLong - EPS && shortSide >= minRemnantShort - EPS;
      return {
        id: `waste-${sheetIndex}-${idx}`,
        x: round1(f.x),
        y: round1(f.y),
        length: round1(f.length),
        width: round1(f.width),
        areaMm2: round1(f.length * f.width),
        isUsable,
      };
    });

  // Filter out redundant trim cuts on edges that aren't even touched by any placed part:
  // On a yatar daire, the operator only squares the reference edges (Üst / Sol) — spinning a
  // 50kg sheet to trim 10mm off a bottom/right waste slab that will be cut off anyway makes no sense!
  const maxPartRight = sheet.placedParts.reduce((m, p) => Math.max(m, p.x + p.length), 0);
  const maxPartBottom = sheet.placedParts.reduce((m, p) => Math.max(m, p.y + p.width), 0);
  const usableRightEdge = sheet.usableX + sheet.usableLength;
  const usableBottomEdge = sheet.usableY + sheet.usableWidth;

  const necessaryCuts = sheet.cuts.filter((c) => {
    if (!c.isTrim) return true;
    // Bottom trim is ONLY needed if a placed part actually reaches the bottom usable boundary
    if (c.trimEdge === 'bottom' && maxPartBottom < usableBottomEdge - 1) return false;
    // Right trim is ONLY needed if a placed part actually reaches the right usable boundary
    if (c.trimEdge === 'right' && maxPartRight < usableRightEdge - 1) return false;
    return true;
  });

  // Normalize cut stages cleanly for operator sequencing:
  // Any non-trim cut spanning the full usable board length or width is a Stage 1 primary cut!
  // This prevents Strip 1 crosscuts from interleaving with Strip 2 rip cuts on recursive guillotine sheets.
  const normalizedCuts = necessaryCuts.map((c) => {
    if (c.isTrim) return c;
    const isFullH = c.orientation === 'H' && Math.abs(c.length - sheet.usableLength) < 1;
    const isFullV = c.orientation === 'V' && Math.abs(c.length - sheet.usableWidth) < 1;
    if (isFullH || isFullV) {
      return { ...c, stage: 1 };
    }
    return c;
  });

  const sortedInternalCuts = [...normalizedCuts].sort((a, b) => {
    // Stage 0 (trim) first
    if (a.isTrim !== b.isTrim) return a.isTrim ? -1 : 1;
    if (a.isTrim && b.isTrim) return a.stage - b.stage;
    // Stage ascending so parent strip cuts always precede child crosscuts
    if (a.stage !== b.stage) return a.stage - b.stage;
    // Within the same stage, group by orientation then identical cutOffset descending
    // so the operator makes all identical fence cuts consecutively without moving the fence!
    if (a.orientation !== b.orientation) return a.orientation === 'H' ? -1 : 1;
    if (Math.abs(b.cutOffset - a.cutOffset) > 0.15) return b.cutOffset - a.cutOffset;
    return a.y1 - b.y1 || a.x1 - b.x1;
  });

  const cutLines: CutLine[] = sortedInternalCuts.map((c, idx) => {
    const step = idx + 1;
    const { partCodes, partNames, partSummary, label } = describeCutParts(c, sheet.placedParts);
    return {
      id: `cut-${sheetIndex}-${step}`,
      step,
      orientation: c.orientation,
      x1: c.x1,
      y1: c.y1,
      x2: c.x2,
      y2: c.y2,
      blockX: c.blockX,
      blockY: c.blockY,
      blockLength: c.blockLength,
      blockWidth: c.blockWidth,
      cutOffset: c.cutOffset,
      length: c.length,
      stage: c.stage,
      isTrim: c.isTrim,
      trimEdge: c.trimEdge,
      partCodes,
      partNames,
      partSummary,
      label,
    };
  });

  // Compute exact fence-change and fence-return metrics on non-trim cuts
  const nonTrimCuts = cutLines.filter((c) => !c.isTrim);
  let fenceChanges = 0;
  let fenceReturns = 0;
  const seenKeys = new Set<string>();
  let prevKey: string | null = null;

  // First pass: mark sameFenceAsPrev and count changes/returns
  for (let i = 0; i < nonTrimCuts.length; i++) {
    const c = nonTrimCuts[i];
    const key = `${c.orientation}:${Math.round(c.cutOffset * 10)}`;
    if (key === prevKey) {
      c.sameFenceAsPrev = true;
    } else {
      c.sameFenceAsPrev = false;
      fenceChanges++;
      if (seenKeys.has(key)) {
        fenceReturns++;
      }
      seenKeys.add(key);
      prevKey = key;
    }
  }

  // Second pass: annotate consecutive run sizes (e.g. "3 kez aynı siperde kes!")
  let runStart = 0;
  while (runStart < nonTrimCuts.length) {
    let runEnd = runStart + 1;
    while (runEnd < nonTrimCuts.length && nonTrimCuts[runEnd].sameFenceAsPrev) {
      runEnd++;
    }
    const runSize = runEnd - runStart;
    for (let k = runStart; k < runEnd; k++) {
      nonTrimCuts[k].fenceGroupSize = runSize;
    }
    runStart = runEnd;
  }

  const usedAreaMm2 = sheet.placedParts.reduce((sum, p) => sum + p.length * p.width, 0);
  const usableRemnantAreaMm2 = wasteRects
    .filter((w) => w.isUsable)
    .reduce((sum, w) => sum + w.areaMm2, 0);
  const totalSheetAreaMm2 = sheet.container.length * sheet.container.width;
  const usableBoardAreaMm2 = sheet.usableLength * sheet.usableWidth;
  const scrapWasteAreaMm2 = Math.max(0, totalSheetAreaMm2 - usedAreaMm2 - usableRemnantAreaMm2);
  const totalCutLengthMm = cutLines.reduce((sum, c) => sum + c.length, 0);

  return {
    id: `sheet-${material.id}-${sheetIndex}`,
    sheetIndex,
    materialId: material.id,
    materialName: material.name,
    materialColor: material.colorHex,
    materialThickness: material.thickness,
    isRemnant: sheet.container.isRemnant,
    remnantNote: sheet.container.remnantNote,
    sheetLength: sheet.container.length,
    sheetWidth: sheet.container.width,
    trim: sheet.container.trim,
    kerf,
    usableArea: {
      x: sheet.usableX,
      y: sheet.usableY,
      length: sheet.usableLength,
      width: sheet.usableWidth,
    },
    placedParts: sheet.placedParts,
    wasteRects,
    cutLines,
    usedAreaMm2,
    usableRemnantAreaMm2,
    scrapWasteAreaMm2,
    totalSheetAreaMm2,
    efficiencyPercent: totalSheetAreaMm2 > 0 ? (usedAreaMm2 / totalSheetAreaMm2) * 100 : 0,
    netEfficiencyPercent: usableBoardAreaMm2 > 0 ? (usedAreaMm2 / usableBoardAreaMm2) * 100 : 0,
    totalCutLengthMm,
    fenceChanges,
    fenceReturns,
    strategyUsed,
    layoutSignature: computeLayoutSignature(sheet, material.id),
  };
}

interface OrientedStripPiece {
  piece: ExpandedPiece;
  placedLength: number;
  placedWidth: number;
  rotated: boolean;
  stripDim: number; // Perpendicular to rip cut (exact fence setting!)
  runDim: number;   // Along the strip
}

interface UniformStrip {
  stripDim: number;
  pieces: OrientedStripPiece[];
  usedRun: number;
}

/**
 * Dedicated Yatar Daire (Manual Sliding Table Saw) Constant-Fence Strip Packer.
 * 1. Aligns rotatable ('free') pieces onto shared strip widths so identical widths are cut
 *    under ONE locked parallel rip fence setting.
 * 2. Builds 100% pure uniform-width strips (no mixed-width sub-ripping inside a strip!).
 * 3. Packs identical-width strips consecutively onto sheets, sorted by stripDim descending,
 *    so the operator NEVER has to return to a previous rip-fence setting (fenceReturns = 0)!
 */
function runConstantFenceStripPacker(
  pieces: ExpandedPiece[],
  remnantPool: StockContainer[],
  fullSheetTemplate: StockContainer,
  kerf: number,
  axis: 'H' | 'V',
  bucketOrder: 'dim_desc' | 'count_desc'
): OpenSheet[] | null {
  const fullUsableL = round1(
    fullSheetTemplate.length - fullSheetTemplate.trim.left - fullSheetTemplate.trim.right
  );
  const fullUsableW = round1(
    fullSheetTemplate.width - fullSheetTemplate.trim.top - fullSheetTemplate.trim.bottom
  );
  const maxStripSpan = axis === 'H' ? fullUsableW : fullUsableL;
  const maxRunSpan = axis === 'H' ? fullUsableL : fullUsableW;

  // Step 1: Frequency table of candidate strip dimensions to unify 'free' pieces onto shared widths
  const dimFreq = new Map<number, number>();
  const bump = (d: number, weight: number) => {
    const k = Math.round(d * 10);
    dimFreq.set(k, (dimFreq.get(k) || 0) + weight);
  };

  for (const p of pieces) {
    if (p.grain === 'length') {
      bump(axis === 'H' ? p.cutWidth : p.cutLength, 3);
    } else if (p.grain === 'width') {
      bump(axis === 'H' ? p.cutLength : p.cutWidth, 3);
    } else {
      bump(p.cutWidth, 1);
      bump(p.cutLength, 1);
    }
  }

  // Orient every piece for this strip axis
  const oriented: OrientedStripPiece[] = [];
  for (const p of pieces) {
    const candidates = getAllowedOrientations(p)
      .map((o) => ({
        piece: p,
        placedLength: o.length,
        placedWidth: o.width,
        rotated: o.rotated,
        stripDim: axis === 'H' ? o.width : o.length,
        runDim: axis === 'H' ? o.length : o.width,
      }))
      .filter(
        (c) =>
          (c.stripDim <= maxStripSpan + EPS && c.runDim <= maxRunSpan + EPS) ||
          remnantPool.some(
            (r) =>
              c.placedLength <= r.length - r.trim.left - r.trim.right + EPS &&
              c.placedWidth <= r.width - r.trim.top - r.trim.bottom + EPS
          )
      );

    if (candidates.length === 0) return null;

    if (candidates.length === 1) {
      oriented.push(candidates[0]);
    } else {
      // Pick orientation whose stripDim has higher shared frequency across the project!
      const [c0, c1] = candidates;
      const f0 = dimFreq.get(Math.round(c0.stripDim * 10)) || 0;
      const f1 = dimFreq.get(Math.round(c1.stripDim * 10)) || 0;
      if (f0 !== f1) {
        oriented.push(f0 > f1 ? c0 : c1);
      } else {
        // Tie-breaker: narrower stripDim (longer piece along run axis) -> fewer long rip cuts
        oriented.push(c0.stripDim <= c1.stripDim ? c0 : c1);
      }
    }
  }

  // Step 2: Group into exact stripDim buckets & 1D-pack each bucket into pure uniform strips
  const buckets = new Map<number, OrientedStripPiece[]>();
  for (const op of oriented) {
    const key = Math.round(op.stripDim * 10);
    const list = buckets.get(key) || [];
    list.push(op);
    buckets.set(key, list);
  }

  const bucketEntries = Array.from(buckets.entries()).map(([key, list]) => {
    // Sort pieces inside bucket by runDim descending so identical crosscut lengths stay grouped
    list.sort((a, b) => b.runDim - a.runDim);
    const strips: UniformStrip[] = [];

    for (const item of list) {
      // Best-fit decreasing along the strip length
      let bestIdx = -1;
      let bestRem = Infinity;
      for (let i = 0; i < strips.length; i++) {
        const needed = strips[i].usedRun + kerf + item.runDim;
        if (needed <= maxRunSpan + EPS) {
          const rem = maxRunSpan - needed;
          if (rem < bestRem) {
            bestRem = rem;
            bestIdx = i;
          }
        }
      }

      if (bestIdx !== -1) {
        strips[bestIdx].pieces.push(item);
        strips[bestIdx].usedRun = round1(strips[bestIdx].usedRun + kerf + item.runDim);
      } else {
        strips.push({
          stripDim: item.stripDim,
          pieces: [item],
          usedRun: item.runDim,
        });
      }
    }

    return {
      key,
      stripDim: key / 10,
      strips,
    };
  });

  // Sort buckets so all strips of the same fence width stay strictly consecutive
  bucketEntries.sort((a, b) => {
    if (bucketOrder === 'count_desc' && b.strips.length !== a.strips.length) {
      return b.strips.length - a.strips.length;
    }
    return b.stripDim - a.stripDim;
  });

  const allStrips: UniformStrip[] = bucketEntries.flatMap((b) => b.strips);

  // Step 3: Pack strips onto containers (remnants first if whole strip fits, then full sheets)
  interface StripSheetDraft {
    container: StockContainer;
    strips: UniformStrip[];
    usedSpan: number;
    maxSpan: number;
    maxRun: number;
  }

  const availableRemnants = [...remnantPool];
  const drafts: StripSheetDraft[] = [];

  for (const strip of allStrips) {
    // Try existing open drafts (prefer a draft that ALREADY has a strip of this exact stripDim!)
    let chosenDraftIdx = -1;
    let bestDraftPriority = -Infinity;

    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      if (strip.usedRun > d.maxRun + EPS) continue;
      const neededSpan = d.usedSpan === 0 ? strip.stripDim : d.usedSpan + kerf + strip.stripDim;
      if (neededSpan > d.maxSpan + EPS) continue;

      const hasSameStripDim = d.strips.some((s) => Math.abs(s.stripDim - strip.stripDim) < 0.15);
      // Huge priority bonus for placing same-width strips on the same sheet!
      const priority = (hasSameStripDim ? 100000 : 0) - (d.maxSpan - neededSpan);
      if (priority > bestDraftPriority) {
        bestDraftPriority = priority;
        chosenDraftIdx = i;
      }
    }

    if (chosenDraftIdx !== -1) {
      const d = drafts[chosenDraftIdx];
      d.strips.push(strip);
      d.usedSpan = round1(d.usedSpan === 0 ? strip.stripDim : d.usedSpan + kerf + strip.stripDim);
      continue;
    }

    // Open a fitting remnant if available
    let chosenRemIdx = -1;
    let smallestRemArea = Infinity;
    for (let r = 0; r < availableRemnants.length; r++) {
      const rem = availableRemnants[r];
      const remL = rem.length - rem.trim.left - rem.trim.right;
      const remW = rem.width - rem.trim.top - rem.trim.bottom;
      const rSpan = axis === 'H' ? remW : remL;
      const rRun = axis === 'H' ? remL : remW;
      if (strip.stripDim <= rSpan + EPS && strip.usedRun <= rRun + EPS) {
        const area = rem.length * rem.width;
        if (area < smallestRemArea) {
          smallestRemArea = area;
          chosenRemIdx = r;
        }
      }
    }

    const container =
      chosenRemIdx !== -1 ? availableRemnants.splice(chosenRemIdx, 1)[0] : fullSheetTemplate;
    const cL = round1(container.length - container.trim.left - container.trim.right);
    const cW = round1(container.width - container.trim.top - container.trim.bottom);

    drafts.push({
      container,
      strips: [strip],
      usedSpan: strip.stripDim,
      maxSpan: axis === 'H' ? cW : cL,
      maxRun: axis === 'H' ? cL : cW,
    });
  }

  // Step 4: Convert each StripSheetDraft into a geometrically exact OpenSheet
  const openSheets: OpenSheet[] = drafts.map((draft) => {
    const sheet = createOpenSheet(draft.container, kerf);
    sheet.freeNodes = [];

    // Sort strips within each sheet by stripDim descending so identical rip-fence settings
    // are physically adjacent and cut back-to-back without ever returning!
    const sortedStrips = [...draft.strips].sort((a, b) => b.stripDim - a.stripDim);

    if (axis === 'H') {
      let cursorY = sheet.usableY;
      let remW = sheet.usableWidth;

      for (let sIdx = 0; sIdx < sortedStrips.length; sIdx++) {
        const strip = sortedStrips[sIdx];
        const h = strip.stripDim;

        // Primary Stage 1 Horizontal Rip Cut (unless flush with bottom edge)
        if (remW - h > EPS) {
          const cutY = round1(cursorY + h);
          sheet.cuts.push({
            orientation: 'H',
            x1: sheet.usableX,
            y1: cutY,
            x2: round1(sheet.usableX + sheet.usableLength),
            y2: cutY,
            blockX: sheet.usableX,
            blockY: cursorY,
            blockLength: sheet.usableLength,
            blockWidth: remW,
            cutOffset: round1(h),
            length: sheet.usableLength,
            stage: 1,
          });
        }

        // Secondary Stage 2 Vertical Crosscuts along the strip
        let cursorX = sheet.usableX;
        let remL = sheet.usableLength;
        for (const item of strip.pieces) {
          sheet.placedParts.push({
            instanceId: item.piece.instanceId,
            partId: item.piece.partId,
            code: item.piece.code,
            name: item.piece.name,
            x: round1(cursorX),
            y: round1(cursorY),
            length: round1(item.placedLength),
            width: round1(item.placedWidth),
            netLength: item.piece.netLength,
            netWidth: item.piece.netWidth,
            cutLength: item.piece.cutLength,
            cutWidth: item.piece.cutWidth,
            rotated: item.rotated,
            grain: item.piece.grain,
            edgeBanding: item.piece.edgeBanding,
            placedEdgeBanding: item.rotated
              ? rotateEdgeBandingCW(item.piece.edgeBanding)
              : { ...item.piece.edgeBanding },
            groove: item.piece.groove,
            placedGroove: item.rotated
              ? rotateGrooveCW(item.piece.groove)
              : item.piece.groove
                ? { ...item.piece.groove }
                : undefined,
            hinge: item.piece.hinge,
            placedHinge: item.rotated
              ? rotateHingeCW(item.piece.hinge)
              : item.piece.hinge
                ? { ...item.piece.hinge }
                : undefined,
            color: item.piece.color,
          });

          if (remL - item.placedLength > EPS) {
            const cutX = round1(cursorX + item.placedLength);
            sheet.cuts.push({
              orientation: 'V',
              x1: cutX,
              y1: cursorY,
              x2: cutX,
              y2: round1(cursorY + h),
              blockX: cursorX,
              blockY: cursorY,
              blockLength: remL,
              blockWidth: h,
              cutOffset: round1(item.placedLength),
              length: round1(h),
              stage: 2,
            });
          }

          cursorX = round1(cursorX + item.placedLength + kerf);
          remL = round1(remL - item.placedLength - kerf);
        }

        if (remL > 1) {
          sheet.freeNodes.push({
            id: `tail-${sIdx}`,
            x: cursorX,
            y: cursorY,
            length: remL,
            width: round1(h),
            stage: 2,
          });
        }

        cursorY = round1(cursorY + h + kerf);
        remW = round1(remW - h - kerf);
      }

      if (remW > 1) {
        sheet.freeNodes.push({
          id: 'bottom-slab',
          x: sheet.usableX,
          y: cursorY,
          length: sheet.usableLength,
          width: remW,
          stage: 1,
        });
      }
    } else {
      // Vertical Strips (Enine Şerit)
      let cursorX = sheet.usableX;
      let remL = sheet.usableLength;

      for (let sIdx = 0; sIdx < sortedStrips.length; sIdx++) {
        const strip = sortedStrips[sIdx];
        const w = strip.stripDim;

        if (remL - w > EPS) {
          const cutX = round1(cursorX + w);
          sheet.cuts.push({
            orientation: 'V',
            x1: cutX,
            y1: sheet.usableY,
            x2: cutX,
            y2: round1(sheet.usableY + sheet.usableWidth),
            blockX: cursorX,
            blockY: sheet.usableY,
            blockLength: remL,
            blockWidth: sheet.usableWidth,
            cutOffset: round1(w),
            length: sheet.usableWidth,
            stage: 1,
          });
        }

        let cursorY = sheet.usableY;
        let remW = sheet.usableWidth;
        for (const item of strip.pieces) {
          sheet.placedParts.push({
            instanceId: item.piece.instanceId,
            partId: item.piece.partId,
            code: item.piece.code,
            name: item.piece.name,
            x: round1(cursorX),
            y: round1(cursorY),
            length: round1(item.placedLength),
            width: round1(item.placedWidth),
            netLength: item.piece.netLength,
            netWidth: item.piece.netWidth,
            cutLength: item.piece.cutLength,
            cutWidth: item.piece.cutWidth,
            rotated: item.rotated,
            grain: item.piece.grain,
            edgeBanding: item.piece.edgeBanding,
            placedEdgeBanding: item.rotated
              ? rotateEdgeBandingCW(item.piece.edgeBanding)
              : { ...item.piece.edgeBanding },
            groove: item.piece.groove,
            placedGroove: item.rotated
              ? rotateGrooveCW(item.piece.groove)
              : item.piece.groove
                ? { ...item.piece.groove }
                : undefined,
            hinge: item.piece.hinge,
            placedHinge: item.rotated
              ? rotateHingeCW(item.piece.hinge)
              : item.piece.hinge
                ? { ...item.piece.hinge }
                : undefined,
            color: item.piece.color,
          });

          if (remW - item.placedWidth > EPS) {
            const cutY = round1(cursorY + item.placedWidth);
            sheet.cuts.push({
              orientation: 'H',
              x1: cursorX,
              y1: cutY,
              x2: round1(cursorX + w),
              y2: cutY,
              blockX: cursorX,
              blockY: cursorY,
              blockLength: w,
              blockWidth: remW,
              cutOffset: round1(item.placedWidth),
              length: round1(w),
              stage: 2,
            });
          }

          cursorY = round1(cursorY + item.placedWidth + kerf);
          remW = round1(remW - item.placedWidth - kerf);
        }

        if (remW > 1) {
          sheet.freeNodes.push({
            id: `tail-${sIdx}`,
            x: cursorX,
            y: cursorY,
            length: round1(w),
            width: remW,
            stage: 2,
          });
        }

        cursorX = round1(cursorX + w + kerf);
        remL = round1(remL - w - kerf);
      }

      if (remL > 1) {
        sheet.freeNodes.push({
          id: 'right-slab',
          x: cursorX,
          y: sheet.usableY,
          length: remL,
          width: sheet.usableWidth,
          stage: 1,
        });
      }
    }

    return sheet;
  });

  return openSheets;
}

/**
 * Deterministic fast PRNG (Mulberry32) so local search is 100% reproducible.
 */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tail-Filling Constant-Fence Strip Packer:
 * 1. Builds pure uniform-width strips in descending width order (just like a master carpenter
 *    locking the parallel rip fence from widest to narrowest: 580 -> 560 -> 540 -> 100 mm).
 * 2. Crucially, BEFORE opening a new strip for a narrower piece, checks if that piece fits
 *    into the unused tail of an already-opened wider strip (using exact guillotine subdivision!).
 *    This eliminates wasted strip tails (saving 1-2 full sheets!) while keeping primary rip cuts
 *    100% uniform, monotonic, and zero-return!
 */
function runTailFilledStripPacker(
  pieces: ExpandedPiece[],
  remnantPool: StockContainer[],
  fullSheetTemplate: StockContainer,
  kerf: number,
  axis: 'H' | 'V',
  allowRotateInTail: boolean
): OpenSheet[] | null {
  const fullUsableL = round1(
    fullSheetTemplate.length - fullSheetTemplate.trim.left - fullSheetTemplate.trim.right
  );
  const fullUsableW = round1(
    fullSheetTemplate.width - fullSheetTemplate.trim.top - fullSheetTemplate.trim.bottom
  );
  const maxStripSpan = axis === 'H' ? fullUsableW : fullUsableL;
  const maxRunSpan = axis === 'H' ? fullUsableL : fullUsableW;

  // Step 1: Frequency table to align 'free' pieces onto common strip dimensions
  const dimFreq = new Map<number, number>();
  const bump = (d: number, w: number) => {
    const k = Math.round(d * 10);
    dimFreq.set(k, (dimFreq.get(k) || 0) + w);
  };
  for (const p of pieces) {
    if (p.grain === 'length') bump(axis === 'H' ? p.cutWidth : p.cutLength, 3);
    else if (p.grain === 'width') bump(axis === 'H' ? p.cutLength : p.cutWidth, 3);
    else {
      bump(p.cutWidth, 1);
      bump(p.cutLength, 1);
    }
  }

  // Orient every piece for the strip axis
  const oriented: OrientedStripPiece[] = [];
  for (const p of pieces) {
    const candidates = getAllowedOrientations(p)
      .map((o) => ({
        piece: p,
        placedLength: o.length,
        placedWidth: o.width,
        rotated: o.rotated,
        stripDim: axis === 'H' ? o.width : o.length,
        runDim: axis === 'H' ? o.length : o.width,
      }))
      .filter((c) => c.stripDim <= maxStripSpan + EPS && c.runDim <= maxRunSpan + EPS);

    if (candidates.length === 0) return null;
    if (candidates.length === 1) {
      oriented.push(candidates[0]);
    } else {
      const [c0, c1] = candidates;
      const f0 = dimFreq.get(Math.round(c0.stripDim * 10)) || 0;
      const f1 = dimFreq.get(Math.round(c1.stripDim * 10)) || 0;
      if (f0 !== f1) oriented.push(f0 > f1 ? c0 : c1);
      else oriented.push(c0.stripDim <= c1.stripDim ? c0 : c1);
    }
  }

  // Sort strictly by stripDim DESC, then runDim DESC so wider strips open first and
  // narrower pieces can seamlessly drop into existing wider strip tails!
  oriented.sort((a, b) => {
    if (Math.abs(b.stripDim - a.stripDim) > 0.15) return b.stripDim - a.stripDim;
    return b.runDim - a.runDim;
  });

  // Pack pieces directly into OpenSheets using pure guillotine strips + tail reuse!
  const openSheets: OpenSheet[] = [];
  const availableRemnants = [...remnantPool];

  for (const item of oriented) {
    const p = item.piece;
    const tailOrientations = allowRotateInTail
      ? getAllowedOrientations(p)
      : [{ length: item.placedLength, width: item.placedWidth, rotated: item.rotated }];

    // 1. First, try to fit into an existing strip's tail (Stage >= 2 free node, NOT the root slab!)
    //    Strongly prefer exact stripDim match first, then tightest stripDim >= piece!
    let bestSheetIdx = -1;
    let bestNodeIdx = -1;
    let bestOrient: { length: number; width: number; rotated: boolean } | null = null;
    let bestScore = Infinity;

    for (let sIdx = 0; sIdx < openSheets.length; sIdx++) {
      const sh = openSheets[sIdx];
      for (let nIdx = 0; nIdx < sh.freeNodes.length; nIdx++) {
        const node = sh.freeNodes[nIdx];
        if (node.stage < 2) continue; // Only check already-ripped strip tails first!
        for (const o of tailOrientations) {
          if (o.length <= node.length + EPS && o.width <= node.width + EPS) {
            const perpRem = axis === 'H' ? node.width - o.width : node.length - o.length;
            const runRem = axis === 'H' ? node.length - o.length : node.width - o.width;
            // Exact width match inside same-width strip gets huge preference!
            const sc = perpRem * 1000 + runRem;
            if (sc < bestScore) {
              bestScore = sc;
              bestSheetIdx = sIdx;
              bestNodeIdx = nIdx;
              bestOrient = o;
            }
          }
        }
      }
    }

    if (bestSheetIdx !== -1 && bestOrient) {
      placeIntoNode(
        openSheets[bestSheetIdx],
        bestNodeIdx,
        p,
        bestOrient.length,
        bestOrient.width,
        bestOrient.rotated,
        kerf,
        axis === 'H' ? 'VERTICAL' : 'HORIZONTAL',
        'auto'
      );
      continue;
    }

    // 2. Otherwise, rip a NEW primary strip on an existing open sheet's remaining main slab (stage 1)
    let slabSheetIdx = -1;
    let slabNodeIdx = -1;
    let bestSlabScore = Infinity;

    for (let sIdx = 0; sIdx < openSheets.length; sIdx++) {
      const sh = openSheets[sIdx];
      for (let nIdx = 0; nIdx < sh.freeNodes.length; nIdx++) {
        const node = sh.freeNodes[nIdx];
        if (node.stage !== 1) continue;
        if (item.placedLength <= node.length + EPS && item.placedWidth <= node.width + EPS) {
          const remSpan = axis === 'H' ? node.width - item.placedWidth : node.length - item.placedLength;
          // Prefer sheet that already has strips of the exact same width, or tightest remaining span!
          const hasSameRip = sh.cuts.some(
            (c) =>
              !c.isTrim &&
              c.stage === 1 &&
              c.orientation === axis &&
              Math.abs(c.cutOffset - item.stripDim) < 0.2
          );
          const sc = (hasSameRip ? -50000 : 0) + remSpan;
          if (sc < bestSlabScore) {
            bestSlabScore = sc;
            slabSheetIdx = sIdx;
            slabNodeIdx = nIdx;
          }
        }
      }
    }

    if (slabSheetIdx !== -1) {
      // Keep the remaining main slab at stage 1 so subsequent strips also cut cleanly from it!
      const sh = openSheets[slabSheetIdx];
      const node = sh.freeNodes[slabNodeIdx];
      const origStage = node.stage;
      placeIntoNode(
        sh,
        slabNodeIdx,
        p,
        item.placedLength,
        item.placedWidth,
        item.rotated,
        kerf,
        axis === 'H' ? 'HORIZONTAL' : 'VERTICAL',
        axis === 'H' ? 'horizontal_first' : 'vertical_first'
      );
      // Restore stage=1 on the newly created main leftover slab (-B for H, -R for V)
      const mainSlabSuffix = axis === 'H' ? '-B' : '-R';
      for (const fn of sh.freeNodes) {
        if (fn.id === `${node.id}${mainSlabSuffix}`) {
          fn.stage = origStage;
        }
      }
      continue;
    }

    // 3. Open a fitting remnant or a new full sheet
    let container: StockContainer = fullSheetTemplate;
    let bestRemIdx = -1;
    let bestRemArea = Infinity;
    for (let r = 0; r < availableRemnants.length; r++) {
      const rem = availableRemnants[r];
      const rL = rem.length - rem.trim.left - rem.trim.right;
      const rW = rem.width - rem.trim.top - rem.trim.bottom;
      if (item.placedLength <= rL + EPS && item.placedWidth <= rW + EPS) {
        const area = rem.length * rem.width;
        if (area < bestRemArea) {
          bestRemArea = area;
          bestRemIdx = r;
        }
      }
    }
    if (bestRemIdx !== -1) {
      container = availableRemnants.splice(bestRemIdx, 1)[0];
    }

    const newSheet = createOpenSheet(container, kerf);
    const rootId = newSheet.freeNodes[0].id;
    placeIntoNode(
      newSheet,
      0,
      p,
      item.placedLength,
      item.placedWidth,
      item.rotated,
      kerf,
      axis === 'H' ? 'HORIZONTAL' : 'VERTICAL',
      axis === 'H' ? 'horizontal_first' : 'vertical_first'
    );
    const mainSlabSuffix = axis === 'H' ? '-B' : '-R';
    for (const fn of newSheet.freeNodes) {
      if (fn.id === `${rootId}${mainSlabSuffix}`) {
        fn.stage = 1;
      }
    }
    openSheets.push(newSheet);
  }

  return openSheets;
}

interface EvaluatedMaterialCandidate {
  sheets: SheetPlan[];
  fullSheetCount: number;
  totalSheetCount: number;
  totalSheetArea: number;
  usableRemnantArea: number;
  largestSingleWaste: number;
  lastSheetMaxSlab: number; // En son tabakadaki en büyük tek parça artık alanı (maks fire son tabakada!)
  nonLastAvgEfficiency: number; // İlk N-1 tabakanın ortalama doluluk oranı (%)
  totalCutLength: number;
  fenceReturns: number;
  fenceChanges: number;
  isPureStrip: boolean;
  primaryAxis: 'H' | 'V' | 'MIXED';
  signature: string;
}

function buildEvaluatedCandidate(
  openSheets: OpenSheet[],
  material: MaterialGroup,
  kerf: number,
  minRemLong: number,
  minRemShort: number,
  strategyName: string,
  isPureStrip: boolean
): EvaluatedMaterialCandidate {
  // Always order full sheets from HIGHEST efficiency to LOWEST efficiency so Tabaka #1..(N-1)
  // are packed solid and the LAST sheet (#N) ALWAYS holds the maximum leftover / usable slab!
  const sortedOpenSheets = [...openSheets].sort((a, b) => {
    if (a.container.isRemnant !== b.container.isRemnant) {
      return a.container.isRemnant ? -1 : 1;
    }
    const usedA = a.placedParts.reduce((s, p) => s + p.length * p.width, 0);
    const usedB = b.placedParts.reduce((s, p) => s + p.length * p.width, 0);
    const areaA = Math.max(1, a.container.length * a.container.width);
    const areaB = Math.max(1, b.container.length * b.container.width);
    return usedB / areaB - usedA / areaA;
  });

  const sheets = sortedOpenSheets.map((s, idx) =>
    buildFinalSheetPlan(s, idx + 1, material, kerf, minRemLong, minRemShort, strategyName)
  );

  let fullSheetCount = 0;
  let totalSheetArea = 0;
  let usableRemnantArea = 0;
  let largestSingleWaste = 0;
  let totalCutLength = 0;
  let fenceReturns = 0;
  let fenceChanges = 0;
  let hStage1 = 0;
  let vStage1 = 0;

  for (const s of sheets) {
    if (!s.isRemnant) fullSheetCount++;
    totalSheetArea += s.totalSheetAreaMm2;
    usableRemnantArea += s.usableRemnantAreaMm2;
    totalCutLength += s.totalCutLengthMm;
    fenceReturns += s.fenceReturns;
    fenceChanges += s.fenceChanges;
    for (const w of s.wasteRects) {
      if (w.areaMm2 > largestSingleWaste) largestSingleWaste = w.areaMm2;
    }
    for (const c of s.cutLines) {
      if (!c.isTrim && c.stage === 1) {
        if (c.orientation === 'H') hStage1++;
        else vStage1++;
      }
    }
  }

  // Last-sheet waste concentration metrics:
  // Pack Sheets 1..(N-1) solid and concentrate ALL remaining spare material on the LAST sheet!
  const fullSheetsOnly = sheets.filter((s) => !s.isRemnant);
  const lastFullSheet = fullSheetsOnly[fullSheetsOnly.length - 1];
  const lastSheetMaxSlab = lastFullSheet
    ? lastFullSheet.wasteRects.reduce((max, w) => Math.max(max, w.areaMm2), 0)
    : 0;
  const nonLastAvgEfficiency =
    fullSheetsOnly.length > 1
      ? fullSheetsOnly
          .slice(0, -1)
          .reduce((sum, s) => sum + s.efficiencyPercent, 0) /
        (fullSheetsOnly.length - 1)
      : lastFullSheet
        ? lastFullSheet.efficiencyPercent
        : 0;

  const primaryAxis: 'H' | 'V' | 'MIXED' =
    hStage1 > 0 && vStage1 === 0 ? 'H' : vStage1 > 0 && hStage1 === 0 ? 'V' : 'MIXED';
  const signature = sheets.map((s) => s.layoutSignature).join('||');

  return {
    sheets,
    fullSheetCount,
    totalSheetCount: sheets.length,
    totalSheetArea,
    usableRemnantArea,
    largestSingleWaste,
    lastSheetMaxSlab,
    nonLastAvgEfficiency,
    totalCutLength,
    fenceReturns,
    fenceChanges,
    isPureStrip,
    primaryAxis,
    signature,
  };
}

function isBetterMinFire(a: EvaluatedMaterialCandidate, b: EvaluatedMaterialCandidate): boolean {
  if (a.fullSheetCount !== b.fullSheetCount) return a.fullSheetCount < b.fullSheetCount;
  if (Math.abs(a.totalSheetArea - b.totalSheetArea) > 100) return a.totalSheetArea < b.totalSheetArea;
  if (a.totalSheetCount !== b.totalSheetCount) return a.totalSheetCount < b.totalSheetCount;
  // Concentrate waste on the LAST sheet: bigger clean single slab on the last sheet + denser Sheets 1..(N-1)!
  if (Math.abs(a.lastSheetMaxSlab - b.lastSheetMaxSlab) > 40_000) {
    return a.lastSheetMaxSlab > b.lastSheetMaxSlab;
  }
  if (Math.abs(a.nonLastAvgEfficiency - b.nonLastAvgEfficiency) > 0.5) {
    return a.nonLastAvgEfficiency > b.nonLastAvgEfficiency;
  }
  if (Math.abs(a.usableRemnantArea - b.usableRemnantArea) > 1000) {
    return a.usableRemnantArea > b.usableRemnantArea;
  }
  if (a.fenceReturns !== b.fenceReturns) return a.fenceReturns < b.fenceReturns;
  return a.totalCutLength < b.totalCutLength;
}

/**
 * Master Carpenter 2-Stage Strip + 1D Best-Fit-Decreasing Sheet Packer.
 * 1. Aligns pieces along a clean uniform rip axis (H or V), optionally preferring longer side along run.
 * 2. Builds high-density 1D strips (exact-width pieces first, then optional tail reuse within maxTailDiffMm).
 * 3. Packs strips onto sheets using 1D Best-Fit Decreasing (BFD) on strip height so sheets fill to 95-99%
 *    height (e.g. 580+580+550+350 = 2072/2080 mm) — matching Ebatlama sheet count with pure yatar-daire strips!
 * 4. Sorts strips inside each sheet by stripDim descending so identical widths are always cut back-to-back!
 */
function runOptimalStripSheetPacker(
  pieces: ExpandedPiece[],
  remnantPool: StockContainer[],
  fullSheetTemplate: StockContainer,
  kerf: number,
  axis: 'H' | 'V',
  maxTailDiffMm: number,
  orientMode: 'freq' | 'long_along_run',
  packMode: 'bfd' | 'subset' | 'same_width_bfd' | 'max_area_last_waste',
  stripBuildMode: 'bfd' | 'subset_run' | 'width_band' = 'bfd'
): OpenSheet[] | null {
  const fullUsableL = round1(
    fullSheetTemplate.length - fullSheetTemplate.trim.left - fullSheetTemplate.trim.right
  );
  const fullUsableW = round1(
    fullSheetTemplate.width - fullSheetTemplate.trim.top - fullSheetTemplate.trim.bottom
  );
  const maxStripSpan = axis === 'H' ? fullUsableW : fullUsableL;
  const maxRunSpan = axis === 'H' ? fullUsableL : fullUsableW;

  const dimFreq = new Map<number, number>();
  const bump = (d: number, w: number) => {
    const k = Math.round(d * 10);
    dimFreq.set(k, (dimFreq.get(k) || 0) + w);
  };
  for (const p of pieces) {
    if (p.grain === 'length') bump(axis === 'H' ? p.cutWidth : p.cutLength, 3);
    else if (p.grain === 'width') bump(axis === 'H' ? p.cutLength : p.cutWidth, 3);
    else {
      bump(p.cutWidth, 1);
      bump(p.cutLength, 1);
    }
  }

  // Step 1: Orient pieces cleanly onto the strip axis
  const oriented: OrientedStripPiece[] = [];
  for (const p of pieces) {
    const candidates = getAllowedOrientations(p)
      .map((o) => ({
        piece: p,
        placedLength: o.length,
        placedWidth: o.width,
        rotated: o.rotated,
        stripDim: axis === 'H' ? o.width : o.length,
        runDim: axis === 'H' ? o.length : o.width,
      }))
      .filter((c) => c.stripDim <= maxStripSpan + EPS && c.runDim <= maxRunSpan + EPS);

    if (candidates.length === 0) return null;
    if (candidates.length === 1) {
      oriented.push(candidates[0]);
    } else {
      const [c0, c1] = candidates;
      if (orientMode === 'long_along_run') {
        // Real yatar daire habit: keep narrower width as rip fence, longer length along the 2800mm strip!
        oriented.push(c0.stripDim <= c1.stripDim ? c0 : c1);
      } else {
        const f0 = dimFreq.get(Math.round(c0.stripDim * 10)) || 0;
        const f1 = dimFreq.get(Math.round(c1.stripDim * 10)) || 0;
        if (f0 !== f1) oriented.push(f0 > f1 ? c0 : c1);
        else oriented.push(c0.stripDim <= c1.stripDim ? c0 : c1);
      }
    }
  }

  // Step 2: Build pure exact-width strips first (via fast per-bucket Subset-Sum, Width-Band, or BFD),
  // then consolidate sparse narrower strips into wider strip tails to eliminate extra strips!
  const strips: UniformStrip[] = [];

  if (stripBuildMode === 'width_band') {
    // Natural carpentry width-band clustering: groups close widths (e.g. 600..550, 470..400, 350..340)
    // into high-density strips via Subset-Sum along strip length, setting each strip's height to
    // the exact max width of the pieces placed in it, then absorbs any sparse tail strip!
    const sortedPieces = [...oriented].sort(
      (a, b) => b.stripDim - a.stripDim || b.runDim - a.runDim
    );
    const bandTol = Math.max(15, Math.min(80, maxTailDiffMm));
    const bands: OrientedStripPiece[][] = [];
    for (const op of sortedPieces) {
      const lastBand = bands[bands.length - 1];
      if (lastBand && lastBand[0].stripDim - op.stripDim <= bandTol + EPS) {
        lastBand.push(op);
      } else {
        bands.push([op]);
      }
    }

    for (const band of bands) {
      const pool = [...band].sort((a, b) => b.runDim - a.runDim || b.stripDim - a.stripDim);
      while (pool.length > 0) {
        const seed = pool[0];
        let bestPick: number[] = [0];
        let bestUsed = seed.runDim;
        let bestExact = 1;
        let steps = 0;

        const dfsBand = (pos: number, cur: number[], curUsed: number, exactCnt: number) => {
          if (++steps > 800) return;
          const betterFill = curUsed > bestUsed + 20;
          const tieBetterExact =
            Math.abs(curUsed - bestUsed) <= 20 &&
            (exactCnt > bestExact || (exactCnt === bestExact && curUsed > bestUsed));
          if (betterFill || tieBetterExact) {
            bestUsed = curUsed;
            bestPick = [...cur];
            bestExact = exactCnt;
          }
          if (maxRunSpan - curUsed < 14) return;

          let lastKey = '';
          for (let j = pos; j < pool.length; j++) {
            const c = pool[j];
            const k = `${Math.round(c.stripDim * 10)}x${Math.round(c.runDim * 10)}`;
            if (k === lastKey) continue;
            const nextUsed = round1(curUsed + kerf + c.runDim);
            if (nextUsed <= maxRunSpan + EPS) {
              lastKey = k;
              cur.push(j);
              const isSame = Math.abs(c.stripDim - seed.stripDim) < 0.15 ? 1 : 0;
              dfsBand(j + 1, cur, nextUsed, exactCnt + isSame);
              cur.pop();
              if (maxRunSpan - bestUsed < 14) return;
            }
          }
        };

        dfsBand(1, [0], seed.runDim, 1);
        const chosenSet = new Set(bestPick);
        const chosenPieces = bestPick.map((idx) => pool[idx]);
        const actualStripH = Math.max(...chosenPieces.map((cp) => cp.stripDim));
        strips.push({
          stripDim: actualStripH,
          pieces: chosenPieces,
          usedRun: bestUsed,
        });
        const nextPool = pool.filter((_, idx) => !chosenSet.has(idx));
        pool.length = 0;
        pool.push(...nextPool);
      }
    }

    // Final donor-elimination pass to absorb any sparse strip into existing wider strip tails
    let improved = true;
    while (improved && strips.length > 1) {
      improved = false;
      const order = strips
        .map((st, idx) => ({ idx, fill: st.usedRun }))
        .sort((a, b) => a.fill - b.fill);
      for (const { idx: donorIdx } of order) {
        const donor = strips[donorIdx];
        const simUsed = strips.map((st) => st.usedRun);
        const placements: Array<{ piece: OrientedStripPiece; targetIdx: number }> = [];
        let allFit = true;
        for (const piece of [...donor.pieces].sort((a, b) => b.runDim - a.runDim)) {
          let bestTarget = -1;
          let bestScore = Infinity;
          for (let tIdx = 0; tIdx < strips.length; tIdx++) {
            if (tIdx === donorIdx) continue;
            const target = strips[tIdx];
            const diff = target.stripDim - piece.stripDim;
            if (diff < -EPS || diff > maxTailDiffMm + EPS) continue;
            const needed = simUsed[tIdx] + kerf + piece.runDim;
            if (needed > maxRunSpan + EPS) continue;
            const sc = (maxRunSpan - needed) + diff * 2;
            if (sc < bestScore) {
              bestScore = sc;
              bestTarget = tIdx;
            }
          }
          if (bestTarget === -1) {
            allFit = false;
            break;
          }
          simUsed[bestTarget] = round1(simUsed[bestTarget] + kerf + piece.runDim);
          placements.push({ piece, targetIdx: bestTarget });
        }
        if (allFit) {
          for (const pl of placements) {
            strips[pl.targetIdx].pieces.push(pl.piece);
            strips[pl.targetIdx].usedRun = round1(
              strips[pl.targetIdx].usedRun + kerf + pl.piece.runDim
            );
          }
          strips.splice(donorIdx, 1);
          improved = true;
          break;
        }
      }
    }
  } else if (stripBuildMode === 'subset_run') {
    // 2A. Group strictly by exact stripDim so subset-sum runs on small exact-width buckets (instant & optimal!)
    const exactBuckets = new Map<number, OrientedStripPiece[]>();
    for (const op of oriented) {
      const k = Math.round(op.stripDim * 10);
      const arr = exactBuckets.get(k) || [];
      arr.push(op);
      exactBuckets.set(k, arr);
    }

    const sortedKeys = Array.from(exactBuckets.keys()).sort((a, b) => b - a);
    for (const k of sortedKeys) {
      const pool = exactBuckets.get(k)!;
      pool.sort((a, b) => b.runDim - a.runDim);
      const stripH = k / 10;

      while (pool.length > 0) {
        const seed = pool[0];
        let bestPick: number[] = [0];
        let bestUsed = seed.runDim;
        let steps = 0;

        const dfsRun = (pos: number, cur: number[], curUsed: number) => {
          if (++steps > 600) return;
          if (curUsed > bestUsed + 0.1) {
            bestUsed = curUsed;
            bestPick = [...cur];
          }
          if (maxRunSpan - curUsed < 12) return;

          let lastRun = -1;
          for (let j = pos; j < pool.length; j++) {
            const r = pool[j].runDim;
            if (Math.abs(r - lastRun) < 0.15) continue;
            const nextUsed = round1(curUsed + kerf + r);
            if (nextUsed <= maxRunSpan + EPS) {
              lastRun = r;
              cur.push(j);
              dfsRun(j + 1, cur, nextUsed);
              cur.pop();
              if (maxRunSpan - bestUsed < 12) return;
            }
          }
        };

        dfsRun(1, [0], seed.runDim);

        const chosenSet = new Set(bestPick);
        strips.push({
          stripDim: stripH,
          pieces: bestPick.map((idx) => pool[idx]),
          usedRun: bestUsed,
        });
        const nextPool = pool.filter((_, idx) => !chosenSet.has(idx));
        pool.length = 0;
        pool.push(...nextPool);
      }
    }

    // 2B. Strip Consolidation:
    //     1) First pool near-width adjacent buckets (bottom-up from narrowest widths) so e.g. 350+340
    //        packs into 4 near-100% strips + 1 tiny leftover strip (900mm).
    //     2) Then run Donor Elimination prioritizing donors with LARGER max piece length first,
    //        so a 900mm leftover gets a 1176mm tail while a 600mm leftover takes an 830mm tail!
    const runDonorElimination = (prioritizeLargePieces: boolean) => {
      let improved = true;
      while (improved) {
        improved = false;
        const order = strips
          .map((st, idx) => ({
            idx,
            fill: st.usedRun,
            maxPiece: Math.max(...st.pieces.map((p) => p.runDim)),
          }))
          .sort((a, b) =>
            prioritizeLargePieces
              ? (a.fill < maxRunSpan * 0.65 ? 0 : 1) - (b.fill < maxRunSpan * 0.65 ? 0 : 1) ||
                b.maxPiece - a.maxPiece ||
                a.fill - b.fill
              : a.fill - b.fill
          );

        for (const { idx: donorIdx } of order) {
          const donor = strips[donorIdx];
          if (!donor) continue;

          const simUsed = strips.map((st) => st.usedRun);
          const placements: Array<{ piece: OrientedStripPiece; targetIdx: number }> = [];
          let allFit = true;

          const donorPieces = [...donor.pieces].sort((a, b) => b.runDim - a.runDim);
          for (const piece of donorPieces) {
            let bestTarget = -1;
            let bestTargetScore = Infinity;

            for (let tIdx = 0; tIdx < strips.length; tIdx++) {
              if (tIdx === donorIdx) continue;
              const target = strips[tIdx];
              const diff = target.stripDim - piece.stripDim;
              if (diff < -EPS || diff > maxTailDiffMm + EPS) continue;
              const needed = simUsed[tIdx] + kerf + piece.runDim;
              if (needed > maxRunSpan + EPS) continue;
              // Tightest run fit first (minimizes stranded gaps), slight tie-break for smaller width diff
              const sc = (maxRunSpan - needed) + diff * 2;
              if (sc < bestTargetScore) {
                bestTargetScore = sc;
                bestTarget = tIdx;
              }
            }

            if (bestTarget === -1) {
              allFit = false;
              break;
            }
            simUsed[bestTarget] = round1(simUsed[bestTarget] + kerf + piece.runDim);
            placements.push({ piece, targetIdx: bestTarget });
          }

          if (allFit) {
            for (const pl of placements) {
              strips[pl.targetIdx].pieces.push(pl.piece);
              strips[pl.targetIdx].usedRun = round1(
                strips[pl.targetIdx].usedRun + kerf + pl.piece.runDim
              );
            }
            strips.splice(donorIdx, 1);
            improved = true;
            break;
          }
        }
      }
    };

    if (maxTailDiffMm > 0 && strips.length > 1) {
      // Step 2B-1: Pool near-width adjacent buckets (diff <= min(30, maxTailDiffMm)) bottom-up
      // so narrow leftovers (e.g. 900x350) are isolated BEFORE wide tails get consumed by small pieces!
      const narrowTol = Math.min(30, maxTailDiffMm);
      const uniqueDims = Array.from(new Set(strips.map((s) => s.stripDim))).sort((a, b) => a - b);
      for (let i = 0; i < uniqueDims.length - 1; i++) {
        const lo = uniqueDims[i];
        const hi = uniqueDims[i + 1];
        if (hi - lo > narrowTol + EPS) continue;

        const matchingIndices: number[] = [];
        const combinedPieces: OrientedStripPiece[] = [];
        strips.forEach((st, idx) => {
          if (Math.abs(st.stripDim - hi) < 0.15 || Math.abs(st.stripDim - lo) < 0.15) {
            matchingIndices.push(idx);
            combinedPieces.push(...st.pieces);
          }
        });
        if (matchingIndices.length <= 1) continue;

        const pool = [...combinedPieces].sort((a, b) => b.runDim - a.runDim);
        const repacked: UniformStrip[] = [];
        while (pool.length > 0) {
          const seed = pool[0];
          let bestPick: number[] = [0];
          let bestUsed = seed.runDim;
          let steps = 0;
          const dfs2 = (pos: number, cur: number[], curUsed: number) => {
            if (++steps > 800) return;
            if (curUsed > bestUsed + 0.1) {
              bestUsed = curUsed;
              bestPick = [...cur];
            }
            if (maxRunSpan - curUsed < 12) return;
            let lastRun = -1;
            for (let j = pos; j < pool.length; j++) {
              const r = pool[j].runDim;
              if (Math.abs(r - lastRun) < 0.15) continue;
              const nextUsed = round1(curUsed + kerf + r);
              if (nextUsed <= maxRunSpan + EPS) {
                lastRun = r;
                cur.push(j);
                dfs2(j + 1, cur, nextUsed);
                cur.pop();
                if (maxRunSpan - bestUsed < 12) return;
              }
            }
          };
          dfs2(1, [0], seed.runDim);
          const chosenSet = new Set(bestPick);
          const chosenPieces = bestPick.map((idx) => pool[idx]);
          const actualMaxH = Math.max(...chosenPieces.map((cp) => cp.stripDim));
          repacked.push({
            stripDim: actualMaxH,
            pieces: chosenPieces,
            usedRun: bestUsed,
          });
          const nextPool = pool.filter((_, idx) => !chosenSet.has(idx));
          pool.length = 0;
          pool.push(...nextPool);
        }

        const oldMinFill = Math.min(...matchingIndices.map((idx) => strips[idx].usedRun));
        const newMinFill = Math.min(...repacked.map((st) => st.usedRun));
        if (
          repacked.length < matchingIndices.length ||
          (repacked.length === matchingIndices.length && newMinFill < oldMinFill - 200)
        ) {
          const removeSet = new Set(matchingIndices);
          const kept = strips.filter((_, idx) => !removeSet.has(idx));
          strips.length = 0;
          strips.push(...kept, ...repacked);
        }
      }

      // Step 2B-2: Eliminate sparse strips prioritizing larger donor pieces first, then smallest fill
      runDonorElimination(true);
      runDonorElimination(false);
    }
  } else {
    oriented.sort((a, b) => {
      if (Math.abs(b.stripDim - a.stripDim) > 0.15) return b.stripDim - a.stripDim;
      return b.runDim - a.runDim;
    });
    for (const item of oriented) {
      let bestIdx = -1;
      let bestScore = Infinity;

      for (let i = 0; i < strips.length; i++) {
        const st = strips[i];
        const diff = st.stripDim - item.stripDim;
        if (diff < -EPS || diff > maxTailDiffMm + EPS) continue;
        const neededRun = st.usedRun + kerf + item.runDim;
        if (neededRun > maxRunSpan + EPS) continue;

        const remRun = maxRunSpan - neededRun;
        const sc = (diff > 0.15 ? 100000 + diff * 100 : 0) + remRun;
        if (sc < bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }

      if (bestIdx !== -1) {
        strips[bestIdx].pieces.push(item);
        strips[bestIdx].usedRun = round1(strips[bestIdx].usedRun + kerf + item.runDim);
      } else {
        strips.push({
          stripDim: item.stripDim,
          pieces: [item],
          usedRun: item.runDim,
        });
      }
    }
  }

  // Step 3: Pack strips onto sheets using 1D Best-Fit Decreasing or Exact Subset-Sum!
  interface SheetStripBucket {
    container: StockContainer;
    strips: UniformStrip[];
    usedSpan: number;
    maxSpan: number;
    maxRun: number;
  }

  const drafts: SheetStripBucket[] = [];
  const availableRemnants = [...remnantPool];

  if (packMode === 'subset' || packMode === 'max_area_last_waste') {
    const maximizeArea = packMode === 'max_area_last_waste';
    const stripArea = (st: UniformStrip) =>
      st.pieces.reduce((s, p) => s + p.placedLength * p.placedWidth, 0);

    // Sheet-by-sheet exact subset-sum filler:
    // - 'subset': fills each sheet as close to 100% strip height as possible
    // - 'max_area_last_waste': packs the highest-area strips solidly into Sheets 1..(N-1)
    //   so ALL leftover fire concentrates into ONE big clean usable slab on the LAST sheet!
    const remaining = [...strips].sort((a, b) =>
      maximizeArea
        ? stripArea(b) - stripArea(a) || b.stripDim - a.stripDim
        : b.stripDim - a.stripDim
    );
    while (remaining.length > 0) {
      const first = remaining[0];
      let chosenRemIdx = -1;
      let smallestRemArea = Infinity;
      for (let r = 0; r < availableRemnants.length; r++) {
        const rem = availableRemnants[r];
        const rL = rem.length - rem.trim.left - rem.trim.right;
        const rW = rem.width - rem.trim.top - rem.trim.bottom;
        const rSpan = axis === 'H' ? rW : rL;
        const rRun = axis === 'H' ? rL : rW;
        if (first.stripDim <= rSpan + EPS && first.usedRun <= rRun + EPS) {
          const area = rem.length * rem.width;
          if (area < smallestRemArea) {
            smallestRemArea = area;
            chosenRemIdx = r;
          }
        }
      }

      const container =
        chosenRemIdx !== -1 ? availableRemnants.splice(chosenRemIdx, 1)[0] : fullSheetTemplate;
      const cL = round1(container.length - container.trim.left - container.trim.right);
      const cW = round1(container.width - container.trim.top - container.trim.bottom);
      const cSpan = axis === 'H' ? cW : cL;
      const cRun = axis === 'H' ? cL : cW;

      const eligibleIndices: number[] = [];
      for (let i = 0; i < remaining.length; i++) {
        if (remaining[i].usedRun <= cRun + EPS && remaining[i].stripDim <= cSpan + EPS) {
          eligibleIndices.push(i);
        }
      }

      let bestSubset: number[] = [eligibleIndices[0]];
      let bestSum = remaining[eligibleIndices[0]].stripDim;
      let bestArea = stripArea(remaining[eligibleIndices[0]]);
      let bestSamePairs = 0;
      let steps = 0;

      const dfs = (pos: number, curIndices: number[], curSum: number, curArea: number) => {
        if (++steps > 600) return;
        let samePairs = 0;
        for (let k = 1; k < curIndices.length; k++) {
          if (Math.abs(remaining[curIndices[k]].stripDim - remaining[curIndices[k - 1]].stripDim) < 0.2) {
            samePairs++;
          }
        }
        const isBetter = maximizeArea
          ? curArea > bestArea + 500 ||
            (Math.abs(curArea - bestArea) <= 500 &&
              (curSum > bestSum + 0.5 ||
                (Math.abs(curSum - bestSum) <= 0.5 && samePairs > bestSamePairs)))
          : curSum > bestSum + 0.5 ||
            (Math.abs(curSum - bestSum) <= 0.5 && samePairs > bestSamePairs);

        if (isBetter) {
          bestSum = curSum;
          bestArea = curArea;
          bestSubset = [...curIndices];
          bestSamePairs = samePairs;
        }
        if (!maximizeArea && cSpan - curSum < 15) return;

        let lastKey = '';
        for (let j = pos; j < eligibleIndices.length; j++) {
          const idx = eligibleIndices[j];
          const st = remaining[idx];
          const dim = st.stripDim;
          const area = stripArea(st);
          const k = maximizeArea
            ? `${Math.round(dim * 10)}:${Math.round(area / 10000)}`
            : `${Math.round(dim * 10)}`;
          if (k === lastKey) continue;
          const nextSum = round1(curSum + kerf + dim);
          if (nextSum <= cSpan + EPS) {
            lastKey = k;
            curIndices.push(idx);
            dfs(j + 1, curIndices, nextSum, curArea + area);
            curIndices.pop();
            if (!maximizeArea && cSpan - bestSum < 12) return;
          }
        }
      };

      dfs(
        1,
        [eligibleIndices[0]],
        remaining[eligibleIndices[0]].stripDim,
        stripArea(remaining[eligibleIndices[0]])
      );

      const chosenSet = new Set(bestSubset);
      const chosenStrips = bestSubset.map((i) => remaining[i]);
      drafts.push({
        container,
        strips: chosenStrips,
        usedSpan: bestSum,
        maxSpan: cSpan,
        maxRun: cRun,
      });

      const remainingNext = remaining.filter((_, i) => !chosenSet.has(i));
      remaining.length = 0;
      remaining.push(...remainingNext);
    }
  } else {
    // 1D Best-Fit Decreasing (BFD) on strip heights!
    const sortedStrips = [...strips].sort((a, b) => b.stripDim - a.stripDim);
    for (const strip of sortedStrips) {
      let bestDraftIdx = -1;
      let bestScore = Infinity;

      for (let i = 0; i < drafts.length; i++) {
        const d = drafts[i];
        if (strip.usedRun > d.maxRun + EPS) continue;
        const needed = d.usedSpan === 0 ? strip.stripDim : d.usedSpan + kerf + strip.stripDim;
        if (needed > d.maxSpan + EPS) continue;

        const remSpan = d.maxSpan - needed;
        const hasSame = d.strips.some((s) => Math.abs(s.stripDim - strip.stripDim) < 0.2);
        // Pure BFD minimizes leftover height (remSpan); same_width_bfd adds small 60mm preference for same width
        const sc = remSpan - (packMode === 'same_width_bfd' && hasSame ? 60 : 0);
        if (sc < bestScore) {
          bestScore = sc;
          bestDraftIdx = i;
        }
      }

      if (bestDraftIdx !== -1) {
        const d = drafts[bestDraftIdx];
        d.strips.push(strip);
        d.usedSpan = round1(d.usedSpan === 0 ? strip.stripDim : d.usedSpan + kerf + strip.stripDim);
        continue;
      }

      let chosenRemIdx = -1;
      let smallestRemArea = Infinity;
      for (let r = 0; r < availableRemnants.length; r++) {
        const rem = availableRemnants[r];
        const rL = rem.length - rem.trim.left - rem.trim.right;
        const rW = rem.width - rem.trim.top - rem.trim.bottom;
        const rSpan = axis === 'H' ? rW : rL;
        const rRun = axis === 'H' ? rL : rW;
        if (strip.stripDim <= rSpan + EPS && strip.usedRun <= rRun + EPS) {
          const area = rem.length * rem.width;
          if (area < smallestRemArea) {
            smallestRemArea = area;
            chosenRemIdx = r;
          }
        }
      }

      const container =
        chosenRemIdx !== -1 ? availableRemnants.splice(chosenRemIdx, 1)[0] : fullSheetTemplate;
      const cL = round1(container.length - container.trim.left - container.trim.right);
      const cW = round1(container.width - container.trim.top - container.trim.bottom);
      drafts.push({
        container,
        strips: [strip],
        usedSpan: strip.stripDim,
        maxSpan: axis === 'H' ? cW : cL,
        maxRun: axis === 'H' ? cL : cW,
      });
    }
  }

  // Step 4: Convert each SheetStripBucket into a geometrically exact OpenSheet
  return drafts.map((draft) => {
    const sheet = createOpenSheet(draft.container, kerf);
    sheet.freeNodes = [];

    // Sort strips inside each sheet by stripDim descending -> identical widths always adjacent!
    const sortedStrips = [...draft.strips].sort((a, b) => b.stripDim - a.stripDim);

    if (axis === 'H') {
      let cursorY = sheet.usableY;
      let remW = sheet.usableWidth;

      for (let sIdx = 0; sIdx < sortedStrips.length; sIdx++) {
        const strip = sortedStrips[sIdx];
        const h = strip.stripDim;

        if (remW - h > EPS) {
          const cutY = round1(cursorY + h);
          sheet.cuts.push({
            orientation: 'H',
            x1: sheet.usableX,
            y1: cutY,
            x2: round1(sheet.usableX + sheet.usableLength),
            y2: cutY,
            blockX: sheet.usableX,
            blockY: cursorY,
            blockLength: sheet.usableLength,
            blockWidth: remW,
            cutOffset: round1(h),
            length: sheet.usableLength,
            stage: 1,
          });
        }

        let cursorX = sheet.usableX;
        let remL = sheet.usableLength;
        for (const item of strip.pieces) {
          sheet.placedParts.push({
            instanceId: item.piece.instanceId,
            partId: item.piece.partId,
            code: item.piece.code,
            name: item.piece.name,
            x: round1(cursorX),
            y: round1(cursorY),
            length: round1(item.placedLength),
            width: round1(item.placedWidth),
            netLength: item.piece.netLength,
            netWidth: item.piece.netWidth,
            cutLength: item.piece.cutLength,
            cutWidth: item.piece.cutWidth,
            rotated: item.rotated,
            grain: item.piece.grain,
            edgeBanding: item.piece.edgeBanding,
            placedEdgeBanding: item.rotated
              ? rotateEdgeBandingCW(item.piece.edgeBanding)
              : { ...item.piece.edgeBanding },
            groove: item.piece.groove,
            placedGroove: item.rotated
              ? rotateGrooveCW(item.piece.groove)
              : item.piece.groove
                ? { ...item.piece.groove }
                : undefined,
            hinge: item.piece.hinge,
            placedHinge: item.rotated
              ? rotateHingeCW(item.piece.hinge)
              : item.piece.hinge
                ? { ...item.piece.hinge }
                : undefined,
            color: item.piece.color,
          });

          if (remL - item.placedLength > EPS) {
            const cutX = round1(cursorX + item.placedLength);
            sheet.cuts.push({
              orientation: 'V',
              x1: cutX,
              y1: cursorY,
              x2: cutX,
              y2: round1(cursorY + h),
              blockX: cursorX,
              blockY: cursorY,
              blockLength: remL,
              blockWidth: h,
              cutOffset: round1(item.placedLength),
              length: round1(h),
              stage: 2,
            });
          }

          // If this tail piece is narrower than strip height h, emit the clean Stage 3 width trim cut!
          if (h - item.placedWidth > EPS) {
            const trimY = round1(cursorY + item.placedWidth);
            sheet.cuts.push({
              orientation: 'H',
              x1: cursorX,
              y1: trimY,
              x2: round1(cursorX + item.placedLength),
              y2: trimY,
              blockX: cursorX,
              blockY: cursorY,
              blockLength: round1(item.placedLength),
              blockWidth: round1(h),
              cutOffset: round1(item.placedWidth),
              length: round1(item.placedLength),
              stage: 3,
            });
            const remSubH = round1(h - item.placedWidth - kerf);
            if (remSubH > 1) {
              sheet.freeNodes.push({
                id: `sub-${sIdx}-${cursorX}`,
                x: cursorX,
                y: round1(cursorY + item.placedWidth + kerf),
                length: round1(item.placedLength),
                width: remSubH,
                stage: 3,
              });
            }
          }

          cursorX = round1(cursorX + item.placedLength + kerf);
          remL = round1(remL - item.placedLength - kerf);
        }

        if (remL > 1) {
          sheet.freeNodes.push({
            id: `tail-${sIdx}`,
            x: cursorX,
            y: cursorY,
            length: remL,
            width: round1(h),
            stage: 2,
          });
        }

        cursorY = round1(cursorY + h + kerf);
        remW = round1(remW - h - kerf);
      }

      if (remW > 1) {
        sheet.freeNodes.push({
          id: 'bottom-slab',
          x: sheet.usableX,
          y: cursorY,
          length: sheet.usableLength,
          width: remW,
          stage: 1,
        });
      }
    } else {
      let cursorX = sheet.usableX;
      let remL = sheet.usableLength;

      for (let sIdx = 0; sIdx < sortedStrips.length; sIdx++) {
        const strip = sortedStrips[sIdx];
        const w = strip.stripDim;

        if (remL - w > EPS) {
          const cutX = round1(cursorX + w);
          sheet.cuts.push({
            orientation: 'V',
            x1: cutX,
            y1: sheet.usableY,
            x2: cutX,
            y2: round1(sheet.usableY + sheet.usableWidth),
            blockX: cursorX,
            blockY: sheet.usableY,
            blockLength: remL,
            blockWidth: sheet.usableWidth,
            cutOffset: round1(w),
            length: sheet.usableWidth,
            stage: 1,
          });
        }

        let cursorY = sheet.usableY;
        let remW = sheet.usableWidth;
        for (const item of strip.pieces) {
          sheet.placedParts.push({
            instanceId: item.piece.instanceId,
            partId: item.piece.partId,
            code: item.piece.code,
            name: item.piece.name,
            x: round1(cursorX),
            y: round1(cursorY),
            length: round1(item.placedLength),
            width: round1(item.placedWidth),
            netLength: item.piece.netLength,
            netWidth: item.piece.netWidth,
            cutLength: item.piece.cutLength,
            cutWidth: item.piece.cutWidth,
            rotated: item.rotated,
            grain: item.piece.grain,
            edgeBanding: item.piece.edgeBanding,
            placedEdgeBanding: item.rotated
              ? rotateEdgeBandingCW(item.piece.edgeBanding)
              : { ...item.piece.edgeBanding },
            groove: item.piece.groove,
            placedGroove: item.rotated
              ? rotateGrooveCW(item.piece.groove)
              : item.piece.groove
                ? { ...item.piece.groove }
                : undefined,
            hinge: item.piece.hinge,
            placedHinge: item.rotated
              ? rotateHingeCW(item.piece.hinge)
              : item.piece.hinge
                ? { ...item.piece.hinge }
                : undefined,
            color: item.piece.color,
          });

          if (remW - item.placedWidth > EPS) {
            const cutY = round1(cursorY + item.placedWidth);
            sheet.cuts.push({
              orientation: 'H',
              x1: cursorX,
              y1: cutY,
              x2: round1(cursorX + w),
              y2: cutY,
              blockX: cursorX,
              blockY: cursorY,
              blockLength: w,
              blockWidth: remW,
              cutOffset: round1(item.placedWidth),
              length: round1(w),
              stage: 2,
            });
          }

          if (w - item.placedLength > EPS) {
            const trimX = round1(cursorX + item.placedLength);
            sheet.cuts.push({
              orientation: 'V',
              x1: trimX,
              y1: cursorY,
              x2: trimX,
              y2: round1(cursorY + item.placedWidth),
              blockX: cursorX,
              blockY: cursorY,
              blockLength: round1(w),
              blockWidth: round1(item.placedWidth),
              cutOffset: round1(item.placedLength),
              length: round1(item.placedWidth),
              stage: 3,
            });
            const remSubL = round1(w - item.placedLength - kerf);
            if (remSubL > 1) {
              sheet.freeNodes.push({
                id: `sub-${sIdx}-${cursorY}`,
                x: round1(cursorX + item.placedLength + kerf),
                y: cursorY,
                length: remSubL,
                width: round1(item.placedWidth),
                stage: 3,
              });
            }
          }

          cursorY = round1(cursorY + item.placedWidth + kerf);
          remW = round1(remW - item.placedWidth - kerf);
        }

        if (remW > 1) {
          sheet.freeNodes.push({
            id: `tail-${sIdx}`,
            x: cursorX,
            y: cursorY,
            length: round1(w),
            width: remW,
            stage: 2,
          });
        }

        cursorX = round1(cursorX + w + kerf);
        remL = round1(remL - w - kerf);
      }

      if (remL > 1) {
        sheet.freeNodes.push({
          id: 'right-slab',
          x: cursorX,
          y: sheet.usableY,
          length: remL,
          width: sheet.usableWidth,
          stage: 1,
        });
      }
    }

    return sheet;
  });
}

function isBetterYatarDaire(a: EvaluatedMaterialCandidate, b: EvaluatedMaterialCandidate): boolean {
  // #1 NEVER waste extra full sheets vs the minimum sheet count!
  if (a.fullSheetCount !== b.fullSheetCount) return a.fullSheetCount < b.fullSheetCount;
  if (Math.abs(a.totalSheetArea - b.totalSheetArea) > 100) return a.totalSheetArea < b.totalSheetArea;
  // #2 Strictly minimize returning to a previously changed fence setting!
  if (a.fenceReturns !== b.fenceReturns) return a.fenceReturns < b.fenceReturns;
  // #3 Strongly prefer pure 2-stage uniform strip layouts over chaotic mixed-orientation cuts!
  if (a.isPureStrip !== b.isPureStrip) return a.isPureStrip;
  // #4 Concentrate maximum leftover/artık onto the LAST sheet (pack sheets 1..N-1 full!)
  if (Math.abs(a.lastSheetMaxSlab - b.lastSheetMaxSlab) > 80_000) {
    return a.lastSheetMaxSlab > b.lastSheetMaxSlab;
  }
  if (Math.abs(a.nonLastAvgEfficiency - b.nonLastAvgEfficiency) > 0.8) {
    return a.nonLastAvgEfficiency > b.nonLastAvgEfficiency;
  }
  // #5 Strictly minimize total fence setting changes!
  if (a.fenceChanges !== b.fenceChanges) return a.fenceChanges < b.fenceChanges;
  // #6 Shorter total cut length
  return a.totalCutLength < b.totalCutLength;
}

/**
 * Generates a rich, deduplicated pool of high-quality guillotine & constant-fence strip candidates
 * for a material group, including iterative "Empty the Last Sheet" local search to eliminate
 * any unnecessary extra sheet!
 */
function generateMaterialCandidatePool(
  material: MaterialGroup,
  parts: PartItem[],
  remnants: RemnantStock[],
  settings: OptimizationSettings
): {
  minFire: EvaluatedMaterialCandidate | null;
  yatarDaire: EvaluatedMaterialCandidate | null;
  altPlan: EvaluatedMaterialCandidate | null;
  unplaced: UnplacedPart[];
} {
  const kerf = Math.max(0, settings.kerf);
  const minRemLong = Math.max(settings.minUsableRemnantLength, settings.minUsableRemnantWidth);
  const minRemShort = Math.min(settings.minUsableRemnantLength, settings.minUsableRemnantWidth);

  const fullSheetTemplate: StockContainer = {
    length: material.sheetLength,
    width: material.sheetWidth,
    trim: { ...settings.trim },
    isRemnant: false,
  };

  const fullUsableL =
    fullSheetTemplate.length - fullSheetTemplate.trim.left - fullSheetTemplate.trim.right;
  const fullUsableW =
    fullSheetTemplate.width - fullSheetTemplate.trim.top - fullSheetTemplate.trim.bottom;

  const remnantPool: StockContainer[] = [];
  for (const r of remnants) {
    if (r.quantity <= 0 || r.length <= 0 || r.width <= 0) continue;
    for (let q = 0; q < r.quantity; q++) {
      remnantPool.push({
        length: r.length,
        width: r.width,
        trim: { top: 0, bottom: 0, left: 0, right: 0 },
        isRemnant: true,
        remnantNote: r.note || `Artık ${r.length}×${r.width}`,
      });
    }
  }

  const placeablePieces: ExpandedPiece[] = [];
  const unplaced: UnplacedPart[] = [];

  parts.forEach((part, partIdx) => {
    if (part.quantity <= 0 || part.length <= 0 || part.width <= 0) return;
    const { cutLength, cutWidth } = getCutDimensions(part, settings.deductEdgeBanding);
    const color = PART_PALETTE[partIdx % PART_PALETTE.length];

    const samplePiece: ExpandedPiece = {
      instanceId: '',
      partId: part.id,
      code: part.code,
      name: part.name,
      netLength: part.length,
      netWidth: part.width,
      cutLength,
      cutWidth,
      grain: part.grain,
      edgeBanding: part.edgeBanding,
      groove: part.groove,
      hinge: part.hinge,
      color,
      area: cutLength * cutWidth,
    };

    const fitsFull =
      fullUsableL > 0 && fullUsableW > 0 && canPieceFitInBounds(samplePiece, fullUsableL, fullUsableW);
    const fitsRemnant = remnantPool.some((r) => canPieceFitInBounds(samplePiece, r.length, r.width));

    if (!fitsFull && !fitsRemnant) {
      const reason =
        part.grain !== 'free'
          ? `Su yönü sabit (${part.grain === 'length' ? 'Boyuna' : 'Enine'}) iken net tabaka alanına (${fullUsableL}×${fullUsableW} mm) sığmıyor.`
          : `Kesim ölçüsü (${cutLength}×${cutWidth} mm) net tabaka alanından (${fullUsableL}×${fullUsableW} mm) büyük.`;
      for (let q = 0; q < part.quantity; q++) {
        unplaced.push({
          partId: part.id,
          code: part.code,
          name: part.name,
          materialId: material.id,
          materialName: material.name,
          cutLength,
          cutWidth,
          reason,
        });
      }
      return;
    }

    for (let q = 0; q < part.quantity; q++) {
      placeablePieces.push({
        ...samplePiece,
        instanceId: `${part.id}#${q + 1}`,
      });
    }
  });

  if (placeablePieces.length === 0) {
    return { minFire: null, yatarDaire: null, altPlan: null, unplaced };
  }

  const allCandidates: EvaluatedMaterialCandidate[] = [];
  const seenSigs = new Set<string>();
  const state: {
    bestMinFire: EvaluatedMaterialCandidate | null;
    bestYatarDaire: EvaluatedMaterialCandidate | null;
    bestOpenSheetsForLS: OpenSheet[] | null;
  } = {
    bestMinFire: null,
    bestYatarDaire: null,
    bestOpenSheetsForLS: null,
  };

  const register = (openSheets: OpenSheet[] | null, name: string, isPureStrip = false) => {
    if (!openSheets || openSheets.length === 0) return;
    const ev = buildEvaluatedCandidate(
      openSheets,
      material,
      kerf,
      minRemLong,
      minRemShort,
      name,
      isPureStrip
    );
    if (!seenSigs.has(ev.signature)) {
      seenSigs.add(ev.signature);
      allCandidates.push(ev);
    }
    if (!state.bestMinFire || isBetterMinFire(ev, state.bestMinFire)) {
      state.bestMinFire = ev;
      state.bestOpenSheetsForLS = openSheets;
    }
    if (!state.bestYatarDaire || isBetterYatarDaire(ev, state.bestYatarDaire)) {
      state.bestYatarDaire = ev;
    }
  };

  const allowH = settings.cutPriority === 'auto' || settings.cutPriority === 'horizontal_first';
  const allowV = settings.cutPriority === 'auto' || settings.cutPriority === 'vertical_first';

  // 1. Optimal 2-Stage Strip + BFD / Subset-Sum Sheet Packers + Tail-Filled Strips (both H & V!)
  const stripAxes: Array<'H' | 'V'> = [];
  if (allowH) stripAxes.push('H');
  if (allowV) stripAxes.push('V');

  for (const ax of stripAxes) {
    const dirLabel = ax === 'H' ? 'Boyuna' : 'Enine';
    for (const tailDiff of [0, 30, 60, 150] as const) {
      for (const stripBuild of ['width_band', 'subset_run', 'bfd'] as const) {
        if (tailDiff === 0 && stripBuild === 'width_band') continue;
        for (const orientMode of ['long_along_run', 'freq'] as const) {
          for (const packMode of ['max_area_last_waste', 'subset', 'bfd', 'same_width_bfd'] as const) {
            register(
              runOptimalStripSheetPacker(
                placeablePieces,
                remnantPool,
                fullSheetTemplate,
                kerf,
                ax,
                tailDiff,
                orientMode,
                packMode,
                stripBuild
              ),
              tailDiff === 0
                ? `Yatar Daire (${dirLabel} Saf Şerit)`
                : `Yatar Daire (${dirLabel} Sabit Şerit)`,
              true
            );
          }
        }
      }
    }
  }

  if (allowH) {
    register(
      runTailFilledStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'H', true),
      'Yatar Daire (Boyuna Şerit + Uç Değerlendirme)',
      true
    );
    register(
      runTailFilledStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'H', false),
      'Yatar Daire (Boyuna Sabit Şerit)',
      true
    );
    register(
      runConstantFenceStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'H', 'dim_desc'),
      'Saf Boyuna Sabit Siper',
      true
    );
    register(
      runConstantFenceStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'H', 'count_desc'),
      'Saf Boyuna Sabit Siper (Sık En)',
      true
    );
    register(
      runStripGuillotinePacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'H'),
      'Boyuna Şerit Giyotin',
      true
    );
  }
  if (allowV) {
    register(
      runTailFilledStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'V', true),
      'Yatar Daire (Enine Şerit + Uç Değerlendirme)',
      true
    );
    register(
      runTailFilledStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'V', false),
      'Yatar Daire (Enine Sabit Şerit)',
      true
    );
    register(
      runConstantFenceStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'V', 'dim_desc'),
      'Saf Enine Sabit Siper',
      true
    );
    register(
      runConstantFenceStripPacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'V', 'count_desc'),
      'Saf Enine Sabit Siper (Sık Boy)',
      true
    );
    register(
      runStripGuillotinePacker(placeablePieces, remnantPool, fullSheetTemplate, kerf, 'V'),
      'Enine Şerit Giyotin',
      true
    );
  }

  // 2. Comprehensive Guillotine Portfolio (6 heuristics × 8 sort orders × split rules)
  const heuristics: PlacementHeuristic[] = [
    'BSSF',
    'BLSF',
    'BAF',
    'BL_HORIZONTAL',
    'BL_VERTICAL',
  ];
  const sortModes: SortMode[] = [
    'AREA_DESC',
    'MAX_SIDE_DESC',
    'LENGTH_DESC',
    'WIDTH_DESC',
    'PERIMETER_DESC',
    'GROUP_WIDTH_DESC',
    'GROUP_LENGTH_DESC',
    'MIN_SIDE_DESC',
  ];
  const splitRules: SplitRule[] =
    settings.cutPriority === 'horizontal_first'
      ? ['HORIZONTAL', 'SLA']
      : settings.cutPriority === 'vertical_first'
        ? ['VERTICAL', 'SLA']
        : ['SLA', 'LLA', 'HORIZONTAL', 'VERTICAL'];

  for (const sortMode of sortModes) {
    const ordered = sortPieces(placeablePieces, sortMode);
    for (const heuristic of heuristics) {
      for (const splitRule of splitRules) {
        const res = runGuillotinePacker(
          ordered,
          remnantPool,
          fullSheetTemplate,
          kerf,
          heuristic,
          splitRule,
          settings.cutPriority,
          true
        );
        const label =
          splitRule === 'HORIZONTAL'
            ? `Boyuna Giyotin (${heuristic})`
            : splitRule === 'VERTICAL'
              ? `Enine Giyotin (${heuristic})`
              : `Minimum Fire Giyotin (${heuristic}/${splitRule})`;
        register(res, label, false);
      }
    }
  }

  // First-fit dense filling (packs sheet 1 completely before opening sheet 2)
  for (const sortMode of ['AREA_DESC', 'MAX_SIDE_DESC', 'GROUP_WIDTH_DESC', 'GROUP_LENGTH_DESC'] as SortMode[]) {
    const ordered = sortPieces(placeablePieces, sortMode);
    for (const heuristic of ['BSSF', 'BAF', 'BL_HORIZONTAL', 'BL_VERTICAL'] as PlacementHeuristic[]) {
      for (const splitRule of splitRules) {
        const res = runGuillotinePacker(
          ordered,
          remnantPool,
          fullSheetTemplate,
          kerf,
          heuristic,
          splitRule,
          settings.cutPriority,
          false
        );
        register(res, `Yoğun Dolgu (${heuristic}/${splitRule})`, false);
      }
    }
  }

  // 3. "Son Tabakayı Eritme" (Last-Sheet Elimination + Multi-Start Local Search)
  // If we haven't already hit the theoretical lower bound (or if we can reduce fence returns!),
  // run fast seeded permutations promoting sparse-sheet pieces to the front!
  const totalPieceArea = placeablePieces.reduce((s, p) => s + p.area, 0);
  const usableSheetArea = Math.max(1, fullUsableL * fullUsableW);
  const theoreticalMinSheets = Math.max(1, Math.ceil(totalPieceArea / usableSheetArea));
  const pieceById = new Map(placeablePieces.map((p) => [p.instanceId, p]));

  if (placeablePieces.length >= 3 && state.bestOpenSheetsForLS) {
    const lsStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rng = createSeededRng(42 + placeablePieces.length * 131);
    const lsHeuristics: PlacementHeuristic[] = ['BSSF', 'BAF', 'BL_HORIZONTAL', 'BL_VERTICAL'];
    const maxIters =
      state.bestMinFire && state.bestMinFire.fullSheetCount > theoreticalMinSheets ? 90 : 30;

    let currentOrder = sortPieces(placeablePieces, 'AREA_DESC');

    for (let iter = 0; iter < maxIters; iter++) {
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - lsStart;
      if (elapsed > 65) break; // Keep total optimization ultra-snappy!

      let candidateOrder: ExpandedPiece[];

      if (iter % 3 === 0 && state.bestOpenSheetsForLS && state.bestOpenSheetsForLS.length > 1) {
        // Strategy A: Promote pieces from the LEAST-FILLED sheet to the very front!
        let sparsestIdx = 0;
        let lowestUsed = Infinity;
        state.bestOpenSheetsForLS.forEach((sh, idx) => {
          const used = sh.placedParts.reduce((s, pp) => s + pp.length * pp.width, 0);
          if (used < lowestUsed) {
            lowestUsed = used;
            sparsestIdx = idx;
          }
        });

        const promotedIds = new Set(
          state.bestOpenSheetsForLS[sparsestIdx].placedParts.map((pp) => pp.instanceId)
        );
        const promoted: ExpandedPiece[] = [];
        const rest: ExpandedPiece[] = [];
        for (const p of currentOrder) {
          if (promotedIds.has(p.instanceId)) promoted.push(p);
          else rest.push(p);
        }
        // Slight shuffle inside promoted or rest for diversity
        if (iter > 0 && rest.length > 2) {
          const a = Math.floor(rng() * rest.length);
          const b = Math.floor(rng() * rest.length);
          [rest[a], rest[b]] = [rest[b], rest[a]];
        }
        candidateOrder = [...promoted, ...rest];
      } else {
        // Strategy B: Perturb current best ordering by swapping 2-3 pieces or rotating a slice
        candidateOrder = [...currentOrder];
        const swaps = 1 + Math.floor(rng() * 3);
        for (let k = 0; k < swaps; k++) {
          const a = Math.floor(rng() * candidateOrder.length);
          const b = Math.floor(rng() * candidateOrder.length);
          [candidateOrder[a], candidateOrder[b]] = [candidateOrder[b], candidateOrder[a]];
        }
      }

      const h = lsHeuristics[iter % lsHeuristics.length];
      const sr = splitRules[iter % splitRules.length];
      const bestFitAcross = iter % 2 === 0;

      const beforeSheets = state.bestMinFire ? state.bestMinFire.fullSheetCount : Infinity;
      const res = runGuillotinePacker(
        candidateOrder,
        remnantPool,
        fullSheetTemplate,
        kerf,
        h,
        sr,
        settings.cutPriority,
        bestFitAcross
      );

      register(res, `Akıllı Optimizasyon (${h}/${sr})`, false);

      if (state.bestMinFire && state.bestMinFire.fullSheetCount < beforeSheets) {
        // Sheet eliminated! Adopt the winning order as new base!
        currentOrder = candidateOrder;
      } else if (iter % 5 === 0 && state.bestOpenSheetsForLS) {
        // Rebuild order from current best sheets
        const rebuilt: ExpandedPiece[] = [];
        for (const sh of state.bestOpenSheetsForLS) {
          for (const pp of sh.placedParts) {
            const orig = pieceById.get(pp.instanceId);
            if (orig) rebuilt.push(orig);
          }
        }
        if (rebuilt.length === placeablePieces.length) currentOrder = rebuilt;
      }
    }
  }

  // Pick Plan 3 (Alternatif Plan): genuinely distinct layout!
  // Priority:
  // A) If Yatar Daire had fenceReturns > 0, look for a pure 0-return strip plan (even if +1 sheet)
  // B) Otherwise, pick the best candidate with a DIFFERENT primary cut axis or distinct layout
  //    at the minimum possible sheet count!
  const yatarSig = state.bestYatarDaire?.signature;
  const minFireSig = state.bestMinFire?.signature;
  const distinctCandidates = allCandidates.filter(
    (c) => c.signature !== yatarSig && c.signature !== minFireSig
  );

  let bestAlt: EvaluatedMaterialCandidate | null = null;
  if (state.bestYatarDaire && state.bestYatarDaire.fenceReturns > 0) {
    const zeroReturnPure = distinctCandidates
      .filter((c) => c.fenceReturns === 0)
      .sort((a, b) =>
        a.fullSheetCount !== b.fullSheetCount
          ? a.fullSheetCount - b.fullSheetCount
          : a.fenceChanges - b.fenceChanges
      );
    if (zeroReturnPure.length > 0) {
      bestAlt = zeroReturnPure[0];
    }
  }

  if (!bestAlt && distinctCandidates.length > 0) {
    // Prefer opposite primary axis at minimum sheet count
    const preferredAxis =
      state.bestYatarDaire?.primaryAxis === 'H'
        ? 'V'
        : state.bestYatarDaire?.primaryAxis === 'V'
          ? 'H'
          : 'V';
    const oppositeAxis = distinctCandidates.filter((c) => c.primaryAxis === preferredAxis);
    const pool = oppositeAxis.length > 0 ? oppositeAxis : distinctCandidates;
    pool.sort((a, b) => (isBetterMinFire(a, b) ? -1 : 1));
    bestAlt = pool[0];
  }

  if (!bestAlt) {
    bestAlt = state.bestMinFire || state.bestYatarDaire;
  }

  return {
    minFire: state.bestMinFire,
    yatarDaire: state.bestYatarDaire,
    altPlan: bestAlt,
    unplaced,
  };
}

function optimizeMaterialGroup(
  material: MaterialGroup,
  parts: PartItem[],
  remnants: RemnantStock[],
  settings: OptimizationSettings,
  planMode: PlanModeId = 'min_fire'
): {
  sheets: SheetPlan[];
  unplaced: UnplacedPart[];
} {
  const pool = generateMaterialCandidatePool(material, parts, remnants, settings);
  const chosen =
    planMode === 'yatar_daire'
      ? pool.yatarDaire
      : planMode === 'alt_yon'
        ? pool.altPlan
        : pool.minFire;
  return {
    sheets: chosen ? chosen.sheets : [],
    unplaced: pool.unplaced,
  };
}

function buildGroupedSheets(allSheets: SheetPlan[]): GroupedSheetPlan[] {
  const groups: GroupedSheetPlan[] = [];
  const bySignature = new Map<string, GroupedSheetPlan>();

  allSheets.forEach((sheet, arrIdx) => {
    const existing = bySignature.get(sheet.layoutSignature);
    if (existing) {
      existing.count++;
      existing.sheetIndices.push(sheet.sheetIndex);
      existing.sheetIds.push(sheet.id);
      existing.allSheetArrayIndices.push(arrIdx);
    } else {
      const g: GroupedSheetPlan = {
        groupId: `grp-${groups.length + 1}-${sheet.id}`,
        representative: sheet,
        count: 1,
        sheetIndices: [sheet.sheetIndex],
        sheetIds: [sheet.id],
        allSheetArrayIndices: [arrIdx],
      };
      bySignature.set(sheet.layoutSignature, g);
      groups.push(g);
    }
  });

  return groups;
}

function assembleOptimizationResult(
  project: ProjectData,
  perMaterial: Array<{ material: MaterialGroup; sheets: SheetPlan[]; unplaced: UnplacedPart[] }>,
  computeTimeMs: number
): OptimizationResult {
  const materialSummaries: MaterialOptimizationSummary[] = [];
  const allSheets: SheetPlan[] = [];
  const unplacedParts: UnplacedPart[] = [];

  for (const entry of perMaterial) {
    const { material, sheets, unplaced } = entry;
    unplacedParts.push(...unplaced);
    allSheets.push(...sheets);

    const fullSheetCount = sheets.filter((s) => !s.isRemnant).length;
    const remnantSheetCount = sheets.filter((s) => s.isRemnant).length;
    const totalPartsPlaced = sheets.reduce((sum, s) => sum + s.placedParts.length, 0);
    const totalUsedAreaMm2 = sheets.reduce((sum, s) => sum + s.usedAreaMm2, 0);
    const totalSheetAreaMm2 = sheets.reduce((sum, s) => sum + s.totalSheetAreaMm2, 0);
    const totalUsableRemnantAreaMm2 = sheets.reduce((sum, s) => sum + s.usableRemnantAreaMm2, 0);
    const totalScrapWasteAreaMm2 = sheets.reduce((sum, s) => sum + s.scrapWasteAreaMm2, 0);
    const totalCutLengthMm = sheets.reduce((sum, s) => sum + s.totalCutLengthMm, 0);

    const efficiencyPercent =
      totalSheetAreaMm2 > 0 ? (totalUsedAreaMm2 / totalSheetAreaMm2) * 100 : 0;
    const wastePercent = totalSheetAreaMm2 > 0 ? 100 - efficiencyPercent : 0;
    const totalCutLengthM = totalCutLengthMm / 1000;
    const sheetCost = fullSheetCount * (material.sheetPrice || 0);
    const cutCost = totalCutLengthM * (project.settings.cutCostPerMeter || 0);

    materialSummaries.push({
      material,
      sheets,
      fullSheetCount,
      remnantSheetCount,
      totalPartsPlaced,
      totalUsedAreaM2: totalUsedAreaMm2 / 1_000_000,
      totalSheetAreaM2: totalSheetAreaMm2 / 1_000_000,
      totalUsableRemnantAreaM2: totalUsableRemnantAreaMm2 / 1_000_000,
      totalScrapWasteAreaM2: totalScrapWasteAreaMm2 / 1_000_000,
      efficiencyPercent,
      wastePercent,
      totalCutLengthM,
      sheetCost,
      cutCost,
    });
  }

  const totalFullSheets = materialSummaries.reduce((s, m) => s + m.fullSheetCount, 0);
  const totalRemnantsUsed = materialSummaries.reduce((s, m) => s + m.remnantSheetCount, 0);
  const totalPartsCount = materialSummaries.reduce((s, m) => s + m.totalPartsPlaced, 0);
  const totalUsedAreaM2 = materialSummaries.reduce((s, m) => s + m.totalUsedAreaM2, 0);
  const totalSheetAreaM2 = materialSummaries.reduce((s, m) => s + m.totalSheetAreaM2, 0);
  const totalUsableRemnantAreaM2 = materialSummaries.reduce(
    (s, m) => s + m.totalUsableRemnantAreaM2,
    0
  );
  const totalCutLengthM = materialSummaries.reduce((s, m) => s + m.totalCutLengthM, 0);
  const overallEfficiencyPercent =
    totalSheetAreaM2 > 0 ? (totalUsedAreaM2 / totalSheetAreaM2) * 100 : 0;
  const overallWastePercent = totalSheetAreaM2 > 0 ? 100 - overallEfficiencyPercent : 0;

  const edgeBandingSummary = calculateEdgeBandingSummary(project.parts, project.settings);
  const totalSheetCost = materialSummaries.reduce((s, m) => s + m.sheetCost, 0);
  const totalCutCost = materialSummaries.reduce((s, m) => s + m.cutCost, 0);
  const totalEdgeBandingCost = edgeBandingSummary.reduce((s, e) => s + e.cost, 0);
  const grandTotalCost = totalSheetCost + totalCutCost + totalEdgeBandingCost;
  const totalFenceChanges = allSheets.reduce((s, sh) => s + sh.fenceChanges, 0);
  const totalFenceReturns = allSheets.reduce((s, sh) => s + sh.fenceReturns, 0);
  const groupedSheets = buildGroupedSheets(allSheets);

  return {
    materialSummaries,
    allSheets,
    groupedSheets,
    unplacedParts,
    totalFullSheets,
    totalRemnantsUsed,
    totalPartsCount,
    overallEfficiencyPercent,
    overallWastePercent,
    totalUsedAreaM2,
    totalSheetAreaM2,
    totalUsableRemnantAreaM2,
    totalCutLengthM,
    edgeBandingSummary,
    totalSheetCost,
    totalCutCost,
    totalEdgeBandingCost,
    grandTotalCost,
    totalFenceChanges,
    totalFenceReturns,
    computeTimeMs: Math.max(1, Math.round(computeTimeMs)),
  };
}

export function optimizeProject(
  project: ProjectData,
  planMode: PlanModeId = 'min_fire'
): OptimizationResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const perMaterial: Array<{ material: MaterialGroup; sheets: SheetPlan[]; unplaced: UnplacedPart[] }> =
    [];

  for (const material of project.materials) {
    const matParts = project.parts.filter((p) => p.materialId === material.id);
    if (matParts.length === 0) continue;
    const matRemnants = project.remnants.filter((r) => r.materialId === material.id);
    const { sheets, unplaced } = optimizeMaterialGroup(
      material,
      matParts,
      matRemnants,
      project.settings,
      planMode
    );
    perMaterial.push({ material, sheets, unplaced });
  }

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;
  return assembleOptimizationResult(project, perMaterial, elapsed);
}

/**
 * Computes the unified high-power candidate pool ONCE per material and produces
 * 3 distinct workshop-ready cutting plans simultaneously:
 * 1. Yatar Daire (Sabit Siper) — Same MINIMUM sheet count as Ebatlama, with fewest fence returns & changes!
 * 2. Minimum Fire (Ebatlama / CNC) — Absolute minimum sheets, maximum usable remnant & density
 * 3. Alternatif Plan — Distinct layout (either 0-return pure strip or opposite cut orientation)
 */
export function optimizeProjectWithAlternatives(project: ProjectData): AlternativePlanOption[] {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const yatarList: Array<{ material: MaterialGroup; sheets: SheetPlan[]; unplaced: UnplacedPart[] }> =
    [];
  const minFireList: Array<{ material: MaterialGroup; sheets: SheetPlan[]; unplaced: UnplacedPart[] }> =
    [];
  const altList: Array<{ material: MaterialGroup; sheets: SheetPlan[]; unplaced: UnplacedPart[] }> = [];

  for (const material of project.materials) {
    const matParts = project.parts.filter((p) => p.materialId === material.id);
    if (matParts.length === 0) continue;
    const matRemnants = project.remnants.filter((r) => r.materialId === material.id);
    const pool = generateMaterialCandidatePool(material, matParts, matRemnants, project.settings);

    yatarList.push({
      material,
      sheets: pool.yatarDaire ? pool.yatarDaire.sheets : [],
      unplaced: pool.unplaced,
    });
    minFireList.push({
      material,
      sheets: pool.minFire ? pool.minFire.sheets : [],
      unplaced: pool.unplaced,
    });
    altList.push({
      material,
      sheets: pool.altPlan ? pool.altPlan.sheets : [],
      unplaced: pool.unplaced,
    });
  }

  const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;
  const yatarDaire = assembleOptimizationResult(project, yatarList, elapsed);
  const minFire = assembleOptimizationResult(project, minFireList, elapsed);
  const altYon = assembleOptimizationResult(project, altList, elapsed);

  const altIsZeroReturnPure =
    yatarDaire.totalFenceReturns > 0 && altYon.totalFenceReturns === 0;

  return [
    {
      id: 'yatar_daire',
      title: 'Yatar Daire — Sabit Siper',
      subtitle: 'En az tabaka sayısını koruyarak en az siper değişimi ve geri dönüşle keser',
      badge: 'Manuel Kesim İçin İdeal',
      result: yatarDaire,
    },
    {
      id: 'min_fire',
      title: 'Minimum Fire — Ebatlama',
      subtitle: 'En az tabaka ve en büyük tek parça kullanılabilir artık (Ebatlama / CNC)',
      badge: 'En Az Fire',
      result: minFire,
    },
    {
      id: 'alt_yon',
      title: altIsZeroReturnPure ? 'Saf Şerit — 0 Geri Dönüş' : 'Alternatif Kesim Yönü',
      subtitle: altIsZeroReturnPure
        ? 'Hiçbir ölçüye geri dönmeden tamamen saf tek genişlikli şerit kesimi'
        : 'Farklı ana kesim yönü ve yerleşim alternatifi',
      badge: altIsZeroReturnPure ? '0 Dönüş' : 'Alternatif Plan',
      result: altYon,
    },
  ];
}

export function verifySheetPlanInvariants(sheet: SheetPlan): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const { usableArea, placedParts, kerf } = sheet;

  for (const p of placedParts) {
    if (p.x < usableArea.x - EPS || p.y < usableArea.y - EPS) {
      errors.push(`Part ${p.instanceId} starts outside usable trim margin.`);
    }
    if (
      p.x + p.length > usableArea.x + usableArea.length + EPS ||
      p.y + p.width > usableArea.y + usableArea.width + EPS
    ) {
      errors.push(`Part ${p.instanceId} exceeds usable sheet bounds.`);
    }
  }

  for (let i = 0; i < placedParts.length; i++) {
    for (let j = i + 1; j < placedParts.length; j++) {
      const a = placedParts[i];
      const b = placedParts[j];
      const separatedX = a.x + a.length + kerf <= b.x + EPS || b.x + b.length + kerf <= a.x + EPS;
      const separatedY = a.y + a.width + kerf <= b.y + EPS || b.y + b.width + kerf <= a.y + EPS;
      if (!separatedX && !separatedY) {
        errors.push(
          `Parts ${a.instanceId} and ${b.instanceId} overlap or violate kerf (${kerf}mm).`
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
