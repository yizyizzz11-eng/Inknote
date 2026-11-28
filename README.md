# InkNote 墨记

![Platform](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-0078D6?logo=windows&logoColor=white)
![Version](https://img.shields.io/badge/version-1.1.1-2ea44f)
![License](https://img.shields.io/badge/license-Source--Available-orange)

一款面向 Windows 的桌面手写笔记与 PDF 批注应用。导入 PDF 后，可以直接用数位笔或鼠标书写、画线、圈重点、贴文字，并通过多图层管理不同轮次的批注。

## 主要功能

- **PDF 导入与渲染**：支持多页 PDF，内置 CMaps 与标准字体资源，中文 PDF 也能正常显示。
- **压感书写**：识别数位笔的 `PointerEvent.pressure`，笔尖力度改变线条粗细；鼠标输入保持恒定线宽。
- **完整工具集**：选择、钢笔、铅笔、荧光笔、局部橡皮、直线、箭头、矩形、椭圆/画圈、文字、激光笔、抓手。
- **图形与文字编辑**：按 `V` 切换到选择工具，可点击拖动移动、拖动控制点缩放；直线/箭头可拖动端点；双击文字可重新编辑。
- **页面显示**：支持单页/上下连续滚动两种模式，连续模式会懒加载页面，适合跨页阅读和批注。
- **纸张背景**：可设置纸张颜色，以及空白、横线、格子、点阵四种纸张样式；背景会一起导出。
- **颜色与粗细**：每种工具独立记忆颜色、粗细和不透明度；颜色 `1–9`、粗细 `[` `]` 均可通过快捷键切换。
- **可配置快捷键**：工具、颜色、粗细、撤销重做、文件、翻页、缩放等全部可以在「设置 → 快捷键」中重新录制。
- **多图层批注**：新建、重命名、排序、锁定、显示/隐藏、调整透明度、清空当前页；图层状态会参与导出。
- **激光笔**：红色光点沿笔迹移动，并按设定时间自动淡出，不写入笔记或导出的 PDF。
- **笔记管理**：撤销/重做、插入空白页、删除页面、自动恢复上次笔记、自动保存到笔记库、导出 `.inknote` 副本。
- **可见的笔记库**：首次运行会让你选择保存文件夹（默认建议 `文档\InkNote 墨记`），之后可在「设置 → 通用」中更换并直接打开文件夹。
- **PDF 导出**：把所有可见图层与 PDF 页面合成并导出为新的 PDF，批注直接烘焙进页面。
- **本地优先**：不联网、不上传；笔记数据存放在本机 IndexedDB 和用户选择保存的项目文件中。

## 安装与启动

在 [GitHub Releases](https://github.com/yiyizzz11-eng/Inknote/releases/latest) 下载最新版本：

- `InkNote-Setup-x.y.z.exe` — 安装版，可选择安装位置并创建桌面/开始菜单快捷方式。
- `InkNote-Portable-x.y.z.exe` — 便携版，双击即可运行，不需要安装。
- `SHA256SUMS.txt` — 安装包校验值，可用于确认下载完整。

> Windows 11 Build 26200/26300 上，Chromium 的 GPU 沙箱会触发 `0x80000003` 启动崩溃。
> 应用的启动器会自动为 InkNote 追加 `--no-sandbox` 并设置 `ELECTRON_DISABLE_SANDBOX=1`，以保持双击启动可用。
> InkNote 只加载本地打包内容与用户主动打开的 PDF，不加载远程网页。

### 首次使用

1. 双击启动 InkNote。
2. 点击「导入 PDF 开始」，或在欢迎页把 PDF 拖入窗口。
3. 用数位笔或鼠标在页面上书写。用右侧「图层」面板新建图层，分别做不同轮次的批注。
4. 首次启动会要求选择笔记库；选好后笔记会自动保存到该文件夹。也可以在「设置 → 通用」更换位置。
5. 用「导出 PDF」生成带批注的 PDF。

## 默认快捷键

| 操作 | 快捷键 | 操作 | 快捷键 |
| --- | --- | --- | --- |
| 选择 / 编辑 | `V` | 抓手 | `H` |
| 钢笔 | `B` | 铅笔 | `P` |
| 荧光笔 | `M` | 橡皮 | `E` |
| 直线 | `L` | 箭头 | `A` |
| 矩形 | `R` | 椭圆/画圈 | `C` |
| 文字 | `T` | 激光笔 | `K` |
| 撤销 / 重做 | `Ctrl+Z` / `Ctrl+Shift+Z` | 颜色 1–9 | `1`–`9` |
| 减小 / 增大粗细 | `[` / `]` | 上一页 / 下一页 | `Page Up` / `Page Down` |
| 缩放 | `Ctrl+=` / `Ctrl+-` | 适合宽度 | `Ctrl+0` |
| 单页 / 连续 | `Ctrl+Shift+V` | 导入 PDF | `Ctrl+I` |
| 保存 | `Ctrl+S` | 另存副本 | `Ctrl+Shift+S` |
| 导出 PDF | `Ctrl+Shift+E` | 显示/隐藏侧栏 | `Ctrl+Shift+L` |
| 设置 | `Ctrl+,` | | |

按住 `Shift` 画直线可约束到 45° 方向，画矩形/椭圆可约束为正方形/正圆。所有快捷键都可以在设置中修改或清空。

## 使用细节

### 压感与数位板

- 应用使用 Chromium 的标准 `PointerEvent` 读取压感，Windows Ink 兼容的数位板（Wacom、Huion、XP-Pen 等）可以直接使用。
- 如果数位板驱动只提供 WinTab 而不模拟 Windows Ink，系统可能只会报告鼠标事件；在驱动中开启 Windows Ink 即可。
- 在设置中可以关闭压感，或调整笔迹平滑度。

### 图层

- 每个图层显示/隐藏、锁定、透明度和顺序会实时影响画布与导出的 PDF。
- 隐藏或锁定的图层不能继续绘制；当前绘图图层会显示在图层卡片下方。
- 图层中的批注是跨页面共享的，因此同一轮批注可以在整份 PDF 中保持统一开关。

### 保存与笔记库

- 首次启动会弹出「选择笔记保存位置」，建议使用 `文档\InkNote 墨记`；如果该目录受系统权限限制，可以选择项目目录、桌面或自己新建的文件夹。
- 选定的文件夹会作为笔记库，笔记自动保存为 `<笔记标题>.inknote`。
- 顶栏「笔记库」按钮和底部状态栏都可以直接打开文件夹。
- 在「设置 → 通用 → 笔记库位置」可以更换文件夹；之后新建的笔记会保存到新位置。
- 从外部或旧笔记库打开的 `.inknote` 文件会继续保存回原文件位置；「另存副本」可以另选位置。
- 修改笔记标题后，笔记库中的文件名会自动同步。
- `.inknote` 内嵌 PDF 数据，移动文件到其他电脑后仍可打开。
- 应用还会在本地数据库保留一份崩溃恢复副本。

## 开发

```bash
npm install
npm run dev       # Vite + Electron 开发模式
npm run build     # 类型检查 + 构建渲染层
npm run dist      # 构建 Windows NSIS 安装包与便携版
```

技术栈：Electron 45、React 19、TypeScript、Vite 8、Canvas 2D、PDF.js 6、pdf-lib。

## 已知限制

- 导出 PDF 采用高分辨率页面栅格化，导出的文字不可选中、搜索；原始 PDF 文字在导出后会变成图像。
- 删除 PDF 页面只影响当前笔记的结构，不会改写原始 PDF 字节。
- 文字批注使用选择工具可以移动、缩放和双击编辑。
- 未实现 PDF 文本搜索、缩略图导航、OCR。

## 目录

```
electron/          主进程与 preload
src/               React 渲染层、Canvas 渲染、数据模型
src/components/    UI 组件
src/lib/           PDF、几何、存储、导出、快捷键
scripts/           构建、字体资源、图标与启动器脚本
build/             应用图标与 Windows 启动器
```

## 反馈

遇到问题或有建议，欢迎在 [Issues](https://github.com/yiyizzz11-eng/Inknote/issues) 中反馈。提交前请先搜索是否已有同类问题。

安全问题请不要公开提交 Issue，请参考 [SECURITY.md](SECURITY.md) 使用 GitHub 私密漏洞报告。

## 授权

本仓库为**源码可见（source-available）**，不是开源软件。你可以查看、评估和反馈，但未经作者书面许可，不得复制、修改、分发或用于商业用途。

- 官方安装包仅通过 [GitHub Releases](https://github.com/yiyizzz11-eng/Inknote/releases) 分发，可免费用于个人、非商业用途。
- 商业使用、企业内部部署、二次分发或捆绑销售，需要单独授权。
- 商业授权与其他许可问题，请通过 [Issues](https://github.com/yiyizzz11-eng/Inknote/issues) 联系。

完整条款见 [LICENSE](LICENSE)。
