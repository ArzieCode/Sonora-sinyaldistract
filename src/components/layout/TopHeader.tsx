import React from 'react';
import { BookText, Code2, Menu, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useProvenance } from '../../context/ProvenanceContext';
import { AppMode, NavPageId } from '../../types/sonora';

interface TopHeaderProps {
  activePage: NavPageId;
  pageTitle: string;
  breadcrumb: string;
  processingStatus: string;
  isProcessing: boolean;
  appMode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  pageTitle,
  breadcrumb,
  processingStatus,
  isProcessing,
  appMode,
  onChangeMode,
  isDark,
  onToggleTheme,
  onOpenMobileMenu,
}) => {
  const { auditMode, toggleAuditMode } = useProvenance();

  return (
    <header className="sonora-header z-30 flex min-h-14 flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:sticky lg:top-0">
      {/* Left: Mobile menu + Title & Breadcrumb */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="shrink-0 rounded-full border-2 border-[var(--header-text)]/30 bg-[var(--surface)]/85 p-2 text-[var(--header-text)] transition-colors duration-150 hover:bg-[var(--surface)] lg:hidden"
          aria-label="Buka navigasi"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--header-text)]/80 sm:gap-2 sm:text-[12px]">
            <span className="shrink-0">SONORA</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{breadcrumb}</span>
          </div>
          <h1
            className="truncate text-[16px] font-semibold tracking-tight sm:text-[18px]"
            style={{ color: 'var(--header-text)' }}
          >
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Right: Processing Status + Mode Audit + Mode Switch + Theme Toggle */}
      <div className="flex max-w-full min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2.5">
        <div className="hidden max-w-[260px] items-center gap-2 truncate text-[12.5px] font-semibold text-[var(--header-text)] xl:flex">
          <span className={`truncate ${isProcessing ? 'underline decoration-2 underline-offset-4' : ''}`}>
            {processingStatus}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleAuditMode}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1.5 text-[11.5px] font-bold transition-colors duration-150 whitespace-nowrap sm:px-3.5 sm:text-[12.5px] ${
            auditMode
              ? 'border-[var(--accent-coral-text)] bg-[var(--accent-coral-text)] text-white'
              : 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white hover:bg-[var(--heading)] hover:border-[var(--heading)]'
          }`}
          title="Sorot seluruh angka dengan asal-usul dan pindai angka tanpa rujukan"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Mode Audit</span>
          <span className="sm:hidden">Audit</span>
        </button>

        {/* Two Application Modes Switch */}
        <div
          className="inline-flex max-w-full items-center rounded-full border-2 border-[var(--border)] bg-[var(--surface)] p-0.5"
          role="group"
          aria-label="Mode Aplikasi"
        >
          <button
            type="button"
            onClick={() => onChangeMode('interpretation')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition-colors duration-150 whitespace-nowrap sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
              appMode === 'interpretation'
                ? 'bg-[var(--accent-text)] text-white'
                : 'text-[var(--text-primary)] hover:bg-[var(--surface-alt)]'
            }`}
          >
            <BookText className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Mode Interpretasi</span>
            <span className="sm:hidden">Interpretasi</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('code')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition-colors duration-150 whitespace-nowrap sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
              appMode === 'code'
                ? 'bg-[var(--accent-coral-text)] text-white'
                : 'text-[var(--text-primary)] hover:bg-[var(--surface-alt)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Mode Kode</span>
            <span className="sm:hidden">Kode</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[var(--accent-text)] bg-[var(--accent-text)] text-white transition-colors duration-150 hover:bg-[var(--heading)] hover:border-[var(--heading)] sm:h-9 sm:w-9"
          aria-label={isDark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
          title={isDark ? 'Tema Terang' : 'Tema Gelap'}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
};
