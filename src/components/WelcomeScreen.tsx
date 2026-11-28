import { FolderOpen, Sparkles, Upload } from 'lucide-react';

interface WelcomeScreenProps {
  onImportPdf: () => void;
  onBlank: () => void;
  onOpenProject: () => void;
}

export default function WelcomeScreen({ onImportPdf, onBlank, onOpenProject }: WelcomeScreenProps) {
  return (
    <div className="welcome">
      <div className="welcome-grid">
        <div className="welcome-copy">
          <div className="welcome-eyebrow">
            <span className="eyebrow-line" />
            INK ON EVERY PAGE
          </div>
          <h1>
            把 PDF 变成你的
            <br />
            <em>手写批注本</em>
          </h1>
          <p className="welcome-lede">
            导入 PDF，直接用数位笔或鼠标书写、画圈、划线、贴文字。多层批注互不干扰，
            讲解时还有会自动淡出的激光笔。
          </p>
          <div className="welcome-actions">
            <button type="button" className="primary-button large" onClick={onImportPdf}>
              <Upload size={18} />
              导入 PDF 开始
            </button>
            <button type="button" className="secondary-button large" onClick={onBlank}>
              新建空白笔记
            </button>
            <button type="button" className="quiet-button large" onClick={onOpenProject}>
              <FolderOpen size={16} />
              打开项目
            </button>
          </div>
          <div className="welcome-features">
            <span>4096 级压感</span>
            <span>无限图层</span>
            <span>可改快捷键</span>
            <span>激光笔</span>
          </div>
          <p className="drop-hint">也可以直接把 PDF 文件拖进窗口</p>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="hero-glow" />
          <div className="hero-sheet back-sheet">
            <div className="sheet-topline" />
            <div className="sheet-text-line w70" />
            <div className="sheet-text-line w92" />
            <div className="sheet-text-line w84" />
            <div className="sheet-text-line w62" />
          </div>
          <div className="hero-sheet main-sheet">
            <div className="sheet-kicker">LECTURE NOTES · 03</div>
            <div className="sheet-heading">
              The shape of
              <br />
              a good idea.
            </div>
            <div className="sheet-text-line w95" />
            <div className="sheet-text-line w82" />
            <div className="sheet-text-line w88" />
            <div className="sheet-block">
              <div className="sheet-text-line w78" />
              <div className="sheet-text-line w62" />
            </div>
            <svg className="annotation-strokes" viewBox="0 0 360 250" preserveAspectRatio="none">
              <path
                d="M40 134c28-22 57-15 84 2 18 12 36 13 56 4"
                fill="none"
                stroke="#e6b732"
                strokeWidth="13"
                strokeLinecap="round"
                opacity="0.7"
              />
              <ellipse
                cx="214"
                cy="77"
                rx="78"
                ry="38"
                fill="none"
                stroke="#d24d3b"
                strokeWidth="2.6"
                transform="rotate(-4 214 77)"
              />
              <path
                d="M302 183c-18 30-46 46-82 44"
                fill="none"
                stroke="#d24d3b"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M221 221l-8 9 11 2"
                fill="none"
                stroke="#d24d3b"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M45 188c4 8 9 11 18 14 5 2 5 7-1 8-9 2-16-2-20-7"
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.8"
              />
              <path
                d="M48 210l42-2"
                fill="none"
                stroke="#2563eb"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.55"
              />
            </svg>
          </div>
          <div className="floating-card layer-float">
            <span className="float-dot red" />
            <div>
              <strong>批注层 02</strong>
              <small>8 笔 · 可见</small>
            </div>
          </div>
          <div className="floating-card laser-float">
            <span className="laser-dot" />
            <div>
              <strong>激光笔</strong>
              <small>2.2 秒后淡出</small>
            </div>
          </div>
          <div className="pen-float">
            <div className="pen-body" />
            <div className="pen-grip" />
            <div className="pen-tip" />
          </div>
          <Sparkles className="sparkle sparkle-one" size={18} />
          <Sparkles className="sparkle sparkle-two" size={13} />
        </div>
      </div>
      <div className="welcome-footer">
        <span>InkNote 墨记 · 本地优先，笔记文件只保存在你的电脑上</span>
        <span>压感 · 图层 · PDF · 导出</span>
      </div>
    </div>
  );
}
