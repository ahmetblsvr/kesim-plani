export type Unit = 'mm' | 'cm';

export type GrainDirection = 'free' | 'length' | 'width';

export type EdgeBandingThickness = 0 | 0.4 | 0.8 | 1 | 2;

export type PartSide = 'none' | 'top' | 'bottom' | 'left' | 'right';

export interface EdgeBanding {
  top: EdgeBandingThickness;    // Boy kenarı 1 (Üst)
  bottom: EdgeBandingThickness; // Boy kenarı 2 (Alt)
  left: EdgeBandingThickness;   // En kenarı 1 (Sol)
  right: EdgeBandingThickness;  // En kenarı 2 (Sağ)
}

export interface GrooveSpec {
  side: PartSide;    // Hangi kenara paralel kanal açılacak
  offsetMm: number;  // Kenardan merkeze veya içe mesafe (örn. 12 mm)
  widthMm: number;   // Kanal genişliği (örn. 8 mm)
  depthMm: number;   // Kanal derinliği (örn. 8 mm)
}

export interface HingeSpec {
  side: PartSide;    // Menteşelerin açılacağı kenar
  count: number;     // Menteşe adedi (2, 3, 4, 5)
}

export interface MaterialGroup {
  id: string;
  name: string;
  thickness: number; // mm
  colorHex: string;
  sheetLength: number; // mm (Boy - X)
  sheetWidth: number;  // mm (En - Y)
  sheetPrice: number;  // TL / tabaka
  hasGrain: boolean;
}

export interface RemnantStock {
  id: string;
  materialId: string;
  length: number; // mm
  width: number;  // mm
  quantity: number;
  note?: string;
}

export interface WarehouseRemnant {
  id: string;
  materialName: string;
  thickness: number;
  colorHex: string;
  length: number;
  width: number;
  quantity: number;
  sourceProject: string;
  createdAt: string;
}

export interface PartItem {
  id: string;
  code: string;
  name: string;
  materialId: string;
  length: number; // Net veya kesim Boy (mm)
  width: number;  // Net veya kesim En (mm)
  quantity: number;
  grain: GrainDirection;
  edgeBanding: EdgeBanding;
  groove?: GrooveSpec;
  hinge?: HingeSpec;
  notes?: string;
}

export interface TrimSettings {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export type CutPriority = 'auto' | 'horizontal_first' | 'vertical_first';

export interface EdgeBandingRollPricing {
  rollPrice: number;   // Rulo fiyatı (₺) — örn. 650 ₺
  rollLengthM: number; // Rulo metrajı (m) — örn. 150 m
}

export interface OptimizationSettings {
  kerf: number; // Testere kesme payı (mm)
  trim: TrimSettings; // Kenar traşı / gönyeleme (mm)
  cutPriority: CutPriority;
  deductEdgeBanding: boolean; // Net ölçüden PVC bant kalınlığını düş
  minUsableRemnantLength: number; // Kullanılabilir artık min uzun kenar (mm)
  minUsableRemnantWidth: number;  // Kullanılabilir artık min kısa kenar (mm)
  cutCostPerMeter: number; // Kesim işçilik TL/m
  edgeBandingPrices: Record<string, number>; // Eski uyumluluk (otomatik rulodan hesaplanır)
  edgeBandingRolls?: Record<string, EdgeBandingRollPricing>; // Rulo fiyatı & metrajı (0.4, 0.8, 1, 2)
  edgeBandingLaborPerMeter?: number; // Opsiyonel fason bantlama işçiliği (₺/m, kendi makinesi varsa 0)
  edgeBandingWastePercent: number; // Bant fire payı (%)
  unit: Unit;
}

export interface HardwareQuoteItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface QuoteSettings {
  companyName: string;
  companyPhone: string;
  laborCost: number;
  profitMarginPercent: number;
  vatPercent: number;
  validityDays: number;
  deliveryNote: string;
  hardwareItems: HardwareQuoteItem[];
}

export interface ProjectData {
  name: string;
  customer: string;
  notes: string;
  materials: MaterialGroup[];
  remnants: RemnantStock[];
  parts: PartItem[];
  settings: OptimizationSettings;
  quote?: QuoteSettings;
}

export interface CutLine {
  id: string;
  step: number;
  orientation: 'H' | 'V'; // H: Yatay (Boyuna / X ekseni boyunca kesim), V: Dikey (Enine / Y ekseni boyunca kesim)
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  blockX: number;
  blockY: number;
  blockLength: number;
  blockWidth: number;
  cutOffset: number; // Siper ölçüsü (kesilen bloğun kenarından mesafe, mm)
  length: number; // Kesim çizgisi uzunluğu (mm)
  stage: number; // 0: Kenar traşı, 1+: Giyotin aşaması
  isTrim?: boolean;
  trimEdge?: 'top' | 'bottom' | 'left' | 'right';
  sameFenceAsPrev?: boolean; // Önceki kesimle aynı siper/dayama ölçüsünde (ayar bozmadan kes!)
  fenceGroupSize?: number;   // Bu siper ayarında arka arkaya kaç kesim yapılacak
  partCodes: string[];     // Bu kesimin çıkardığı/ayırdığı parça kodları
  partNames: string[];     // Bu kesimin çıkardığı/ayırdığı parça adları
  partSummary: string;     // Kısa parça özeti (örn. "G1 — Dış Yan Dikme")
  label: string;           // Operatör için net Türkçe kesim talimatı
}

export interface PlacedPart {
  instanceId: string;
  partId: string;
  code: string;
  name: string;
  x: number; // Full sheet coordinates (mm)
  y: number;
  length: number; // Placed X dimension (mm)
  width: number;  // Placed Y dimension (mm)
  netLength: number;
  netWidth: number;
  cutLength: number;
  cutWidth: number;
  rotated: boolean;
  grain: GrainDirection;
  edgeBanding: EdgeBanding;       // Original (unrotated) edge banding
  placedEdgeBanding: EdgeBanding; // Mapped to placed orientation on sheet
  groove?: GrooveSpec;            // Original groove
  placedGroove?: GrooveSpec;      // Rotated groove matching sheet orientation
  hinge?: HingeSpec;              // Original hinge
  placedHinge?: HingeSpec;        // Rotated hinge matching sheet orientation
  color: string;
}

export interface WasteRect {
  id: string;
  x: number;
  y: number;
  length: number;
  width: number;
  areaMm2: number;
  isUsable: boolean;
}

export interface SheetPlan {
  id: string;
  sheetIndex: number;
  materialId: string;
  materialName: string;
  materialColor: string;
  materialThickness: number;
  isRemnant: boolean;
  remnantNote?: string;
  sheetLength: number;
  sheetWidth: number;
  trim: TrimSettings;
  kerf: number;
  usableArea: {
    x: number;
    y: number;
    length: number;
    width: number;
  };
  placedParts: PlacedPart[];
  wasteRects: WasteRect[];
  cutLines: CutLine[];
  usedAreaMm2: number;
  usableRemnantAreaMm2: number;
  scrapWasteAreaMm2: number;
  totalSheetAreaMm2: number;
  efficiencyPercent: number;
  netEfficiencyPercent: number;
  totalCutLengthMm: number;
  fenceChanges: number;  // Toplam siper/ölçü değişim sayısı (düşük = usta için rahat)
  fenceReturns: number;  // Aynı ölçüye sonradan geri dönme sayısı (0 = mükemmel!)
  strategyUsed: string;
  layoutSignature: string;
}

export interface GroupedSheetPlan {
  groupId: string;
  representative: SheetPlan;
  count: number;
  sheetIndices: number[];
  sheetIds: string[];
  allSheetArrayIndices: number[]; // indices into OptimizationResult.allSheets
}

export interface UnplacedPart {
  partId: string;
  code: string;
  name: string;
  materialId: string;
  materialName: string;
  cutLength: number;
  cutWidth: number;
  reason: string;
}

export interface MaterialOptimizationSummary {
  material: MaterialGroup;
  sheets: SheetPlan[];
  fullSheetCount: number;
  remnantSheetCount: number;
  totalPartsPlaced: number;
  totalUsedAreaM2: number;
  totalSheetAreaM2: number;
  totalUsableRemnantAreaM2: number;
  totalScrapWasteAreaM2: number;
  efficiencyPercent: number;
  wastePercent: number;
  totalCutLengthM: number;
  sheetCost: number;
  cutCost: number;
}

export interface EdgeBandingSummary {
  thickness: EdgeBandingThickness;
  netMeters: number;
  totalMetersWithWaste: number;
  rollPrice: number;
  rollLengthM: number;
  unitPricePerMeter: number;
  rollsUsed: number;
  cost: number;
}

export interface OptimizationResult {
  materialSummaries: MaterialOptimizationSummary[];
  allSheets: SheetPlan[];
  groupedSheets: GroupedSheetPlan[];
  unplacedParts: UnplacedPart[];
  totalFullSheets: number;
  totalRemnantsUsed: number;
  totalPartsCount: number;
  overallEfficiencyPercent: number;
  overallWastePercent: number;
  totalUsedAreaM2: number;
  totalSheetAreaM2: number;
  totalUsableRemnantAreaM2: number;
  totalCutLengthM: number;
  edgeBandingSummary: EdgeBandingSummary[];
  totalSheetCost: number;
  totalCutCost: number;
  totalEdgeBandingCost: number;
  grandTotalCost: number;
  totalFenceChanges: number;
  totalFenceReturns: number;
  computeTimeMs: number;
}

export type PlanModeId = 'yatar_daire' | 'min_fire' | 'alt_yon';

export interface AlternativePlanOption {
  id: PlanModeId;
  title: string;
  subtitle: string;
  badge: string;
  result: OptimizationResult;
}
