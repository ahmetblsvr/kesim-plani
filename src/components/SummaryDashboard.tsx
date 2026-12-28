import React from 'react';
import {
  AlertTriangle,
  Coins,
  FileText,
  Gauge,
  Layers,
  Plus,
  Printer,
  Recycle,
  Ruler,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  EdgeBandingRollPricing,
  HardwareQuoteItem,
  OptimizationResult,
  OptimizationSettings,
  QuoteSettings,
} from '../types/cutting';
import {
  calculateCustomerQuote,
  formatCurrency,
  formatNumber,
  getEdgeBandingRoll,
} from '../utils/calculations';

interface SummaryKPIStripProps {
  result: OptimizationResult;
}

export const SummaryKPIStrip: React.FC<SummaryKPIStripProps> = ({ result }) => {
  return (
    <div className="space-y-2.5">
      {result.unplacedParts.length > 0 && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-red-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-bold">
                {result.unplacedParts.length} parça tabaka ölçüsüne sığmadığı için yerleştirilemedi!
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-red-800">
                {result.unplacedParts.slice(0, 5).map((u, i) => (
                  <li key={`${u.partId}-${i}`}>
                    <strong>
                      {u.code} ({u.name})
                    </strong>
                    : {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-semibold">Gerekli Tabaka</span>
            <Layers className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-num text-2xl font-extrabold text-stone-900">
              {result.totalFullSheets}
            </span>
            <span className="text-xs font-semibold text-stone-500">tabaka</span>
          </div>
          <div className="mt-0.5 text-[11px] text-stone-500">
            {result.totalRemnantsUsed > 0
              ? `+${result.totalRemnantsUsed} artık kullanıldı`
              : `${result.totalPartsCount} adet parça`}
          </div>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-semibold">Verimlilik / Fire</span>
            <Gauge className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold text-emerald-700">
              %{formatNumber(result.overallEfficiencyPercent, 1)}
            </span>
            <span className="font-mono-num text-xs font-semibold text-rose-600">
              Fire %{formatNumber(result.overallWastePercent, 1)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${Math.min(100, result.overallEfficiencyPercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-semibold">Kesim Metrajı</span>
            <Scissors className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-num text-2xl font-extrabold text-stone-900">
              {formatNumber(result.totalCutLengthM, 1)}
            </span>
            <span className="text-xs font-semibold text-stone-500">metre</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-stone-500">
            <span>{formatNumber(result.totalUsedAreaM2, 1)} m² net</span>
            {result.totalUsableRemnantAreaM2 > 0 && (
              <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                • <Recycle className="h-3 w-3" />
                {formatNumber(result.totalUsableRemnantAreaM2, 1)} m² artık
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white px-3.5 py-3 shadow-xs">
          <div className="flex items-center justify-between text-amber-900">
            <span className="text-[11px] font-semibold">Malzeme Maliyeti</span>
            <Coins className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 font-mono-num text-2xl font-extrabold text-stone-900">
            {formatCurrency(result.grandTotalCost)}
          </div>
          <div className="mt-0.5 text-[10px] text-stone-600 truncate">
            Plaka: {formatCurrency(result.totalSheetCost)} • Bant:{' '}
            {formatCurrency(result.totalEdgeBandingCost)}
          </div>
        </div>
      </div>
    </div>
  );
};

interface DetailedBreakdownPanelProps {
  result: OptimizationResult;
  quote?: QuoteSettings;
  settings: OptimizationSettings;
  onUpdateMaterialPrice: (materialId: string, price: number) => void;
  onUpdateEdgeBandingRoll: (thickness: string, patch: Partial<EdgeBandingRollPricing>) => void;
  onUpdateEdgeBandingLabor: (pricePerM: number) => void;
  onUpdateEdgeBandingWastePercent: (percent: number) => void;
  onUpdateCutCostPerMeter: (price: number) => void;
  onUpdateQuote: (quote: QuoteSettings) => void;
  onPrintQuote: () => void;
}

export const DetailedBreakdownPanel: React.FC<DetailedBreakdownPanelProps> = ({
  result,
  quote: quoteProp,
  settings,
  onUpdateMaterialPrice,
  onUpdateEdgeBandingRoll,
  onUpdateEdgeBandingLabor,
  onUpdateEdgeBandingWastePercent,
  onUpdateCutCostPerMeter,
  onUpdateQuote,
  onPrintQuote,
}) => {
  const {
    quote,
    hardwareTotal,
    directProductionCost,
    profitAmount,
    subtotalBeforeVat,
    vatAmount,
    customerGrandTotal,
  } = calculateCustomerQuote(result, quoteProp);

  const patchQuote = (patch: Partial<QuoteSettings>) => {
    onUpdateQuote({ ...quote, ...patch });
  };

  const addHardwareItem = () => {
    const item: HardwareQuoteItem = {
      id: `hw-${Date.now()}`,
      name: 'Teleskopik Ray / Aksesuar',
      quantity: 1,
      unit: 'adet',
      unitPrice: 250,
    };
    patchQuote({ hardwareItems: [...quote.hardwareItems, item] });
  };

  const updateHardwareItem = (id: string, patch: Partial<HardwareQuoteItem>) => {
    patchQuote({
      hardwareItems: quote.hardwareItems.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    });
  };

  const removeHardwareItem = (id: string) => {
    patchQuote({
      hardwareItems: quote.hardwareItems.filter((h) => h.id !== id),
    });
  };

  return (
    <div className="space-y-4">
      {/* Customer Quote Builder Card */}
      <div className="rounded-xl border-2 border-amber-300 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-extrabold text-stone-900">
                Müşteri Fiyat Teklifi &amp; Kâr Hesabı
              </h3>
              <p className="text-[11px] text-stone-500">
                Plaka + PVC + kesim + hırdavat + işçilik + kâr marjı ve KDV ile müşteriye özel PDF teklif alın.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onPrintQuote}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-stone-800"
          >
            <Printer className="h-4 w-4 text-amber-400" />
            Müşteri Teklifi Yazdır / PDF
          </button>
        </div>

        {/* Company Info & Margins */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
              Atölye / Firma Adı
            </label>
            <input
              type="text"
              value={quote.companyName}
              onChange={(e) => patchQuote({ companyName: e.target.value })}
              className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-medium"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
              Telefon
            </label>
            <input
              type="text"
              value={quote.companyPhone}
              onChange={(e) => patchQuote({ companyPhone: e.target.value })}
              className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
              Kâr Marjı (%)
            </label>
            <input
              type="number"
              min={0}
              max={300}
              value={quote.profitMarginPercent}
              onChange={(e) =>
                patchQuote({ profitMarginPercent: Math.max(0, Number(e.target.value)) })
              }
              className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 font-mono-num font-bold text-emerald-700"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
              KDV Oranı (%)
            </label>
            <select
              value={quote.vatPercent}
              onChange={(e) => patchQuote({ vatPercent: Number(e.target.value) })}
              className="w-full rounded-lg border border-stone-200 px-2 py-1.5 font-mono-num font-semibold"
            >
              <option value={0}>%0 (KDV Hariç)</option>
              <option value={10}>%10 KDV</option>
              <option value={20}>%20 KDV</option>
            </select>
          </div>
        </div>

        {/* Hardware / Accessories & Labor */}
        <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-800">
              Aksesuar / Hırdavat &amp; Montaj İşçiliği
            </span>
            <button
              type="button"
              onClick={addHardwareItem}
              className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
            >
              <Plus className="h-3 w-3" />
              Hırdavat Ekle
            </button>
          </div>

          <div className="space-y-2 sm:space-y-1.5">
            {quote.hardwareItems.map((hw) => (
              <div
                key={hw.id}
                className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-stone-200/70 bg-white/80 p-2 sm:border-0 sm:bg-transparent sm:p-0 text-xs"
              >
                <input
                  type="text"
                  value={hw.name}
                  onChange={(e) => updateHardwareItem(hw.id, { name: e.target.value })}
                  placeholder="Aksesuar adı"
                  className="col-span-10 sm:col-span-5 rounded border border-stone-200 bg-white px-2 py-1 font-medium"
                />
                <button
                  type="button"
                  onClick={() => removeHardwareItem(hw.id)}
                  title="Hırdavatı sil"
                  className="col-span-2 sm:col-span-1 sm:order-last flex justify-end sm:justify-center rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <div className="col-span-4 sm:col-span-2">
                  <span className="block sm:hidden text-[9px] text-stone-400 mb-0.5">Adet</span>
                  <input
                    type="number"
                    min={0}
                    value={hw.quantity}
                    onChange={(e) =>
                      updateHardwareItem(hw.id, { quantity: Math.max(0, Number(e.target.value)) })
                    }
                    className="no-spinner w-full rounded border border-stone-200 bg-white px-2 py-1 text-right font-mono-num"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <span className="block sm:hidden text-[9px] text-stone-400 mb-0.5">Birim (₺)</span>
                  <input
                    type="number"
                    min={0}
                    value={hw.unitPrice}
                    onChange={(e) =>
                      updateHardwareItem(hw.id, { unitPrice: Math.max(0, Number(e.target.value)) })
                    }
                    placeholder="₺"
                    className="no-spinner w-full rounded border border-stone-200 bg-white px-2 py-1 text-right font-mono-num"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2 text-right font-mono-num font-bold text-stone-800 self-end sm:self-center pb-1 sm:pb-0">
                  {formatCurrency(hw.quantity * hw.unitPrice)}
                </div>
              </div>
            ))}

            {/* Workshop Labor & Installation */}
            <div className="grid grid-cols-12 items-center gap-1.5 border-t border-stone-200 pt-2 text-xs">
              <div className="col-span-12 sm:col-span-7 font-semibold text-stone-700">
                Atölye İmalat, Montaj &amp; Nakliye İşçiliği (₺)
              </div>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="0"
                value={quote.laborCost === 0 ? '' : quote.laborCost}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  patchQuote({ laborCost: Number.isNaN(v) ? 0 : Math.max(0, v) });
                }}
                className="no-spinner col-span-12 sm:col-span-4 rounded border border-stone-300 bg-white px-2.5 py-1.5 sm:py-1 text-right font-mono-num font-bold text-stone-900"
              />
              <div className="hidden sm:block sm:col-span-1" />
            </div>
          </div>
        </div>

        {/* Live Quote Totals Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg bg-stone-100 p-2.5">
            <div className="text-[10px] text-stone-500">Ham Maliyet (Plaka+Bant+Hırd.+İşç.)</div>
            <div className="font-mono-num text-sm font-bold text-stone-900">
              {formatCurrency(directProductionCost)}
            </div>
          </div>
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5">
            <div className="text-[10px] text-emerald-800">
              Tahmini Kâr (%{quote.profitMarginPercent})
            </div>
            <div className="font-mono-num text-sm font-bold text-emerald-700">
              +{formatCurrency(profitAmount)}
            </div>
          </div>
          <div className="rounded-lg bg-stone-100 p-2.5">
            <div className="text-[10px] text-stone-500">
              Ara Toplam + KDV (%{quote.vatPercent})
            </div>
            <div className="font-mono-num text-xs font-semibold text-stone-700">
              {formatCurrency(subtotalBeforeVat)} + {formatCurrency(vatAmount)}
            </div>
          </div>
          <div className="rounded-lg bg-amber-100 border-2 border-amber-400 p-2.5">
            <div className="text-[10px] font-bold text-amber-950">MÜŞTERİ TEKLİF TUTARI</div>
            <div className="font-mono-num text-lg font-extrabold text-stone-950">
              {formatCurrency(customerGrandTotal)}
            </div>
          </div>
        </div>
      </div>

      {/* Per-Material Summary */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3 flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-amber-600" />
          Malzeme Bazlı Tabaka, Fire ve Maliyet Dökümü
        </h3>
        <div className="space-y-2">
          {result.materialSummaries.map((ms) => (
            <div
              key={ms.material.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="h-5 w-5 rounded border border-black/20 shrink-0"
                  style={{ backgroundColor: ms.material.colorHex }}
                />
                <div className="min-w-0">
                  <div className="font-bold text-stone-900">{ms.material.name}</div>
                  <div className="text-[11px] text-stone-500 font-mono-num">
                    {ms.material.sheetLength}×{ms.material.sheetWidth} mm • {ms.totalPartsPlaced}{' '}
                    parça • {formatNumber(ms.totalCutLengthM, 1)} m kesim
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto font-mono-num pt-2 sm:pt-0 border-t border-stone-200/70 sm:border-0">
                <div className="text-left sm:text-right">
                  <div className="font-bold text-stone-900">
                    {ms.fullSheetCount} tam tabaka
                    {ms.remnantSheetCount > 0 && (
                      <span className="text-emerald-700"> +{ms.remnantSheetCount} artık</span>
                    )}
                  </div>
                  <div className="text-[11px]">
                    <span className="text-emerald-700 font-semibold">
                      Verim %{formatNumber(ms.efficiencyPercent, 1)}
                    </span>{' '}
                    •{' '}
                    <span className="text-rose-600">
                      Fire %{formatNumber(ms.wastePercent, 1)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Direct Editable Sheet Unit Price */}
                  <label className="flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50/50 px-2 py-1">
                    <span className="font-sans text-[10px] font-semibold text-stone-600">
                      Birim:
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={ms.material.sheetPrice === 0 ? '' : ms.material.sheetPrice}
                      placeholder="0"
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        onUpdateMaterialPrice(ms.material.id, Number.isNaN(v) ? 0 : Math.max(0, v));
                      }}
                      className="no-spinner w-16 sm:w-20 rounded border border-stone-200 bg-white px-1.5 py-0.5 text-right font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
                    />
                    <span className="text-[10px] font-semibold text-stone-500">₺/tb</span>
                  </label>

                  <div className="min-w-[78px] rounded-lg bg-white border border-stone-200 px-2.5 sm:px-3 py-1.5 text-right font-bold text-stone-900">
                    {formatCurrency(ms.sheetCost)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PVC Edge Banding Roll Pricing & Cut Unit Price Breakdown */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
            <Ruler className="h-4 w-4 text-rose-600" />
            PVC Kenar Bandı Rulo Fiyatları &amp; Metraj Hesabı
          </h3>
          <span className="text-[11px] text-stone-500">
            Rulo fiyatı ve rulo metresini girin, metre maliyeti otomatik hesaplansın
          </span>
        </div>

        {/* Authentic Turkish Roll-Based PVC Price Editor */}
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/30 p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(['0.4', '0.8', '1', '2'] as const).map((t) => {
              const roll = getEdgeBandingRoll(settings, t);
              const perM = roll.rollLengthM > 0 ? roll.rollPrice / roll.rollLengthM : 0;
              return (
                <div
                  key={t}
                  className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <span className="rounded bg-stone-900 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-white shrink-0">
                    {t} mm
                  </span>

                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="650"
                      value={roll.rollPrice === 0 ? '' : roll.rollPrice}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        onUpdateEdgeBandingRoll(t, {
                          rollPrice: Number.isNaN(v) ? 0 : Math.max(0, v),
                        });
                      }}
                      title="Rulo fiyatı (₺)"
                      className="no-spinner w-14 sm:w-16 rounded border border-stone-300 bg-stone-50 px-1.5 py-0.5 text-right font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                    />
                    <span className="text-[10px] font-semibold text-stone-500">₺ /</span>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      placeholder="150"
                      value={roll.rollLengthM === 0 ? '' : roll.rollLengthM}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        onUpdateEdgeBandingRoll(t, {
                          rollLengthM: Number.isNaN(v) ? 150 : Math.max(1, v),
                        });
                      }}
                      title="Rulo metrajı (m)"
                      className="no-spinner w-12 sm:w-14 rounded border border-stone-300 bg-stone-50 px-1.5 py-0.5 text-right font-mono-num text-xs font-semibold text-stone-800 focus:border-amber-500 focus:bg-white focus:outline-none"
                    />
                    <span className="text-[10px] text-stone-500">m</span>
                  </div>

                  <span className="font-mono-num text-[10px] font-semibold text-stone-500 shrink-0">
                    {formatNumber(perM, 2)} ₺/m
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-rose-200/60">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs">
              <span className="text-[11px] font-medium text-stone-600">
                Fason Bantlama (₺/m):
              </span>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="0"
                value={
                  (settings.edgeBandingLaborPerMeter ?? 0) === 0
                    ? ''
                    : settings.edgeBandingLaborPerMeter
                }
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onUpdateEdgeBandingLabor(Number.isNaN(v) ? 0 : Math.max(0, v));
                }}
                title="Kendi bant makineniz varsa 0 bırakın; dışarıda bantlatıyorsanız metre işçiliğini yazın"
                className="no-spinner w-16 rounded border border-stone-200 px-1.5 py-0.5 text-right font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs">
              <span className="text-[11px] font-medium text-stone-600">Bant Fire Payı (%):</span>
              <input
                type="number"
                min={0}
                max={50}
                step="any"
                placeholder="10"
                value={
                  settings.edgeBandingWastePercent === 0 ? '' : settings.edgeBandingWastePercent
                }
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onUpdateEdgeBandingWastePercent(Number.isNaN(v) ? 0 : Math.max(0, v));
                }}
                className="no-spinner w-16 rounded border border-stone-200 px-1.5 py-0.5 text-right font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs">
              <span className="text-[11px] font-medium text-stone-600">Fason Kesim (₺/m):</span>
              <input
                type="number"
                min={0}
                step="any"
                placeholder="0"
                value={settings.cutCostPerMeter === 0 ? '' : settings.cutCostPerMeter}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onUpdateCutCostPerMeter(Number.isNaN(v) ? 0 : Math.max(0, v));
                }}
                title="Kendi makinenizde kesiyorsanız 0 bırakın; dışarıda kestiriyorsanız metre fiyatını yazın"
                className="no-spinner w-16 rounded border border-stone-200 px-1.5 py-0.5 text-right font-mono-num text-xs font-bold text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>
        </div>

        {result.edgeBandingSummary.length === 0 ? (
          <div className="rounded-lg border border-dashed border-stone-200 py-5 text-center text-xs text-stone-400">
            Parçalarda PVC kenar bandı tanımlanmamış.
          </div>
        ) : (
          <div className="space-y-2">
            {result.edgeBandingSummary.map((eb) => (
              <div
                key={eb.thickness}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-stone-50/70 px-3.5 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="whitespace-nowrap rounded-md bg-stone-900 px-2 py-0.5 font-mono-num text-[11px] font-bold text-white">
                    {eb.thickness} mm PVC
                  </span>
                  <span className="whitespace-nowrap text-stone-600">
                    Net: <strong className="font-mono-num">{formatNumber(eb.netMeters, 1)} m</strong>
                  </span>
                  <span className="whitespace-nowrap text-stone-500 font-mono-num text-[11px]">
                    ({formatNumber(eb.rollsUsed, 2)} rulo • {eb.rollPrice}₺/{eb.rollLengthM}m)
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono-num">
                  <span className="whitespace-nowrap font-bold text-stone-900">
                    Fireli: {formatNumber(eb.totalMetersWithWaste, 1)} m
                  </span>
                  <span className="min-w-[70px] text-right whitespace-nowrap rounded bg-white border border-stone-200 px-2.5 py-1 font-bold text-stone-900">
                    {formatCurrency(eb.cost)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-stone-100 pt-2 text-[11px] text-stone-600">
          <span>
            Hırdavat Toplamı: <strong className="font-mono-num">{formatCurrency(hardwareTotal)}</strong>
          </span>
          <span>
            Kesim İşçiliği: <strong className="font-mono-num">{formatCurrency(result.totalCutCost)}</strong>
          </span>
        </div>
      </div>
    </div>
  );
};
