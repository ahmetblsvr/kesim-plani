import {
  EdgeBanding,
  EdgeBandingRollPricing,
  EdgeBandingSummary,
  EdgeBandingThickness,
  GrooveSpec,
  HingeSpec,
  OptimizationResult,
  OptimizationSettings,
  PartItem,
  PartSide,
  QuoteSettings,
  Unit,
} from '../types/cutting';

export const EDGE_THICKNESS_OPTIONS: EdgeBandingThickness[] = [0, 0.4, 0.8, 1, 2];

export const DEFAULT_EDGE_BANDING_ROLLS: Record<string, EdgeBandingRollPricing> = {
  '0.4': { rollPrice: 500, rollLengthM: 150 },
  '0.8': { rollPrice: 650, rollLengthM: 150 },
  '1': { rollPrice: 750, rollLengthM: 150 },
  '2': { rollPrice: 950, rollLengthM: 150 },
};

export function getEdgeBandingRoll(
  settings: OptimizationSettings,
  thicknessKey: string
): EdgeBandingRollPricing {
  const custom = settings.edgeBandingRolls?.[thicknessKey];
  if (custom) return custom;
  return DEFAULT_EDGE_BANDING_ROLLS[thicknessKey] ?? { rollPrice: 650, rollLengthM: 150 };
}

export const EMPTY_EDGE_BANDING: EdgeBanding = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};

/**
 * Calculates actual saw cutting dimensions after optional PVC edge-banding deduction.
 * - `left` and `right` bands sit on the width-edges, adding to `length` (Boy).
 * - `top` and `bottom` bands sit on the length-edges, adding to `width` (En).
 */
export function getCutDimensions(
  part: Pick<PartItem, 'length' | 'width' | 'edgeBanding'>,
  deductEdgeBanding: boolean
): { cutLength: number; cutWidth: number; lengthDeduction: number; widthDeduction: number } {
  if (!deductEdgeBanding) {
    return {
      cutLength: round1(part.length),
      cutWidth: round1(part.width),
      lengthDeduction: 0,
      widthDeduction: 0,
    };
  }
  const lengthDeduction = round1(part.edgeBanding.left + part.edgeBanding.right);
  const widthDeduction = round1(part.edgeBanding.top + part.edgeBanding.bottom);
  return {
    cutLength: Math.max(1, round1(part.length - lengthDeduction)),
    cutWidth: Math.max(1, round1(part.width - widthDeduction)),
    lengthDeduction,
    widthDeduction,
  };
}

/**
 * Maps edge banding when a piece is rotated 90° clockwise on the sheet.
 * Before rotation:
 *   top/bottom run along length (X), left/right run along width (Y).
 * After 90° CW rotation:
 *   old left -> new top
 *   old right -> new bottom
 *   old bottom -> new left
 *   old top -> new right
 */
export function rotateEdgeBandingCW(eb: EdgeBanding): EdgeBanding {
  return {
    top: eb.left,
    right: eb.top,
    bottom: eb.right,
    left: eb.bottom,
  };
}

export function rotateSideCW(side: PartSide): PartSide {
  switch (side) {
    case 'left':
      return 'top';
    case 'top':
      return 'right';
    case 'right':
      return 'bottom';
    case 'bottom':
      return 'left';
    default:
      return 'none';
  }
}

export function rotateGrooveCW(g?: GrooveSpec): GrooveSpec | undefined {
  if (!g || g.side === 'none') return g;
  return { ...g, side: rotateSideCW(g.side) };
}

export function rotateHingeCW(h?: HingeSpec): HingeSpec | undefined {
  if (!h || h.side === 'none' || h.count <= 0) return h;
  return { ...h, side: rotateSideCW(h.side) };
}

export function sideLabelTR(side: PartSide): string {
  switch (side) {
    case 'top':
      return 'Üst';
    case 'bottom':
      return 'Alt';
    case 'left':
      return 'Sol';
    case 'right':
      return 'Sağ';
    default:
      return 'Yok';
  }
}

export const DEFAULT_QUOTE_SETTINGS: QuoteSettings = {
  companyName: 'Atölye Mobilya & Dekorasyon',
  companyPhone: '0 (5XX) XXX XX XX',
  laborCost: 2500,
  profitMarginPercent: 30,
  vatPercent: 20,
  validityDays: 15,
  deliveryNote: 'Teslimat süresi sipariş onayından itibaren 10 iş günüdür. Montaj dahildir.',
  hardwareItems: [
    { id: 'hw-1', name: 'Frenli Menteşe (Takım)', quantity: 12, unit: 'adet', unitPrice: 65 },
    { id: 'hw-2', name: 'Kulp & Bağlantı Hırdavatı', quantity: 1, unit: 'set', unitPrice: 850 },
  ],
};

export function calculateCustomerQuote(result: OptimizationResult, quoteInput?: QuoteSettings) {
  const quote = quoteInput || DEFAULT_QUOTE_SETTINGS;
  const hardwareTotal = quote.hardwareItems.reduce(
    (s, item) => s + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
    0
  );
  const directProductionCost = result.grandTotalCost + hardwareTotal + Math.max(0, quote.laborCost);
  const profitAmount = directProductionCost * (Math.max(0, quote.profitMarginPercent) / 100);
  const subtotalBeforeVat = directProductionCost + profitAmount;
  const vatAmount = subtotalBeforeVat * (Math.max(0, quote.vatPercent) / 100);
  const customerGrandTotal = subtotalBeforeVat + vatAmount;

  return {
    quote,
    hardwareTotal,
    directProductionCost,
    profitAmount,
    subtotalBeforeVat,
    vatAmount,
    customerGrandTotal,
  };
}

export function calculateEdgeBandingSummary(
  parts: PartItem[],
  settings: OptimizationSettings
): EdgeBandingSummary[] {
  const totalsMm: Record<number, number> = {
    0.4: 0,
    0.8: 0,
    1: 0,
    2: 0,
  };

  for (const part of parts) {
    if (part.quantity <= 0) continue;
    const { top, bottom, left, right } = part.edgeBanding;
    // Top & bottom run along piece length; left & right run along piece width
    if (top > 0) totalsMm[top] = (totalsMm[top] || 0) + part.length * part.quantity;
    if (bottom > 0) totalsMm[bottom] = (totalsMm[bottom] || 0) + part.length * part.quantity;
    if (left > 0) totalsMm[left] = (totalsMm[left] || 0) + part.width * part.quantity;
    if (right > 0) totalsMm[right] = (totalsMm[right] || 0) + part.width * part.quantity;
  }

  const wasteFactor = 1 + Math.max(0, settings.edgeBandingWastePercent) / 100;
  const laborPerM = Math.max(0, settings.edgeBandingLaborPerMeter ?? 0);
  const result: EdgeBandingSummary[] = [];

  for (const t of [0.4, 0.8, 1, 2] as EdgeBandingThickness[]) {
    const mm = totalsMm[t] || 0;
    if (mm > 0) {
      const netMeters = mm / 1000;
      const totalMetersWithWaste = netMeters * wasteFactor;
      const roll = getEdgeBandingRoll(settings, String(t));
      const safeRollLen = Math.max(1, roll.rollLengthM || 150);
      const materialPerM = Math.max(0, roll.rollPrice) / safeRollLen;
      const unitPricePerMeter = materialPerM + laborPerM;
      const rollsUsed = totalMetersWithWaste / safeRollLen;
      result.push({
        thickness: t,
        netMeters,
        totalMetersWithWaste,
        rollPrice: Math.max(0, roll.rollPrice),
        rollLengthM: safeRollLen,
        unitPricePerMeter,
        rollsUsed,
        cost: totalMetersWithWaste * unitPricePerMeter,
      });
    }
  }

  return result;
}

export function formatDim(mm: number, unit: Unit = 'mm'): string {
  if (unit === 'cm') {
    const cm = mm / 10;
    return Number.isInteger(cm) ? `${cm}` : cm.toFixed(1).replace(/\.0$/, '');
  }
  return Number.isInteger(mm) ? `${mm}` : mm.toFixed(1).replace(/\.0$/, '');
}

export function parseDimInput(value: string, unit: Unit): number {
  const num = parseFloat(value.replace(',', '.'));
  if (Number.isNaN(num) || num < 0) return 0;
  return unit === 'cm' ? round1(num * 10) : round1(num);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(val: number, decimals = 1): string {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function countBandedEdges(eb: EdgeBanding): number {
  return (eb.top > 0 ? 1 : 0) + (eb.bottom > 0 ? 1 : 0) + (eb.left > 0 ? 1 : 0) + (eb.right > 0 ? 1 : 0);
}

export function formatEdgeBandingShort(eb: EdgeBanding): string {
  const parts: string[] = [];
  if (eb.top > 0) parts.push(`Ü:${eb.top}`);
  if (eb.bottom > 0) parts.push(`A:${eb.bottom}`);
  if (eb.left > 0) parts.push(`SL:${eb.left}`);
  if (eb.right > 0) parts.push(`SĞ:${eb.right}`);
  return parts.length > 0 ? parts.join(' ') : 'Bantsız';
}

/**
 * Parses pasted TSV/CSV lines from Excel or text into PartItem drafts.
 * Expected flexible formats:
 * - Name, Length, Width, Qty
 * - Length, Width, Qty
 * - Length, Width, Qty, Name
 */
export function parseBulkPartsText(
  rawText: string,
  defaultMaterialId: string,
  unit: Unit,
  startingIndex: number
): PartItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: PartItem[] = [];
  let idx = startingIndex;

  for (const line of lines) {
    // Support tab, semicolon, or comma delimiters
    const cols = line.split(/\t|;|,/).map((c) => c.trim());
    if (cols.length < 2) continue;

    // Skip header lines ONLY when no numeric dimension exists in the row
    const hasNumericDims = cols
      .slice(0, 4)
      .filter((c) => !Number.isNaN(parseFloat(c.replace(',', '.')))).length >= 2;
    if (!hasNumericDims) {
      continue;
    }

    const num0 = parseFloat(cols[0].replace(',', '.'));
    const num1 = parseFloat(cols[1].replace(',', '.'));
    const num2 = cols[2] ? parseFloat(cols[2].replace(',', '.')) : NaN;
    const num3 = cols[3] ? parseFloat(cols[3].replace(',', '.')) : NaN;

    let name = '';
    let length = 0;
    let width = 0;
    let quantity = 1;

    if (!Number.isNaN(num0) && !Number.isNaN(num1)) {
      // Format: Length, Width, [Qty], [Name]
      length = num0;
      width = num1;
      quantity = !Number.isNaN(num2) && num2 > 0 ? Math.round(num2) : 1;
      name = cols[3] || `Parça ${idx}`;
    } else if (!Number.isNaN(num1) && !Number.isNaN(num2)) {
      // Format: Name, Length, Width, [Qty]
      name = cols[0] || `Parça ${idx}`;
      length = num1;
      width = num2;
      quantity = !Number.isNaN(num3) && num3 > 0 ? Math.round(num3) : 1;
    } else {
      continue;
    }

    if (unit === 'cm') {
      length = round1(length * 10);
      width = round1(width * 10);
    }

    if (length <= 0 || width <= 0) continue;

    items.push({
      id: `part-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      code: `P${idx}`,
      name,
      materialId: defaultMaterialId,
      length: round1(length),
      width: round1(width),
      quantity: Math.max(1, quantity),
      grain: 'free',
      edgeBanding: { ...EMPTY_EDGE_BANDING },
    });
    idx++;
  }

  return items;
}

export function generatePartsCSV(parts: PartItem[], materialNames: Record<string, string>): string {
  const headers = [
    'Kod',
    'Parça Adı',
    'Malzeme',
    'Boy (mm)',
    'En (mm)',
    'Adet',
    'Su Yönü',
    'Üst Bant (mm)',
    'Alt Bant (mm)',
    'Sol Bant (mm)',
    'Sağ Bant (mm)',
    'Not',
  ];

  const rows = parts.map((p) => [
    p.code,
    `"${(p.name || '').replace(/"/g, '""')}"`,
    `"${(materialNames[p.materialId] || '').replace(/"/g, '""')}"`,
    p.length,
    p.width,
    p.quantity,
    p.grain === 'free' ? 'Döndürülebilir' : p.grain === 'length' ? 'Boyuna Sabit' : 'Enine Sabit',
    p.edgeBanding.top,
    p.edgeBanding.bottom,
    p.edgeBanding.left,
    p.edgeBanding.right,
    `"${(p.notes || '').replace(/"/g, '""')}"`,
  ]);

  // UTF-8 BOM for Turkish characters in Excel
  return '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
}
