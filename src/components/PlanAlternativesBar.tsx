import React from 'react';
import { Check, Lock, Repeat, Sparkles } from 'lucide-react';
import { AlternativePlanOption, PlanModeId } from '../types/cutting';
import { formatNumber } from '../utils/calculations';

interface PlanAlternativesBarProps {
  plans: AlternativePlanOption[];
  selectedPlanId: PlanModeId;
  onSelectPlan: (id: PlanModeId) => void;
}

export const PlanAlternativesBar: React.FC<PlanAlternativesBarProps> = ({
  plans,
  selectedPlanId,
  onSelectPlan,
}) => {
  if (plans.length === 0) return null;

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-2.5 shadow-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-800">
          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
          Alternatif Kesim Planları (Karşılaştır &amp; Seç)
        </span>
        <span className="text-[11px] text-stone-500">
          Manuel yatar daire için <strong>Sabit Siper</strong>, makine için{' '}
          <strong>Minimum Fire</strong> seçebilirsiniz.
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {plans.map((plan) => {
          const isSelected = plan.id === selectedPlanId;
          const r = plan.result;
          const zeroReturns = r.totalFenceReturns === 0;

          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => onSelectPlan(plan.id)}
              className={`text-left rounded-xl p-2.5 flex flex-col justify-between gap-2 cursor-pointer ${
                isSelected
                  ? 'border-2 border-amber-500 bg-amber-50/75 text-stone-950 shadow-sm'
                  : 'border border-stone-200 bg-white text-stone-900 hover:border-amber-400 hover:bg-stone-50'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      isSelected
                        ? 'bg-stone-900 text-amber-300'
                        : plan.id === 'yatar_daire'
                          ? 'bg-emerald-100 text-emerald-900'
                          : plan.id === 'min_fire'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {plan.badge}
                  </span>
                  {isSelected && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-stone-950">
                      <Check className="h-3 w-3" />
                      Seçili
                    </span>
                  )}
                </div>

                <div className="text-xs font-extrabold leading-snug text-stone-950">
                  {plan.title}
                </div>
                <div className="text-[10px] leading-snug text-stone-600">{plan.subtitle}</div>
              </div>

              {/* Key Comparison Metrics */}
              <div
                className={`flex flex-wrap items-center justify-between gap-1.5 border-t pt-2 font-mono-num text-[11px] ${
                  isSelected ? 'border-amber-200' : 'border-stone-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <strong className="text-stone-950">{r.totalFullSheets} tabaka</strong>
                  <span className="text-stone-400">•</span>
                  <span className="font-bold text-emerald-700">
                    %{formatNumber(r.overallEfficiencyPercent, 1)}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <span
                    title="Toplam siper/ölçü ayar değişimi"
                    className="inline-flex items-center gap-0.5 rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-stone-800"
                  >
                    <Lock className="h-2.5 w-2.5 text-stone-500" />
                    {r.totalFenceChanges} ayar
                  </span>

                  <span
                    title="Daha önce yapılan bir ölçüye sonradan geri dönme sayısı (0 = hiç dönülmez)"
                    className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      zeroReturns
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-200 text-amber-950'
                    }`}
                  >
                    <Repeat className="h-2.5 w-2.5" />
                    {r.totalFenceReturns === 0 ? '0 dönüş' : `${r.totalFenceReturns} dönüş`}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
