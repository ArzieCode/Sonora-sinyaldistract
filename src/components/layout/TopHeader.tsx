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
    <header className="sonora-header sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
      {/* Left: Mobile menu + Title & Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-full border-2 border-[var(--header-text)]/30 bg-[var(--surface)]/85 p-2 text-[var(--header-text)] transition-colors duration-150 hover:bg-[var(--surface)] lg:hidden"
          aria-label="Buka navigasi"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12px] font-bold text-[var(--header-text)]/80">
            <span>SONORA</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{breadcrumb}</span>
          </div>
          <h1
            className="truncate text-[18px] font-semibold tracking-tight"
            style={{ color: 'var(--header-text)' }}
          >
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Right: Processing Status + Mode Audit + Mode Switch + Theme Toggle */}
      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
        <div className="hidden items-center gap-2 text-[12.5px] font-semibold text-[var(--header-text)] xl:flex">
          <span className={isProcessing ? 'underline decoration-2 underline-offset-4' : ''}>
            {processingStatus}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleAuditMode}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-[12.5px] font-bold transition-colors duration-150 whitespace-nowrap shrink-0 ${
            auditMode
              ? 'border-[var(--accent-coral-text)] bg-[var(--accent-coral-text)] text-white'
              : 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white hover:bg-[var(--heading)] hover:border-[var(--heading)]'
          }`}
          title="Sorot seluruh angka dengan asal-usul dan pindai angka tanpa rujukan"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Mode Audit
        </button>

        {/* Two Application Modes Switch */}
        <div
          className="inline-flex items-center rounded-full border-2 border-[var(--border)] bg-[var(--surface)] p-0.5"
          role="group"
          aria-label="Mode Aplikasi"
        >
          <button
            type="button"
            onClick={() => onChangeMode('interpretation')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition-colors duration-150 whitespace-nowrap shrink-0 ${
              appMode === 'interpretation'
                ? 'bg-[var(--accent-text)] text-white'
                : 'text-[var(--text-primary)] hover:bg-[var(--surface-alt)]'
            }`}
          >
            <BookText className="h-3.5 w-3.5" />
            Mode Interpretasi
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('code')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition-colors duration-150 whitespace-nowrap shrink-0 ${
              appMode === 'code'
                ? 'bg-[var(--accent-coral-text)] text-white'
                : 'text-[var(--text-primary)] hover:bg-[var(--surface-alt)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Mode Kode
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-[var(--accent-text)] bg-[var(--accent-text)] text-white transition-colors duration-150 hover:bg-[var(--heading)] hover:border-[var(--heading)]"
          aria-label={isDark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
          title={isDark ? 'Tema Terang' : 'Tema Gelap'}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
};
