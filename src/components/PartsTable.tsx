import React, { useRef, useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  Eraser,
  Plus,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  EdgeBanding,
  EdgeBandingThickness,
  GrainDirection,
  MaterialGroup,
  OptimizationSettings,
  PartItem,
  PartSide,
} from '../types/cutting';
import {
  EDGE_THICKNESS_OPTIONS,
  EMPTY_EDGE_BANDING,
  formatDim,
  getCutDimensions,
  parseBulkPartsText,
  parseDimInput,
  sideLabelTR,
} from '../utils/calculations';

interface PartsTableProps {
  parts: PartItem[];
  materials: MaterialGroup[];
  settings: OptimizationSettings;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  onUpdateParts: (parts: PartItem[]) => void;
  onOpenWizard: () => void;
}

const BAND_COLORS: Record<number, string> = {
  0: 'bg-stone-200',
  0.4: 'bg-sky-500',
  0.8: 'bg-emerald-500',
  1: 'bg-amber-500',
  2: 'bg-rose-600',
};

function nextBandThickness(current: EdgeBandingThickness): EdgeBandingThickness {
  const idx = EDGE_THICKNESS_OPTIONS.indexOf(current);
  return EDGE_THICKNESS_OPTIONS[(idx + 1) % EDGE_THICKNESS_OPTIONS.length];
}

function nextGrain(current: GrainDirection): GrainDirection {
  if (current === 'free') return 'length';
  if (current === 'length') return 'width';
  return 'free';
}

export const PartsTable: React.FC<PartsTableProps> = ({
  parts,
  materials,
  settings,
  selectedPartId,
  onSelectPart,
  onUpdateParts,
  onOpenWizard,
}) => {
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [editingEdgePartId, setEditingEdgePartId] = useState<string | null>(null);
  const [filterMatId, setFilterMatId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Sticky bottom Quick-Add inputs (no scrolling back to top!)
  const [quickName, setQuickName] = useState('');
  const [quickLength, setQuickLength] = useState('');
  const [quickWidth, setQuickWidth] = useState('');
  const [quickQty, setQuickQty] = useState('1');
  const [quickMatId, setQuickMatId] = useState<string>('');

  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const quickLengthRef = useRef<HTMLInputElement | null>(null);

  const unit = settings.unit;
  const activeQuickMatId =
    (filterMatId !== 'ALL' ? filterMatId : quickMatId) || materials[0]?.id || 'mat-default';

  const visibleParts = parts.filter((p) => {
    if (filterMatId !== 'ALL' && p.materialId !== filterMatId) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        String(p.length).includes(q) ||
        String(p.width).includes(q)
      );
    }
    return true;
  });

  const updatePart = (id: string, patch: Partial<PartItem>) => {
    onUpdateParts(parts.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const scrollToBottom = () => {
    window.requestAnimationFrame(() => {
      if (listScrollRef.current) {
        listScrollRef.current.scrollTo({
          top: listScrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }
    });
  };

  const handleQuickAdd = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsedL = parseDimInput(quickLength, unit);
    const parsedW = parseDimInput(quickWidth, unit);
    const qty = Math.max(1, parseInt(quickQty, 10) || 1);

    // If user clicked "+ Ekle" with empty fields, insert a sensible editable default row
    const finalL = parsedL > 0 ? parsedL : 700;
    const finalW = parsedW > 0 ? parsedW : 450;
    const nextNum = parts.length + 1;
    const mat = materials.find((m) => m.id === activeQuickMatId);

    const newPart: PartItem = {
      id: `part-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: `P${nextNum}`,
      name: quickName.trim() || `Parça ${nextNum}`,
      materialId: activeQuickMatId,
      length: finalL,
      width: finalW,
      quantity: qty,
      grain: mat?.hasGrain ? 'length' : 'free',
      edgeBanding: { ...EMPTY_EDGE_BANDING },
    };

    onUpdateParts([...parts, newPart]);
    onSelectPart(newPart.id);
    setQuickName('');
    setQuickLength('');
    setQuickWidth('');
    setQuickQty('1');
    scrollToBottom();
    quickLengthRef.current?.focus();
  };

  const duplicatePart = (part: PartItem) => {
    const copy: PartItem = {
      ...part,
      id: `part-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: `${part.code}k`,
      edgeBanding: { ...part.edgeBanding },
    };
    const idx = parts.findIndex((p) => p.id === part.id);
    const next = [...parts];
    next.splice(idx + 1, 0, copy);
    onUpdateParts(next);
  };

  const deletePart = (id: string) => {
    onUpdateParts(parts.filter((p) => p.id !== id));
    if (selectedPartId === id) onSelectPart(null);
  };

  const handleBulkImport = () => {
    const targetMatId = filterMatId !== 'ALL' ? filterMatId : materials[0]?.id || '';
    const parsed = parseBulkPartsText(bulkText, targetMatId, unit, parts.length + 1);
    if (parsed.length === 0) {
      alert('Geçerli satır bulunamadı. Örnek format: "Raf; 764; 540; 4" veya "764  540  4"');
      return;
    }
    onUpdateParts([...parts, ...parsed]);
    setBulkText('');
    setShowBulkPaste(false);
    scrollToBottom();
  };

  const setAllEdges = (part: PartItem, val: EdgeBandingThickness) => {
    updatePart(part.id, {
      edgeBanding: { top: val, bottom: val, left: val, right: val },
    });
  };

  const totalInstances = visibleParts.reduce((sum, p) => sum + Math.max(0, p.quantity), 0);

  const renderEdgeAndHardwareEditor = (part: PartItem) => (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-stone-700">
            {part.code} PVC Bant:
          </span>
          {(
            [
              ['top', `Üst (Boy ${formatDim(part.length, unit)})`],
              ['bottom', `Alt (Boy ${formatDim(part.length, unit)})`],
              ['left', `Sol (En ${formatDim(part.width, unit)})`],
              ['right', `Sağ (En ${formatDim(part.width, unit)})`],
            ] as Array<[keyof EdgeBanding, string]>
          ).map(([side, label]) => {
            const val = part.edgeBanding[side];
            return (
              <button
                key={side}
                type="button"
                onClick={() =>
                  updatePart(part.id, {
                    edgeBanding: {
                      ...part.edgeBanding,
                      [side]: nextBandThickness(val),
                    },
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium hover:border-amber-500"
              >
                <span className={`h-2 w-2 rounded-full ${BAND_COLORS[val]}`} />
                <span className="text-stone-600">{label}:</span>
                <span className="font-mono-num font-bold text-stone-900">
                  {val === 0 ? 'Yok' : `${val}mm`}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[10px] text-stone-500">4 kenar:</span>
          {EDGE_THICKNESS_OPTIONS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setAllEdges(part, t)}
              className="rounded border border-stone-200 bg-white px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-stone-700 hover:bg-stone-900 hover:text-white"
            >
              {t === 0 ? 'Yok' : `${t}`}
            </button>
          ))}
        </div>
      </div>

      {/* Kanal (Arkalık Lambası) & Menteşe Deliği */}
      <div className="flex flex-wrap items-center gap-3 border-t border-stone-200/80 pt-2">
        {/* Groove */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-blue-800">Arkalık Kanalı:</span>
          <select
            value={part.groove?.side || 'none'}
            onChange={(e) => {
              const side = e.target.value as PartSide;
              updatePart(part.id, {
                groove:
                  side === 'none'
                    ? undefined
                    : {
                        side,
                        offsetMm: part.groove?.offsetMm ?? 12,
                        widthMm: part.groove?.widthMm ?? 8,
                        depthMm: part.groove?.depthMm ?? 8,
                      },
              });
            }}
            className="rounded border border-blue-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-stone-800"
          >
            <option value="none">Yok</option>
            <option value="top">Üst Kenar</option>
            <option value="bottom">Alt Kenar</option>
            <option value="left">Sol Kenar</option>
            <option value="right">Sağ Kenar</option>
          </select>
          {part.groove && part.groove.side !== 'none' && (
            <>
              <label className="inline-flex items-center gap-1 text-[10px] text-stone-600">
                Pay:
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={part.groove.offsetMm}
                  onChange={(e) =>
                    updatePart(part.id, {
                      groove: {
                        ...part.groove!,
                        offsetMm: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                  className="no-spinner w-10 rounded border border-stone-200 bg-white px-1 py-0.5 text-right font-mono-num text-[11px]"
                />
                mm
              </label>
              <label className="inline-flex items-center gap-1 text-[10px] text-stone-600">
                Genişlik:
                <input
                  type="number"
                  min={3}
                  max={30}
                  value={part.groove.widthMm}
                  onChange={(e) =>
                    updatePart(part.id, {
                      groove: {
                        ...part.groove!,
                        widthMm: Math.max(3, Number(e.target.value)),
                      },
                    })
                  }
                  className="no-spinner w-9 rounded border border-stone-200 bg-white px-1 py-0.5 text-right font-mono-num text-[11px]"
                />
                mm
              </label>
            </>
          )}
        </div>

        <div className="h-4 w-px bg-stone-200 hidden sm:block" />

        {/* Hinge */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-fuchsia-800">Menteşe (Ø35):</span>
          <select
            value={part.hinge?.side || 'none'}
            onChange={(e) => {
              const side = e.target.value as PartSide;
              updatePart(part.id, {
                hinge:
                  side === 'none'
                    ? undefined
                    : {
                        side,
                        count: part.hinge?.count || 3,
                      },
              });
            }}
            className="rounded border border-fuchsia-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-stone-800"
          >
            <option value="none">Yok</option>
            <option value="top">Üst Kenar</option>
            <option value="bottom">Alt Kenar</option>
            <option value="left">Sol Kenar</option>
            <option value="right">Sağ Kenar</option>
          </select>
          {part.hinge && part.hinge.side !== 'none' && (
            <label className="inline-flex items-center gap-1 text-[10px] text-stone-600">
              Adet:
              <input
                type="number"
                min={1}
                max={6}
                value={part.hinge.count}
                onChange={(e) =>
                  updatePart(part.id, {
                    hinge: {
                      ...part.hinge!,
                      count: Math.max(1, Math.min(6, Number(e.target.value))),
                    },
                  })
                }
                className="no-spinner w-9 rounded border border-stone-200 bg-white px-1 py-0.5 text-center font-mono-num text-[11px] font-bold"
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="rounded-xl border border-stone-200 bg-white shadow-xs flex flex-col overflow-hidden">
      {/* Simple Clean Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/60 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-stone-900">Parça Listesi</h2>
          <span className="rounded-full bg-stone-200/80 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-stone-700">
            {visibleParts.length} kalem • {totalInstances} adet
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {parts.length >= 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Parça ara..."
                className="h-7 w-28 rounded-lg border border-stone-200 bg-white pl-6 pr-2 text-[11px] text-stone-700 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
              />
            </div>
          )}

          {materials.length > 1 && (
            <select
              value={filterMatId}
              onChange={(e) => setFilterMatId(e.target.value)}
              className="h-7 rounded-lg border border-stone-200 bg-white px-2 text-[11px] font-medium text-stone-700 focus:border-amber-500 focus:outline-none"
            >
              <option value="ALL">Tüm Malzemeler</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}

          {parts.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Listedeki ${parts.length} parça kalemi temizlensin mi? (Ctrl+Z ile geri alabilirsiniz)`)) {
                  onUpdateParts([]);
                  setSearchQuery('');
                }
              }}
              title="Tüm parça listesini temizle"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 text-[11px] font-medium text-stone-500 hover:border-red-300 hover:bg-red-50 hover:text-red-700 transition"
            >
              <Eraser className="h-3 w-3" />
              <span className="hidden sm:inline">Temizle</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Parts List (so bottom quick-add bar is ALWAYS within reach!) */}
      <div
        ref={listScrollRef}
        className="overflow-y-auto sm:overflow-x-auto max-h-[420px] sm:max-h-[calc(100vh-375px)] min-h-[220px]"
      >
        {/* Mobile Card View (< sm) — Zero horizontal clipping, all controls visible & tap-friendly */}
        <div className="sm:hidden divide-y divide-stone-100">
          {visibleParts.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-stone-400">
              Liste boş. Aşağıdaki kutudan ölçü yazıp <strong>Parça Ekle</strong> butonuna
              dokunarak anında parça ekleyebilirsiniz.
            </div>
          ) : (
            visibleParts.map((part) => {
              const isSelected = selectedPartId === part.id;
              const isEditingEdges = editingEdgePartId === part.id;
              const { cutLength, cutWidth, lengthDeduction, widthDeduction } = getCutDimensions(
                part,
                settings.deductEdgeBanding
              );
              const hasDeduction = lengthDeduction > 0 || widthDeduction > 0;
              const maxBand = Math.max(
                part.edgeBanding.top,
                part.edgeBanding.bottom,
                part.edgeBanding.left,
                part.edgeBanding.right
              );

              return (
                <div
                  key={part.id}
                  onClick={() => onSelectPart(part.id)}
                  className={`px-3 py-2.5 space-y-2 transition ${
                    isSelected ? 'bg-amber-50/75' : 'bg-white'
                  }`}
                >
                  {/* Row 1: Code + Name + Copy/Delete */}
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-stone-600">
                      {part.code}
                    </span>
                    <input
                      type="text"
                      value={part.name}
                      onChange={(e) => updatePart(part.id, { name: e.target.value })}
                      className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-stone-800 focus:border-amber-500 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicatePart(part);
                      }}
                      title="Satırı kopyala"
                      className="rounded p-1.5 text-stone-500 hover:bg-stone-200/70 hover:text-stone-900"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePart(part.id);
                      }}
                      title="Satırı sil"
                      className="rounded p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Optional Material & Badges */}
                  {(materials.length > 1 ||
                    hasDeduction ||
                    (part.groove && part.groove.side !== 'none') ||
                    (part.hinge && part.hinge.side !== 'none' && part.hinge.count > 0)) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {materials.length > 1 && (
                        <select
                          value={part.materialId}
                          onChange={(e) => updatePart(part.id, { materialId: e.target.value })}
                          onClick={(e) => e.stopPropagation()}
                          className="max-w-[160px] truncate rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[11px] text-stone-700 focus:border-amber-500 focus:outline-none"
                        >
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {hasDeduction && (
                        <span className="text-[10px] font-mono-num text-amber-700">
                          Kesim: {formatDim(cutLength, unit)}×{formatDim(cutWidth, unit)}
                        </span>
                      )}
                      {part.groove && part.groove.side !== 'none' && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-700 ring-1 ring-blue-200">
                          Kanal: {sideLabelTR(part.groove.side)}
                        </span>
                      )}
                      {part.hinge && part.hinge.side !== 'none' && part.hinge.count > 0 && (
                        <span className="rounded bg-fuchsia-50 px-1.5 py-0.5 text-[9px] font-bold text-fuchsia-700 ring-1 ring-fuchsia-200">
                          Menteşe: {part.hinge.count}× {sideLabelTR(part.hinge.side)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Row 2: Boy, En, Adet, Yön, Bant */}
                  <div className="grid grid-cols-12 items-end gap-1.5">
                    <div className="col-span-3">
                      <label className="block text-[9px] font-semibold uppercase text-stone-400 mb-0.5">
                        Boy ({unit})
                      </label>
                      <input
                        type="number"
                        step={unit === 'cm' ? '0.1' : '1'}
                        value={formatDim(part.length, unit)}
                        onChange={(e) =>
                          updatePart(part.id, { length: parseDimInput(e.target.value, unit) })
                        }
                        className="no-spinner w-full rounded-md border border-stone-200 bg-white px-1.5 py-1 text-right font-mono-num text-xs font-semibold text-stone-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[9px] font-semibold uppercase text-stone-400 mb-0.5">
                        En ({unit})
                      </label>
                      <input
                        type="number"
                        step={unit === 'cm' ? '0.1' : '1'}
                        value={formatDim(part.width, unit)}
                        onChange={(e) =>
                          updatePart(part.id, { width: parseDimInput(e.target.value, unit) })
                        }
                        className="no-spinner w-full rounded-md border border-stone-200 bg-white px-1.5 py-1 text-right font-mono-num text-xs font-semibold text-stone-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[9px] font-semibold uppercase text-stone-400 mb-0.5 text-center">
                        Adet
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={part.quantity}
                        onChange={(e) =>
                          updatePart(part.id, {
                            quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="no-spinner w-full rounded-md border border-stone-200 bg-white px-1 py-1 text-center font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[9px] font-semibold uppercase text-stone-400 mb-0.5 text-center">
                        Yön
                      </label>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updatePart(part.id, { grain: nextGrain(part.grain) });
                        }}
                        className={`inline-flex h-[26px] w-full items-center justify-center rounded-md border text-[10px] font-bold transition ${
                          part.grain === 'free'
                            ? 'border-stone-200 bg-stone-50 text-stone-600'
                            : part.grain === 'length'
                              ? 'border-amber-400 bg-amber-50 text-amber-800'
                              : 'border-indigo-400 bg-indigo-50 text-indigo-800'
                        }`}
                      >
                        {part.grain === 'free' ? 'Döner' : part.grain === 'length' ? 'Boy' : 'En'}
                      </button>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[9px] font-semibold uppercase text-stone-400 mb-0.5 text-center">
                        Bant
                      </label>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingEdgePartId(isEditingEdges ? null : part.id);
                        }}
                        className={`inline-flex h-[26px] w-full items-center justify-center gap-1 rounded-md border px-1 transition ${
                          isEditingEdges
                            ? 'border-stone-900 bg-stone-900 text-white'
                            : 'border-stone-200 bg-white'
                        }`}
                      >
                        <span className="relative inline-block h-3 w-4 rounded-[2px] bg-stone-100 shrink-0">
                          <span
                            className={`absolute top-0 left-0 right-0 h-[2px] ${BAND_COLORS[part.edgeBanding.top]}`}
                          />
                          <span
                            className={`absolute bottom-0 left-0 right-0 h-[2px] ${BAND_COLORS[part.edgeBanding.bottom]}`}
                          />
                          <span
                            className={`absolute top-0 bottom-0 left-0 w-[2px] ${BAND_COLORS[part.edgeBanding.left]}`}
                          />
                          <span
                            className={`absolute top-0 bottom-0 right-0 w-[2px] ${BAND_COLORS[part.edgeBanding.right]}`}
                          />
                        </span>
                        <span className="font-mono-num text-[10px] font-semibold">
                          {maxBand > 0 ? `${maxBand}` : '—'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Mobile Expandable PVC + Kanal + Menteşe Editor */}
                  {isEditingEdges && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-lg border border-stone-200 bg-stone-50 p-2.5"
                    >
                      {renderEdgeAndHardwareEditor(part)}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (>= sm) */}
        <table className="hidden sm:table w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-stone-50 shadow-[0_1px_0_0_#e7e5e4]">
            <tr className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              <th className="py-2 pl-2.5 pr-1 min-w-[96px]">Parça</th>
              {materials.length > 1 && <th className="py-2 px-1 w-[74px]">Malzeme</th>}
              <th className="py-2 px-1 w-[54px] text-right">Boy</th>
              <th className="py-2 px-1 w-[54px] text-right">En</th>
              <th className="py-2 px-1 w-[36px] text-center">Ad.</th>
              <th className="py-2 px-1 w-[46px] text-center" title="Parça 90° dönebilir mi?">
                Yön
              </th>
              <th className="py-2 px-1 w-[56px] text-center" title="4 kenar PVC kenar bandı">
                Bant
              </th>
              <th className="py-2 pr-2.5 pl-0.5 w-11 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {visibleParts.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-stone-400">
                  Liste boş. Aşağıdaki kutudan ölçü yazıp <strong>Enter</strong> tuşuna basarak
                  anında parça ekleyebilirsiniz.
                </td>
              </tr>
            ) : (
              visibleParts.map((part) => {
                const isSelected = selectedPartId === part.id;
                const isEditingEdges = editingEdgePartId === part.id;
                const { cutLength, cutWidth, lengthDeduction, widthDeduction } = getCutDimensions(
                  part,
                  settings.deductEdgeBanding
                );
                const hasDeduction = lengthDeduction > 0 || widthDeduction > 0;

                return (
                  <React.Fragment key={part.id}>
                    <tr
                      onClick={() => onSelectPart(part.id)}
                      className={`group transition cursor-pointer ${
                        isSelected ? 'bg-amber-50/75' : 'hover:bg-stone-50/90'
                      }`}
                    >
                      {/* Code + Name combined cleanly */}
                      <td className="py-1.5 pl-3 pr-1">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded bg-stone-100 px-1 py-0.5 font-mono-num text-[10px] font-bold text-stone-600">
                            {part.code}
                          </span>
                          <input
                            type="text"
                            value={part.name}
                            onChange={(e) => updatePart(part.id, { name: e.target.value })}
                            className="w-full min-w-[75px] rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium text-stone-800 hover:border-stone-300 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                        {hasDeduction && (
                          <div className="pl-7 text-[10px] font-mono-num text-amber-700">
                            Kesim: {formatDim(cutLength, unit)}×{formatDim(cutWidth, unit)}
                          </div>
                        )}
                        {((part.groove && part.groove.side !== 'none') ||
                          (part.hinge && part.hinge.side !== 'none' && part.hinge.count > 0)) && (
                          <div className="pl-7 mt-0.5 flex flex-wrap items-center gap-1">
                            {part.groove && part.groove.side !== 'none' && (
                              <span className="rounded bg-blue-50 px-1 py-0.2 text-[9px] font-bold text-blue-700 ring-1 ring-blue-200">
                                Kanal: {sideLabelTR(part.groove.side)}
                              </span>
                            )}
                            {part.hinge && part.hinge.side !== 'none' && part.hinge.count > 0 && (
                              <span className="rounded bg-fuchsia-50 px-1 py-0.2 text-[9px] font-bold text-fuchsia-700 ring-1 ring-fuchsia-200">
                                Menteşe: {part.hinge.count}× {sideLabelTR(part.hinge.side)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Material */}
                      {materials.length > 1 && (
                        <td className="py-1.5 px-1">
                          <select
                            value={part.materialId}
                            onChange={(e) => updatePart(part.id, { materialId: e.target.value })}
                            className="w-[72px] truncate rounded border border-stone-200 bg-white px-1 py-1 text-[11px] text-stone-700 focus:border-amber-500 focus:outline-none"
                          >
                            {materials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}

                      {/* Length */}
                      <td className="py-1.5 px-0.5">
                        <input
                          type="number"
                          step={unit === 'cm' ? '0.1' : '1'}
                          value={formatDim(part.length, unit)}
                          onChange={(e) =>
                            updatePart(part.id, {
                              length: parseDimInput(e.target.value, unit),
                            })
                          }
                          className="no-spinner w-[52px] rounded border border-stone-200 bg-white px-1 py-1 text-right font-mono-num text-xs font-semibold text-stone-900 focus:border-amber-500 focus:outline-none"
                        />
                      </td>

                      {/* Width */}
                      <td className="py-1.5 px-0.5">
                        <input
                          type="number"
                          step={unit === 'cm' ? '0.1' : '1'}
                          value={formatDim(part.width, unit)}
                          onChange={(e) =>
                            updatePart(part.id, {
                              width: parseDimInput(e.target.value, unit),
                            })
                          }
                          className="no-spinner w-[52px] rounded border border-stone-200 bg-white px-1 py-1 text-right font-mono-num text-xs font-semibold text-stone-900 focus:border-amber-500 focus:outline-none"
                        />
                      </td>

                      {/* Quantity */}
                      <td className="py-1.5 px-0.5">
                        <input
                          type="number"
                          min={1}
                          value={part.quantity}
                          onChange={(e) =>
                            updatePart(part.id, {
                              quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="no-spinner w-[34px] rounded border border-stone-200 bg-white px-0.5 py-1 text-center font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
                        />
                      </td>

                      {/* Plain Turkish Grain Toggle */}
                      <td className="py-1.5 px-1 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updatePart(part.id, { grain: nextGrain(part.grain) });
                          }}
                          title={
                            part.grain === 'free'
                              ? 'Döner: Minimum fire için 90° döndürülebilir (tıkla: Boyuna sabitle)'
                              : part.grain === 'length'
                                ? 'Boy: Ahşap deseni boyuna sabit (tıkla: Enine sabitle)'
                                : 'En: Ahşap deseni enine sabit (tıkla: Serbest bırak)'
                          }
                          className={`inline-flex h-6 w-12 items-center justify-center rounded border text-[10px] font-bold transition ${
                            part.grain === 'free'
                              ? 'border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-400'
                              : part.grain === 'length'
                                ? 'border-amber-400 bg-amber-50 text-amber-800'
                                : 'border-indigo-400 bg-indigo-50 text-indigo-800'
                          }`}
                        >
                          {part.grain === 'free' ? 'Döner' : part.grain === 'length' ? 'Boy ↔' : 'En ↕'}
                        </button>
                      </td>

                      {/* Visual 4-Edge PVC Banding Indicator */}
                      <td className="py-1.5 px-1 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingEdgePartId(isEditingEdges ? null : part.id);
                          }}
                          title="4 kenar PVC kenar bandını ayarla"
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 transition ${
                            isEditingEdges
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white hover:border-amber-400'
                          }`}
                        >
                          <span className="relative inline-block h-3.5 w-5 rounded-[2px] bg-stone-100 shrink-0">
                            <span
                              className={`absolute top-0 left-0 right-0 h-[2.5px] rounded-t-[2px] ${BAND_COLORS[part.edgeBanding.top]}`}
                            />
                            <span
                              className={`absolute bottom-0 left-0 right-0 h-[2.5px] rounded-b-[2px] ${BAND_COLORS[part.edgeBanding.bottom]}`}
                            />
                            <span
                              className={`absolute top-0 bottom-0 left-0 w-[2.5px] rounded-l-[2px] ${BAND_COLORS[part.edgeBanding.left]}`}
                            />
                            <span
                              className={`absolute top-0 bottom-0 right-0 w-[2.5px] rounded-r-[2px] ${BAND_COLORS[part.edgeBanding.right]}`}
                            />
                          </span>
                          <span className="font-mono-num text-[10px] font-semibold">
                            {Math.max(
                              part.edgeBanding.top,
                              part.edgeBanding.bottom,
                              part.edgeBanding.left,
                              part.edgeBanding.right
                            ) > 0
                              ? `${Math.max(
                                  part.edgeBanding.top,
                                  part.edgeBanding.bottom,
                                  part.edgeBanding.left,
                                  part.edgeBanding.right
                                )}`
                              : '—'}
                          </span>
                        </button>
                      </td>

                      {/* Row Actions */}
                      <td className="py-1.5 pr-3.5 pl-0.5 text-right">
                        <div className="inline-flex items-center gap-0.5 opacity-70 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicatePart(part);
                            }}
                            title="Satırı kopyala"
                            className="rounded p-1 text-stone-400 hover:bg-stone-200/70 hover:text-stone-800"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deletePart(part.id);
                            }}
                            title="Satırı sil"
                            className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Expandable Visual 4-Edge PVC Banding + Kanal (Groove) + Menteşe Editor */}
                    {isEditingEdges && (
                      <tr className="bg-stone-50">
                        <td colSpan={8} className="px-3 py-2.5 border-b border-stone-200">
                          {renderEdgeAndHardwareEditor(part)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bulk Paste Drawer (opens right above bottom action bar) */}
      {showBulkPaste && (
        <div className="border-t border-amber-200 bg-amber-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-800">
              Excel / Not Defterinden Toplu Parça Yapıştır ({unit})
            </span>
            <span className="text-[10px] text-stone-500">
              Format: <code>Parça Adı; Boy; En; Adet</code> veya <code>Boy; En; Adet</code>
            </span>
          </div>
          <textarea
            rows={3}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={`Örnek:\nYan Dikme; 2100; 580; 2\nRaf; 764; 540; 5\n600\t400\t4`}
            className="w-full rounded-lg border border-stone-300 bg-white p-2 font-mono-num text-xs focus:border-amber-500 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBulkPaste(false)}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-600"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleBulkImport}
              className="rounded-lg bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-800"
            >
              Listeye Aktar
            </button>
          </div>
        </div>
      )}

      {/* STICKY BOTTOM QUICK-ADD BAR (Always right at the bottom — zero scrolling back up!) */}
      <div className="border-t-2 border-amber-200 bg-amber-50/50 p-3 space-y-2.5">
        <form onSubmit={handleQuickAdd} className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-stone-800">
              Hızlı Parça Ekle <span className="font-normal text-stone-500">(Ölçü yazıp Enter&apos;a basın)</span>
            </span>
            {materials.length > 1 && filterMatId === 'ALL' && (
              <select
                value={activeQuickMatId}
                onChange={(e) => setQuickMatId(e.target.value)}
                className="rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-stone-700"
              >
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="Parça adı (örn: Raf)"
              className="col-span-12 sm:col-span-4 rounded-lg border border-stone-300 bg-white px-2.5 py-2 sm:py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
            />
            <input
              ref={quickLengthRef}
              type="number"
              step={unit === 'cm' ? '0.1' : '1'}
              value={quickLength}
              onChange={(e) => setQuickLength(e.target.value)}
              placeholder={`Boy (${unit})`}
              className="no-spinner col-span-4 sm:col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-2 sm:py-1.5 text-right font-mono-num text-xs font-semibold text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="number"
              step={unit === 'cm' ? '0.1' : '1'}
              value={quickWidth}
              onChange={(e) => setQuickWidth(e.target.value)}
              placeholder={`En (${unit})`}
              className="no-spinner col-span-4 sm:col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-2 sm:py-1.5 text-right font-mono-num text-xs font-semibold text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              value={quickQty}
              onChange={(e) => setQuickQty(e.target.value)}
              placeholder="Adet"
              title="Adet"
              className="no-spinner col-span-4 sm:col-span-1 rounded-lg border border-stone-300 bg-white px-1.5 sm:px-1 py-2 sm:py-1.5 text-center font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              className="col-span-12 sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-lg bg-stone-900 px-3 py-2 sm:py-1.5 text-xs font-bold text-white shadow-xs hover:bg-stone-800 active:scale-[0.99] transition"
            >
              <Plus className="h-4 w-4 text-amber-400" />
              <span>Parça Ekle</span>
            </button>
          </div>
        </form>

        {/* Bottom Shortcut Tools */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-stone-950 shadow-xs hover:bg-amber-400 transition"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Hazır Dolap Sihirbazı</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBulkPaste((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                showBulkPaste
                  ? 'border-stone-800 bg-stone-800 text-white'
                  : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Excel&apos;den Yapıştır</span>
            </button>
          </div>

          <span className="text-[10px] text-stone-500">
            {settings.deductEdgeBanding
              ? '✓ Bant kalınlığı kesimden düşülüyor'
              : '• Doğrudan kesim ölçüsü'}
          </span>
        </div>
      </div>
    </div>
  );
};
