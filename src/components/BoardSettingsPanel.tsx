import React, { useState } from 'react';
import {
  Coins,
  PackagePlus,
  Plus,
  Recycle,
  Scissors,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  CutPriority,
  MaterialGroup,
  OptimizationSettings,
  RemnantStock,
  WarehouseRemnant,
} from '../types/cutting';
import { STANDARD_BOARD_SIZES } from '../data/presets';
import {
  DEFAULT_EDGE_BANDING_ROLLS,
  formatDim,
  formatNumber,
  getEdgeBandingRoll,
  parseDimInput,
} from '../utils/calculations';

interface BoardSettingsPanelProps {
  materials: MaterialGroup[];
  remnants: RemnantStock[];
  warehouseRemnants: WarehouseRemnant[];
  settings: OptimizationSettings;
  onUpdateMaterials: (materials: MaterialGroup[]) => void;
  onUpdateRemnants: (remnants: RemnantStock[]) => void;
  onApplyWarehouseRemnant: (item: WarehouseRemnant, targetMaterialId: string) => void;
  onDeleteWarehouseRemnant: (id: string) => void;
  onUpdateSettings: (settings: OptimizationSettings) => void;
}

const SWATCH_COLORS = [
  '#f5f5f4', // Beyaz
  '#d6a46c', // Atlantik Çam / Meşe
  '#92623c', // Ceviz
  '#44403c', // Antrasit
  '#1c1917', // Siyah
  '#d6d3d1', // Kaşmir / Gri
  '#cbd5e1', // Açık Gri
  '#fef3c7', // Krem
];

export const BoardSettingsPanel: React.FC<BoardSettingsPanelProps> = ({
  materials,
  remnants,
  warehouseRemnants,
  settings,
  onUpdateMaterials,
  onUpdateRemnants,
  onApplyWarehouseRemnant,
  onDeleteWarehouseRemnant,
  onUpdateSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'boards' | 'machine' | 'remnants' | 'costs'>('boards');
  const unit = settings.unit;

  const updateMaterial = (id: string, patch: Partial<MaterialGroup>) => {
    onUpdateMaterials(materials.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const addMaterial = () => {
    const idx = materials.length + 1;
    onUpdateMaterials([
      ...materials,
      {
        id: `mat-${Date.now()}`,
        name: `18mm Yeni Malzeme ${idx}`,
        thickness: 18,
        colorHex: SWATCH_COLORS[idx % SWATCH_COLORS.length],
        sheetLength: 2800,
        sheetWidth: 2100,
        sheetPrice: 1600,
        hasGrain: false,
      },
    ]);
  };

  const removeMaterial = (id: string) => {
    if (materials.length <= 1) return;
    onUpdateMaterials(materials.filter((m) => m.id !== id));
  };

  const addRemnant = () => {
    onUpdateRemnants([
      ...remnants,
      {
        id: `rem-${Date.now()}`,
        materialId: materials[0]?.id || '',
        length: 1200,
        width: 700,
        quantity: 1,
        note: 'Atölye artığı',
      },
    ]);
  };

  const updateRemnant = (id: string, patch: Partial<RemnantStock>) => {
    onUpdateRemnants(remnants.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRemnant = (id: string) => {
    onUpdateRemnants(remnants.filter((r) => r.id !== id));
  };

  const setUniformTrim = (val: number) => {
    onUpdateSettings({
      ...settings,
      trim: { top: val, bottom: val, left: val, right: val },
    });
  };

  return (
    <div className="bg-white">
      {/* Sub-navigation */}
      <div className="grid grid-cols-4 border-b border-stone-200 px-1 sm:px-1.5 pt-1.5 gap-0.5 sm:gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('boards')}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 rounded-t-lg px-1 sm:px-2 py-1.5 sm:py-2 text-[10px] sm:text-[11px] font-semibold transition border-b-2 whitespace-nowrap ${
            activeTab === 'boards'
              ? 'border-amber-600 text-stone-900 bg-amber-50/40'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <PackagePlus className="h-3.5 w-3.5 shrink-0" />
          <span>Plaka ({materials.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('machine')}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 rounded-t-lg px-1 sm:px-2 py-1.5 sm:py-2 text-[10px] sm:text-[11px] font-semibold transition border-b-2 whitespace-nowrap ${
            activeTab === 'machine'
              ? 'border-amber-600 text-stone-900 bg-amber-50/40'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Scissors className="h-3.5 w-3.5 shrink-0" />
          <span>Kesim &amp; Traş</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('remnants')}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 rounded-t-lg px-1 sm:px-2 py-1.5 sm:py-2 text-[10px] sm:text-[11px] font-semibold transition border-b-2 whitespace-nowrap ${
            activeTab === 'remnants'
              ? 'border-amber-600 text-stone-900 bg-amber-50/40'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Recycle className="h-3.5 w-3.5 shrink-0" />
          <span>Artık ({remnants.reduce((s, r) => s + r.quantity, 0)})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('costs')}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 rounded-t-lg px-1 sm:px-2 py-1.5 sm:py-2 text-[10px] sm:text-[11px] font-semibold transition border-b-2 whitespace-nowrap ${
            activeTab === 'costs'
              ? 'border-amber-600 text-stone-900 bg-amber-50/40'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Coins className="h-3.5 w-3.5 shrink-0" />
          <span>Maliyet</span>
        </button>
      </div>

      {/* Tab Contents */}
      <div className="p-3.5">
        {activeTab === 'boards' && (
          <div className="space-y-3">
            {materials.map((mat) => (
              <div
                key={mat.id}
                className="rounded-lg border border-stone-200 bg-stone-50/70 p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  {/* Color Swatch Picker */}
                  <div className="relative group">
                    <button
                      type="button"
                      className="h-6 w-6 rounded-md border border-stone-300 shadow-inner shrink-0"
                      style={{ backgroundColor: mat.colorHex }}
                      title="Malzeme rengi"
                    />
                    <div className="hidden group-hover:grid group-focus-within:grid grid-cols-4 gap-1 absolute left-0 top-7 z-20 rounded-lg border border-stone-200 bg-white p-1.5 shadow-lg">
                      {SWATCH_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateMaterial(mat.id, { colorHex: hex })}
                          className="h-5 w-5 rounded border border-stone-300"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={mat.name}
                    onChange={(e) => updateMaterial(mat.id, { name: e.target.value })}
                    className="flex-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 focus:border-amber-500 focus:outline-none"
                    placeholder="Malzeme adı (örn: 18mm Beyaz MDFlam)"
                  />

                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={3}
                      max={60}
                      value={mat.thickness}
                      onChange={(e) =>
                        updateMaterial(mat.id, { thickness: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-12 rounded-md border border-stone-200 bg-white px-1.5 py-1 text-right font-mono-num text-xs focus:border-amber-500 focus:outline-none"
                    />
                    <span className="text-[11px] text-stone-500">mm</span>
                  </div>

                  {materials.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMaterial(mat.id)}
                      title="Malzemeyi sil"
                      className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Dimensions + Price */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      Tabaka Boy ({unit})
                    </label>
                    <input
                      type="number"
                      step={unit === 'cm' ? '0.1' : '1'}
                      value={formatDim(mat.sheetLength, unit)}
                      onChange={(e) =>
                        updateMaterial(mat.id, {
                          sheetLength: Math.max(100, parseDimInput(e.target.value, unit)),
                        })
                      }
                      className="w-full rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs font-medium text-stone-800 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      Tabaka En ({unit})
                    </label>
                    <input
                      type="number"
                      step={unit === 'cm' ? '0.1' : '1'}
                      value={formatDim(mat.sheetWidth, unit)}
                      onChange={(e) =>
                        updateMaterial(mat.id, {
                          sheetWidth: Math.max(100, parseDimInput(e.target.value, unit)),
                        })
                      }
                      className="w-full rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs font-medium text-stone-800 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-stone-500 mb-0.5">
                      Tabaka Fiyatı (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="0"
                      value={mat.sheetPrice === 0 ? '' : mat.sheetPrice}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        updateMaterial(mat.id, { sheetPrice: Number.isNaN(v) ? 0 : Math.max(0, v) });
                      }}
                      className="no-spinner w-full rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs font-semibold text-stone-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Quick Turkish Board Presets */}
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[10px] text-stone-400 mr-1">Hazır ebat:</span>
                  {STANDARD_BOARD_SIZES.map((preset) => {
                    const isSelected =
                      mat.sheetLength === preset.length && mat.sheetWidth === preset.width;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        title={preset.desc}
                        onClick={() =>
                          updateMaterial(mat.id, {
                            sheetLength: preset.length,
                            sheetWidth: preset.width,
                          })
                        }
                        className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] transition ${
                          isSelected
                            ? 'bg-stone-800 text-amber-300 font-semibold'
                            : 'bg-white text-stone-600 border border-stone-200 hover:border-amber-400'
                        }`}
                      >
                        {preset.width / 10}×{preset.length / 10}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addMaterial}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-stone-300 py-2 text-xs font-semibold text-stone-600 hover:border-amber-500 hover:bg-amber-50/40 hover:text-amber-800 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Yeni Malzeme / Renk Grubu Ekle (Kapak, Arkalık vb.)
            </button>
          </div>
        )}

        {activeTab === 'machine' && (
          <div className="space-y-4">
            {/* Kerf & Cut Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
                <label className="flex items-center justify-between text-xs font-semibold text-stone-800 mb-1">
                  <span>Testere Kesme Payı (Kerf)</span>
                  <span className="font-mono-num text-amber-700">{settings.kerf} mm</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.2}
                    value={settings.kerf}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        kerf: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-20 rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs font-semibold"
                  />
                  <div className="flex gap-1">
                    {[3.2, 4, 4.4, 6].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, kerf: k })}
                        className={`rounded px-1.5 py-1 font-mono-num text-[10px] ${
                          settings.kerf === k
                            ? 'bg-stone-900 text-amber-300 font-semibold'
                            : 'bg-white border border-stone-200 text-stone-600 hover:border-amber-400'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-1 text-[10px] text-stone-500">
                  Yatar daire: 3.2–4 mm • Panel ebatlama: 4.4 mm • CNC: 6–8 mm
                </p>
              </div>

              <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
                <label className="block text-xs font-semibold text-stone-800 mb-1.5">
                  <SlidersHorizontal className="inline h-3.5 w-3.5 mr-1 text-amber-600" />
                  Giyotin Kesim Yönü Önceliği
                </label>
                <select
                  value={settings.cutPriority}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      cutPriority: e.target.value as CutPriority,
                    })
                  }
                  className="w-full rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="auto">Otomatik — En Az Fire (Tüm Stratejiler)</option>
                  <option value="horizontal_first">Önce Boyuna Şerit Kes (Uzun Kenar)</option>
                  <option value="vertical_first">Önce Enine Şerit Kes (Kısa Kenar)</option>
                </select>
                <p className="mt-1 text-[10px] text-stone-500">
                  Tüm kesimler uçtan uca yatar daire / panel ebatlama giyotin kuralına uyar.
                </p>
              </div>
            </div>

            {/* Edge Trim (2-Side Yatar Daire L-Trim default + 4-side custom) */}
            <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-800">
                  Tabaka Kenar Traşı / Gönyeleme Payı (mm)
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        trim: { top: 10, bottom: 0, left: 10, right: 0 },
                      })
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-bold transition ${
                      settings.trim.top === 10 &&
                      settings.trim.left === 10 &&
                      settings.trim.bottom === 0 &&
                      settings.trim.right === 0
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-stone-200 text-stone-700 hover:border-emerald-500'
                    }`}
                  >
                    2 Kenar L-Traş (10 mm) ★
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        trim: { top: 5, bottom: 0, left: 5, right: 0 },
                      })
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                      settings.trim.top === 5 &&
                      settings.trim.left === 5 &&
                      settings.trim.bottom === 0 &&
                      settings.trim.right === 0
                        ? 'bg-stone-900 text-amber-300'
                        : 'bg-white border border-stone-200 text-stone-600 hover:border-amber-400'
                    }`}
                  >
                    2 Kenar (5 mm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUniformTrim(0)}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                      settings.trim.top === 0 &&
                      settings.trim.bottom === 0 &&
                      settings.trim.left === 0 &&
                      settings.trim.right === 0
                        ? 'bg-stone-900 text-amber-300'
                        : 'bg-white border border-stone-200 text-stone-600 hover:border-amber-400'
                    }`}
                  >
                    Traşsız (0)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUniformTrim(10)}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                      settings.trim.top === 10 &&
                      settings.trim.bottom === 10 &&
                      settings.trim.left === 10 &&
                      settings.trim.right === 10
                        ? 'bg-stone-900 text-amber-300'
                        : 'bg-white border border-stone-200 text-stone-600 hover:border-amber-400'
                    }`}
                  >
                    4 Kenar (Ebatlama)
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['top', 'Üst / Boy (mm)'],
                    ['left', 'Sol / En (mm)'],
                    ['bottom', 'Alt (opsiyonel)'],
                    ['right', 'Sağ (opsiyonel)'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[10px] text-stone-500 mb-0.5">{label}</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={settings.trim[key]}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          trim: {
                            ...settings.trim,
                            [key]: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="no-spinner w-full rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs font-semibold"
                    />
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-stone-500">
                Yatar dairede tabakayı 4 kez çevirmemek için sadece <strong>Üst + Sol</strong> (2 kenar
                L-gönyeleme) yeterlidir; kesim yapılmayan Alt/Sağ kenara gereksiz traş yazılmaz.
              </p>
            </div>

            {/* Edge Banding Deduction & Usable Remnant Threshold */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.deductEdgeBanding}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      deductEdgeBanding: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-stone-300 accent-amber-600"
                />
                <div>
                  <span className="block text-xs font-semibold text-stone-900">
                    PVC Bant Kalınlığını Kesim Ölçüsünden Düş
                  </span>
                  <span className="block text-[11px] text-stone-600 mt-0.5">
                    Açıkken girilen ölçüler <strong>bitmiş (net)</strong> kabul edilir; kesim
                    ölçüsünden bant kalınlığı (örn. 2+2 = 4 mm) otomatik düşülür.
                  </span>
                </div>
              </label>

              <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
                <span className="block text-xs font-semibold text-stone-800 mb-1">
                  Kullanılabilir Artık (Stokluk Fire) Sınırı
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-stone-500">Min. Uzun Kenar (mm)</label>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      value={settings.minUsableRemnantLength}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          minUsableRemnantLength: Math.max(50, Number(e.target.value)),
                        })
                      }
                      className="w-full rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-stone-500">Min. Kısa Kenar (mm)</label>
                    <input
                      type="number"
                      min={50}
                      step={50}
                      value={settings.minUsableRemnantWidth}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          minUsableRemnantWidth: Math.max(50, Number(e.target.value)),
                        })
                      }
                      className="w-full rounded-md border border-stone-200 bg-white px-2 py-1 font-mono-num text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'remnants' && (
          <div className="space-y-2.5">
            <p className="text-xs text-stone-600">
              Atölyede önceki işlerden kalan kullanılabilir MDF / Suntalam parçalarınızı ekleyin.
              Optimizasyon motoru <strong>önce elde kalan artıkları kullanır</strong>, yetmezse yeni
              tam tabaka açar.
            </p>

            {remnants.length === 0 ? (
              <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-4 text-center text-xs text-stone-500">
                Henüz tanımlı artık parça yok. Kesim planındaki yeşil artık alanlardan da tek tıkla
                buraya ekleyebilirsiniz.
              </div>
            ) : (
              <div className="space-y-2">
                {remnants.map((rem) => (
                  <div
                    key={rem.id}
                    className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/40 p-2"
                  >
                    <select
                      value={rem.materialId}
                      onChange={(e) => updateRemnant(rem.id, { materialId: e.target.value })}
                      className="col-span-10 sm:col-span-4 rounded border border-stone-200 bg-white px-1.5 py-1 text-xs"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeRemnant(rem.id)}
                      className="col-span-2 sm:col-span-1 sm:order-last flex justify-end sm:justify-center rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      value={formatDim(rem.length, unit)}
                      onChange={(e) =>
                        updateRemnant(rem.id, {
                          length: Math.max(10, parseDimInput(e.target.value, unit)),
                        })
                      }
                      placeholder={`Boy (${unit})`}
                      className="no-spinner col-span-4 sm:col-span-2 rounded border border-stone-200 bg-white px-1.5 py-1 font-mono-num text-xs"
                    />
                    <input
                      type="number"
                      value={formatDim(rem.width, unit)}
                      onChange={(e) =>
                        updateRemnant(rem.id, {
                          width: Math.max(10, parseDimInput(e.target.value, unit)),
                        })
                      }
                      placeholder={`En (${unit})`}
                      className="no-spinner col-span-4 sm:col-span-2 rounded border border-stone-200 bg-white px-1.5 py-1 font-mono-num text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={rem.quantity}
                      onChange={(e) =>
                        updateRemnant(rem.id, { quantity: Math.max(1, Number(e.target.value)) })
                      }
                      title="Adet"
                      className="no-spinner col-span-4 sm:col-span-1 rounded border border-stone-200 bg-white px-1 py-1 text-center font-mono-num text-xs"
                    />
                    <input
                      type="text"
                      value={rem.note || ''}
                      onChange={(e) => updateRemnant(rem.id, { note: e.target.value })}
                      placeholder="Not"
                      className="col-span-12 sm:col-span-2 rounded border border-stone-200 bg-white px-1.5 py-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={addRemnant}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-emerald-400 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Bu Projeye Manuel Artık Ekle
            </button>

            {/* Global Persistent Workshop Warehouse */}
            <div className="mt-3 border-t border-stone-200 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-800">
                  Kalıcı Atölye Artık Deposu ({warehouseRemnants.length} kayıt)
                </span>
                <span className="text-[10px] text-stone-500">
                  Tüm projeler arasında saklanır
                </span>
              </div>

              {warehouseRemnants.length === 0 ? (
                <div className="rounded-lg bg-stone-50 p-3 text-center text-[11px] text-stone-500">
                  Depo boş. Kesim şemasındaki yeşil artıklardan &quot;Depoya Kaydet&quot; dediğiniz
                  parçalar burada kalıcı olarak birikir.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {warehouseRemnants.map((w) => {
                    const matchedMat =
                      materials.find(
                        (m) =>
                          m.name.toLowerCase() === w.materialName.toLowerCase() ||
                          m.thickness === w.thickness
                      ) || materials[0];
                    return (
                      <div
                        key={w.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3.5 w-3.5 rounded-xs border border-black/20 shrink-0"
                            style={{ backgroundColor: w.colorHex }}
                          />
                          <div className="min-w-0">
                            <div className="font-mono-num font-bold text-stone-900">
                              {formatDim(w.length, unit)}×{formatDim(w.width, unit)} {unit}{' '}
                              <span className="font-sans font-normal text-stone-500">
                                ({w.thickness}mm)
                              </span>
                            </div>
                            <div className="truncate text-[10px] text-stone-500">
                              {w.materialName} • {w.sourceProject}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {matchedMat && (
                            <button
                              type="button"
                              onClick={() => onApplyWarehouseRemnant(w, matchedMat.id)}
                              className="rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                            >
                              Kullan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteWarehouseRemnant(w.id)}
                            title="Depodan sil"
                            className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'costs' && (
          <div className="space-y-3">
            {/* Material Sheet Prices right inside Maliyet tab too */}
            <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 space-y-2">
              <span className="block text-[11px] font-bold text-stone-800">
                Tabaka Birim Fiyatları (₺ / tabaka)
              </span>
              <div className="space-y-1.5">
                {materials.map((mat) => (
                  <div key={mat.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3.5 w-3.5 rounded-xs border border-black/20 shrink-0"
                        style={{ backgroundColor: mat.colorHex }}
                      />
                      <span className="truncate font-medium text-stone-800">{mat.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={mat.sheetPrice === 0 ? '' : mat.sheetPrice}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          updateMaterial(mat.id, {
                            sheetPrice: Number.isNaN(v) ? 0 : Math.max(0, v),
                          });
                        }}
                        className="no-spinner w-24 rounded-md border border-stone-300 bg-white px-2 py-1 text-right font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
                      />
                      <span className="text-[11px] text-stone-500">₺</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  Kesim İşçilik Ücreti (₺ / metre)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={settings.cutCostPerMeter === 0 ? '' : settings.cutCostPerMeter}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    onUpdateSettings({
                      ...settings,
                      cutCostPerMeter: Number.isNaN(v) ? 0 : Math.max(0, v),
                    });
                  }}
                  className="no-spinner w-full rounded-md border border-stone-200 bg-white px-2.5 py-1.5 font-mono-num text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  PVC Bant Fire Payı (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="any"
                  placeholder="0"
                  value={
                    settings.edgeBandingWastePercent === 0 ? '' : settings.edgeBandingWastePercent
                  }
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    onUpdateSettings({
                      ...settings,
                      edgeBandingWastePercent: Number.isNaN(v) ? 0 : Math.max(0, v),
                    });
                  }}
                  className="no-spinner w-full rounded-md border border-stone-200 bg-white px-2.5 py-1.5 font-mono-num text-xs font-semibold"
                />
              </div>
            </div>

            <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-stone-800">
                  PVC Kenar Bandı Rulo Fiyatları (₺ / Rulo Metrajı)
                </span>
                <span className="text-[10px] text-stone-500">Örn: 150 m rulo 500–1000 ₺</span>
              </div>
              <div className="space-y-1.5">
                {(['0.4', '0.8', '1', '2'] as const).map((t) => {
                  const roll = getEdgeBandingRoll(settings, t);
                  const perM = roll.rollLengthM > 0 ? roll.rollPrice / roll.rollLengthM : 0;
                  const updateRoll = (patch: Partial<typeof roll>) => {
                    const currentRolls = {
                      ...DEFAULT_EDGE_BANDING_ROLLS,
                      ...(settings.edgeBandingRolls || {}),
                    };
                    currentRolls[t] = { ...roll, ...patch };
                    onUpdateSettings({
                      ...settings,
                      edgeBandingRolls: currentRolls,
                    });
                  };
                  return (
                    <div
                      key={t}
                      className="grid grid-cols-12 items-center gap-1 text-xs"
                    >
                      <span className="col-span-3 font-mono-num font-bold text-stone-800 whitespace-nowrap text-[11px] sm:text-xs">
                        {t} mm<span className="hidden sm:inline"> PVC</span>
                      </span>
                      <div className="col-span-3 flex items-center gap-0.5 sm:gap-1">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder="0"
                          value={roll.rollPrice === 0 ? '' : roll.rollPrice}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            updateRoll({ rollPrice: Number.isNaN(v) ? 0 : Math.max(0, v) });
                          }}
                          className="no-spinner w-full rounded border border-stone-200 bg-white px-1 sm:px-1.5 py-1 text-right font-mono-num text-xs font-bold"
                        />
                        <span className="text-[10px] text-stone-500">₺</span>
                      </div>
                      <div className="col-span-3 flex items-center gap-0.5 sm:gap-1">
                        <input
                          type="number"
                          min={1}
                          step="any"
                          placeholder="150"
                          value={roll.rollLengthM === 0 ? '' : roll.rollLengthM}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            updateRoll({ rollLengthM: Number.isNaN(v) ? 150 : Math.max(1, v) });
                          }}
                          className="no-spinner w-full rounded border border-stone-200 bg-white px-1 sm:px-1.5 py-1 text-right font-mono-num text-xs"
                        />
                        <span className="text-[10px] text-stone-500">m</span>
                      </div>
                      <span className="col-span-3 text-right font-mono-num text-[10px] text-stone-500 whitespace-nowrap">
                        {formatNumber(perM, 2)} ₺/m
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
