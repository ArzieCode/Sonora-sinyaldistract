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
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[272px] shrink-0 flex-col border-r-2 border-[var(--border)] bg-[var(--surface)] transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-start justify-between border-b border-[var(--divider)] bg-[var(--surface-alt)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[var(--accent-text)] bg-[var(--accent-text)] text-white">
              <Activity className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div
                className="text-[19px] font-semibold tracking-tight"
                style={{ fontFamily: 'var(--font-display)', color: 'var(--heading)' }}
              >
                SONORA
              </div>
              <div className="text-[12px] font-semibold leading-tight text-[var(--text-secondary)]">
                Digital Signal Processing Laboratory
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-full bg-[var(--accent-coral-text)] p-1.5 text-white transition-colors duration-150 hover:opacity-90 lg:hidden"
            aria-label="Tutup navigasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4" aria-label="Navigasi Utama">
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
                className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-[14px] transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'border-2 border-[var(--accent-text)] bg-[var(--accent-text)] font-bold text-white'
                    : 'border-2 border-transparent font-semibold text-[var(--text-primary)] hover:border-[var(--border)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-white' : 'text-[var(--accent-text)]'
                  }`}
                  strokeWidth={2}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Academic Footer */}
        <div className="border-t border-[var(--divider)] bg-[var(--bg)] px-5 py-4 text-[12.5px] text-[var(--text-secondary)]">
          <div
            className="font-semibold text-[var(--heading)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Laboratorium DSP
          </div>
          <div className="mt-0.5 leading-snug">
            Reduksi Noise Audio, Analisis EEG &amp; Eksplorasi Audio–EEG
          </div>
        </div>
      </aside>
    </>
  );
};
