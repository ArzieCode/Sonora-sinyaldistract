import React from 'react';
import {
  Activity,
  AudioWaveform,
  BarChart3,
  BookOpen,
  Brain,
  FlaskConical,
  GitCompareArrows,
  LayoutDashboard,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { NavPageId } from '../../types/sonora';

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavPageId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'audio', label: 'Live Audio Processing', icon: AudioWaveform },
  { id: 'eeg', label: 'EEG Analysis', icon: Brain },
  { id: 'relationship', label: 'Audio–EEG Relationship', icon: GitCompareArrows },
  { id: 'lab', label: 'Signal Laboratory', icon: FlaskConical },
  { id: 'evaluation', label: 'Performance Evaluation', icon: BarChart3 },
  { id: 'params', label: 'Parameter dan Rujukan', icon: SlidersHorizontal },
  { id: 'docs', label: 'Documentation', icon: BookOpen },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
}) => {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-start justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-xs">
              <Activity className="h-4 w-4" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
                SONORA
              </div>
              <div className="text-[11px] leading-tight text-[var(--text-secondary)]">
                Digital Signal Processing Laboratory
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg)] hover:text-[var(--text-primary)] lg:hidden"
            aria-label="Tutup navigasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navigasi Utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent)]/10 font-semibold text-[var(--accent)]'
                    : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Academic Footer */}
        <div className="border-t border-[var(--border)] px-5 py-3.5 text-[11.5px] text-[var(--text-secondary)]">
          <div className="font-medium text-[var(--text-primary)]">Laboratorium DSP</div>
          <div className="mt-0.5 leading-snug">
            Reduksi Noise Audio, Analisis EEG &amp; Eksplorasi Audio–EEG
          </div>
        </div>
      </aside>
    </>
  );
};
