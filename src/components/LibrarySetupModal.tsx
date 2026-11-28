import { FolderOpen, HardDrive, X } from 'lucide-react';

interface LibrarySetupModalProps {
  open: boolean;
  suggested: string;
  error: string | null;
  onChoose: () => void;
  onClose: () => void;
}

export default function LibrarySetupModal({
  open,
  suggested,
  error,
  onChoose,
  onClose,
}: LibrarySetupModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="settings-modal library-setup-modal"
        role="dialog"
        aria-modal="true"
        aria-label="选择笔记保存位置"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <span className="modal-eyebrow">SAVE LOCATION</span>
            <h2>选择笔记保存位置</h2>
          </div>
          <button type="button" className="ghost-icon large" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </header>

        <div className="settings-body">
          <div className="library-setup-body">
            <div className="library-setup-icon">
              <HardDrive size={28} strokeWidth={1.6} />
            </div>
            <p>
              InkNote 会把当前笔记自动保存为 <code>.inknote</code> 文件，并记住这个文件夹。
              请选择一个你有写入权限、方便找到的位置。
            </p>
            <div className="library-suggestion">
              <span>建议位置</span>
              <code>{suggested}</code>
            </div>
            <p className="library-setup-hint">
              如果“文档”目录被系统权限限制，可以选择项目目录、桌面或自己新建的笔记文件夹。
            </p>
            {error && <div className="capture-error">{error}</div>}
          </div>
        </div>

        <footer className="modal-footer">
          <button type="button" className="text-button" onClick={onClose}>
            稍后设置
          </button>
          <button type="button" className="primary-button" onClick={onChoose}>
            <FolderOpen size={15} />
            选择文件夹
          </button>
        </footer>
      </div>
    </div>
  );
}
