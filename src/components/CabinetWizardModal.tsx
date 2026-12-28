import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkPlus, Layers, Plus, Trash2, Wand2, X } from 'lucide-react';
import { MaterialGroup, PartItem } from '../types/cutting';
import {
  CabinetModuleType,
  CabinetWizardInput,
  generateCabinetParts,
} from '../engine/cabinetWizard';

interface CabinetWizardModalProps {
  isOpen: boolean;
  materials: MaterialGroup[];
  startingPartIndex: number;
  onClose: () => void;
  onAddParts: (parts: PartItem[]) => void;
}

interface SavedModuleTemplate {
  id: string;
  title: string;
  config: Omit<CabinetWizardInput, 'bodyMaterialId' | 'frontMaterialId' | 'backMaterialId'>;
}

const MODULE_LIBRARY_KEY = 'kesim-plani-module-library-v1';

const STARTER_TEMPLATES: SavedModuleTemplate[] = [
  {
    id: 'tpl-kitchen-base-60',
    title: '60×72 Mutfak Alt',
    config: {
      type: 'cabinet',
      labelPrefix: 'Alt60',
      width: 600,
      height: 720,
      depth: 560,
      plinthHeight: 0,
      boardThickness: 18,
      shelfCount: 1,
      doorCount: 1,
      drawerCount: 0,
      includeBack: true,
      frontHasGrain: true,
    },
  },
  {
    id: 'tpl-kitchen-wall-80',
    title: '80×80 Mutfak Üst',
    config: {
      type: 'cabinet',
      labelPrefix: 'Üst80',
      width: 800,
      height: 800,
      depth: 320,
      plinthHeight: 0,
      boardThickness: 18,
      shelfCount: 2,
      doorCount: 2,
      drawerCount: 0,
      includeBack: true,
      frontHasGrain: true,
    },
  },
  {
    id: 'tpl-dresser-4',
    title: '4 Çekmeceli Şifonyer',
    config: {
      type: 'drawer_chest',
      labelPrefix: 'Şifonyer',
      width: 800,
      height: 900,
      depth: 480,
      plinthHeight: 80,
      boardThickness: 18,
      shelfCount: 0,
      doorCount: 0,
      drawerCount: 4,
      includeBack: true,
      frontHasGrain: true,
    },
  },
];

function loadSavedTemplates(): SavedModuleTemplate[] {
  try {
    const raw = localStorage.getItem(MODULE_LIBRARY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedModuleTemplate[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return STARTER_TEMPLATES;
}

export const CabinetWizardModal: React.FC<CabinetWizardModalProps> = ({
  isOpen,
  materials,
  startingPartIndex,
  onClose,
  onAddParts,
}) => {
  const defaultBody = materials[0]?.id || '';
  const defaultFront = materials[1]?.id || defaultBody;
  const defaultBack = materials.find((m) => m.thickness <= 10)?.id || defaultBody;

  const [savedTemplates, setSavedTemplates] = useState<SavedModuleTemplate[]>(loadSavedTemplates);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [form, setForm] = useState<CabinetWizardInput>({
    type: 'cabinet',
    labelPrefix: 'Dolap',
    width: 900,
    height: 2100,
    depth: 580,
    plinthHeight: 100,
    boardThickness: 18,
    shelfCount: 4,
    doorCount: 2,
    drawerCount: 4,
    includeBack: true,
    bodyMaterialId: defaultBody,
    frontMaterialId: defaultFront,
    backMaterialId: defaultBack,
    frontHasGrain: true,
  });

  useEffect(() => {
    try {
      localStorage.setItem(MODULE_LIBRARY_KEY, JSON.stringify(savedTemplates));
    } catch {
      // ignore
    }
  }, [savedTemplates]);

  if (!isOpen) return null;

  const previewParts = generateCabinetParts(
    {
      ...form,
      bodyMaterialId: form.bodyMaterialId || defaultBody,
      frontMaterialId: form.frontMaterialId || defaultFront,
      backMaterialId: form.backMaterialId || defaultBack,
    },
    startingPartIndex
  );

  const handleSaveCurrentTemplate = () => {
    const title = `${form.labelPrefix || 'Modül'} (${form.width / 10}×${form.height / 10})`;
    const newTpl: SavedModuleTemplate = {
      id: `tpl-${Date.now()}`,
      title,
      config: {
        type: form.type,
        labelPrefix: form.labelPrefix,
        width: form.width,
        height: form.height,
        depth: form.depth,
        plinthHeight: form.plinthHeight,
        boardThickness: form.boardThickness,
        shelfCount: form.shelfCount,
        doorCount: form.doorCount,
        drawerCount: form.drawerCount,
        includeBack: form.includeBack,
        frontHasGrain: form.frontHasGrain,
      },
    };
    setSavedTemplates((prev) => [newTpl, ...prev]);
    setSaveFeedback(`"${title}" kütüphaneye kaydedildi!`);
    window.setTimeout(() => setSaveFeedback(null), 2400);
  };

  const handleApplyTemplate = (tpl: SavedModuleTemplate) => {
    setForm((prev) => ({
      ...prev,
      ...tpl.config,
    }));
  };

  const handleDeleteTemplate = (id: string) => {
    setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddParts(previewParts);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mobilya Modül Sihirbazı"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Wand2 className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">Mobilya Modül Sihirbazı &amp; Kütüphanem</h3>
              <p className="text-[11px] text-stone-400">
                Ölçüleri girin veya kendi kayıtlı dolap şablonunuzu tek tıkla çağırın.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Saved Personal Module Library */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-800">
                <Bookmark className="h-3.5 w-3.5 text-amber-600" />
                Kayıtlı Modül Kütüphanem ({savedTemplates.length})
              </span>
              <button
                type="button"
                onClick={handleSaveCurrentTemplate}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 transition"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Mevcut Ölçüyü Kütüphaneye Kaydet
              </button>
            </div>

            {saveFeedback && (
              <div className="mb-2 rounded-md bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                ✓ {saveFeedback}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {savedTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="inline-flex items-center rounded-lg border border-stone-200 bg-white overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-amber-100 transition"
                  >
                    {tpl.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tpl.id)}
                    title="Kütüphaneden sil"
                    className="border-l border-stone-200 px-1.5 py-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Module Type Selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['cabinet', 'Kapaklı Dolap', 'Gardırop / Mutfak / Vestiyer'],
                ['drawer_chest', 'Şifonyer / Komodin', 'Teleskopik raylı çekmeceler'],
                ['bookshelf', 'Açık Kitaplık', 'Çok raflı kütüphane'],
              ] as Array<[CabinetModuleType, string, string]>
            ).map(([t, title, desc]) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    type: t,
                    labelPrefix:
                      t === 'cabinet' ? 'Dolap' : t === 'drawer_chest' ? 'Şifonyer' : 'Kitaplık',
                    height: t === 'drawer_chest' ? 900 : 2100,
                    depth: t === 'bookshelf' ? 320 : t === 'drawer_chest' ? 480 : 580,
                  }))
                }
                className={`rounded-xl border p-3 text-left transition ${
                  form.type === t
                    ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="text-xs font-bold text-stone-900">{title}</div>
                <div className="text-[10px] text-stone-500 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>

          {/* Dimensions */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Modül Adı
              </label>
              <input
                type="text"
                value={form.labelPrefix}
                onChange={(e) => setForm({ ...form, labelPrefix: e.target.value })}
                className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Genişlik (mm)
              </label>
              <input
                type="number"
                min={200}
                max={2700}
                value={form.width}
                onChange={(e) => setForm({ ...form, width: Number(e.target.value) })}
                className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Yükseklik (mm)
              </label>
              <input
                type="number"
                min={200}
                max={2750}
                value={form.height}
                onChange={(e) => setForm({ ...form, height: Number(e.target.value) })}
                className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Derinlik (mm)
              </label>
              <input
                type="number"
                min={150}
                max={1000}
                value={form.depth}
                onChange={(e) => setForm({ ...form, depth: Number(e.target.value) })}
                className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Baza (mm)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                value={form.plinthHeight}
                onChange={(e) => setForm({ ...form, plinthHeight: Number(e.target.value) })}
                className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
          </div>

          {/* Counts & Materials */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {form.type !== 'drawer_chest' && (
              <div>
                <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                  İç Raf Sayısı
                </label>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={form.shelfCount}
                  onChange={(e) => setForm({ ...form, shelfCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs"
                />
              </div>
            )}

            {form.type === 'cabinet' && (
              <div>
                <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                  Kapak Sayısı
                </label>
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={form.doorCount}
                  onChange={(e) => setForm({ ...form, doorCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs"
                />
              </div>
            )}

            {form.type === 'drawer_chest' && (
              <div>
                <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                  Çekmece Sayısı
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={form.drawerCount}
                  onChange={(e) => setForm({ ...form, drawerCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs"
                />
              </div>
            )}

            <div>
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Levha Kalınlığı (mm)
              </label>
              <input
                type="number"
                min={8}
                max={36}
                value={form.boardThickness}
                onChange={(e) => setForm({ ...form, boardThickness: Number(e.target.value) })}
                className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num text-xs"
              />
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.includeBack}
                  onChange={(e) => setForm({ ...form, includeBack: e.target.checked })}
                  className="accent-amber-600"
                />
                Arkalık + Kanal
              </label>
            </div>
          </div>

          {/* Material Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                Gövde Malzemesi
              </label>
              <select
                value={form.bodyMaterialId || defaultBody}
                onChange={(e) => setForm({ ...form, bodyMaterialId: e.target.value })}
                className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
              >
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {form.type !== 'bookshelf' && (
              <div>
                <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                  Kapak / Klapa Malzemesi
                </label>
                <select
                  value={form.frontMaterialId || defaultFront}
                  onChange={(e) => setForm({ ...form, frontMaterialId: e.target.value })}
                  className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {form.includeBack && (
              <div>
                <label className="block text-[10px] font-semibold text-stone-500 mb-1">
                  Arkalık Malzemesi
                </label>
                <select
                  value={form.backMaterialId || defaultBack}
                  onChange={(e) => setForm({ ...form, backMaterialId: e.target.value })}
                  className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Live Preview of Generated Parts */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-800">
                <Layers className="h-3.5 w-3.5 text-amber-600" />
                Oluşturulacak Parçalar ({previewParts.reduce((s, p) => s + p.quantity, 0)} adet)
              </span>
              <span className="text-[10px] text-stone-500">
                Kapak boşluğu: 3 mm • Raf: -2 mm • Ray: 26 mm
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {previewParts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-stone-800">
                    <strong className="font-mono-num text-amber-700 mr-1">{p.code}</strong>
                    {p.name}
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-stone-600 shrink-0 ml-2">
                    {p.length}×{p.width} ({p.quantity} ad)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              İptal
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
            >
              <Plus className="h-4 w-4 text-amber-400" />
              Parçaları Listeye Ekle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
