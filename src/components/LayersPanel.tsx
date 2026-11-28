import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LockOpen,
  Plus,
  Trash,
  Eraser,
} from 'lucide-react';
import { useState } from 'react';
import { layerAnnotationCount } from '../lib/model';
import type { Layer, NoteDoc } from '../types';

interface LayersPanelProps {
  doc: NoteDoc;
  activeLayerId: string;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onMoveLayer: (layerId: string, delta: -1 | 1) => void;
  onSetLayerOpacity: (layerId: string, opacity: number) => void;
  onClearLayer: (layerId: string) => void;
  onShowAllLayers: () => void;
}

export default function LayersPanel({
  doc,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onToggleVisibility,
  onToggleLock,
  onRenameLayer,
  onDeleteLayer,
  onMoveLayer,
  onSetLayerOpacity,
  onClearLayer,
  onShowAllLayers,
}: LayersPanelProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const activeLayer = doc.layers.find((layer) => layer.id === activeLayerId);
  const visibleLayers = doc.layers.filter((layer) => layer.visible).length;

  const startRename = (layer: Layer) => {
    setRenamingId(layer.id);
    setDraftName(layer.name);
  };

  const commitRename = () => {
    if (!renamingId) return;
    const name = draftName.trim();
    if (name) onRenameLayer(renamingId, name);
    setRenamingId(null);
  };

  return (
    <section className="panel-section layers-panel">
      <div className="panel-heading">
        <div>
          <h2>图层</h2>
          <p>
            {doc.layers.length} 个图层 · {visibleLayers} 个可见
          </p>
        </div>
        <button type="button" className="add-layer" onClick={onAddLayer} title="新建图层">
          <Plus size={15} />
          新建
        </button>
      </div>

      <div className="layers-list">
        {[...doc.layers].reverse().map((layer) => {
          const active = layer.id === activeLayerId;
          const count = layerAnnotationCount(doc, layer.id);
          return (
            <div
              key={layer.id}
              className={`layer-row ${active ? 'active' : ''} ${!layer.visible ? 'hidden-layer' : ''}`}
              onClick={() => onSelectLayer(layer.id)}
            >
              <button
                type="button"
                className="layer-mini"
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleVisibility(layer.id);
                }}
                title={layer.visible ? '隐藏图层' : '显示图层'}
              >
                {layer.visible ? <Eye size={15} /> : <EyeOff size={15} />}
              </button>

              <div className="layer-main">
                <div className="layer-title-row">
                  {renamingId === layer.id ? (
                    <input
                      className="layer-rename"
                      value={draftName}
                      autoFocus
                      onChange={(event) => setDraftName(event.target.value)}
                      onClick={(event) => event.stopPropagation()}
                      onBlur={commitRename}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === 'Enter') commitRename();
                        if (event.key === 'Escape') setRenamingId(null);
                      }}
                    />
                  ) : (
                    <span
                      className="layer-name"
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        startRename(layer);
                      }}
                      title="双击重命名"
                    >
                      {layer.name}
                    </span>
                  )}
                  <span className="layer-count">{count} 笔</span>
                </div>
                <div className="layer-meta">
                  {layer.locked ? '已锁定' : active ? '当前绘图图层' : '点击设为当前图层'}
                  {layer.opacity < 0.99 && ` · ${Math.round(layer.opacity * 100)}%`}
                </div>
              </div>

              <button
                type="button"
                className="layer-mini"
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleLock(layer.id);
                }}
                title={layer.locked ? '解锁图层' : '锁定图层'}
              >
                {layer.locked ? <Lock size={14} /> : <LockOpen size={14} />}
              </button>

              {active && (
                <div className="layer-actions" onClick={(event) => event.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => onMoveLayer(layer.id, 1)}
                    title="上移图层"
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLayer(layer.id, -1)}
                    title="下移图层"
                  >
                    <ChevronDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearLayer(layer.id)}
                    title="清空当前页的此图层"
                  >
                    <Eraser size={14} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => onDeleteLayer(layer.id)}
                    disabled={doc.layers.length <= 1}
                    title="删除图层"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeLayer && (
        <div className="layer-opacity">
          <div className="field-label">
            <span>当前图层不透明度</span>
            <span className="field-value">{Math.round(activeLayer.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            className="full-range"
            min={0.1}
            max={1}
            step={0.02}
            value={activeLayer.opacity}
            onChange={(event) => onSetLayerOpacity(activeLayer.id, Number(event.target.value))}
          />
        </div>
      )}

      <div className="layers-footer">
        <button type="button" onClick={onShowAllLayers} disabled={visibleLayers === doc.layers.length}>
          <Layers size={14} />
          显示全部图层
        </button>
        <span className="layer-tip">每个图层可独立显示、锁定和调节透明度</span>
      </div>
    </section>
  );
}
