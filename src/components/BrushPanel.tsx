import { Minus, Plus, SlidersHorizontal } from 'lucide-react';
import type { CSSProperties } from 'react';
import { COLOR_PALETTE, FILL_STYLES, TOOL_META, widthRange, widthUnit } from '../constants';
import { formatShortcut } from '../lib/shortcuts';
import type { AppSettings, DrawTool, FillStyle, ToolId, ToolStyles } from '../types';

interface BrushPanelProps {
  tool: ToolId;
  styleTool: DrawTool;
  styles: ToolStyles;
  shortcuts: Record<string, string>;
  settings: AppSettings;
  lastPointerType: string | null;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onOpacity: (opacity: number) => void;
  onFillColor: (color: string) => void;
  onFillStyle: (style: FillStyle) => void;
  onTogglePressure: () => void;
  onOpenSettings: () => void;
  onEraserSize: (size: number) => void;
}

export default function BrushPanel({
  tool,
  styleTool,
  styles,
  shortcuts,
  settings,
  lastPointerType,
  onColor,
  onWidth,
  onOpacity,
  onFillColor,
  onFillStyle,
  onTogglePressure,
  onOpenSettings,
  onEraserSize,
}: BrushPanelProps) {
  const style = styles[styleTool];
  const range = widthRange(styleTool);
  const currentToolMeta = TOOL_META[tool];
  const styleToolMeta = TOOL_META[styleTool];
  const widthLabel = styleTool === 'text' ? '字号' : '粗细';
  const isEraser = tool === 'eraser';
  const isLaser = tool === 'laser';
  const isPan = tool === 'pan';
  const isSelect = tool === 'select';
  const supportsFill = styleTool === 'rect' || styleTool === 'ellipse';
  const fillStyle = style.fillStyle || 'none';
  const fillColor = style.fillColor || style.color;
  const fillStyleLabel =
    FILL_STYLES.find((item) => item.id === fillStyle)?.label || '无';

  return (
    <section className="panel-section brush-panel">
      <div className="panel-heading">
        <div>
          <h2>笔触</h2>
          <p>
            {currentToolMeta.label}
            {isEraser
              ? ' · 局部擦除'
              : isLaser
                ? ' · 讲解模式'
                : isSelect
                  ? ' · 编辑图形与文字'
                  : isPan
                    ? ` · 调节 ${styleToolMeta.label}`
                    : styleTool !== tool
                      ? ` · 调节 ${styleToolMeta.label}`
                      : ''}
          </p>
        </div>
        <button className="ghost-icon" type="button" title="打开设置" onClick={onOpenSettings}>
          <SlidersHorizontal size={16} />
        </button>
      </div>

      {isEraser ? (
        <div className="tool-hint-card">
          <strong>橡皮擦</strong>
          <span>局部擦除笔迹，按住拖动即可。松开后可一次撤销整次擦除。</span>
          <div className="inline-setting">
            <div className="field-label">
              <span>橡皮尺寸</span>
              <span className="field-value">{settings.eraserSize} pt</span>
            </div>
            <input
              type="range"
              className="full-range"
              min={4}
              max={60}
              step={1}
              value={settings.eraserSize}
              onChange={(event) => onEraserSize(Number(event.target.value))}
            />
          </div>
          <span>作用范围：{settings.eraserScope === 'layer' ? '当前图层' : '所有可见图层'}。</span>
        </div>
      ) : isSelect ? (
        <div className="tool-hint-card select-card">
          <strong>选择与编辑</strong>
          <span>点击图形、文字或手写笔迹即可选中；拖动移动，拖动四角控制点缩放。</span>
          <span>直线和箭头可直接拖动两端端点；双击文字进入编辑。</span>
          <span>选中后按 Delete 删除，按 Esc 取消选择。可用 Ctrl+Z 撤销修改。</span>
        </div>
      ) : isLaser ? (
        <div className="tool-hint-card laser-card">
          <div className="laser-card-title">
            <span className="laser-dot-live" />
            <strong>激光笔</strong>
            <span className="laser-time">{(settings.laserDuration / 1000).toFixed(1)}s</span>
          </div>
          <span>在页面上拖动，红色光点会跟随笔迹移动，并在设定时间后自动淡出消失。</span>
          <span>激光笔迹不会写入笔记或导出的 PDF。</span>
          <button type="button" className="inline-link" onClick={onOpenSettings}>
            调整停留时长
          </button>
        </div>
      ) : (
        <>
          <div className="field-label">
            <span>颜色</span>
            <span className="field-value">{style.color.toUpperCase()}</span>
          </div>
          <div className="swatch-grid">
            {COLOR_PALETTE.map((color, index) => {
              const shortcut = shortcuts[`color.${index + 1}`];
              return (
                <button
                  key={color.value}
                  type="button"
                  className={`swatch ${style.color.toLowerCase() === color.value.toLowerCase() ? 'active' : ''}`}
                  style={{ '--swatch': color.value } as CSSProperties}
                  title={`${color.name}${shortcut ? ` (${formatShortcut(shortcut)})` : ''}`}
                  onClick={() => onColor(color.value)}
                >
                  <span className="swatch-dot" />
                </button>
              );
            })}
            <label className="swatch custom-swatch" title="自定义颜色">
              <span className="swatch-dot custom" style={{ '--swatch': style.color } as CSSProperties} />
              <input
                type="color"
                value={style.color}
                onChange={(event) => onColor(event.target.value)}
                aria-label="自定义颜色"
              />
            </label>
          </div>

          <div className="field-label spacing-top">
            <span>{widthLabel}</span>
            <span className="field-value">
              {style.width.toFixed(styleTool === 'text' || styleTool === 'highlighter' ? 0 : 1)}{' '}
              {widthUnit(styleTool)}
            </span>
          </div>
          <div className="slider-row">
            <button
              type="button"
              className="mini-step"
              onClick={() => onWidth(Math.max(range.min, style.width - range.step * 2))}
              title="减小粗细"
            >
              <Minus size={13} />
            </button>
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={range.step}
              value={style.width}
              onChange={(event) => onWidth(Number(event.target.value))}
              aria-label={widthLabel}
            />
            <button
              type="button"
              className="mini-step"
              onClick={() => onWidth(Math.min(range.max, style.width + range.step * 2))}
              title="增大粗细"
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="slider-meta">
            <span>{range.min}</span>
            <span>
              {shortcuts['width.decrease'] && (
                <kbd>{formatShortcut(shortcuts['width.decrease'])}</kbd>
              )}{' '}
              {shortcuts['width.increase'] && (
                <kbd>{formatShortcut(shortcuts['width.increase'])}</kbd>
              )}{' '}
              调整
            </span>
            <span>{range.max}</span>
          </div>

          <div className="field-label spacing-top">
            <span>不透明度</span>
            <span className="field-value">{Math.round(style.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            className="full-range"
            min={0.08}
            max={1}
            step={0.02}
            value={style.opacity}
            onChange={(event) => onOpacity(Number(event.target.value))}
            aria-label="不透明度"
          />

          {supportsFill && (
            <>
              <div className="field-label spacing-top">
                <span>内部填充</span>
                <span className="field-value">{fillStyleLabel}</span>
              </div>
              <div className="fill-style-row">
                {FILL_STYLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`fill-style-button ${fillStyle === item.id ? 'active' : ''}`}
                    title={item.hint}
                    onClick={() => onFillStyle(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {fillStyle !== 'none' && (
                <>
                  <div className="field-label spacing-top">
                    <span>填充颜色</span>
                    <span className="field-value">{fillColor.toUpperCase()}</span>
                  </div>
                  <div className="fill-color-row">
                    {COLOR_PALETTE.slice(0, 6).map((color) => (
                      <button
                        key={color.value}
                        type="button"
                        className={`fill-swatch ${
                          fillColor.toLowerCase() === color.value.toLowerCase() ? 'active' : ''
                        }`}
                        style={{ '--swatch': color.value } as CSSProperties}
                        title={color.name}
                        onClick={() => onFillColor(color.value)}
                      >
                        <span className="fill-swatch-dot" />
                      </button>
                    ))}
                    <label className="fill-swatch custom" title="自定义填充颜色">
                      <span
                        className="fill-swatch-dot custom"
                        style={{ '--swatch': fillColor } as CSSProperties}
                      />
                      <input
                        type="color"
                        value={fillColor}
                        onChange={(event) => onFillColor(event.target.value)}
                        aria-label="自定义填充颜色"
                      />
                    </label>
                  </div>
                </>
              )}
            </>
          )}

          <div className="pressure-card">
            <div className={`pressure-orb ${settings.pressureEnabled ? 'on' : ''}`} />
            <div className="pressure-copy">
              <strong>{settings.pressureEnabled ? '压感书写已开启' : '压感书写已关闭'}</strong>
              <span>
                {lastPointerType === 'pen'
                  ? '已检测到数位笔，笔尖力度会改变线宽'
                  : '数位板/触控笔会自动识别，鼠标为恒定线宽'}
              </span>
            </div>
            <button type="button" className="tiny-toggle" onClick={onTogglePressure}>
              {settings.pressureEnabled ? '关闭' : '开启'}
            </button>
          </div>
        </>
      )}

    </section>
  );
}
