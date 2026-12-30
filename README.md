# Folio 墨阅

一款参考 **MarginNote** 学习书桌理念打造的**本地优先（Local-First）智能文档与代码阅读器**。支持多格式离线阅读、右键选中调用 Gemini 解读、彩色摘录卡片与脑图学习板，以及内置的本地 **DeepWiki 项目百科** 与 **AI 深度学习文档工坊**。

> 无需部署服务器，无需在代码中配置或上传任何 API Key。所有阅读进度、批注卡片与 Wiki 缓存均保存在本机。

---

## 核心特性

- **多格式本地阅读**
  - **Markdown**（`.md`, `.mdx`, `.markdown`）：GFM 表格/任务列表、KaTeX 数学公式（字体离线打包）、Mermaid 图表（自动清洗 + AI 一键修复）、代码块高亮与一键复制/解读、YAML Frontmatter、自动提取可点击目录（TOC）。
  - **PDF**（`.pdf`）：PDF.js 离线 Worker 高清渲染 + **可选中文本层**（支持直接在 PDF 上右键调用 Gemini）、缩放/适宽、跳页、缩略图预览与页内搜索高亮。
  - **更多格式**：Word（`.docx`）、Jupyter Notebook（`.ipynb`）、CSV/TSV 表格筛选、HTML 阅读/源码双视图、纯文本与 30+ 种编程语言源码（行号高亮、自动换行、行号直达高亮）。
- **右键选中调用 Gemini**
  - 选中任意文字或代码点击右键，提供：**解释选中内容 / 逐行解读代码 / 结合文档解读 API / 中英互译 / 总结核心要点 / 内联追问**。
  - 支持两种引擎（均在本地运行，不上传源码或密钥到第三方服务器）：
    1. **本机 Antigravity (`agy` CLI)**：默认免 API Key 模式，带后台进程预热池降低首字延迟，并提供 **`极速 / 均衡 / 深度`** 一键切速。
    2. **Gemini API Key 直连模式**：可选填入个人 API Key（仅保存在系统 Electron `userData` 目录，绝不写入项目仓库）。
- **MarginNote 风格学习书桌**
  - 左侧竖向 **学习工坊导轨**（`阅读` / `百科` / `脑图`）+ 圆角悬浮纸面卡片 + 点阵书桌背景。
  - **彩色摘录卡片 & 脑图学习板**：按解读类型自动着色、分类筛选、搜索、折叠卡片，并支持在侧栏「列表 ↔ 脑图」以及全画布「脑图学习板」中总览。
  - **三套阅读主题**：纸感白 / 护眼宣纸 / 夜墨深蓝，支持衬线/无衬线字体、字号与版心调节。
- **内置本地 DeepWiki & 精学工坊**
  - 支持**本地项目文件夹**或 **GitHub/GitLab/Gitee 仓库 URL** 一键规划并流式生成多页中文源码精讲 Wiki（带真实行号引用与 Mermaid 架构图）。
  - **悬停源码预览**：鼠标悬停在 `folio-src://` 引用上即可浮窗预览真实代码片段；点击跳转源码并显示 **`← 返回 DeepWiki`** 返回横条。
  - **源码变更检测**：自动标记关联源码已修改的过期章节，支持一键刷新。
  - **章节互跳与导出**：支持 `folio-wiki://` 跨章链接、上下章翻页，以及一键导出为包含 `README.md` 与 `study-docs/` 的本地 Markdown 目录。
  - **AI 深度学习文档**：可将已生成的 Wiki 一键转化为 **完整深度学习教程 / 从零手写复刻指南 / 架构与面试深挖 / 自测题与闪卡 / 费曼精简速成**。
- **全局效率体验**
  - **`Ctrl + K`** 全局命令面板、**`Alt + ← / →`** 及鼠标侧键前进后退历史栈、文件夹跨文件全文搜索。

---

## 隐私与安全说明

- 本仓库**不包含**任何 API Key、`.env` 文件或用户个人数据。
- 你在设置中填写的 Optional Gemini API Key、批注卡片、阅读进度与 DeepWiki 缓存，全部保存在本机操作系统用户数据目录（如 Windows 下的 `%APPDATA%\folio-reader\folio-store.json`）。
- `.gitignore` 已默认忽略 `.env`、`.env.*`、`*.key`、`*.pem`、`folio-store.json`、`wikis/`、`repos/`、`dist/` 与 `release/`。

---

## 本地开发与构建

### 环境要求
- Node.js 20+
- npm 10+
- （可选）本地已安装并登录 [Antigravity CLI (`agy`)](https://antigravity.google) 以使用免 API Key 模式

### 安装依赖与构建

```bash
git clone https://github.com/<你的用户名>/folio-reader.git
cd folio-reader
npm install

# 类型检查与前端构建
npm run typecheck
npm run build

# 启动桌面应用
npm start
```

### 打包 Windows 桌面版

```bash
npm run pack:win
```

---

## 常用快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + K` | 打开全局命令面板 |
| `Ctrl + O` / `Ctrl + Shift + O` | 打开本地文件 / 文件夹 |
| `Ctrl + E` | 对当前选中文字调用 Gemini 解释 |
| `Ctrl + F` | 当前文档内查找 |
| `Ctrl + Shift + W` | 进入 DeepWiki 项目百科 |
| `Alt + ←` / `Alt + →`（或鼠标侧键） | 后退 / 前进导航历史 |
| `Ctrl + \` / `Ctrl + J` | 收起/展开左侧栏 / 右侧 Gemini 栏 |

---

## 开源协议

[MIT License](./LICENSE)
