import {
  Copy,
  FolderOpen,
  Keyboard,
  Palette,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  PAPER_COLORS,
  PAPER_PATTERNS,
  SHORTCUT_DEFINITIONS,
  TOOL_META,
} from '../constants';
import { paperCss } from '../lib/paper';
import { formatShortcut, normalizeShortcut } from '../lib/shortcuts';
import type { AppSettings, NoteBackground } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  appearance: NoteBackground;
  libraryDirectory: string | null;
  libraryReady: boolean;
  onClose: () => void;
  onChange: (patch: Partial<AppSettings>) => void;
  onAppearanceChange: (patch: Partial<NoteBackground>) => void;
  onChooseLibrary: () => void;
  onOpenLibrary: () => void;
  onSaveAs: () => void;
  onReset: () => void;
}

type Tab = 'general' | 'page' | 'shortcuts';

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="toggle-row">
      <div>
        <span className="toggle-label">{label}</span>
        {description && <span className="toggle-description">{description}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </label>
  );
}

export default function SettingsModal({
  open,
  settings,
  appearance,
  libraryDirectory,
  libraryReady,
  onClose,
  onChange,
  onAppearanceChange,
  onChooseLibrary,
  onOpenLibrary,
  onSaveAs,
  onReset,
}: SettingsModalProps) {
  const [tab, setTab] = useState<Tab>('general');
  const [recording, setRecording] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const groups = new Map<string, typeof SHORTCUT_DEFINITIONS>();
    for (const definition of SHORTCUT_DEFINITIONS) {
      const list = groups.get(definition.group) || [];
      list.push(definition);
      groups.set(definition.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !recording) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open, recording]);

  useEffect(() => {
    if (!recording) return;
    const handleCapture = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setRecording(null);
        setCaptureError(null);
        return;
      }
      const combo = normalizeShortcut(event);
      if (!combo) return;
      const conflict = Object.entries(settings.shortcuts).find(
        ([action, shortcut]) => action !== recording && shortcut === combo,
      );
      if (conflict) {
        const label =
          SHORTCUT_DEFINITIONS.find((definition) => definition.id === conflict[0])?.label ||
          conflict[0];
        setCaptureError(`与「${label}」冲突，请换一个组合`);
        return;
      }
      onChange({
        shortcuts: {
          ...settings.shortcuts,
          [recording]: combo,
        },
      });
      setRecording(null);
      setCaptureError(null);
    };
    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [onChange, recording, settings.shortcuts]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="设置"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <span className="modal-eyebrow">PREFERENCES</span>
            <h2>偏好设置</h2>
          </div>
          <button type="button" className="ghost-icon large" onClick={onClose} aria-label="关闭设置">
            <X size={19} />
          </button>
        </header>

        <div className="settings-tabs">
          <button
            type="button"
            className={tab === 'general' ? 'active' : ''}
            onClick={() => setTab('general')}
          >
            通用
          </button>
          <button
            type="button"
            className={tab === 'page' ? 'active' : ''}
            onClick={() => setTab('page')}
          >
            <Palette size={15} />
            页面
          </button>
          <button
            type="button"
            className={tab === 'shortcuts' ? 'active' : ''}
            onClick={() => {
              setTab('shortcuts');
              setCaptureError(null);
            }}
          >
            <Keyboard size={15} />
            快捷键
          </button>
        </div>

        <div className="settings-body">
          {tab === 'general' ? (
            <div className="general-settings">
              <section className="settings-section">
                <h3>书写与压感</h3>
                <Toggle
                  checked={settings.pressureEnabled}
                  onChange={(value) => onChange({ pressureEnabled: value })}
                  label="启用数位板压感"
                  description="使用笔尖压力改变笔迹粗细；鼠标书写时保持恒定线宽。"
                />
                <div className="setting-control">
                  <div className="setting-title-row">
                    <span>笔迹平滑</span>
                    <span className="setting-value">{Math.round(settings.smoothing * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.7}
                    step={0.05}
                    value={settings.smoothing}
                    onChange={(event) => onChange({ smoothing: Number(event.target.value) })}
                  />
                  <p>数值越高，线条越圆滑；写字时可适当降低以获得更直接的手感。</p>
                </div>
                <div className="setting-control">
                  <div className="setting-title-row">
                    <span>橡皮擦尺寸</span>
                    <span className="setting-value">{settings.eraserSize} pt</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={60}
                    step={1}
                    value={settings.eraserSize}
                    onChange={(event) => onChange({ eraserSize: Number(event.target.value) })}
                  />
                </div>
                <div className="setting-control">
                  <span className="setting-title-row">橡皮擦作用范围</span>
                  <div className="segmented-control">
                    <button
                      type="button"
                      className={settings.eraserScope === 'layer' ? 'active' : ''}
                      onClick={() => onChange({ eraserScope: 'layer' })}
                    >
                      仅当前图层
                    </button>
                    <button
                      type="button"
                      className={settings.eraserScope === 'visible' ? 'active' : ''}
                      onClick={() => onChange({ eraserScope: 'visible' })}
                    >
                      所有可见图层
                    </button>
                  </div>
                </div>
              </section>

              <section className="settings-section">
                <h3>激光笔</h3>
                <div className="setting-control">
                  <div className="setting-title-row">
                    <span>笔迹停留时长</span>
                    <span className="setting-value">{(settings.laserDuration / 1000).toFixed(1)} 秒</span>
                  </div>
                  <input
                    type="range"
                    min={600}
                    max={6000}
                    step={100}
                    value={settings.laserDuration}
                    onChange={(event) => onChange({ laserDuration: Number(event.target.value) })}
                  />
                  <p>讲解时红色光点会沿笔迹移动，并在设定时间后自动淡出消失。</p>
                </div>
              </section>

              <section className="settings-section">
                <h3>界面与保存</h3>
                <Toggle
                  checked={settings.autosave}
                  onChange={(value) => onChange({ autosave: value })}
                  label="自动保存恢复副本"
                  description="在本地保存最近一次笔记，重新打开应用时可以继续。"
                />
                <Toggle
                  checked={settings.showDotGrid}
                  onChange={(value) => onChange({ showDotGrid: value })}
                  label="显示画布点阵背景"
                  description="仅影响工作区背景，不会导出到 PDF。"
                />
                <div className="setting-control">
                  <div className="setting-title-row">
                    <span>笔记库位置</span>
                  </div>
                  <div className="library-path" title={libraryDirectory || ''}>
                    {libraryDirectory
                      ? libraryDirectory
                      : libraryReady
                        ? '尚未读取到笔记库路径'
                        : '尚未选择保存位置'}
                  </div>
                  <div className="library-actions">
                    <button type="button" className="small-button" onClick={onChooseLibrary}>
                      <FolderOpen size={13} />
                      选择文件夹
                    </button>
                    <button
                      type="button"
                      className="small-button"
                      onClick={onOpenLibrary}
                      disabled={!libraryReady}
                    >
                      打开笔记库
                    </button>
                    <button type="button" className="small-button" onClick={onSaveAs}>
                      <Copy size={13} />
                      另存副本
                    </button>
                  </div>
                  <p>
                    笔记会自动保存为这个文件夹中的 .inknote 文件；修改标题时文件名也会同步变化。
                  </p>
                </div>
              </section>
            </div>
          ) : tab === 'page' ? (
            <div className="general-settings page-settings">
              <section className="settings-section">
                <h3>纸张颜色</h3>
                <div className="paper-color-grid">
                  {PAPER_COLORS.map((color) => (
                    <button
                      key={color.value}
                      type="button"
                      className={`paper-color ${
                        appearance.color.toLowerCase() === color.value.toLowerCase() ? 'active' : ''
                      }`}
                      title={color.name}
                      onClick={() => onAppearanceChange({ color: color.value })}
                    >
                      <span style={{ background: color.value }} />
                      <small>{color.name}</small>
                    </button>
                  ))}
                  <label className="paper-color custom-paper-color" title="自定义纸张颜色">
                    <span style={{ background: appearance.color }} />
                    <small>自定义</small>
                    <input
                      type="color"
                      value={appearance.color}
                      onChange={(event) => onAppearanceChange({ color: event.target.value })}
                      aria-label="自定义纸张颜色"
                    />
                  </label>
                </div>
              </section>

              <section className="settings-section">
                <h3>纸张样式</h3>
                <div className="paper-pattern-grid">
                  {PAPER_PATTERNS.map((pattern) => (
                    <button
                      key={pattern.id}
                      type="button"
                      className={`paper-pattern ${
                        appearance.pattern === pattern.id ? 'active' : ''
                      }`}
                      onClick={() => onAppearanceChange({ pattern: pattern.id })}
                    >
                      <span
                        className="paper-preview"
                        style={{
                          ...paperCss(
                            { color: appearance.color, pattern: pattern.id },
                            0.42,
                          ),
                          backgroundColor: appearance.color,
                        }}
                      />
                      <span className="paper-pattern-copy">
                        <strong>{pattern.label}</strong>
                        <small>{pattern.hint}</small>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="setting-footnote">
                  背景应用于全部页面。PDF 页面会把纸张纹理放在 PDF 内容下方，并一起导出。
                </p>
              </section>
            </div>
          ) : (
            <div className="shortcut-settings">
              <div className={`capture-note ${recording ? 'recording' : ''}`}>
                <Keyboard size={16} />
                {recording ? (
                  <span>
                    正在录制 <strong>{SHORTCUT_DEFINITIONS.find((item) => item.id === recording)?.label}</strong>
                    ，按下组合键；Esc 取消。
                  </span>
                ) : (
                  <span>点击任意快捷键即可重新录制。组合键支持 Ctrl / Shift / Alt。</span>
                )}
              </div>
              {captureError && <div className="capture-error">{captureError}</div>}
              {grouped.map(([group, definitions]) => (
                <section className="shortcut-group" key={group}>
                  <h3>{group}</h3>
                  {definitions.map((definition) => {
                    const shortcut = settings.shortcuts[definition.id];
                    const isRecording = recording === definition.id;
                    const defaultShortcut =
                      DEFAULT_SETTINGS.shortcuts[definition.id] ??
                      TOOL_META[definition.id as keyof typeof TOOL_META]?.key.toLowerCase();
                    return (
                      <div className="shortcut-row" key={definition.id}>
                        <span>{definition.label}</span>
                        <div className="shortcut-actions">
                          <button
                            type="button"
                            className={`shortcut-key ${isRecording ? 'recording' : ''} ${!shortcut ? 'empty' : ''}`}
                            onClick={() => {
                              setRecording(isRecording ? null : definition.id);
                              setCaptureError(null);
                            }}
                          >
                            {isRecording ? '按下按键…' : formatShortcut(shortcut)}
                          </button>
                          {shortcut && !isRecording && (
                            <button
                              type="button"
                              className="shortcut-clear"
                              title="清除快捷键"
                              onClick={() =>
                                onChange({
                                  shortcuts: {
                                    ...settings.shortcuts,
                                    [definition.id]: '',
                                  },
                                })
                              }
                            >
                              <X size={12} />
                            </button>
                          )}
                          {!shortcut && defaultShortcut && (
                            <button
                              type="button"
                              className="shortcut-reset"
                              title="恢复默认"
                              onClick={() =>
                                onChange({
                                  shortcuts: {
                                    ...settings.shortcuts,
                                    [definition.id]: defaultShortcut,
                                  },
                                })
                              }
                            >
                              {formatShortcut(defaultShortcut)}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
          )}
        </div>

        <footer className="modal-footer">
          <button type="button" className="text-button" onClick={onReset}>
            <RotateCcw size={14} />
            恢复全部默认设置
          </button>
          <button type="button" className="primary-button" onClick={onClose}>
            完成
          </button>
        </footer>
      </div>
    </div>
  );
}
