/**
 * IChart 的 Web 实现（PLATFORM-ADAPTER-SPEC §2.4 / FRONTEND-SPEC §4.1）。
 *
 * computeGeometry 是纯计算，跨端共用（Mini 端阶段 2 直接复用，只换渲染器）。
 * Web 渲染分两条：
 *  - 首页 mini 趋势图：React 组件消费 computeGeometry 直出 SVG（轻量、随 CSS 变量自动换肤）；
 *  - metrics 大图：Recharts（见 src/components/charts/MetricsTrendChart.tsx），交互/tooltip 更完整。
 * createRenderer 提供命令式渲染器，供非 React 场景与 Mini 端对齐接口形状。
 */
import type {
  ChartTarget,
  IChart,
  IChartRenderer,
  TrendChartSpec,
  TrendGeometry,
} from '../types';
import { ChartError } from '../types';

/** 绘图内边距：左侧留数值标签，底部留 X 轴日期。 */
const PAD = { top: 12, right: 10, bottom: 22, left: 10 };

function readTokenColor(cssVar: string): string {
  const name = cssVar.replace(/^var\(|\)$/gu, '').trim();
  if (typeof document === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export class WebChart implements IChart {
  computeGeometry(spec: TrendChartSpec): TrendGeometry {
    const { width, height, series, band, threshold } = spec;
    if (!(width > 0) || !(height > 0)) {
      throw new ChartError('INVALID_SPEC', 'width/height 必须为正数');
    }

    const values: number[] = [];
    for (const s of series) for (const p of s.points) values.push(p.value);
    if (band) values.push(band.from, band.to);
    if (typeof threshold === 'number') values.push(threshold);

    const empty: TrendGeometry = { linePaths: [], bandRect: null, thresholdY: null, dotBad: [] };
    if (values.length === 0) return empty;

    let min = Math.min(...values);
    let max = Math.max(...values);
    if (max - min < 1e-6) {
      // 常量序列：人为撑开 1 个单位，避免除零与折线贴边
      min -= 1;
      max += 1;
    }

    const plotW = Math.max(1, width - PAD.left - PAD.right);
    const plotH = Math.max(1, height - PAD.top - PAD.bottom);
    const toY = (value: number): number =>
      PAD.top + (1 - (value - min) / (max - min)) * plotH;

    const linePaths: string[] = [];
    const dotBad: { x: number; y: number }[] = [];

    for (const s of series) {
      const count = s.points.length;
      if (count === 0) {
        linePaths.push('');
        continue;
      }
      const stepX = count > 1 ? plotW / (count - 1) : 0;
      const commands: string[] = [];
      s.points.forEach((point, index) => {
        const x = PAD.left + (count > 1 ? index * stepX : plotW / 2);
        const y = toY(point.value);
        commands.push(`${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
        if (point.bad) dotBad.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
      });
      linePaths.push(commands.join(' '));
    }

    const bandRect = band
      ? {
          x: PAD.left,
          y: Number(toY(Math.max(band.from, band.to)).toFixed(2)),
          w: plotW,
          h: Number(Math.abs(toY(band.from) - toY(band.to)).toFixed(2)),
        }
      : null;

    return {
      linePaths,
      bandRect,
      thresholdY: typeof threshold === 'number' ? Number(toY(threshold).toFixed(2)) : null,
      dotBad,
    };
  }

  createRenderer(target: ChartTarget): IChartRenderer {
    if (target === 'svg') return new SvgTrendRenderer(this);
    if (target === 'canvas') return new CanvasTrendRenderer(this);
    throw new ChartError('RENDER_FAILED', `不支持的渲染目标：${String(target)}`);
  }
}

/** SVG 渲染器：把几何结果写入已绑定的 <svg> 节点。 */
export class SvgTrendRenderer implements IChartRenderer {
  private element: SVGSVGElement | null = null;
  constructor(private readonly chart: IChart) {}

  bind(element: SVGSVGElement | null): void {
    this.element = element;
  }

  drawTrend(spec: TrendChartSpec): void {
    const el = this.element;
    if (!el) throw new ChartError('RENDER_FAILED', 'SVG 渲染器未绑定节点');
    const geo = this.chart.computeGeometry(spec);
    el.setAttribute('viewBox', `0 0 ${spec.width} ${spec.height}`);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', spec.ariaLabel);

    const parts: string[] = [];
    if (geo.bandRect) {
      parts.push(
        `<rect x="${geo.bandRect.x}" y="${geo.bandRect.y}" width="${geo.bandRect.w}" height="${geo.bandRect.h}" fill="var(--success-soft)" opacity="0.7" />`,
      );
    }
    if (geo.thresholdY !== null) {
      parts.push(
        `<line x1="0" y1="${geo.thresholdY}" x2="${spec.width}" y2="${geo.thresholdY}" stroke="var(--warn)" stroke-dasharray="4 4" stroke-width="1" />`,
      );
    }
    geo.linePaths.forEach((d, index) => {
      if (!d) return;
      const color = spec.series[index]?.colorVar ?? 'var(--accent)';
      parts.push(
        `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`,
      );
    });
    for (const dot of geo.dotBad) {
      parts.push(`<circle cx="${dot.x}" cy="${dot.y}" r="3.5" fill="var(--danger)" />`);
    }
    el.innerHTML = parts.join('');
  }

  clear(): void {
    if (this.element) this.element.innerHTML = '';
  }
}

/** Canvas 渲染器：复用同一几何结果，Path2D 直接吃 SVG path 指令（与 Mini 端 Canvas 思路一致）。 */
export class CanvasTrendRenderer implements IChartRenderer {
  private canvas: HTMLCanvasElement | null = null;
  constructor(private readonly chart: IChart) {}

  bind(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
  }

  drawTrend(spec: TrendChartSpec): void {
    const ctx = this.canvas?.getContext('2d');
    if (!this.canvas || !ctx) throw new ChartError('RENDER_FAILED', 'Canvas 渲染器未绑定节点');
    const geo = this.chart.computeGeometry(spec);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (geo.bandRect) {
      ctx.fillStyle = readTokenColor('--success-soft');
      ctx.fillRect(geo.bandRect.x, geo.bandRect.y, geo.bandRect.w, geo.bandRect.h);
    }
    if (geo.thresholdY !== null) {
      ctx.save();
      ctx.strokeStyle = readTokenColor('--warn');
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, geo.thresholdY);
      ctx.lineTo(spec.width, geo.thresholdY);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    geo.linePaths.forEach((d, index) => {
      if (!d) return;
      ctx.strokeStyle = readTokenColor(spec.series[index]?.colorVar ?? '--accent');
      ctx.stroke(new Path2D(d));
    });
    ctx.fillStyle = readTokenColor('--danger');
    for (const dot of geo.dotBad) {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  clear(): void {
    const ctx = this.canvas?.getContext('2d');
    if (this.canvas && ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}

export const webChart = new WebChart();
