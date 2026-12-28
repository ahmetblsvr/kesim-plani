import { PlacedPart, SheetPlan } from '../types/cutting';

/**
 * Generates an AutoCAD R12 compatible 1:1 mm ASCII DXF file for a single SheetPlan
 * or multiple sheets laid out side-by-side.
 *
 * Compatible with AutoCAD, LibreCAD, AlphaCAM, WoodWOP, BiesseWorks, ArtCAM, VCarve/Aspire.
 * Layers:
 * - SHEET_OUTLINE (7 - white/black)
 * - TRIM_AREA (8 - gray)
 * - PARTS (3 - green)
 * - CUT_LINES (1 - red)
 * - GROOVES (5 - blue)
 * - HINGES (6 - magenta, 35mm cup hinge circles)
 * - LABELS (2 - yellow)
 */

function pushLine(lines: string[], layer: string, x1: number, y1: number, x2: number, y2: number) {
  lines.push(
    '0',
    'LINE',
    '8',
    layer,
    '10',
    x1.toFixed(2),
    '20',
    y1.toFixed(2),
    '30',
    '0.00',
    '11',
    x2.toFixed(2),
    '21',
    y2.toFixed(2),
    '31',
    '0.00'
  );
}

function pushRect(lines: string[], layer: string, x: number, y: number, w: number, h: number) {
  lines.push(
    '0',
    'POLYLINE',
    '8',
    layer,
    '66',
    '1',
    '70',
    '1', // closed polyline
    '0',
    'VERTEX',
    '8',
    layer,
    '10',
    x.toFixed(2),
    '20',
    y.toFixed(2),
    '0',
    'VERTEX',
    '8',
    layer,
    '10',
    (x + w).toFixed(2),
    '20',
    y.toFixed(2),
    '0',
    'VERTEX',
    '8',
    layer,
    '10',
    (x + w).toFixed(2),
    '20',
    (y + h).toFixed(2),
    '0',
    'VERTEX',
    '8',
    layer,
    '10',
    x.toFixed(2),
    '20',
    (y + h).toFixed(2),
    '0',
    'SEQEND'
  );
}

function pushCircle(lines: string[], layer: string, cx: number, cy: number, radius: number) {
  lines.push(
    '0',
    'CIRCLE',
    '8',
    layer,
    '10',
    cx.toFixed(2),
    '20',
    cy.toFixed(2),
    '30',
    '0.00',
    '40',
    radius.toFixed(2)
  );
}

function pushText(lines: string[], layer: string, x: number, y: number, height: number, text: string) {
  // Sanitize Turkish characters to ASCII-safe fallback for legacy R12 CAM importers
  const safe = text
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'U')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'O')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'C');

  lines.push(
    '0',
    'TEXT',
    '8',
    layer,
    '10',
    x.toFixed(2),
    '20',
    y.toFixed(2),
    '30',
    '0.00',
    '40',
    height.toFixed(2),
    '1',
    safe
  );
}

/**
 * Computes exact hinge drill center coordinates (in SVG top-down sheet coords) for a placed part.
 * Standard European 35mm concealed cup hinge setback = 22.5mm from door edge;
 * top/bottom inset = 100mm (or 15% if very short).
 */
export function getHingePoints(part: PlacedPart): Array<{ cx: number; cy: number }> {
  const hinge = part.placedHinge;
  if (!hinge || hinge.side === 'none' || hinge.count <= 0) return [];

  const setback = 22.5;
  const pts: Array<{ cx: number; cy: number }> = [];
  const count = Math.min(8, Math.max(1, Math.round(hinge.count)));

  if (hinge.side === 'left' || hinge.side === 'right') {
    const cx = hinge.side === 'left' ? part.x + setback : part.x + part.length - setback;
    const margin = Math.min(100, part.width * 0.2);
    if (count === 1) {
      pts.push({ cx, cy: part.y + part.width / 2 });
    } else {
      const span = Math.max(10, part.width - margin * 2);
      for (let i = 0; i < count; i++) {
        pts.push({ cx, cy: part.y + margin + (span * i) / (count - 1) });
      }
    }
  } else {
    const cy = hinge.side === 'top' ? part.y + setback : part.y + part.width - setback;
    const margin = Math.min(100, part.length * 0.2);
    if (count === 1) {
      pts.push({ cx: part.x + part.length / 2, cy });
    } else {
      const span = Math.max(10, part.length - margin * 2);
      for (let i = 0; i < count; i++) {
        pts.push({ cx: part.x + margin + (span * i) / (count - 1), cy });
      }
    }
  }

  return pts;
}

/**
 * Computes exact groove rectangle in SVG top-down sheet coords for a placed part.
 */
export function getGrooveRect(
  part: PlacedPart
): { x: number; y: number; length: number; width: number } | null {
  const g = part.placedGroove;
  if (!g || g.side === 'none' || g.widthMm <= 0) return null;

  const off = Math.max(0, g.offsetMm);
  const w = Math.max(2, g.widthMm);

  switch (g.side) {
    case 'top':
      return { x: part.x, y: part.y + off, length: part.length, width: w };
    case 'bottom':
      return { x: part.x, y: part.y + part.width - off - w, length: part.length, width: w };
    case 'left':
      return { x: part.x + off, y: part.y, length: w, width: part.width };
    case 'right':
      return { x: part.x + part.length - off - w, y: part.y, length: w, width: part.width };
    default:
      return null;
  }
}

function appendSheetEntities(lines: string[], sheet: SheetPlan, offsetX: number) {
  // Convert SVG top-down Y into standard CAD bottom-up Y: cadY = sheetWidth - svgY
  const H = sheet.sheetWidth;
  const toCadY = (svgY: number) => H - svgY;

  // 1. Raw sheet outline
  pushRect(lines, 'SHEET_OUTLINE', offsetX, 0, sheet.sheetLength, sheet.sheetWidth);

  // 2. Usable net area after trim
  pushRect(
    lines,
    'TRIM_AREA',
    offsetX + sheet.usableArea.x,
    toCadY(sheet.usableArea.y + sheet.usableArea.width),
    sheet.usableArea.length,
    sheet.usableArea.width
  );

  // 3. Sheet header label above sheet
  pushText(
    lines,
    'LABELS',
    offsetX,
    sheet.sheetWidth + 40,
    36,
    `TABAKA #${sheet.sheetIndex} - ${sheet.materialName} (${sheet.sheetLength}x${sheet.sheetWidth}mm)`
  );

  // 4. Placed parts + Grooves + Hinges + Labels
  for (const part of sheet.placedParts) {
    const px = offsetX + part.x;
    const py = toCadY(part.y + part.width);
    pushRect(lines, 'PARTS', px, py, part.length, part.width);

    const textH = Math.max(14, Math.min(28, Math.min(part.length, part.width) * 0.14));
    pushText(
      lines,
      'LABELS',
      px + 12,
      py + part.width / 2,
      textH,
      `${part.code} ${part.length}x${part.width}`
    );

    const grooveRect = getGrooveRect(part);
    if (grooveRect) {
      pushRect(
        lines,
        'GROOVES',
        offsetX + grooveRect.x,
        toCadY(grooveRect.y + grooveRect.width),
        grooveRect.length,
        grooveRect.width
      );
    }

    const hinges = getHingePoints(part);
    for (const h of hinges) {
      // 35mm diameter cup hinge -> radius 17.5mm
      pushCircle(lines, 'HINGES', offsetX + h.cx, toCadY(h.cy), 17.5);
    }
  }

  // 5. Guillotine Saw Cut Lines
  for (const cut of sheet.cutLines) {
    pushLine(
      lines,
      'CUT_LINES',
      offsetX + cut.x1,
      toCadY(cut.y1),
      offsetX + cut.x2,
      toCadY(cut.y2)
    );
  }
}

export function generateDXFForSheets(sheets: SheetPlan[]): string {
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009', // AutoCAD R12 universal compatibility
    '9',
    '$INSUNITS',
    '70',
    '4', // millimeters
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    '7',
  ];

  const layers: Array<[string, number]> = [
    ['SHEET_OUTLINE', 7],
    ['TRIM_AREA', 8],
    ['PARTS', 3],
    ['CUT_LINES', 1],
    ['GROOVES', 5],
    ['HINGES', 6],
    ['LABELS', 2],
  ];

  for (const [name, color] of layers) {
    lines.push(
      '0',
      'LAYER',
      '2',
      name,
      '70',
      '0',
      '62',
      String(color),
      '6',
      'CONTINUOUS'
    );
  }

  lines.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');

  let offsetX = 0;
  for (const sheet of sheets) {
    appendSheetEntities(lines, sheet, offsetX);
    offsetX += sheet.sheetLength + 300; // 300mm gap between sheets in multi-sheet DXF
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\r\n') + '\r\n';
}

export function downloadDXFFile(sheets: SheetPlan[], filename: string): void {
  const content = generateDXFForSheets(sheets);
  const blob = new Blob([content], { type: 'application/dxf;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.dxf') ? filename : `${filename}.dxf`;
  a.click();
  URL.revokeObjectURL(url);
}
