import {
  FileDown,
  FilePlus,
  FileText,
  FolderOpen,
  Library,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Save,
  Settings2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

interface TopBarProps {
  title: string;
  pageCount: number;
  pdfName: string | null;
  filePath: string | null;
  libraryDirectory: string | null;
  libraryReady: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveState: 'saved' | 'saving' | 'unsaved';
  lastSavedAt: number | null;
  panelOpen: boolean;
  onRename: (title: string) => void;
  onNew: () => void;
  onOpenProject: () => void;
  onOpenLibrary: () => void;
  onImportPdf: () => void;
  onSave: () => void;
  onExportPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSettings: () => void;
  onTogglePanel: () => void;
}

function IconButton({
  label,
  shortcut,
  disabled,
  onClick,
  children,
  accent,
}: {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${accent ? 'accent' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={shortcut ? `${label} (${shortcut})` : label}
    >
      {children}
      <span className="button-label">{label}</span>
    </button>
  );
}

function formatSavedAt(value: number | null): string {
  if (!value) return '尚未保存';
  return new Date(value).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function TopBar({
  title,
  pageCount,
  pdfName,
  filePath,
  libraryDirectory,
  libraryReady,
  canUndo,
  canRedo,
  saveState,
  lastSavedAt,
  panelOpen,
  onRename,
  onNew,
  onOpenProject,
  onOpenLibrary,
  onImportPdf,
  onSave,
  onExportPdf,
  onUndo,
  onRedo,
  onOpenSettings,
  onTogglePanel,
}: TopBarProps) {
  const [draftTitle, setDraftTitle] = useState(title);
  const fileName = filePath?.split(/[\\/]/).pop() || null;

  useEffect(() => {
    setDraftTitle(title);
  }, [title]);

  const commitTitle = () => {
    const next = draftTitle.trim();
    if (!next) {
      setDraftTitle(title);
      return;
    }
    if (next !== title) onRename(next);
  };

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="21" height="21">
            <path
              d="M7 24.5c3.4-1 5.5-2.7 7.3-5.1l8-10.8c.9-1.2 2.6-1.5 3.8-.7 1.2.9 1.5 2.5.8 3.7l-7 11.8c-1.5 2.6-4 4.2-7 4.7l-5.9.9.4-4.5Z"
              fill="currentColor"
            />
            <circle cx="24.2" cy="8.2" r="3.2" fill="#d24d3b" />
          </svg>
        </div>
        <div className="brand-copy">
          <strong>InkNote</strong>
          <span>墨记</span>
        </div>
      </div>

      <div className="document-meta">
        <input
          className="document-title"
          value={draftTitle}
          onChange={(event) => setDraftTitle(event.target.value)}
          onBlur={commitTitle}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.currentTarget.blur();
            }
            if (event.key === 'Escape') {
              setDraftTitle(title);
              event.currentTarget.blur();
            }
          }}
          aria-label="笔记标题"
          spellCheck={false}
        />
        <div className="document-subtitle">
          <span className={`save-dot ${saveState}`} />
          {!libraryReady && window.inknote
            ? '请选择笔记保存位置'
            : saveState === 'saving'
              ? '正在自动保存…'
              : `自动保存 ${formatSavedAt(lastSavedAt)}`}
          <span className="meta-separator">·</span>
          {pdfName ? (
            <>
              <FileText size={12} />
              <span className="pdf-name" title={pdfName}>
                {pdfName}
              </span>
            </>
          ) : (
            '空白笔记'
          )}
          <span className="meta-separator">·</span>
          {pageCount} 页
          <span className="meta-separator">·</span>
          <span
            className="saved-path"
            title={filePath || libraryDirectory || '笔记会自动保存到笔记库'}
          >
            {fileName ? `已存为 ${fileName}` : libraryDirectory ? '自动保存到笔记库' : '尚未保存'}
          </span>
        </div>
      </div>

      <div className="top-actions">
        <div className="action-group file-actions">
          <IconButton label="新建" onClick={onNew}>
            <FilePlus size={17} />
          </IconButton>
          <IconButton label="打开" onClick={onOpenProject}>
            <FolderOpen size={17} />
          </IconButton>
          <IconButton label="笔记库" onClick={onOpenLibrary}>
            <Library size={17} />
          </IconButton>
          <IconButton label="导入 PDF" onClick={onImportPdf} accent>
            <Upload size={17} />
          </IconButton>
          <IconButton label="保存" shortcut="Ctrl+S" onClick={onSave}>
            <Save size={17} />
          </IconButton>
          <IconButton label="导出 PDF" onClick={onExportPdf}>
            <FileDown size={17} />
          </IconButton>
        </div>
        <div className="action-group history-actions">
          <IconButton label="撤销" disabled={!canUndo} onClick={onUndo}>
            <Undo2 size={17} />
          </IconButton>
          <IconButton label="重做" disabled={!canRedo} onClick={onRedo}>
            <Redo2 size={17} />
          </IconButton>
        </div>
        <div className="action-group">
          <IconButton label="设置" onClick={onOpenSettings}>
            <Settings2 size={17} />
          </IconButton>
          <IconButton label={panelOpen ? '收起侧栏' : '展开侧栏'} onClick={onTogglePanel}>
            {panelOpen ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}
          </IconButton>
        </div>
      </div>
    </header>
  );
}
