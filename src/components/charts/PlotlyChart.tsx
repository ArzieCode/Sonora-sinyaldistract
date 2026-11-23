import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';

interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  config?: Partial<Plotly.Config>;
  className?: string;
  height?: number;
  showGrid?: boolean;
  isDark?: boolean;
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

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const bg = isDark ? '#1B1C20' : '#FFFFFF';
    const textPrimary = isDark ? '#F5F5F7' : '#1D1D1F';
    const textSecondary = isDark ? '#98989F' : '#86868B';
    const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(29,29,31,0.07)';
    const borderColor = isDark ? '#2E3038' : '#D2D2D7';

    const baseAxis = {
      showgrid: showGrid,
      gridcolor: gridColor,
      zerolinecolor: borderColor,
      linecolor: borderColor,
      mirror: false,
      tickfont: { family: '"IBM Plex Mono", monospace', size: 10.5, color: textSecondary },
      title: { font: { family: '"Plus Jakarta Sans", sans-serif', size: 11, color: textSecondary } },
    };

    const mergedLayout: Partial<Plotly.Layout> = {
      paper_bgcolor: bg,
      plot_bgcolor: bg,
      font: {
        family: '"Plus Jakarta Sans", -apple-system, sans-serif',
        color: textPrimary,
        size: 11.5,
      },
      margin: { l: 54, r: 18, t: 28, b: 42 },
      height,
      autosize: true,
      xaxis: { ...baseAxis, ...layout.xaxis },
      yaxis: { ...baseAxis, ...layout.yaxis },
      legend: {
        orientation: 'h',
        yanchor: 'bottom',
        y: 1.02,
        xanchor: 'right',
        x: 1,
        font: { family: '"Plus Jakarta Sans", sans-serif', size: 11, color: textPrimary },
        bgcolor: 'transparent',
        ...layout.legend,
      },
      hoverlabel: {
        bgcolor: bg,
        bordercolor: borderColor,
        font: { family: '"IBM Plex Mono", monospace', size: 11, color: textPrimary },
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

    Plotly.react(el, data, mergedLayout, mergedConfig);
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

  return <div ref={containerRef} className={`w-full overflow-hidden ${className}`} />;
};
