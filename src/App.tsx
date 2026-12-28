import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Grid2x2,
  Recycle,
  Scissors,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PartItem,
  PlanModeId,
  ProjectData,
  QuoteSettings,
  SheetPlan,
  Unit,
  WarehouseRemnant,
  WasteRect,
} from './types/cutting';
import { SAMPLE_PROJECTS } from './data/presets';
import { optimizeProjectWithAlternatives } from './engine/guillotine';
import {
  DEFAULT_EDGE_BANDING_ROLLS,
  formatDim,
  generatePartsCSV,
  getEdgeBandingRoll,
} from './utils/calculations';
import { Header } from './components/Header';
import { BoardSettingsPanel } from './components/BoardSettingsPanel';
import { PartsTable } from './components/PartsTable';
import { CabinetWizardModal } from './components/CabinetWizardModal';
import { HelpGuideModal } from './components/HelpGuideModal';
import { DetailedBreakdownPanel, SummaryKPIStrip } from './components/SummaryDashboard';
import { PlanAlternativesBar } from './components/PlanAlternativesBar';
import { SheetVisualizer } from './components/SheetVisualizer';
import { PrintReport } from './components/PrintReport';

const STORAGE_KEY = 'kesim-plani-pro-v1';
const WAREHOUSE_KEY = 'kesim-plani-warehouse-v1';

function loadInitialProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectData;
      if (parsed && Array.isArray(parsed.materials) && Array.isArray(parsed.parts)) {
        // Auto-upgrade old default 4-side 10mm trim to practical 2-side L-trim (Üst+Sol 10mm)
        if (
          parsed.settings?.trim &&
          parsed.settings.trim.top === 10 &&
          parsed.settings.trim.bottom === 10 &&
          parsed.settings.trim.left === 10 &&
          parsed.settings.trim.right === 10
        ) {
          parsed.settings.trim = { top: 10, bottom: 0, left: 10, right: 0 };
        }
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return structuredClone(SAMPLE_PROJECTS[0].data);
}

function loadWarehouse(): WarehouseRemnant[] {
  try {
    const raw = localStorage.getItem(WAREHOUSE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WarehouseRemnant[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return [];
}

type RightViewTab = 'grid' | 'detail' | 'costs';

export const App: React.FC = () => {
  const [project, setProjectRaw] = useState<ProjectData>(loadInitialProject);
  const [undoStack, setUndoStack] = useState<ProjectData[]>([]);
  const [warehouse, setWarehouse] = useState<WarehouseRemnant[]>(loadWarehouse);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<PlanModeId>('yatar_daire');
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightViewTab>('grid');
  const [cutDoneIds, setCutDoneIds] = useState<Set<string>>(() => new Set());
  const [printMode, setPrintMode] = useState<'plan' | 'labels' | 'quote'>('plan');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Wrapper around setProject that records undo snapshots (max 25 steps)
  const setProject = (updater: ProjectData | ((prev: ProjectData) => ProjectData)) => {
    setProjectRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next !== prev) {
        setUndoStack((stack) => [...stack.slice(-24), prev]);
      }
      return next;
    });
  };

  const handleUndo = () => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setProjectRaw(previous);
      showToast('Son değişiklik geri alındı.');
      return stack.slice(0, -1);
    });
  };

  // Global Ctrl+Z keyboard shortcut (when not actively typing in a text input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoStack.length]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore
    }
  }, [project]);

  useEffect(() => {
    try {
      localStorage.setItem(WAREHOUSE_KEY, JSON.stringify(warehouse));
    } catch {
      // ignore
    }
  }, [warehouse]);

  // Compute all 3 workshop-tailored cutting plan alternatives simultaneously
  const alternativePlans = useMemo(() => optimizeProjectWithAlternatives(project), [project]);
  const activePlan =
    alternativePlans.find((p) => p.id === selectedPlanId) || alternativePlans[0];
  const result = activePlan.result;

  // Check if persistent workshop warehouse has matching remnants not yet added to this project
  const matchingWarehouseItems = useMemo(() => {
    const activeNotes = new Set(project.remnants.map((r) => r.id));
    return warehouse.filter(
      (w) =>
        !activeNotes.has(`wh-${w.id}`) &&
        project.materials.some(
          (m) =>
            m.thickness === w.thickness ||
            m.name.toLowerCase() === w.materialName.toLowerCase()
        )
    );
  }, [warehouse, project.materials, project.remnants]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleLoadPreset = (presetId: string) => {
    const found = SAMPLE_PROJECTS.find((p) => p.id === presetId);
    if (!found) return;
    setProject(structuredClone(found.data));
    setSelectedPartId(null);
    setCutDoneIds(new Set());
    showToast(`"${found.title}" yüklendi.`);
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (project.name || 'kesim-plani')
      .toLowerCase()
      .replace(/[^a-z0-9ğüşöçı-]+/gi, '-');
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Proje JSON dosyası indirildi.');
  };

  const handleExportCSV = () => {
    const matMap: Record<string, string> = {};
    for (const m of project.materials) matMap[m.id] = m.name;
    const csv = generatePartsCSV(project.parts, matMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parca-listesi-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Excel uyumlu CSV parça listesi indirildi.');
  };

  const handleTriggerPrint = (mode: 'plan' | 'labels' | 'quote') => {
    setPrintMode(mode);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  // Saves a usable offcut into the Persistent Global Workshop Warehouse
  const handleSaveRemnantToWarehouse = (sheet: SheetPlan, waste: WasteRect) => {
    const entry: WarehouseRemnant = {
      id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      materialName: sheet.materialName,
      thickness: sheet.materialThickness,
      colorHex: sheet.materialColor,
      length: Math.round(waste.length),
      width: Math.round(waste.width),
      quantity: 1,
      sourceProject: project.name || 'Kesim Planı',
      createdAt: new Date().toLocaleDateString('tr-TR'),
    };
    setWarehouse((prev) => [entry, ...prev]);
    showToast(
      `${entry.length}×${entry.width} mm artık Kalıcı Atölye Deposuna kaydedildi!`
    );
  };

  const handleApplyWarehouseRemnant = (item: WarehouseRemnant, targetMaterialId: string) => {
    setProject((prev) => ({
      ...prev,
      remnants: [
        ...prev.remnants,
        {
          id: `wh-${item.id}`,
          materialId: targetMaterialId,
          length: item.length,
          width: item.width,
          quantity: item.quantity,
          note: `Depo: ${item.sourceProject}`,
        },
      ],
    }));
    showToast(`Depodaki ${item.length}×${item.width} mm artık bu projeye dahil edildi!`);
  };

  const handleApplyAllMatchingWarehouse = () => {
    if (matchingWarehouseItems.length === 0) return;
    setProject((prev) => {
      const additions = matchingWarehouseItems.map((w) => {
        const matched =
          prev.materials.find(
            (m) =>
              m.name.toLowerCase() === w.materialName.toLowerCase() ||
              m.thickness === w.thickness
          ) || prev.materials[0];
        return {
          id: `wh-${w.id}`,
          materialId: matched.id,
          length: w.length,
          width: w.width,
          quantity: w.quantity,
          note: `Depo: ${w.sourceProject}`,
        };
      });
      return { ...prev, remnants: [...prev.remnants, ...additions] };
    });
    showToast(`${matchingWarehouseItems.length} depo artığı öncelikli kullanım için projeye eklendi!`);
  };

  const handleAddWizardParts = (newParts: PartItem[]) => {
    setProject((prev) => ({
      ...prev,
      parts: [...prev.parts, ...newParts],
    }));
    showToast(
      `${newParts.length} kalem (${newParts.reduce((s, p) => s + p.quantity, 0)} adet) eklendi.`
    );
  };

  const handleChangeUnit = (unit: Unit) => {
    setProject((prev) => ({
      ...prev,
      settings: { ...prev.settings, unit },
    }));
  };

  const handleToggleCutDone = (instanceId: string) => {
    setCutDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(instanceId)) next.delete(instanceId);
      else next.add(instanceId);
      return next;
    });
  };

  const handleUpdateQuote = (quote: QuoteSettings) => {
    setProject((prev) => ({ ...prev, quote }));
  };

  const primaryMat = project.materials[0];
  const unit = project.settings.unit;
  const trimSummary =
    project.settings.trim.top === project.settings.trim.left &&
    project.settings.trim.bottom === 0 &&
    project.settings.trim.right === 0
      ? project.settings.trim.top === 0
        ? 'Traşsız'
        : `L-Traş ${project.settings.trim.top} mm`
      : project.settings.trim.top === project.settings.trim.bottom &&
          project.settings.trim.left === project.settings.trim.right &&
          project.settings.trim.top === project.settings.trim.left
        ? `4 Kenar ${project.settings.trim.top} mm`
        : `Ü:${project.settings.trim.top} SL:${project.settings.trim.left} A:${project.settings.trim.bottom} SĞ:${project.settings.trim.right}`;

  return (
    <div className="min-h-screen flex flex-col bg-stone-100">
      <div className="no-print flex-1 flex flex-col">
        <Header
          project={project}
          canUndo={undoStack.length > 0}
          onUndo={handleUndo}
          onOpenHelp={() => setIsHelpOpen(true)}
          onUpdateProjectMeta={(patch) => setProject((prev) => ({ ...prev, ...patch }))}
          onChangeUnit={handleChangeUnit}
          onLoadPreset={handleLoadPreset}
          onExportJSON={handleExportJSON}
          onImportJSON={(data) => {
            setProject(data);
            setCutDoneIds(new Set());
            showToast('Proje başarıyla açıldı.');
          }}
          onExportCSV={handleExportCSV}
          onPrintPlan={() => handleTriggerPrint('plan')}
          onPrintLabels={() => handleTriggerPrint('labels')}
          computeTimeMs={result.computeTimeMs}
        />

        <main className="mx-auto w-full max-w-[1680px] flex-1 p-3 sm:p-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* LEFT COLUMN: Compact Collapsible Settings + Focused Parts List */}
            <div className="xl:col-span-5 space-y-3 min-w-0">
              <div className="rounded-xl border border-stone-200 bg-white shadow-xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-stone-50 transition"
                >
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs min-w-0">
                    <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-amber-600" />
                      Plaka &amp; Kesim Ayarları
                    </span>
                    <span className="text-stone-300">|</span>
                    {primaryMat && (
                      <span className="font-mono-num text-[11px] text-stone-600">
                        {formatDim(primaryMat.sheetLength, unit)}×
                        {formatDim(primaryMat.sheetWidth, unit)} {unit}
                        {project.materials.length > 1 && (
                          <strong className="text-amber-700">
                            {' '}
                            (+{project.materials.length - 1} malzeme)
                          </strong>
                        )}
                      </span>
                    )}
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-stone-600">
                      Kerf: {project.settings.kerf} mm
                    </span>
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-stone-600">
                      Traş: {trimSummary}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-700 shrink-0">
                    <span>{isSettingsOpen ? 'Gizle' : 'Düzenle'}</span>
                    {isSettingsOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>

                {isSettingsOpen && (
                  <div className="border-t border-stone-200">
                    <BoardSettingsPanel
                      materials={project.materials}
                      remnants={project.remnants}
                      warehouseRemnants={warehouse}
                      settings={project.settings}
                      onUpdateMaterials={(materials) => {
                        const validIds = new Set(materials.map((m) => m.id));
                        const fallbackId = materials[0]?.id || '';
                        setProject((prev) => ({
                          ...prev,
                          materials,
                          parts: prev.parts.map((p) =>
                            validIds.has(p.materialId) ? p : { ...p, materialId: fallbackId }
                          ),
                          remnants: prev.remnants.filter((r) => validIds.has(r.materialId)),
                        }));
                      }}
                      onUpdateRemnants={(remnants) => setProject((prev) => ({ ...prev, remnants }))}
                      onApplyWarehouseRemnant={handleApplyWarehouseRemnant}
                      onDeleteWarehouseRemnant={(id) =>
                        setWarehouse((prev) => prev.filter((w) => w.id !== id))
                      }
                      onUpdateSettings={(settings) => setProject((prev) => ({ ...prev, settings }))}
                    />
                  </div>
                )}
              </div>

              <PartsTable
                parts={project.parts}
                materials={project.materials}
                settings={project.settings}
                selectedPartId={selectedPartId}
                onSelectPart={setSelectedPartId}
                onUpdateParts={(parts) => setProject((prev) => ({ ...prev, parts }))}
                onOpenWizard={() => setIsWizardOpen(true)}
              />
            </div>

            {/* RIGHT COLUMN: Clean KPI Strip + Alternative Plans Switcher + 3 Clear Tabs */}
            <div className="xl:col-span-7 space-y-3 min-w-0">
              <SummaryKPIStrip result={result} />

              <PlanAlternativesBar
                plans={alternativePlans}
                selectedPlanId={selectedPlanId}
                onSelectPlan={(id) => {
                  setSelectedPlanId(id);
                  setCutDoneIds(new Set());
                }}
              />

              {/* Persistent Warehouse Automatic Suggestion Banner */}
              {matchingWarehouseItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-950">
                  <div className="flex items-center gap-2">
                    <Recycle className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>
                      Atölye Artık Deposunda bu projeye uyan{' '}
                      <strong>{matchingWarehouseItems.length} adet artık parça</strong> var. Önce
                      onları kullanmak ister misiniz?
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyAllMatchingWarehouse}
                    className="rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 transition"
                  >
                    Depodaki Artıkları Kullan
                  </button>
                </div>
              )}

              {/* Main Right-Side View Switcher Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-1.5 shadow-xs">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRightTab('grid')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      rightTab === 'grid'
                        ? 'bg-stone-900 text-white shadow-xs'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <Grid2x2 className="h-3.5 w-3.5 text-amber-400" />
                    <span>Tüm Tabakalar ({result.allSheets.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRightTab('detail')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      rightTab === 'detail'
                        ? 'bg-stone-900 text-white shadow-xs'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <Scissors className="h-3.5 w-3.5 text-amber-400" />
                    <span>Tek Tabaka &amp; Kesim Sırası</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRightTab('costs')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      rightTab === 'costs'
                        ? 'bg-stone-900 text-white shadow-xs'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5 text-amber-400" />
                    <span>Maliyet &amp; Müşteri Teklifi</span>
                  </button>
                </div>

                {cutDoneIds.size > 0 && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                    ✓ {cutDoneIds.size} / {result.totalPartsCount} parça kesildi
                  </span>
                )}
              </div>

              {rightTab === 'costs' ? (
                <DetailedBreakdownPanel
                  result={result}
                  quote={project.quote}
                  settings={project.settings}
                  onUpdateMaterialPrice={(materialId, price) =>
                    setProject((prev) => ({
                      ...prev,
                      materials: prev.materials.map((m) =>
                        m.id === materialId ? { ...m, sheetPrice: price } : m
                      ),
                    }))
                  }
                  onUpdateEdgeBandingRoll={(thickness, patch) =>
                    setProject((prev) => {
                      const currentRoll = getEdgeBandingRoll(prev.settings, thickness);
                      const nextRolls = {
                        ...DEFAULT_EDGE_BANDING_ROLLS,
                        ...(prev.settings.edgeBandingRolls || {}),
                        [thickness]: { ...currentRoll, ...patch },
                      };
                      return {
                        ...prev,
                        settings: {
                          ...prev.settings,
                          edgeBandingRolls: nextRolls,
                        },
                      };
                    })
                  }
                  onUpdateEdgeBandingLabor={(pricePerM) =>
                    setProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, edgeBandingLaborPerMeter: pricePerM },
                    }))
                  }
                  onUpdateEdgeBandingWastePercent={(percent) =>
                    setProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, edgeBandingWastePercent: percent },
                    }))
                  }
                  onUpdateCutCostPerMeter={(price) =>
                    setProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, cutCostPerMeter: price },
                    }))
                  }
                  onUpdateQuote={handleUpdateQuote}
                  onPrintQuote={() => handleTriggerPrint('quote')}
                />
              ) : (
                <SheetVisualizer
                  sheets={result.allSheets}
                  groupedSheets={result.groupedSheets}
                  unit={project.settings.unit}
                  viewMode={rightTab}
                  onChangeViewMode={(m) => setRightTab(m)}
                  selectedPartId={selectedPartId}
                  onSelectPart={setSelectedPartId}
                  cutDoneIds={cutDoneIds}
                  onToggleCutDone={handleToggleCutDone}
                  onSaveRemnantToStock={handleSaveRemnantToWarehouse}
                />
              )}
            </div>
          </div>
        </main>

        <CabinetWizardModal
          isOpen={isWizardOpen}
          materials={project.materials}
          startingPartIndex={project.parts.length + 1}
          onClose={() => setIsWizardOpen(false)}
          onAddParts={handleAddWizardParts}
        />

        <HelpGuideModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

        {/* Clean Workshop Footer */}
        <footer className="border-t border-stone-200 bg-white/80 px-4 py-2 text-[11px] text-stone-500">
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2">
            <span>
              <strong>KesimPlanı Pro</strong> — Yatar Daire &amp; Panel Ebatlama Optimizasyonu
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span>Enter: Hızlı parça ekle</span>
              <span>•</span>
              <span>Ctrl+Z: Geri al</span>
              <span>•</span>
              <span className="font-medium text-emerald-700">✓ Tarayıcıya otomatik kaydediliyor</span>
            </div>
          </div>
        </footer>

        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-amber-300 shadow-xl ring-1 ring-stone-700">
            {toastMessage}
          </div>
        )}
      </div>

      <PrintReport project={project} result={result} mode={printMode} />
    </div>
  );
};

export default App;
