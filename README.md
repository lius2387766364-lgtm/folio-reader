<div align="center">

# Folio 墨阅

**本地优先的 MarginNote 风格智能文档与代码阅读器**

多格式离线阅读 · 右键选中调用 Gemini · 彩色摘录卡片与脑图学习板 · 内置 DeepWiki 源码精讲 & 精学工坊

![License](https://img.shields.io/badge/License-MIT-blue.svg)
![Electron](https://img.shields.io/badge/Electron-36-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Local First](https://img.shields.io/badge/Local--First-Zero%20Server-10B981)

<br />

<img src="./docs/screenshots/04-promo-banner.jpg" alt="Folio 墨阅 宣传图" width="100%" />

</div>

---

## 界面预览

### 1. MarginNote 风格学习书桌 & 右键 Gemini 解读
圆角悬浮纸面卡片 + 点阵书桌背景 + 左侧竖向工坊导轨（阅读 / 百科 / 脑图），支持 GFM 表格、KaTeX 公式、Mermaid 图表与右侧彩色流式解读卡片。

![Folio 墨阅 Markdown 与 Gemini 阅读界面](./docs/screenshots/02-markdown-reader.png)

### 2. 全画布摘录脑图学习板
将任意文档中收录的 Gemini 解读卡片按类型（概念解释 / 代码解读 / 文档上下文 / 要点总结 / 翻译 / 追问）自动归类成彩色知识分支，支持跨文档搜索、展开精读与一键跳回原文位置。

![Folio 墨阅 摘录脑图学习板](./docs/screenshots/03-mindmap-board.png)

### 3. 全屏清爽启动台（默认收起两侧栏）
启动默认收起左右侧栏，完整展示 ShapeGrid 交互网格与玻璃图标启动台。

![Folio 墨阅 新版全屏启动台](./docs/screenshots/01-study-desk.png)

### 4. 独立视频播放器（ArtPlayer + Lightfall 光瀑背景）
支持本地视频直读、在线直链、外挂字幕、画中画、截图与时间点笔记。

![Folio 墨阅 视频播放器中心](./docs/screenshots/05-video-hub.png)

### 5. 轻量内置网易云音乐 & 原生桌面歌词
零 `<webview>` 原生 React `<audio>` 播放器，支持扫码登录、播放队列、双语歌词、无杂音进度条与置顶透明桌面歌词。

![Folio 墨阅 内置网易云音乐](./docs/screenshots/06-music-player.png)

### 6. 学习打卡 · 阅读时长 & 力扣热力图
![Folio 墨阅 学习打卡与热力图](./docs/screenshots/07-activity-view.png)

---

## 核心特性

| 模块 | 能力亮点 |
| --- | --- |
| **多格式离线阅读** | 支持 **Markdown**（GFM / KaTeX 离线公式 / Mermaid 自动清洗与 AI 修复 / 目录联动）、**PDF**（PDF.js 离线 Worker + 可选中文本层 + 缩略图 + 页内搜索）、**DOCX**、**Jupyter Notebook (`.ipynb`)**、**CSV/TSV**、**HTML** 及 **30+ 种编程语言源码**（行号高亮与行号跳转） |
| **右键 Gemini 伴读** | 选中文字/代码右键即可调用：**解释概念 / 逐行解读代码 / 结合文档解读 API / 中英互译 / 总结要点 / 多轮追问**；支持 **本机 Antigravity (`agy` CLI) 免 API Key 预热直连**（内置 `极速 / 均衡 / 深度` 一键切速），也支持填入个人 Gemini API Key |
| **彩色摘录卡片 & 脑图** | 参考 **MarginNote** 设计语言，一键收录为彩色摘录卡片，支持分类筛选、搜索、折叠卡片、侧栏脑图树与**全画布摘录脑图学习板** |
| **内置 DeepWiki 百科** | 支持本地项目文件夹或 GitHub/GitLab/Gitee 仓库 URL，一键规划并流式生成**带真实行号的源码精讲 Wiki**；支持**悬停预览源码 (`folio-src://`)**、**源码变更过期检测**、**章节网状互跳 (`folio-wiki://`)**、**AI 一键修复 Mermaid**、**导出本地 Markdown 目录** |
| **独立视频播放器 (ArtPlayer)** | 左侧 Dock 独立入口 + **Lightfall WebGL2 光瀑动态背景**；支持本地视频直读（`.mp4/.webm/.mov/.mkv` 等不占内存）与在线直链播放、外挂字幕（`.srt/.vtt/.ass`）、倍速、画中画 (PiP)、一键截图、**断点续播**与**时间点学习笔记** |
| **轻量内置网易云音乐** | 零 `<webview>` 原生 React `<audio>` 播放器（直连 `@neteasecloudmusicapienhanced/api`）；支持**扫码登录**、推荐歌单/每日推荐/搜索历史、本地红心收藏、**播放队列（单曲/整单加入）**、CDN 缩略图与前端 SWR 秒开缓存、**无杂音微淡入进度条拖拽** |
| **原生桌面歌词** | Electron 透明置顶无边框桌面歌词窗口，支持**双语翻译**与鼠标拖动定位，切到浏览器或最小化 Folio 依然悬浮显示在屏幕底部 |
| **学习打卡与知识图谱** | 每日阅读时长记录、力扣刷题同步与热力图，以及跨文档知识图谱可视化 |
| **AI 深度学习文档工坊** | 将已生成的 DeepWiki 一键转化为 5 种学习材料：**完整深度学习教程 / 从零手写复刻指南 / 架构精进与面试深挖 / 自测题与闪卡（带折叠答案） / 费曼精简速成** |
| **清爽启动与全局效率** | 启动默认收起两侧栏、全屏展示 ShapeGrid 玻璃书桌；macOS 风格 Dock；**`Ctrl + K`** 全局命令面板、**`Alt + ← / →`** 及鼠标侧键导航历史栈、纸感白 / 护眼宣纸 / 夜墨深蓝三套主题 |

---

## 隐私与安全

- 本仓库**不包含**任何 API Key、`.env` 文件或个人数据。
- 可选的 Gemini API Key、批注卡片、阅读进度与 DeepWiki 缓存均仅保存在本机系统目录（Windows: `%APPDATA%\folio-reader\folio-store.json`）。
- `.gitignore` 已默认排除 `.env*`、`*.key`、`*.pem`、`folio-store.json`、`wikis/`、`repos/`、`dist/`、`release/`。

---

## 本地运行与构建

```bash
git clone https://github.com/lius2387766364-lgtm/folio-reader.git
cd folio-reader
npm install

# 类型检查与前端构建
npm run typecheck
npm run build

# 启动桌面应用
npm start
```

打包 Windows 桌面版：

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
