import React from 'react';
import { BookOpen, CheckCircle2, Keyboard, Layers, Scissors, Sliders, X } from 'lucide-react';

interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Usta Kullanım Rehberi"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">KesimPlanı Pro — Kısa Usta Rehberi</h3>
              <p className="text-[11px] text-stone-400">
                Atölyede en hızlı ve hatasız kesim için temel ipuçları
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

        <div className="p-5 space-y-3.5 text-xs text-stone-700 max-h-[78vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <Scissors className="h-4 w-4 text-amber-600" />
                1. Alternatif Kesim Planları
              </div>
              <p className="leading-relaxed">
                <strong>Yatar Daire — Sabit Siper:</strong> Aynı enli parçaları ortak şeritlerde toplar,
                minimum tabaka sayısını koruyarak siper değişimini ve geri dönüşü en aza indirir.
                <br />
                <strong>Minimum Fire — Ebatlama:</strong> Panel ebatlama / CNC için en yüksek verimliliği
                hesaplar.
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <Sliders className="h-4 w-4 text-emerald-600" />
                2. 2 Kenar L-Traş &amp; Son Tabaka
              </div>
              <p className="leading-relaxed">
                Varsayılan olarak koca tabakayı 4 kez çevirmemek için sadece <strong>Üst + Sol</strong>{' '}
                kenarlara 10 mm L-traş uygulanır. İlk tabakalar ağzına kadar doldurulur, kalan fire/artık
                <strong> son tabakada</strong> toplanır.
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <Layers className="h-4 w-4 text-rose-600" />
                3. PVC Bant, Kanal &amp; Menteşe
              </div>
              <p className="leading-relaxed">
                <strong>Üst / Alt</strong> kenarlar <strong>Boy</strong>, <strong>Sol / Sağ</strong>{' '}
                kenarlar <strong>En</strong> uzunluğudur. Satırdaki <strong>Bant</strong> kutusuna
                tıklayarak 4 kenar PVC, mavi arkalık kanalı ve mor Ø35 menteşe deliklerini ekleyebilirsiniz.
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <CheckCircle2 className="h-4 w-4 text-sky-600" />
                4. Kesildi Takibi &amp; Çıktılar
              </div>
              <p className="leading-relaxed">
                Tek tabaka ekranında <strong>Kesildi</strong> modunu açıp kestiğiniz parçaya tıklayarak
                işaretleyebilirsiniz. <strong>Yazdır / PDF</strong> ile A4 kesim planı,{' '}
                <strong>Etiketler</strong> ile yapışkanlı etiket, <strong>DXF</strong> ile CNC çıktısı alınır.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <div className="flex items-center gap-1.5 font-bold text-stone-900 mb-1.5">
              <Keyboard className="h-4 w-4 text-amber-700" />
              Hızlı Kısayollar
            </div>
            <div className="flex flex-wrap gap-3 text-[11px]">
              <span>
                <kbd className="rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono-num font-bold">
                  Enter
                </kbd>{' '}
                Alttaki hızlı kutudan anında parça ekle
              </span>
              <span>
                <kbd className="rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono-num font-bold">
                  Ctrl + Z
                </kbd>{' '}
                Son değişikliği geri al
              </span>
              <span>
                <kbd className="rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono-num font-bold">
                  Tab
                </kbd>{' '}
                Boy → En → Adet arası hızlı geçiş
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
            >
              Anladım, Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
