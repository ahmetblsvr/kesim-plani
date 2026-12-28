import React, { useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  Layers,
  Menu,
  Printer,
  RotateCcw,
  Save,
  Tag,
  Undo2,
  X,
} from 'lucide-react';
import { ProjectData, Unit } from '../types/cutting';
import { SAMPLE_PROJECTS } from '../data/presets';

interface HeaderProps {
  project: ProjectData;
  canUndo: boolean;
  onUndo: () => void;
  onOpenHelp: () => void;
  onUpdateProjectMeta: (patch: Partial<Pick<ProjectData, 'name' | 'customer' | 'notes'>>) => void;
  onChangeUnit: (unit: Unit) => void;
  onLoadPreset: (presetId: string) => void;
  onExportJSON: () => void;
  onImportJSON: (data: ProjectData) => void;
  onExportCSV: () => void;
  onPrintPlan: () => void;
  onPrintLabels: () => void;
  computeTimeMs: number;
}

export const Header: React.FC<HeaderProps> = ({
  project,
  canUndo,
  onUndo,
  onOpenHelp,
  onUpdateProjectMeta,
  onChangeUnit,
  onLoadPreset,
  onExportJSON,
  onImportJSON,
  onExportCSV,
  onPrintPlan,
  onPrintLabels,
  computeTimeMs,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProjectData;
        if (parsed && Array.isArray(parsed.materials) && Array.isArray(parsed.parts)) {
          onImportJSON(parsed);
        } else {
          alert('Geçersiz proje dosyası biçimi.');
        }
      } catch {
        alert('Dosya okunamadı. Lütfen geçerli bir .json kesim planı dosyası seçin.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <header className="no-print md:sticky md:top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 md:gap-3 px-3 sm:px-4 py-2 md:py-2.5">
        {/* Brand & Project Name */}
        <div className="flex items-center gap-2.5 md:gap-3 min-w-0 flex-1 md:flex-initial">
          <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-amber-400 shadow-sm">
            <Layers className="h-4 w-4 md:h-5 md:w-5" />
          </div>
          <div className="min-w-0 flex-1 md:flex-initial">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-stone-900">
                KesimPlanı<span className="text-amber-600">Pro</span>
              </span>
              <span className="hidden rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:inline-block">
                Giyotin Motor • {computeTimeMs} ms
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <input
                type="text"
                value={project.name}
                onChange={(e) => onUpdateProjectMeta({ name: e.target.value })}
                placeholder="Proje adı..."
                className="w-full max-w-[180px] sm:max-w-none sm:w-44 xl:w-52 truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium text-stone-700 hover:border-stone-300 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={project.customer}
                onChange={(e) => onUpdateProjectMeta({ customer: e.target.value })}
                placeholder="Müşteri / Sipariş No..."
                className="hidden lg:block w-32 xl:w-40 truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-stone-500 hover:border-stone-300 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Mobile Compact Quick Controls (< md) */}
        <div className="flex md:hidden items-center gap-1 shrink-0">
          <div
            className="flex items-center rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-[11px] font-semibold"
            title="Ölçü birimi (mm veya cm)"
          >
            <button
              type="button"
              onClick={() => onChangeUnit('mm')}
              className={`rounded px-1.5 py-1 transition ${
                project.settings.unit === 'mm'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500'
              }`}
            >
              mm
            </button>
            <button
              type="button"
              onClick={() => onChangeUnit('cm')}
              className={`rounded px-1.5 py-1 transition ${
                project.settings.unit === 'cm'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500'
              }`}
            >
              cm
            </button>
          </div>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Son değişikliği geri al"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              canUndo
                ? 'border-stone-200 bg-white text-stone-700'
                : 'border-stone-100 bg-stone-50 text-stone-300'
            }`}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            title="Usta Kullanım Rehberi"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="İşlem menüsünü aç/kapat"
            aria-expanded={mobileMenuOpen}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition ${
              mobileMenuOpen
                ? 'border-stone-900 bg-stone-900 text-amber-400'
                : 'border-stone-300 bg-stone-100 text-stone-800'
            }`}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>Menü</span>
          </button>
        </div>

        {/* Desktop Controls (>= md) */}
        <div className="hidden md:flex flex-wrap items-center gap-1.5">
          {/* Unit Switch */}
          <div
            className="flex items-center rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-semibold"
            title="Ölçü birimi (mm veya cm)"
          >
            <button
              type="button"
              onClick={() => onChangeUnit('mm')}
              className={`rounded-md px-2 py-1 transition ${
                project.settings.unit === 'mm'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              mm
            </button>
            <button
              type="button"
              onClick={() => onChangeUnit('cm')}
              className={`rounded-md px-2 py-1 transition ${
                project.settings.unit === 'cm'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              cm
            </button>
          </div>

          {/* Sample Presets Dropdown */}
          <div className="relative">
            <select
              aria-label="Örnek proje yükle"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  onLoadPreset(e.target.value);
                  e.target.value = '';
                }
              }}
              className="h-8 max-w-[160px] xl:max-w-[185px] rounded-lg border border-stone-200 bg-stone-50 pl-2.5 pr-7 text-xs font-medium text-stone-700 hover:bg-stone-100 focus:border-amber-500 focus:outline-none cursor-pointer"
            >
              <option value="" disabled>
                Örnek Proje Yükle...
              </option>
              {SAMPLE_PROJECTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          {/* Undo + Help */}
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Son değişikliği geri al (Ctrl+Z)"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition ${
              canUndo
                ? 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50 hover:text-stone-900'
                : 'border-stone-100 bg-stone-50 text-stone-300 cursor-not-allowed'
            }`}
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Geri Al</span>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            title="Usta Kullanım Rehberi"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 text-xs font-medium text-stone-600 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 hidden h-5 w-px bg-stone-200 sm:block" />

          {/* Save / Open / CSV */}
          <button
            type="button"
            onClick={onExportJSON}
            title="Projeyi .json olarak kaydet"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Kaydet</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Kayıtlı .json projeyi aç"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Aç</span>
          </button>

          <button
            type="button"
            onClick={onExportCSV}
            title="Parça listesini Excel (CSV) olarak indir"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden lg:inline">Excel CSV</span>
          </button>

          <button
            type="button"
            onClick={() => onLoadPreset('empty')}
            title="Temiz yeni proje"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 text-xs font-medium text-stone-600 hover:bg-red-50 hover:text-red-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 hidden h-5 w-px bg-stone-200 sm:block" />

          {/* Print Labels & Print Plan */}
          <button
            type="button"
            onClick={onPrintLabels}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-100 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-200"
          >
            <Tag className="h-3.5 w-3.5 text-amber-600" />
            <span>Etiketler</span>
          </button>

          <button
            type="button"
            onClick={onPrintPlan}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-stone-900 px-3 text-xs font-semibold text-white shadow-xs hover:bg-stone-800"
          >
            <Printer className="h-3.5 w-3.5 text-amber-400" />
            <span>Yazdır / PDF</span>
            <Download className="h-3 w-3 opacity-60 hidden sm:inline" />
          </button>
        </div>
      </div>

      {/* Shared Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Mobile Collapsible Action Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-stone-200 bg-stone-50 px-3 py-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2">
            <input
              type="text"
              value={project.customer}
              onChange={(e) => onUpdateProjectMeta({ customer: e.target.value })}
              placeholder="Müşteri / Sipariş No..."
              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-amber-500 focus:outline-none"
            />
            <select
              aria-label="Örnek proje yükle"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  onLoadPreset(e.target.value);
                  e.target.value = '';
                  setMobileMenuOpen(false);
                }
              }}
              className="h-9 w-full rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 focus:border-amber-500 focus:outline-none"
            >
              <option value="" disabled>
                Örnek Proje Yükle...
              </option>
              {SAMPLE_PROJECTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onPrintPlan();
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3 text-xs font-semibold text-white shadow-xs"
            >
              <Printer className="h-3.5 w-3.5 text-amber-400" />
              <span>Yazdır / PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onPrintLabels();
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800"
            >
              <Tag className="h-3.5 w-3.5 text-amber-600" />
              <span>Etiketler</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onExportJSON();
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Kaydet (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                fileInputRef.current?.click();
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Aç (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onExportCSV();
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>Excel CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLoadPreset('empty');
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-red-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Yeni Proje</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
