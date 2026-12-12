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
    <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 py-2.5 backdrop-blur-sm sm:px-6">
      {/* Left: Mobile menu + Title & Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg)] lg:hidden"
          aria-label="Buka navigasi"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)]">
            <span>SONORA</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{breadcrumb}</span>
          </div>
          <h1 className="truncate text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Right: Processing Status + Mode Audit + Mode Switch + Theme Toggle */}
      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
        <div className="hidden items-center gap-2 text-[12px] text-[var(--text-secondary)] xl:flex">
          <span
            className={
              isProcessing ? 'font-medium text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }
          >
            {processingStatus}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleAuditMode}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            auditMode
              ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]'
          }`}
          title="Sorot seluruh angka dengan asal-usul dan pindai angka tanpa rujukan"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Mode Audit
        </button>

        {/* Two Application Modes Switch */}
        <div
          className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5"
          role="group"
          aria-label="Mode Aplikasi"
        >
          <button
            type="button"
            onClick={() => onChangeMode('interpretation')}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              appMode === 'interpretation'
                ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookText className="h-3.5 w-3.5" />
            Mode Interpretasi
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('code')}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              appMode === 'code'
                ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Mode Kode
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg)] hover:text-[var(--text-primary)]"
          aria-label={isDark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
          title={isDark ? 'Tema Terang' : 'Tema Gelap'}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
};
