import React from 'react';
import { OptimizationResult, ProjectData, SheetPlan, Unit } from '../types/cutting';
import {
  calculateCustomerQuote,
  formatCurrency,
  formatDim,
  formatEdgeBandingShort,
  formatNumber,
  sideLabelTR,
} from '../utils/calculations';
import { getGrooveRect, getHingePoints } from '../utils/dxfExport';

interface PrintReportProps {
  project: ProjectData;
  result: OptimizationResult;
  mode: 'plan' | 'labels' | 'quote';
}

const BAND_STROKE_COLOR: Record<number, string> = {
  0: 'transparent',
  0.4: '#0284c7',
  0.8: '#059669',
  1: '#d97706',
  2: '#e11d48',
};

const StaticSheetSVG: React.FC<{ sheet: SheetPlan; unit: Unit }> = ({ sheet, unit }) => {
  const pad = 70;
  const vbW = sheet.sheetLength + pad * 2;
  const vbH = sheet.sheetWidth + pad * 2;

  return (
    <svg viewBox={`0 0 ${vbW} ${vbH}`} className="w-full max-h-[118mm] border border-stone-300 bg-white">
      <g transform={`translate(${pad}, ${pad})`}>
        <rect
          x={0}
          y={0}
          width={sheet.sheetLength}
          height={sheet.sheetWidth}
          fill="#e7e5e4"
          stroke="#1c1917"
          strokeWidth="6"
        />
        <rect
          x={sheet.usableArea.x}
          y={sheet.usableArea.y}
          width={sheet.usableArea.length}
          height={sheet.usableArea.width}
          fill="#ffffff"
          stroke="#78716c"
          strokeWidth="3"
          strokeDasharray="14 8"
        />

        {sheet.wasteRects.map((w) => (
          <g key={w.id}>
            <rect
              x={w.x}
              y={w.y}
              width={w.length}
              height={w.width}
              fill={w.isUsable ? '#ecfdf5' : '#f5f5f4'}
              stroke={w.isUsable ? '#059669' : '#d6d3d1'}
              strokeWidth="3"
              strokeDasharray={w.isUsable ? '16 10' : undefined}
            />
            {w.length >= 160 && w.width >= 110 && (
              <text
                x={w.x + w.length / 2}
                y={w.y + w.width / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={w.isUsable ? '#047857' : '#78716c'}
                fontSize="36"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatDim(w.length, unit)}×{formatDim(w.width, unit)}
              </text>
            )}
          </g>
        ))}

        {sheet.placedParts.map((part) => {
          const minSide = Math.min(part.length, part.width);
          const fontSize = Math.max(24, Math.min(48, minSide * 0.22, part.length * 0.13));
          const eb = part.placedEdgeBanding;
          const grooveRect = getGrooveRect(part);
          const hinges = getHingePoints(part);
          return (
            <g key={part.instanceId}>
              <rect
                x={part.x}
                y={part.y}
                width={part.length}
                height={part.width}
                fill={part.color}
                stroke="#0f172a"
                strokeWidth="4"
              />
              {grooveRect && (
                <rect
                  x={grooveRect.x}
                  y={grooveRect.y}
                  width={grooveRect.length}
                  height={grooveRect.width}
                  fill="#2563eb"
                  fillOpacity="0.28"
                  stroke="#1d4ed8"
                  strokeWidth="3"
                  strokeDasharray="10 6"
                />
              )}
              {hinges.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.cx}
                  cy={pt.cy}
                  r={17.5}
                  fill="#f5d0fe"
                  stroke="#9333ea"
                  strokeWidth="4"
                />
              ))}
              {eb.top > 0 && (
                <line
                  x1={part.x + 3}
                  y1={part.y + 8}
                  x2={part.x + part.length - 3}
                  y2={part.y + 8}
                  stroke={BAND_STROKE_COLOR[eb.top]}
                  strokeWidth="12"
                />
              )}
              {eb.bottom > 0 && (
                <line
                  x1={part.x + 3}
                  y1={part.y + part.width - 8}
                  x2={part.x + part.length - 3}
                  y2={part.y + part.width - 8}
                  stroke={BAND_STROKE_COLOR[eb.bottom]}
                  strokeWidth="12"
                />
              )}
              {eb.left > 0 && (
                <line
                  x1={part.x + 8}
                  y1={part.y + 3}
                  x2={part.x + 8}
                  y2={part.y + part.width - 3}
                  stroke={BAND_STROKE_COLOR[eb.left]}
                  strokeWidth="12"
                />
              )}
              {eb.right > 0 && (
                <line
                  x1={part.x + part.length - 8}
                  y1={part.y + 3}
                  x2={part.x + part.length - 8}
                  y2={part.y + part.width - 3}
                  stroke={BAND_STROKE_COLOR[eb.right]}
                  strokeWidth="12"
                />
              )}
              {minSide >= 75 && (
                <>
                  <text
                    x={part.x + part.length / 2}
                    y={part.y + part.width / 2 - fontSize * 0.5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#0f172a"
                    fontSize={fontSize}
                    fontWeight="800"
                  >
                    {part.code}
                    {part.rotated ? ' ↻' : ''}
                  </text>
                  <text
                    x={part.x + part.length / 2}
                    y={part.y + part.width / 2 + fontSize * 0.55}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#1e293b"
                    fontSize={fontSize * 0.8}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatDim(part.length, unit)}×{formatDim(part.width, unit)}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {sheet.cutLines
          .filter((c) => !c.isTrim)
          .map((c) => (
            <line
              key={c.id}
              x1={c.x1}
              y1={c.y1}
              x2={c.x2}
              y2={c.y2}
              stroke="#dc2626"
              strokeWidth="4"
              strokeDasharray="14 8"
            />
          ))}
      </g>

      <text
        x={vbW / 2}
        y={42}
        textAnchor="middle"
        fill="#1c1917"
        fontSize="44"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        BOY: {formatDim(sheet.sheetLength, unit)} {unit} (Net: {formatDim(sheet.usableArea.length, unit)})
      </text>
      <text
        x={38}
        y={vbH / 2}
        textAnchor="middle"
        fill="#1c1917"
        fontSize="44"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
        transform={`rotate(-90 38 ${vbH / 2})`}
      >
        EN: {formatDim(sheet.sheetWidth, unit)} {unit}
      </text>
    </svg>
  );
};

export const PrintReport: React.FC<PrintReportProps> = ({ project, result, mode }) => {
  const unit = project.settings.unit;
  const dateStr = new Date().toLocaleDateString('tr-TR');

  // MODE 1: PROFESSIONAL CUSTOMER QUOTE PDF
  if (mode === 'quote') {
    const {
      quote,
      hardwareTotal,
      profitAmount,
      subtotalBeforeVat,
      vatAmount,
      customerGrandTotal,
    } = calculateCustomerQuote(result, project.quote);

    // Distribute profit cleanly into main furniture production line for clean customer presentation
    const productionCustomerPrice = result.grandTotalCost + profitAmount;

    return (
      <div className="print-only hidden p-4 text-stone-900 space-y-5">
        {/* Quote Header */}
        <div className="flex items-start justify-between border-b-2 border-stone-900 pb-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{quote.companyName}</h1>
            <p className="text-xs text-stone-600 mt-0.5">Tel: {quote.companyPhone}</p>
          </div>
          <div className="text-right">
            <div className="inline-block rounded bg-stone-900 px-3 py-1 text-sm font-extrabold text-amber-400">
              FİYAT TEKLİFİ
            </div>
            <div className="mt-1 text-xs text-stone-600">
              Tarih: <strong>{dateStr}</strong> • Geçerlilik: {quote.validityDays} gün
            </div>
          </div>
        </div>

        {/* Customer & Project Box */}
        <div className="grid grid-cols-2 gap-4 rounded-lg border border-stone-300 bg-stone-50 p-3 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-stone-500">Müşteri / Firma</div>
            <div className="text-sm font-bold text-stone-900 mt-0.5">
              {project.customer || 'Sayın Müşterimiz'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-stone-500">İş / Proje Konusu</div>
            <div className="text-sm font-bold text-stone-900 mt-0.5">{project.name}</div>
          </div>
        </div>

        {/* Technical Spec Summary */}
        <div className="text-xs">
          <h2 className="font-bold uppercase text-[11px] text-stone-600 mb-1.5">
            Kullanılacak Malzemeler
          </h2>
          <div className="flex flex-wrap gap-2">
            {result.materialSummaries.map((ms) => (
              <span
                key={ms.material.id}
                className="rounded border border-stone-300 bg-white px-2.5 py-1 font-medium"
              >
                • {ms.material.name} ({ms.material.thickness} mm)
              </span>
            ))}
          </div>
        </div>

        {/* Itemized Customer Price Table */}
        <table className="w-full border-collapse border border-stone-300 text-xs">
          <thead>
            <tr className="bg-stone-100 text-[11px]">
              <th className="border border-stone-300 p-2 text-left">Hizmet / Kalem Açıklaması</th>
              <th className="border border-stone-300 p-2 text-center w-24">Miktar</th>
              <th className="border border-stone-300 p-2 text-right w-36">Tutar</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-stone-300 p-2">
                <div className="font-bold">{project.name} — Gövde, Kapak, Ebatlama &amp; PVC Bantlama</div>
                <div className="text-[10px] text-stone-500">
                  {result.totalPartsCount} parça özel imalat, {result.totalFullSheets} plaka malzeme ve kenar bantlama dahil
                </div>
              </td>
              <td className="border border-stone-300 p-2 text-center font-mono-num">1 takım</td>
              <td className="border border-stone-300 p-2 text-right font-mono-num font-bold">
                {formatCurrency(productionCustomerPrice)}
              </td>
            </tr>
            {hardwareTotal > 0 && (
              <tr>
                <td className="border border-stone-300 p-2">
                  <div className="font-bold">Aksesuar &amp; Hırdavat Grubu</div>
                  <div className="text-[10px] text-stone-500">
                    {quote.hardwareItems.map((h) => `${h.name} (${h.quantity} ${h.unit})`).join(', ')}
                  </div>
                </td>
                <td className="border border-stone-300 p-2 text-center font-mono-num">1 set</td>
                <td className="border border-stone-300 p-2 text-right font-mono-num font-bold">
                  {formatCurrency(hardwareTotal)}
                </td>
              </tr>
            )}
            {quote.laborCost > 0 && (
              <tr>
                <td className="border border-stone-300 p-2">
                  <div className="font-bold">Atölye İmalat, Nakliye &amp; Yerinde Montaj</div>
                </td>
                <td className="border border-stone-300 p-2 text-center font-mono-num">1 iş</td>
                <td className="border border-stone-300 p-2 text-right font-mono-num font-bold">
                  {formatCurrency(quote.laborCost)}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Totals Box */}
        <div className="flex justify-end">
          <div className="w-72 space-y-1.5 text-xs">
            <div className="flex justify-between border-b border-stone-200 pb-1">
              <span className="text-stone-600">Ara Toplam:</span>
              <span className="font-mono-num font-bold">{formatCurrency(subtotalBeforeVat)}</span>
            </div>
            <div className="flex justify-between border-b border-stone-200 pb-1">
              <span className="text-stone-600">KDV (%{quote.vatPercent}):</span>
              <span className="font-mono-num font-bold">{formatCurrency(vatAmount)}</span>
            </div>
            <div className="flex justify-between rounded bg-stone-900 px-3 py-2 text-sm text-white">
              <span className="font-bold">GENEL TOPLAM:</span>
              <span className="font-mono-num font-extrabold text-amber-400">
                {formatCurrency(customerGrandTotal)}
              </span>
            </div>
          </div>
        </div>

        {/* Notes & Signature */}
        <div className="rounded border border-stone-300 bg-stone-50 p-3 text-[11px] text-stone-700">
          <strong>Notlar &amp; Teslimat Koşulları:</strong> {quote.deliveryNote}
          {project.notes ? ` ${project.notes}` : ''}
        </div>

        <div className="grid grid-cols-2 gap-12 pt-8 text-xs text-center">
          <div className="border-t border-stone-400 pt-2">
            <strong>Teklifi Veren</strong>
            <div className="text-stone-500">{quote.companyName}</div>
          </div>
          <div className="border-t border-stone-400 pt-2">
            <strong>Müşteri Onayı</strong>
            <div className="text-stone-500">{project.customer || 'Ad Soyad / İmza'}</div>
          </div>
        </div>
      </div>
    );
  }

  // MODE 2: WORKSHOP PART LABELS (WITH PVC + KANAL + MENTEŞE!)
  if (mode === 'labels') {
    const labels = result.allSheets.flatMap((sheet) =>
      sheet.placedParts.map((part) => ({
        sheetIndex: sheet.sheetIndex,
        isRemnant: sheet.isRemnant,
        materialName: sheet.materialName,
        part,
      }))
    );

    return (
      <div className="print-only hidden p-2 text-stone-900">
        <div className="mb-3 flex items-center justify-between border-b-2 border-stone-900 pb-1.5">
          <div>
            <h1 className="text-base font-extrabold">
              PARÇA KESİM, BANT &amp; CNC ETİKETLERİ — {project.name}
            </h1>
            <p className="text-[11px] text-stone-600">
              {project.customer ? `Müşteri: ${project.customer} • ` : ''}Tarih: {dateStr} • Toplam{' '}
              {labels.length} etiket
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold">KesimPlanı Pro</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {labels.map((item) => {
            const { part } = item;
            const eb = part.edgeBanding;
            return (
              <div
                key={part.instanceId}
                className="print-avoid-break rounded-lg border-2 border-stone-800 p-2.5 text-xs bg-white"
              >
                <div className="flex items-center justify-between border-b border-stone-300 pb-1 mb-1.5">
                  <span className="rounded bg-stone-900 px-1.5 py-0.5 font-mono-num text-xs font-extrabold text-white">
                    {part.code}
                  </span>
                  <span className="font-mono-num text-[10px] font-bold text-stone-600">
                    {item.isRemnant ? `Artık #${item.sheetIndex}` : `Tabaka #${item.sheetIndex}`}
                  </span>
                </div>

                <div className="font-bold text-sm truncate">{part.name}</div>
                <div className="text-[10px] text-stone-600 truncate mb-1.5">
                  {item.materialName}
                </div>

                <div className="flex items-center justify-between gap-2 rounded bg-stone-100 px-2 py-1.5 mb-1.5">
                  <div>
                    <div className="text-[9px] uppercase font-bold text-stone-500">Kesim Ölçüsü</div>
                    <div className="font-mono-num text-sm font-extrabold">
                      {formatDim(part.cutLength, unit)} × {formatDim(part.cutWidth, unit)} {unit}
                    </div>
                  </div>
                  {(part.netLength !== part.cutLength || part.netWidth !== part.cutWidth) && (
                    <div className="text-right">
                      <div className="text-[9px] uppercase font-bold text-stone-500">Net Ölçü</div>
                      <div className="font-mono-num text-xs font-bold text-stone-700">
                        {formatDim(part.netLength, unit)} × {formatDim(part.netWidth, unit)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Kanal & Menteşe Callouts on Label */}
                {((part.groove && part.groove.side !== 'none') ||
                  (part.hinge && part.hinge.side !== 'none' && part.hinge.count > 0)) && (
                  <div className="mb-1.5 flex flex-wrap gap-1 text-[9px] font-bold">
                    {part.groove && part.groove.side !== 'none' && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-900">
                        KANAL: {sideLabelTR(part.groove.side)} ({part.groove.offsetMm}mm /{' '}
                        {part.groove.widthMm}×{part.groove.depthMm})
                      </span>
                    )}
                    {part.hinge && part.hinge.side !== 'none' && part.hinge.count > 0 && (
                      <span className="rounded bg-fuchsia-100 px-1.5 py-0.5 text-fuchsia-900">
                        MENTEŞE: {sideLabelTR(part.hinge.side)} ({part.hinge.count} adet Ø35)
                      </span>
                    )}
                  </div>
                )}

                {/* 4-Edge PVC Visual Diagram */}
                <div className="flex flex-col items-center text-[9px] font-mono-num">
                  <div className={eb.top > 0 ? 'font-extrabold text-rose-700' : 'text-stone-400'}>
                    ÜST: {eb.top > 0 ? `${eb.top} mm` : '—'}
                  </div>
                  <div className="flex items-center gap-1.5 my-0.5">
                    <span className={eb.left > 0 ? 'font-extrabold text-rose-700' : 'text-stone-400'}>
                      SL:{eb.left > 0 ? eb.left : '-'}
                    </span>
                    <div className="relative h-6 w-16 border border-stone-400 bg-stone-50">
                      {eb.top > 0 && <div className="absolute top-0 left-0 right-0 h-1 bg-rose-600" />}
                      {eb.bottom > 0 && <div className="absolute bottom-0 left-0 right-0 h-1 bg-rose-600" />}
                      {eb.left > 0 && <div className="absolute top-0 bottom-0 left-0 w-1 bg-rose-600" />}
                      {eb.right > 0 && <div className="absolute top-0 bottom-0 right-0 w-1 bg-rose-600" />}
                    </div>
                    <span className={eb.right > 0 ? 'font-extrabold text-rose-700' : 'text-stone-400'}>
                      SĞ:{eb.right > 0 ? eb.right : '-'}
                    </span>
                  </div>
                  <div className={eb.bottom > 0 ? 'font-extrabold text-rose-700' : 'text-stone-400'}>
                    ALT: {eb.bottom > 0 ? `${eb.bottom} mm` : '—'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // MODE 3: FULL A4 CUTTING PLAN REPORT (USES GROUPED SHEETS + PART-NAMED CUT STEPS!)
  return (
    <div className="print-only hidden text-stone-900">
      {/* Page 1: Project Overview & Material Summary */}
      <div className="space-y-4">
        <div className="flex items-start justify-between border-b-2 border-stone-900 pb-2">
          <div>
            <h1 className="text-xl font-extrabold">{project.name || 'Kesim Planı Raporu'}</h1>
            <p className="text-xs text-stone-600">
              Müşteri: <strong>{project.customer || '—'}</strong> • Tarih: {dateStr} • Kerf:{' '}
              {project.settings.kerf} mm • Kenar Traşı: Ü:{project.settings.trim.top} / A:
              {project.settings.trim.bottom} / SL:{project.settings.trim.left} / SĞ:
              {project.settings.trim.right} mm
            </p>
          </div>
          <div className="text-right text-xs">
            <div className="font-extrabold">KesimPlanı Pro</div>
            <div className="text-stone-500">Giyotin Panel Ebatlama Raporu</div>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2 text-xs">
          <div className="rounded border border-stone-300 p-2">
            <div className="text-[10px] text-stone-500">Toplam Tabaka</div>
            <div className="font-mono-num text-lg font-extrabold">{result.totalFullSheets} adet</div>
          </div>
          <div className="rounded border border-stone-300 p-2">
            <div className="text-[10px] text-stone-500">Verimlilik / Fire</div>
            <div className="font-mono-num text-lg font-extrabold">
              %{formatNumber(result.overallEfficiencyPercent, 1)} / %{formatNumber(result.overallWastePercent, 1)}
            </div>
          </div>
          <div className="rounded border border-stone-300 p-2">
            <div className="text-[10px] text-stone-500">Toplam Parça</div>
            <div className="font-mono-num text-lg font-extrabold">{result.totalPartsCount} adet</div>
          </div>
          <div className="rounded border border-stone-300 p-2">
            <div className="text-[10px] text-stone-500">Toplam Kesim</div>
            <div className="font-mono-num text-lg font-extrabold">{formatNumber(result.totalCutLengthM, 1)} m</div>
          </div>
          <div className="rounded border border-stone-300 p-2">
            <div className="text-[10px] text-stone-500">Malzeme Maliyeti</div>
            <div className="font-mono-num text-lg font-extrabold">{formatCurrency(result.grandTotalCost)}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <h2 className="font-bold uppercase text-[11px] mb-1">Malzeme Özeti</h2>
            <table className="w-full border-collapse border border-stone-300">
              <thead>
                <tr className="bg-stone-100 text-[10px]">
                  <th className="border border-stone-300 p-1 text-left">Malzeme</th>
                  <th className="border border-stone-300 p-1 text-center">Tabaka</th>
                  <th className="border border-stone-300 p-1 text-center">Verim</th>
                  <th className="border border-stone-300 p-1 text-right">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {result.materialSummaries.map((ms) => (
                  <tr key={ms.material.id}>
                    <td className="border border-stone-300 p-1 font-medium">{ms.material.name}</td>
                    <td className="border border-stone-300 p-1 text-center font-mono-num font-bold">
                      {ms.fullSheetCount}
                      {ms.remnantSheetCount > 0 ? ` (+${ms.remnantSheetCount} artık)` : ''}
                    </td>
                    <td className="border border-stone-300 p-1 text-center font-mono-num">
                      %{formatNumber(ms.efficiencyPercent, 1)}
                    </td>
                    <td className="border border-stone-300 p-1 text-right font-mono-num">
                      {formatCurrency(ms.sheetCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="font-bold uppercase text-[11px] mb-1">PVC Kenar Bandı İhtiyacı</h2>
            <table className="w-full border-collapse border border-stone-300">
              <thead>
                <tr className="bg-stone-100 text-[10px]">
                  <th className="border border-stone-300 p-1 text-left">Kalınlık</th>
                  <th className="border border-stone-300 p-1 text-right">Net (m)</th>
                  <th className="border border-stone-300 p-1 text-right">Fireli Sipariş (m)</th>
                  <th className="border border-stone-300 p-1 text-right">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {result.edgeBandingSummary.map((eb) => (
                  <tr key={eb.thickness}>
                    <td className="border border-stone-300 p-1 font-bold">{eb.thickness} mm PVC</td>
                    <td className="border border-stone-300 p-1 text-right font-mono-num">
                      {formatNumber(eb.netMeters, 1)} m
                    </td>
                    <td className="border border-stone-300 p-1 text-right font-mono-num font-bold">
                      {formatNumber(eb.totalMetersWithWaste, 1)} m
                    </td>
                    <td className="border border-stone-300 p-1 text-right font-mono-num">
                      {formatCurrency(eb.cost)}
                    </td>
                  </tr>
                ))}
                {result.edgeBandingSummary.length === 0 && (
                  <tr>
                    <td colSpan={4} className="border border-stone-300 p-2 text-center text-stone-500">
                      PVC bant tanımlı değil.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="font-bold uppercase text-[11px] mb-1">Parça Kesim Listesi</h2>
          <table className="w-full border-collapse border border-stone-300 text-[11px]">
            <thead>
              <tr className="bg-stone-100">
                <th className="border border-stone-300 p-1 text-left">Kod</th>
                <th className="border border-stone-300 p-1 text-left">Parça Adı</th>
                <th className="border border-stone-300 p-1 text-left">Malzeme</th>
                <th className="border border-stone-300 p-1 text-right">Boy ({unit})</th>
                <th className="border border-stone-300 p-1 text-right">En ({unit})</th>
                <th className="border border-stone-300 p-1 text-center">Adet</th>
                <th className="border border-stone-300 p-1 text-left">Bant / Kanal / Menteşe</th>
              </tr>
            </thead>
            <tbody>
              {project.parts.map((p) => {
                const mat = project.materials.find((m) => m.id === p.materialId);
                return (
                  <tr key={p.id}>
                    <td className="border border-stone-300 p-1 font-mono-num font-bold">{p.code}</td>
                    <td className="border border-stone-300 p-1">{p.name}</td>
                    <td className="border border-stone-300 p-1">{mat?.name}</td>
                    <td className="border border-stone-300 p-1 text-right font-mono-num">
                      {formatDim(p.length, unit)}
                    </td>
                    <td className="border border-stone-300 p-1 text-right font-mono-num">
                      {formatDim(p.width, unit)}
                    </td>
                    <td className="border border-stone-300 p-1 text-center font-mono-num font-bold">
                      {p.quantity}
                    </td>
                    <td className="border border-stone-300 p-1 font-mono-num text-[10px]">
                      {formatEdgeBandingShort(p.edgeBanding)}
                      {p.groove && p.groove.side !== 'none'
                        ? ` | Kanal:${sideLabelTR(p.groove.side)}`
                        : ''}
                      {p.hinge && p.hinge.side !== 'none' && p.hinge.count > 0
                        ? ` | Menteşe:${p.hinge.count}×${sideLabelTR(p.hinge.side)}`
                        : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grouped Sheet Pages (identical layouts print once with ×N ADET KESİLECEK!) */}
      {result.groupedSheets.map((group) => {
        const sheet = group.representative;
        return (
          <div key={group.groupId} className="print-page-break space-y-2 pt-1">
            <div className="flex items-center justify-between border-b border-stone-800 pb-1">
              <div>
                <h2 className="text-base font-extrabold">
                  {group.count > 1 && (
                    <span className="mr-2 rounded bg-stone-900 px-2 py-0.5 text-xs text-amber-400">
                      ×{group.count} ADET AYNI TABAKA KESİLECEK
                    </span>
                  )}
                  {sheet.isRemnant
                    ? `Artık Parça #${sheet.sheetIndex}`
                    : group.count > 1
                      ? `Tabaka #${group.sheetIndices.join(', #')}`
                      : `Tabaka #${sheet.sheetIndex}`}{' '}
                  — {sheet.materialName}
                </h2>
                <p className="text-[11px] text-stone-600 font-mono-num">
                  Ölçü: {formatDim(sheet.sheetLength, unit)}×{formatDim(sheet.sheetWidth, unit)} {unit} •
                  Verimlilik: %{formatNumber(sheet.efficiencyPercent, 1)} • {sheet.placedParts.length}{' '}
                  parça • {sheet.cutLines.length} kesim ({formatNumber(sheet.totalCutLengthMm / 1000, 1)} m)
                </p>
              </div>
              <span className="text-xs font-bold">{project.name}</span>
            </div>

            <StaticSheetSVG sheet={sheet} unit={unit} />

            {/* Part-Named Cut Sequence Table */}
            <div>
              <h3 className="text-[10px] font-bold uppercase text-stone-600 mb-1">
                Parça Adlı Kesim Sırası — Siper Değişimi: {sheet.fenceChanges} ayar • Geri Dönüş:{' '}
                {sheet.fenceReturns}
              </h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px]">
                {sheet.cutLines.map((c) => (
                  <div key={c.id} className="truncate border-b border-stone-200 py-0.5">
                    <strong className="font-mono-num">K{c.step}:</strong>{' '}
                    {!c.isTrim && c.sameFenceAsPrev && (
                      <span className="font-bold text-emerald-800">[Aynı siper] </span>
                    )}
                    {!c.isTrim && !c.sameFenceAsPrev && (c.fenceGroupSize || 1) > 1 && (
                      <span className="font-bold text-amber-800">[×{c.fenceGroupSize} sabit] </span>
                    )}
                    {c.label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
