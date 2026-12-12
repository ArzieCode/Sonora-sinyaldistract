import React, { useEffect, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { getCssVar } from '../../utils/themeVars';

interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  config?: Partial<Plotly.Config>;
  className?: string;
  height?: number;
  showGrid?: boolean;
  isDark?: boolean;
}

interface HoverReadout {
  label: string;
  xText: string;
  yText: string;
  matchHint: string;
}

interface PlotlyPointEvent {
  points?: Array<{
    x?: string | number | Date;
    y?: string | number | Date;
    z?: number;
    data?: { name?: string; type?: string };
    curveNumber?: number;
  }>;
}

export const PlotlyChart: React.FC<PlotlyChartProps> = ({
  data,
  layout = {},
  config = {},
  className = '',
  height = 250,
  showGrid = true,
  isDark = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverReadout | null>(null);

  useEffect(() => {
    const el = containerRef.current as (HTMLDivElement & {
      on?: (ev: string, cb: (d: PlotlyPointEvent) => void) => void;
      removeAllListeners?: (ev: string) => void;
    }) | null;
    if (!el) return;

    const bg = getCssVar('--surface', isDark ? '#172B3B' : '#FFFFFF');
    const textPrimary = getCssVar('--text-primary', isDark ? '#F3EBD6' : '#2B3A47');
    const textSecondary = getCssVar('--text-secondary', isDark ? '#BFD0DC' : '#5E6E7B');
    const borderColor = getCssVar('--border', isDark ? '#2C4A61' : '#EADFC8');
    const gridColor = isDark ? 'rgba(243, 235, 214, 0.10)' : 'rgba(31, 78, 107, 0.10)';

    const isCompact = el.clientWidth > 0 && el.clientWidth < 460;

    const baseAxis = {
      showgrid: showGrid,
      gridcolor: gridColor,
      zerolinecolor: borderColor,
      linecolor: borderColor,
      mirror: false,
      tickfont: { family: '"IBM Plex Mono", monospace', size: isCompact ? 10 : 11, color: textSecondary },
      title: { font: { family: '"Nunito", sans-serif', size: isCompact ? 11 : 12, color: textSecondary } },
      automargin: true,
    };

    const mergedLayout: Partial<Plotly.Layout> = {
      paper_bgcolor: bg,
      plot_bgcolor: bg,
      font: {
        family: '"Nunito", sans-serif',
        color: textPrimary,
        size: isCompact ? 11.5 : 12.5,
      },
      bargap: 0.36,
      bargroupgap: 0.18,
      margin: isCompact ? { l: 44, r: 10, t: 24, b: 38 } : { l: 56, r: 18, t: 28, b: 44 },
      height,
      autosize: true,
      xaxis: { ...baseAxis, ...layout.xaxis },
      yaxis: { ...baseAxis, ...layout.yaxis },
      legend: {
        orientation: 'h',
        yanchor: 'bottom',
        y: 1.02,
        xanchor: isCompact ? 'left' : 'right',
        x: isCompact ? 0 : 1,
        font: { family: '"Nunito", sans-serif', size: isCompact ? 10.5 : 11.5, color: textPrimary },
        bgcolor: 'transparent',
        ...layout.legend,
      },
      hoverlabel: {
        bgcolor: bg,
        bordercolor: borderColor,
        font: { family: '"IBM Plex Mono", monospace', size: 11.5, color: textPrimary },
      },
      ...layout,
    };

    if (layout.xaxis) {
      mergedLayout.xaxis = { ...baseAxis, ...layout.xaxis };
    }
    if (layout.yaxis) {
      mergedLayout.yaxis = { ...baseAxis, ...layout.yaxis };
    }

    const mergedConfig: Partial<Plotly.Config> = {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
      ...config,
    };

    const styledData = data.map((trace) => {
      if (trace.type === 'bar') {
        return {
          ...trace,
          marker: {
            cornerradius: 8,
            ...(trace.marker ?? {}),
          },
        } as Plotly.Data;
      }
      return trace;
    });

    Plotly.react(el, styledData, mergedLayout, mergedConfig);

    const handleInspect = (ev: PlotlyPointEvent) => {
      const pt = ev?.points?.[0];
      if (!pt) return;
      const traceName = pt.data?.name || 'Seri Sinyal';
      const xRaw = pt.x;
      const xText =
        typeof xRaw === 'number'
          ? Number.isInteger(xRaw)
            ? String(xRaw)
            : xRaw.toFixed(3)
          : String(xRaw ?? '–');
      const yVal = pt.z !== undefined ? pt.z : pt.y;
      const yText =
        typeof yVal === 'number'
          ? Math.abs(yVal) > 0 && Math.abs(yVal) < 0.001
            ? yVal.toExponential(2)
            : yVal.toFixed(3)
          : String(yVal ?? '–');
      const totalTraces = data.length;
      const matchHint =
        totalTraces > 1
          ? `Perbandingan ${totalTraces} kurva aktif`
          : 'Titik inspeksi terukur';
      setHoverInfo({ label: traceName, xText, yText, matchHint });
    };

    el.removeAllListeners?.('plotly_hover');
    el.removeAllListeners?.('plotly_click');
    el.on?.('plotly_hover', handleInspect);
    el.on?.('plotly_click', handleInspect);
  }, [data, layout, config, height, showGrid, isDark]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (el) Plotly.Plots.resize(el);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (el) Plotly.purge(el);
    };
  }, []);

  return (
    <div className={`min-w-0 w-full overflow-hidden ${className}`}>
      <div ref={containerRef} className="min-w-0 w-full overflow-hidden" />
      <div
        data-prov-ignore="true"
        className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 font-mono text-[11.5px] leading-snug text-[var(--text-secondary)] sm:rounded-full sm:py-1.5"
      >
        {hoverInfo ? (
          <>
            <span className="min-w-0 break-words">
              <strong className="text-[var(--heading)]">{hoverInfo.label}</strong> · X:{' '}
              <strong className="text-[var(--text-primary)]">{hoverInfo.xText}</strong> · Nilai:{' '}
              <strong className="text-[var(--accent-text)]">{hoverInfo.yText}</strong>
            </span>
            <span className="font-sans font-semibold text-[var(--text-secondary)]">
              {hoverInfo.matchHint}
            </span>
          </>
        ) : (
          <span className="font-sans">
            Arahkan kursor atau sentuh grafik untuk inspeksi nilai waktu, label seri, dan perbandingan.
          </span>
        )}
      </div>
    </div>
  );
};
