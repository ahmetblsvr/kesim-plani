import { describe, expect, it } from 'vitest';
import {
  optimizeProject,
  optimizeProjectWithAlternatives,
  verifySheetPlanInvariants,
} from './guillotine';
import { ProjectData } from '../types/cutting';
import { EMPTY_EDGE_BANDING, getCutDimensions, parseBulkPartsText } from '../utils/calculations';
import { SAMPLE_PROJECTS } from '../data/presets';
import { generateCabinetParts } from './cabinetWizard';
import { generateDXFForSheets } from '../utils/dxfExport';

function createBaseProject(overrides?: Partial<ProjectData>): ProjectData {
  return {
    name: 'Test Projesi',
    customer: 'Test',
    notes: '',
    materials: [
      {
        id: 'mat-1',
        name: '18mm Beyaz MDFlam',
        thickness: 18,
        colorHex: '#f5f5f4',
        sheetLength: 2800,
        sheetWidth: 2100,
        sheetPrice: 1500,
        hasGrain: false,
      },
    ],
    remnants: [],
    parts: [],
    settings: {
      kerf: 4,
      trim: { top: 10, bottom: 10, left: 10, right: 10 },
      cutPriority: 'auto',
      deductEdgeBanding: false,
      minUsableRemnantLength: 500,
      minUsableRemnantWidth: 300,
      cutCostPerMeter: 10,
      edgeBandingPrices: { '0.4': 8, '0.8': 12, '1': 16, '2': 24 },
      edgeBandingWastePercent: 10,
      unit: 'mm',
    },
    ...overrides,
  };
}

describe('Guillotine Cutting Plan Engine', () => {
  it('respects trim margins and kerf strictly without overlap', () => {
    const project = createBaseProject({
      parts: [
        {
          id: 'p1',
          code: 'P1',
          name: 'Yan Panel',
          materialId: 'mat-1',
          length: 2000,
          width: 600,
          quantity: 4,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
        {
          id: 'p2',
          code: 'P2',
          name: 'Raf',
          materialId: 'mat-1',
          length: 764,
          width: 560,
          quantity: 6,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
      ],
    });

    const result = optimizeProject(project);
    expect(result.unplacedParts).toHaveLength(0);
    expect(result.totalPartsCount).toBe(10);
    expect(result.totalFullSheets).toBeGreaterThanOrEqual(2);

    for (const sheet of result.allSheets) {
      const check = verifySheetPlanInvariants(sheet);
      expect(check.errors).toEqual([]);
      expect(check.valid).toBe(true);
      expect(sheet.cutLines.length).toBeGreaterThan(0);
    }
  });

  it('accounts for kerf so pieces that barely exceed with kerf do not falsely fit', () => {
    // Usable length = 2800 - 20 = 2780. Two pieces of 1390mm would fit with kerf=0,
    // but with kerf=4mm they need 1390 + 4 + 1390 = 2784 > 2780 along X.
    // Width = 2080, so they CAN stack along Y (2 * 900 + 4 = 1804 <= 2080) -> 1 sheet!
    // Now make width = 1100 so they can't stack on Y either (2204 > 2080) -> MUST take 2 sheets!
    const project = createBaseProject({
      parts: [
        {
          id: 'big',
          code: 'B1',
          name: 'Büyük Tabla',
          materialId: 'mat-1',
          length: 1390,
          width: 1100,
          quantity: 2,
          grain: 'length', // fixed grain so no rotation trick
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
      ],
    });

    const resultWithKerf = optimizeProject(project);
    expect(resultWithKerf.totalFullSheets).toBe(2);

    // With kerf = 0, 1390 + 1390 = 2780 fits exactly on 1 sheet!
    const projectNoKerf = createBaseProject({
      parts: project.parts,
      settings: { ...project.settings, kerf: 0 },
    });
    const resultNoKerf = optimizeProject(projectNoKerf);
    expect(resultNoKerf.totalFullSheets).toBe(1);
  });

  it('strictly enforces grain direction (no rotation when grain=length)', () => {
    const project = createBaseProject({
      parts: [
        {
          id: 'g1',
          code: 'G1',
          name: 'Ahşap Kapak',
          materialId: 'mat-1',
          length: 2200,
          width: 500,
          quantity: 2,
          grain: 'length',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
      ],
    });

    const res = optimizeProject(project);
    expect(res.unplacedParts).toHaveLength(0);
    for (const sheet of res.allSheets) {
      for (const placed of sheet.placedParts) {
        expect(placed.rotated).toBe(false);
        expect(placed.length).toBe(2200);
        expect(placed.width).toBe(500);
      }
    }
  });

  it('deducts PVC edge banding thickness when deductEdgeBanding is enabled', () => {
    const dims = getCutDimensions(
      {
        length: 720,
        width: 400,
        edgeBanding: { top: 2, bottom: 2, left: 2, right: 2 },
      },
      true
    );
    expect(dims.cutLength).toBe(716);
    expect(dims.cutWidth).toBe(396);

    const project = createBaseProject({
      parts: [
        {
          id: 'door',
          code: 'K1',
          name: 'Kapak',
          materialId: 'mat-1',
          length: 720,
          width: 400,
          quantity: 2,
          grain: 'length',
          edgeBanding: { top: 2, bottom: 2, left: 2, right: 2 },
        },
      ],
      settings: {
        ...createBaseProject().settings,
        deductEdgeBanding: true,
      },
    });

    const res = optimizeProject(project);
    expect(res.allSheets[0].placedParts[0].length).toBe(716);
    expect(res.allSheets[0].placedParts[0].width).toBe(396);
    expect(res.allSheets[0].placedParts[0].netLength).toBe(720);
    expect(res.allSheets[0].placedParts[0].netWidth).toBe(400);
    // Edge banding summary: 2 pieces * (2*720 + 2*400) = 4480 mm = 4.48 m net
    expect(res.edgeBandingSummary).toHaveLength(1);
    expect(res.edgeBandingSummary[0].thickness).toBe(2);
    expect(res.edgeBandingSummary[0].netMeters).toBeCloseTo(4.48, 2);
  });

  it('consumes remnant stock before opening new full sheets', () => {
    const project = createBaseProject({
      remnants: [
        {
          id: 'rem-1',
          materialId: 'mat-1',
          length: 1200,
          width: 600,
          quantity: 1,
          note: 'Eski işten kalan',
        },
      ],
      parts: [
        {
          id: 'r1',
          code: 'R1',
          name: 'Küçük Raf',
          materialId: 'mat-1',
          length: 550,
          width: 400,
          quantity: 2,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
      ],
    });

    const res = optimizeProject(project);
    expect(res.totalRemnantsUsed).toBe(1);
    expect(res.totalFullSheets).toBe(0);
    expect(res.totalSheetCost).toBe(0);
    expect(res.allSheets[0].isRemnant).toBe(true);
  });

  it('reports oversized parts clearly in unplacedParts', () => {
    const project = createBaseProject({
      parts: [
        {
          id: 'huge',
          code: 'H1',
          name: 'Dev Parça',
          materialId: 'mat-1',
          length: 3000,
          width: 500,
          quantity: 1,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
      ],
    });

    const res = optimizeProject(project);
    expect(res.unplacedParts).toHaveLength(1);
    expect(res.unplacedParts[0].code).toBe('H1');
  });

  it('optimizes every sample furniture preset with 100% invariant compliance', () => {
    for (const preset of SAMPLE_PROJECTS) {
      const res = optimizeProject(preset.data);
      expect(res.unplacedParts).toHaveLength(0);
      expect(res.allSheets.length).toBeGreaterThan(0);
      for (const sheet of res.allSheets) {
        const check = verifySheetPlanInvariants(sheet);
        expect(check.errors).toEqual([]);
        expect(check.valid).toBe(true);
      }
    }
  });

  it('generates valid workshop cabinet module parts and parses bulk TSV/CSV', () => {
    const parts = generateCabinetParts(
      {
        type: 'cabinet',
        labelPrefix: 'Vestiyer',
        width: 1000,
        height: 2200,
        depth: 500,
        plinthHeight: 100,
        boardThickness: 18,
        shelfCount: 4,
        doorCount: 2,
        drawerCount: 0,
        includeBack: true,
        bodyMaterialId: 'mat-1',
        frontMaterialId: 'mat-1',
        backMaterialId: 'mat-1',
        frontHasGrain: true,
      },
      1
    );
    expect(parts.length).toBeGreaterThanOrEqual(6);
    const door = parts.find((p) => p.name.includes('Kapak'));
    expect(door).toBeDefined();
    expect(door?.quantity).toBe(2);
    // (1000 - 3*3) / 2 = 495.5 mm
    expect(door?.width).toBeCloseTo(495.5, 1);

    const parsed = parseBulkPartsText('Yan; 2100; 580; 2\n764\t540\t4\tRaf', 'mat-1', 'mm', 1);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].length).toBe(2100);
    expect(parsed[1].quantity).toBe(4);
    expect(parsed[1].name).toBe('Raf');
  });

  it('produces part-named cut instructions, groups identical sheets, and exports valid CNC DXF', () => {
    // 6 identical large panels (2000x900, grain=length) -> 2 per sheet -> 3 identical sheets!
    const project = createBaseProject({
      parts: [
        {
          id: 'panel-1',
          code: 'KP',
          name: 'Büyük Kapak',
          materialId: 'mat-1',
          length: 2000,
          width: 900,
          quantity: 6,
          grain: 'length',
          edgeBanding: { top: 2, bottom: 2, left: 2, right: 2 },
          groove: { side: 'bottom', offsetMm: 12, widthMm: 8, depthMm: 8 },
          hinge: { side: 'top', count: 4 },
        },
      ],
    });

    const res = optimizeProject(project);
    expect(res.totalFullSheets).toBe(3);
    // All 3 sheets have identical layout -> grouped into 1 group with count 3!
    expect(res.groupedSheets).toHaveLength(1);
    expect(res.groupedSheets[0].count).toBe(3);

    // Verify non-trim cut lines explicitly include the part code and name
    const nonTrimCuts = res.allSheets[0].cutLines.filter((c) => !c.isTrim);
    expect(nonTrimCuts.length).toBeGreaterThan(0);
    for (const cut of nonTrimCuts) {
      expect(cut.partCodes).toContain('KP');
      expect(cut.label).toContain('KP');
      expect(cut.label).toContain('Büyük Kapak');
    }

    // Verify CNC DXF contains required layers and entities (PARTS, CUT_LINES, GROOVES, HINGES)
    const dxf = generateDXFForSheets([res.allSheets[0]]);
    expect(dxf).toContain('SECTION');
    expect(dxf).toContain('PARTS');
    expect(dxf).toContain('CUT_LINES');
    expect(dxf).toContain('GROOVES');
    expect(dxf).toContain('HINGES');
    expect(dxf).toContain('CIRCLE');
    expect(dxf).toContain('EOF');
  });

  it('generates 3 valid alternative plans and achieves zero fence returns in Yatar Daire (Sabit Siper) mode', () => {
    const project = createBaseProject({
      parts: [
        {
          id: 's1',
          code: 'Y1',
          name: 'Yan Dikme',
          materialId: 'mat-1',
          length: 2000,
          width: 580,
          quantity: 2,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
        {
          id: 's2',
          code: 'T1',
          name: 'Alt Üst Tabla',
          materialId: 'mat-1',
          length: 1200,
          width: 580,
          quantity: 2,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
        {
          id: 's3',
          code: 'R1',
          name: 'İç Raf',
          materialId: 'mat-1',
          length: 764,
          width: 540,
          quantity: 4,
          grain: 'free',
          edgeBanding: { ...EMPTY_EDGE_BANDING },
        },
      ],
    });

    const plans = optimizeProjectWithAlternatives(project);
    expect(plans).toHaveLength(3);

    for (const plan of plans) {
      expect(plan.result.unplacedParts).toHaveLength(0);
      expect(plan.result.totalPartsCount).toBe(8);
      for (const sheet of plan.result.allSheets) {
        const check = verifySheetPlanInvariants(sheet);
        expect(check.errors).toEqual([]);
        expect(check.valid).toBe(true);
      }
    }

    const yatarPlan = plans.find((p) => p.id === 'yatar_daire')!;
    const minFirePlan = plans.find((p) => p.id === 'min_fire')!;
    // Yatar Daire MUST NOT waste extra full sheets vs Minimum Fire!
    expect(yatarPlan.result.totalFullSheets).toBe(minFirePlan.result.totalFullSheets);
    expect(yatarPlan.result.totalFenceReturns).toBe(0);

    // All sample projects must satisfy 100% invariants AND Yatar Daire must match min sheet count!
    for (const preset of SAMPLE_PROJECTS) {
      const presetPlans = optimizeProjectWithAlternatives(preset.data);
      const yd = presetPlans.find((p) => p.id === 'yatar_daire')!;
      const mf = presetPlans.find((p) => p.id === 'min_fire')!;
      expect(yd.result.totalFullSheets).toBe(mf.result.totalFullSheets);
      expect(yd.result.totalFenceReturns).toBeLessThanOrEqual(mf.result.totalFenceReturns);
      for (const p of presetPlans) {
        expect(p.result.unplacedParts).toHaveLength(0);
        for (const sh of p.result.allSheets) {
          expect(verifySheetPlanInvariants(sh).valid).toBe(true);
        }
      }
    }
  });

  it('packs dense multi-cabinet 2100x2800 jobs into true minimum sheet count without extra sheets', () => {
    // Realistic 6-module kitchen body (2100x2800, trim=10, kerf=4):
    // Total area ~ 14.5 m² -> 3 sheets = 17.64 m² (theoretical min = 3 sheets)
    const project = createBaseProject({
      parts: [
        { id: 'k1', code: 'Y', name: 'Alt Yan', materialId: 'mat-1', length: 720, width: 560, quantity: 12, grain: 'free', edgeBanding: { ...EMPTY_EDGE_BANDING } },
        { id: 'k2', code: 'A', name: 'Alt Tabla', materialId: 'mat-1', length: 564, width: 560, quantity: 6, grain: 'free', edgeBanding: { ...EMPTY_EDGE_BANDING } },
        { id: 'k3', code: 'R', name: 'İç Raf', materialId: 'mat-1', length: 562, width: 510, quantity: 6, grain: 'free', edgeBanding: { ...EMPTY_EDGE_BANDING } },
        { id: 'k4', code: 'U', name: 'Üst Yan', materialId: 'mat-1', length: 800, width: 320, quantity: 12, grain: 'free', edgeBanding: { ...EMPTY_EDGE_BANDING } },
        { id: 'k5', code: 'UT', name: 'Üst Tabla', materialId: 'mat-1', length: 564, width: 320, quantity: 12, grain: 'free', edgeBanding: { ...EMPTY_EDGE_BANDING } },
        { id: 'k6', code: 'K', name: 'Üst Kayıt', materialId: 'mat-1', length: 564, width: 100, quantity: 12, grain: 'free', edgeBanding: { ...EMPTY_EDGE_BANDING } },
      ],
    });

    const plans = optimizeProjectWithAlternatives(project);
    const yd = plans.find((p) => p.id === 'yatar_daire')!;
    const mf = plans.find((p) => p.id === 'min_fire')!;
    expect(mf.result.totalFullSheets).toBe(3);
    expect(yd.result.totalFullSheets).toBe(3);
    expect(yd.result.overallEfficiencyPercent).toBeGreaterThan(80);
  });

  it('packs the real 23-item (62-piece, 30.10 m²) workshop list into true minimum 6 sheets with pure Yatar Daire strips', () => {
    const raw: Array<[string, number, number, number]> = [
      ['P1', 1730, 570, 1],
      ['P2', 1730, 550, 1],
      ['P3', 1730, 470, 1],
      ['P4', 1730, 450, 1],
      ['P5', 740, 550, 3],
      ['P6', 850, 550, 4],
      ['P7', 840, 550, 4],
      ['P8', 840, 450, 3],
      ['P9', 1600, 450, 3],
      ['P10', 2500, 630, 2],
      ['P11', 828, 400, 2],
      ['P12', 600, 400, 2],
      ['P13', 2344, 580, 2],
      ['P14', 650, 600, 1],
      ['P15', 650, 580, 1],
      ['P16', 614, 580, 5],
      ['P17', 710, 580, 4],
      ['P18', 900, 580, 2],
      ['P19', 864, 580, 2],
      ['P20', 864, 570, 2],
      ['P21', 900, 350, 4],
      ['P22', 864, 340, 6],
      ['P23', 1030, 350, 3],
    ];

    const project = createBaseProject({
      parts: raw.map(([code, length, width, quantity], idx) => ({
        id: `real-${idx + 1}`,
        code,
        name: `Parça ${idx + 1}`,
        materialId: 'mat-1',
        length,
        width,
        quantity,
        grain: 'free',
        edgeBanding: { ...EMPTY_EDGE_BANDING },
      })),
    });

    const plans = optimizeProjectWithAlternatives(project);
    const yd = plans.find((p) => p.id === 'yatar_daire')!;
    const mf = plans.find((p) => p.id === 'min_fire')!;

    // 30.10 m² / 5.78 m² net = 5.21 -> mathematical minimum is strictly 6 sheets!
    expect(mf.result.totalFullSheets).toBe(6);
    expect(yd.result.totalFullSheets).toBe(6);
    expect(yd.result.totalFenceReturns).toBeLessThanOrEqual(mf.result.totalFenceReturns);
    expect(yd.result.totalFenceReturns).toBeLessThanOrEqual(3);
    for (const sh of yd.result.allSheets) {
      expect(verifySheetPlanInvariants(sh).valid).toBe(true);
    }
  });
});
