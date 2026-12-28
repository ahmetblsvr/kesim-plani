import { PartItem } from '../types/cutting';
import { EMPTY_EDGE_BANDING, round1 } from '../utils/calculations';

export type CabinetModuleType = 'cabinet' | 'drawer_chest' | 'bookshelf';

export interface CabinetWizardInput {
  type: CabinetModuleType;
  labelPrefix: string;
  width: number;  // Dış Genişlik (mm)
  height: number; // Dış Yükseklik (mm)
  depth: number;  // Dış Derinlik (mm)
  plinthHeight: number; // Baza yüksekliği (mm)
  boardThickness: number; // Malzeme kalınlığı (mm, genelde 18)
  shelfCount: number;
  doorCount: number; // 0, 1, 2, 3
  drawerCount: number;
  includeBack: boolean;
  bodyMaterialId: string;
  frontMaterialId: string;
  backMaterialId: string;
  frontHasGrain: boolean;
}

/**
 * Generates workshop-accurate furniture parts for common cabinet modules.
 * Uses real Turkish carpentry clearances:
 * - Door gap: 3mm between doors/edges
 * - Inner shelf clearance: -2mm width, -20mm depth
 * - Telescopic drawer slide clearance: 26mm total (13mm per side)
 */
export function generateCabinetParts(
  input: CabinetWizardInput,
  startingIndex: number
): PartItem[] {
  const parts: PartItem[] = [];
  const t = input.boardThickness || 18;
  const prefix = input.labelPrefix.trim() || 'Modül';
  let idx = startingIndex;

  const makeId = () => `wiz-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
  const nextCode = (letter: string) => `${letter}${idx++}`;

  const innerWidth = Math.max(50, round1(input.width - 2 * t));
  const bodyHeight = Math.max(100, round1(input.height));
  const doorZoneHeight = Math.max(50, round1(input.height - input.plinthHeight));

  // 1. Left & Right Sides (Yan Dikmeler)
  parts.push({
    id: makeId(),
    code: nextCode('Y'),
    name: `${prefix} — Yan Dikme`,
    materialId: input.bodyMaterialId,
    length: bodyHeight,
    width: input.depth,
    quantity: 2,
    grain: 'free',
    edgeBanding: { top: 0.8, bottom: 0, left: 0.8, right: 0.8 },
    groove: input.includeBack ? { side: 'bottom', offsetMm: 12, widthMm: 8, depthMm: 8 } : undefined,
  });

  // 2. Top & Bottom Panels (Alt ve Üst Tabla)
  parts.push({
    id: makeId(),
    code: nextCode('T'),
    name: `${prefix} — Alt / Üst Tabla`,
    materialId: input.bodyMaterialId,
    length: innerWidth,
    width: input.depth,
    quantity: 2,
    grain: 'free',
    edgeBanding: { top: 0.8, bottom: 0, left: 0, right: 0 },
    groove: input.includeBack ? { side: 'bottom', offsetMm: 12, widthMm: 8, depthMm: 8 } : undefined,
  });

  // 3. Plinth / Baza (if > 0)
  if (input.plinthHeight > 0) {
    parts.push({
      id: makeId(),
      code: nextCode('B'),
      name: `${prefix} — Baza Kaydı (Ön/Arka)`,
      materialId: input.bodyMaterialId,
      length: innerWidth,
      width: input.plinthHeight,
      quantity: 2,
      grain: 'free',
      edgeBanding: { top: 0.4, bottom: 0.4, left: 0, right: 0 },
    });
  }

  // 4. Module-specific internal parts
  if (input.type === 'cabinet' || input.type === 'bookshelf') {
    if (input.shelfCount > 0) {
      const shelfDepth = Math.max(50, round1(input.depth - (input.type === 'cabinet' ? 20 : 0)));
      const shelfLen = Math.max(50, round1(innerWidth - (input.type === 'cabinet' ? 2 : 0)));
      parts.push({
        id: makeId(),
        code: nextCode('R'),
        name: `${prefix} — İç Raf`,
        materialId: input.bodyMaterialId,
        length: shelfLen,
        width: shelfDepth,
        quantity: input.shelfCount,
        grain: 'free',
        edgeBanding: { top: 0.8, bottom: 0, left: 0, right: 0 },
      });
    }

    if (input.type === 'cabinet' && input.doorCount > 0) {
      const gap = 3;
      const doorWidth = Math.max(
        50,
        round1((input.width - (input.doorCount + 1) * gap) / input.doorCount)
      );
      const doorHeight = Math.max(50, round1(doorZoneHeight - 4));
      const hingeCount = doorHeight >= 1800 ? 4 : doorHeight >= 1200 ? 3 : 2;
      parts.push({
        id: makeId(),
        code: nextCode('K'),
        name: `${prefix} — Kapak`,
        materialId: input.frontMaterialId,
        length: doorHeight,
        width: doorWidth,
        quantity: input.doorCount,
        grain: input.frontHasGrain ? 'length' : 'free',
        edgeBanding: { top: 2, bottom: 2, left: 2, right: 2 },
        hinge: { side: 'top', count: hingeCount },
      });
    }
  }

  if (input.type === 'drawer_chest' && input.drawerCount > 0) {
    const gap = 3;
    const frontHeight = Math.max(
      60,
      round1((doorZoneHeight - (input.drawerCount + 1) * gap) / input.drawerCount)
    );
    const frontWidth = Math.max(80, round1(input.width - 6));
    const drawerBoxHeight = Math.max(60, round1(frontHeight - 35));
    const drawerDepth = Math.max(150, round1(input.depth - 50));
    // Telescopic rail clearance = 26mm (13mm each side), minus 2*t for box sides
    const drawerInnerSpan = Math.max(80, round1(innerWidth - 26 - 2 * t));

    // Drawer Fronts (Klapa)
    parts.push({
      id: makeId(),
      code: nextCode('ÇK'),
      name: `${prefix} — Çekmece Klapası`,
      materialId: input.frontMaterialId,
      length: frontWidth,
      width: frontHeight,
      quantity: input.drawerCount,
      grain: input.frontHasGrain ? 'length' : 'free',
      edgeBanding: { top: 2, bottom: 2, left: 2, right: 2 },
    });

    // Drawer Box Sides
    parts.push({
      id: makeId(),
      code: nextCode('ÇY'),
      name: `${prefix} — Çekmece Yanı`,
      materialId: input.bodyMaterialId,
      length: drawerDepth,
      width: drawerBoxHeight,
      quantity: input.drawerCount * 2,
      grain: 'free',
      edgeBanding: { top: 0.4, bottom: 0, left: 0.4, right: 0.4 },
    });

    // Drawer Front/Back Inner Rails
    parts.push({
      id: makeId(),
      code: nextCode('ÇA'),
      name: `${prefix} — Çekmece Ön/Arka`,
      materialId: input.bodyMaterialId,
      length: drawerInnerSpan,
      width: drawerBoxHeight,
      quantity: input.drawerCount * 2,
      grain: 'free',
      edgeBanding: { top: 0.4, bottom: 0, left: 0, right: 0 },
    });

    // Drawer Bottoms
    parts.push({
      id: makeId(),
      code: nextCode('ÇD'),
      name: `${prefix} — Çekmece Dibi`,
      materialId: input.backMaterialId || input.bodyMaterialId,
      length: round1(drawerInnerSpan + 2 * t - 2),
      width: round1(drawerDepth - 2),
      quantity: input.drawerCount,
      grain: 'free',
      edgeBanding: { ...EMPTY_EDGE_BANDING },
    });
  }

  // 5. Cabinet Back Panel (Arkalık)
  if (input.includeBack) {
    parts.push({
      id: makeId(),
      code: nextCode('A'),
      name: `${prefix} — Arkalık`,
      materialId: input.backMaterialId || input.bodyMaterialId,
      length: Math.max(100, round1(doorZoneHeight - 6)),
      width: Math.max(100, round1(input.width - 6)),
      quantity: 1,
      grain: 'free',
      edgeBanding: { ...EMPTY_EDGE_BANDING },
    });
  }

  return parts;
}
