import {
  ChevronLeft,
  ChevronRight,
  FilePlus,
  Maximize2,
  PanelRightOpen,
  Trash,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useState } from 'react';

interface PageToolbarProps {
  pageIndex: number;
  pageCount: number;
  zoom: number;
  fitMode: 'custom' | 'width' | 'page';
  panelOpen: boolean;
  viewMode: 'single' | 'continuous';
  onPrevPage: () => void;
  onNextPage: () => void;
  onJumpPage: (index: number) => void;
  onAddPage: () => void;
  onDeletePage: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitWidth: () => void;
  onFitPage: () => void;
  onTogglePanel: () => void;
  onViewModeChange: (mode: 'single' | 'continuous') => void;
}

export default function PageToolbar({
  pageIndex,
  pageCount,
  zoom,
  fitMode,
  panelOpen,
  viewMode,
  onPrevPage,
  onNextPage,
  onJumpPage,
  onAddPage,
  onDeletePage,
  onZoomIn,
  onZoomOut,
  onFitWidth,
  onFitPage,
  onTogglePanel,
  onViewModeChange,
}: PageToolbarProps) {
  const [pageDraft, setPageDraft] = useState(String(pageIndex + 1));

  useEffect(() => {
    setPageDraft(String(pageIndex + 1));
  }, [pageIndex]);

  const commitPage = () => {
    const value = Number.parseInt(pageDraft, 10);
    if (Number.isFinite(value)) {
      onJumpPage(Math.min(pageCount, Math.max(1, value)) - 1);
    } else {
      setPageDraft(String(pageIndex + 1));
    }
  };

  return (
    <div className="workspace-toolbar">
      <div className="page-navigation">
        <button
          type="button"
          className="toolbar-icon"
          onClick={onPrevPage}
          disabled={pageIndex <= 0}
          title="上一页 (Page Up)"
        >
          <ChevronLeft size={17} />
        </button>
        <div className="page-number">
          <input
            value={pageDraft}
            onChange={(event) => setPageDraft(event.target.value)}
            onBlur={commitPage}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            aria-label="当前页码"
            inputMode="numeric"
          />
          <span>/ {pageCount}</span>
        </div>
        <button
          type="button"
          className="toolbar-icon"
          onClick={onNextPage}
          disabled={pageIndex >= pageCount - 1}
          title="下一页 (Page Down)"
        >
          <ChevronRight size={17} />
        </button>
        <span className="toolbar-divider" />
        <button type="button" className="toolbar-icon" onClick={onAddPage} title="在当前页后插入空白页">
          <FilePlus size={17} />
        </button>
        <button
          type="button"
          className="toolbar-icon"
          onClick={onDeletePage}
          disabled={pageCount <= 1}
          title="删除当前页"
        >
          <Trash size={16} />
        </button>
      </div>

      <div className="workspace-title">
        <span>{fitMode === 'width' ? '适合宽度' : fitMode === 'page' ? '整页显示' : '自由缩放'}</span>
      </div>

      <div className="view-mode-toggle" role="group" aria-label="页面显示方式">
        <button
          type="button"
          className={viewMode === 'single' ? 'active' : ''}
          onClick={() => onViewModeChange('single')}
          title="单页模式"
        >
          单页
        </button>
        <button
          type="button"
          className={viewMode === 'continuous' ? 'active' : ''}
          onClick={() => onViewModeChange('continuous')}
          title="上下连续滚动，跨页阅读更连贯"
        >
          连续
        </button>
      </div>

      <div className="zoom-controls">
        <button type="button" className="toolbar-icon" onClick={onZoomOut} title="缩小">
          <ZoomOut size={17} />
        </button>
        <span className="zoom-value" title="当前缩放">
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" className="toolbar-icon" onClick={onZoomIn} title="放大">
          <ZoomIn size={17} />
        </button>
        <span className="toolbar-divider" />
        <button
          type="button"
          className={`fit-button ${fitMode === 'width' ? 'active' : ''}`}
          onClick={onFitWidth}
          title="适合宽度 (Ctrl+0)"
        >
          适合宽度
        </button>
        <button
          type="button"
          className={`fit-button ${fitMode === 'page' ? 'active' : ''}`}
          onClick={onFitPage}
          title="整页显示"
        >
          <Maximize2 size={14} />
        </button>
        {!panelOpen && (
          <button type="button" className="toolbar-icon" onClick={onTogglePanel} title="展开侧栏">
            <PanelRightOpen size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
