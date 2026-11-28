import type {
  AppSettings,
  DrawTool,
  FillStyle,
  NoteBackground,
  PaperPattern,
  ToolId,
  ToolStyles,
} from './types';

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;

export const DEFAULT_BACKGROUND: NoteBackground = {
  color: '#ffffff',
  pattern: 'plain',
};

export const PAPER_COLORS = [
  { name: '纸白', value: '#ffffff' },
  { name: '米白', value: '#fbf7ec' },
  { name: '暖黄', value: '#f7f0dd' },
  { name: '浅灰', value: '#f1f3f5' },
  { name: '雾绿', value: '#eef4ed' },
  { name: '浅蓝', value: '#edf3f8' },
  { name: '淡粉', value: '#faf0ef' },
  { name: '墨黑', value: '#1f2732' },
];

export const PAPER_PATTERNS: Array<{ id: PaperPattern; label: string; hint: string }> = [
  { id: 'plain', label: '空白', hint: '干净无纹理' },
  { id: 'lined', label: '横线', hint: '每 28pt 一条横线' },
  { id: 'grid', label: '格子', hint: '24pt 方格' },
  { id: 'dots', label: '点阵', hint: '22pt 点阵' },
];

export const FONT_FAMILY =
  '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';

export const INK_FONT_FAMILY =
  '"Segoe Print", "KaiTi", "STKaiti", "Microsoft YaHei UI", "Microsoft YaHei", cursive, sans-serif';

export const TOOL_META: Record<
  ToolId,
  { label: string; hint: string; key: string; group: 'write' | 'shape' | 'navigate' }
> = {
  select: { label: '选择', hint: '选择图形/文字，拖动移动或缩放', key: 'V', group: 'navigate' },
  pan: { label: '抓手', hint: '拖动画布 / 浏览页面', key: 'H', group: 'navigate' },
  pen: { label: '钢笔', hint: '压感自由书写', key: 'B', group: 'write' },
  pencil: { label: '铅笔', hint: '带颗粒感的轻笔迹', key: 'P', group: 'write' },
  highlighter: { label: '荧光笔', hint: '半透明重点标记', key: 'M', group: 'write' },
  eraser: { label: '橡皮', hint: '局部擦除笔迹', key: 'E', group: 'write' },
  line: { label: '直线', hint: '按住 Shift 约束角度', key: 'L', group: 'shape' },
  arrow: { label: '箭头', hint: '拖出带箭头的连线', key: 'A', group: 'shape' },
  rect: { label: '矩形', hint: '按住 Shift 画正方形', key: 'R', group: 'shape' },
  ellipse: { label: '椭圆', hint: '按住 Shift 画正圆', key: 'C', group: 'shape' },
  text: { label: '文字', hint: '点击页面输入文字', key: 'T', group: 'write' },
  laser: { label: '激光笔', hint: '讲解笔迹会按时消失', key: 'K', group: 'shape' },
};

export const DRAW_TOOLS: DrawTool[] = [
  'pen',
  'pencil',
  'highlighter',
  'line',
  'arrow',
  'rect',
  'ellipse',
  'text',
];

export const STYLABLE_TOOLS = new Set<DrawTool>(DRAW_TOOLS);

export const FILL_STYLES: Array<{ id: FillStyle; label: string; hint: string }> = [
  { id: 'none', label: '无', hint: '只画边框' },
  { id: 'soft', label: '浅色', hint: '半透明纯色填充' },
  { id: 'solid', label: '实心', hint: '不透明纯色填充' },
  { id: 'hatch', label: '斜线', hint: '斜线纹理填充' },
];

export const COLOR_PALETTE = [
  { name: '墨黑', value: '#111827' },
  { name: '朱红', value: '#ef4444' },
  { name: '橙黄', value: '#f97316' },
  { name: '琥珀', value: '#eab308' },
  { name: '青绿', value: '#16a34a' },
  { name: '湖蓝', value: '#0891b2' },
  { name: '深蓝', value: '#2563eb' },
  { name: '紫罗兰', value: '#7c3aed' },
  { name: '玫红', value: '#db2777' },
];

export const DEFAULT_TOOL_STYLES: ToolStyles = {
  pen: { color: '#111827', width: 2.4, opacity: 1 },
  pencil: { color: '#374151', width: 3.2, opacity: 0.78 },
  highlighter: { color: '#eab308', width: 18, opacity: 0.32 },
  line: { color: '#ef4444', width: 2.4, opacity: 1 },
  arrow: { color: '#ef4444', width: 2.4, opacity: 1 },
  rect: { color: '#ef4444', width: 2.4, opacity: 1, fillColor: '#ef4444', fillStyle: 'none' },
  ellipse: { color: '#ef4444', width: 2.4, opacity: 1, fillColor: '#ef4444', fillStyle: 'none' },
  text: { color: '#111827', width: 18, opacity: 1 },
};

type ShortcutDefinition = {
  id: string;
  label: string;
  group: '工具' | '颜色' | '笔触' | '文件' | '视图';
};

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  { id: 'select', label: '选择 / 编辑图形', group: '工具' },
  { id: 'pan', label: '抓手 / 平移', group: '工具' },
  { id: 'pen', label: '钢笔', group: '工具' },
  { id: 'pencil', label: '铅笔', group: '工具' },
  { id: 'highlighter', label: '荧光笔', group: '工具' },
  { id: 'eraser', label: '橡皮擦', group: '工具' },
  { id: 'line', label: '直线', group: '工具' },
  { id: 'arrow', label: '箭头', group: '工具' },
  { id: 'rect', label: '矩形', group: '工具' },
  { id: 'ellipse', label: '椭圆 / 画圈', group: '工具' },
  { id: 'text', label: '文字', group: '工具' },
  { id: 'laser', label: '激光笔', group: '工具' },
  ...Array.from({ length: 9 }, (_, index) => ({
    id: `color.${index + 1}`,
    label: `颜色 ${index + 1} · ${COLOR_PALETTE[index].name}`,
    group: '颜色' as const,
  })),
  { id: 'width.decrease', label: '减小粗细 / 字号', group: '笔触' },
  { id: 'width.increase', label: '增大粗细 / 字号', group: '笔触' },
  { id: 'undo', label: '撤销', group: '文件' },
  { id: 'redo', label: '重做', group: '文件' },
  { id: 'file.new', label: '新建空白笔记', group: '文件' },
  { id: 'file.open', label: '打开笔记项目', group: '文件' },
  { id: 'file.importPdf', label: '导入 PDF', group: '文件' },
  { id: 'file.save', label: '保存项目', group: '文件' },
  { id: 'file.saveAs', label: '另存笔记副本', group: '文件' },
  { id: 'file.exportPdf', label: '导出 PDF', group: '文件' },
  { id: 'view.prevPage', label: '上一页', group: '视图' },
  { id: 'view.nextPage', label: '下一页', group: '视图' },
  { id: 'view.zoomIn', label: '放大', group: '视图' },
  { id: 'view.zoomOut', label: '缩小', group: '视图' },
  { id: 'view.fitWidth', label: '适合宽度', group: '视图' },
  { id: 'view.toggleMode', label: '切换单页 / 连续滚动', group: '视图' },
  { id: 'view.togglePanel', label: '显示 / 隐藏侧栏', group: '视图' },
  { id: 'app.settings', label: '快捷键与设置', group: '视图' },
];

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  select: 'v',
  pan: 'h',
  pen: 'b',
  pencil: 'p',
  highlighter: 'm',
  eraser: 'e',
  line: 'l',
  arrow: 'a',
  rect: 'r',
  ellipse: 'c',
  text: 't',
  laser: 'k',
  'color.1': '1',
  'color.2': '2',
  'color.3': '3',
  'color.4': '4',
  'color.5': '5',
  'color.6': '6',
  'color.7': '7',
  'color.8': '8',
  'color.9': '9',
  'width.decrease': '[',
  'width.increase': ']',
  undo: 'ctrl+z',
  redo: 'ctrl+shift+z',
  'file.new': 'ctrl+n',
  'file.open': 'ctrl+o',
  'file.importPdf': 'ctrl+i',
  'file.save': 'ctrl+s',
  'file.saveAs': 'ctrl+shift+s',
  'file.exportPdf': 'ctrl+shift+e',
  'view.prevPage': 'pageup',
  'view.nextPage': 'pagedown',
  'view.zoomIn': 'ctrl+=',
  'view.zoomOut': 'ctrl+-',
  'view.fitWidth': 'ctrl+0',
  'view.toggleMode': 'ctrl+shift+v',
  'view.togglePanel': 'ctrl+shift+l',
  'app.settings': 'ctrl+,',
};

export const DEFAULT_SETTINGS: AppSettings = {
  shortcuts: { ...DEFAULT_SHORTCUTS },
  laserDuration: 2200,
  pressureEnabled: true,
  smoothing: 0.35,
  eraserScope: 'layer',
  eraserSize: 14,
  autosave: true,
  showDotGrid: true,
  viewMode: 'single',
};

export function widthRange(tool: DrawTool): { min: number; max: number; step: number } {
  if (tool === 'highlighter') return { min: 4, max: 56, step: 1 };
  if (tool === 'text') return { min: 8, max: 96, step: 1 };
  if (tool === 'pencil') return { min: 0.5, max: 20, step: 0.5 };
  return { min: 0.5, max: 20, step: 0.5 };
}

export function widthUnit(tool: DrawTool): string {
  return tool === 'text' ? 'px' : 'pt';
}
