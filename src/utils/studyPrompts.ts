import type { StudyDocStyle, WikiPageData, WikiProject } from '../types';

export interface StudyStyleMeta {
  id: StudyDocStyle;
  label: string;
  shortLabel: string;
  description: string;
}

export const STUDY_STYLES: StudyStyleMeta[] = [
  {
    id: 'tutorial',
    label: '完整深度学习教程',
    shortLabel: '深度学习教程',
    description: '学习路线、前置知识、第一性原理、分阶段推演、误区与动手练习',
  },
  {
    id: 'rebuild',
    label: '从零手写复刻指南',
    shortLabel: '手写复刻',
    description: '按 Milestone 拆解复刻步骤、核心骨架代码与验收标准',
  },
  {
    id: 'architecture',
    label: '架构精进与面试深挖',
    shortLabel: '架构深挖',
    description: '设计权衡、替代方案对比、演进瓶颈与高频深度追问',
  },
  {
    id: 'quiz',
    label: '自测题与闪卡',
    shortLabel: '自测闪卡',
    description: '概念题、代码追踪题、排障题（带折叠参考答案）',
  },
  {
    id: 'feynman',
    label: '费曼精简速成',
    shortLabel: '费曼速成',
    description: '直白类比、核心心智模型与一页速查表',
  },
];

export function getStudyStyleLabel(style: StudyDocStyle): string {
  return STUDY_STYLES.find((s) => s.id === style)?.label || '深度学习教程';
}

function buildWikiDigest(
  wiki: WikiProject,
  scope: 'all' | 'page',
  page?: WikiPageData
): string {
  if (scope === 'page' && page) {
    return `## 源 Wiki 章节：${page.title}\n（关联文件：${page.sourceFiles.join(', ') || '无'}）\n\n${page.content.slice(0, 32000)}`;
  }
  const donePages = wiki.pages.filter((p) => p.content && p.content.trim().length > 0);
  if (donePages.length === 0) {
    return `（暂无已生成章节，仅基于目录树分析）\n\n\`\`\`\n${wiki.treeText.slice(0, 8000)}\n\`\`\``;
  }
  const perPageBudget = Math.max(4500, Math.floor(42000 / donePages.length));
  return donePages
    .map((p, idx) => {
      const body =
        p.content.length > perPageBudget
          ? p.content.slice(0, perPageBudget) + '\n\n...[本节后续内容已截断]'
          : p.content;
      return `## [章节 ${idx + 1}] ${p.title}\n关联文件：${p.sourceFiles.join(', ') || '无'}\n\n${body}`;
    })
    .join('\n\n---\n\n');
}

export function buildStudyDocPrompt(params: {
  wiki: WikiProject;
  style: StudyDocStyle;
  scope: 'all' | 'page';
  page?: WikiPageData;
}): string {
  const { wiki, style, scope, page } = params;
  const scopeLabel =
    scope === 'page' && page ? `章节「${page.title}」` : `项目「${wiki.title}」全站 Wiki`;
  const digest = buildWikiDigest(wiki, scope, page);

  const commonHeader = `你是一位世界级计算机科学导师与源码教学专家。你的任务是把下方已经生成的 DeepWiki 技术文档，**重新提炼、重组、升华为一份真正适合开发者「学懂、记牢、能上手改造」的简体中文深度学习文档**。

- **项目**：${wiki.title}（${wiki.summary}）
- **学习范围**：${scopeLabel}
- **写作原则**：
  - 不要简单复述或压缩原 Wiki！要从**学习者视角**重构知识顺序（从直觉和问题出发，再落到原理、代码与实战）。
  - 保留真实文件路径、函数名、类名和关键代码片段；涉及行号引用时保留 \`[相对路径 L行号](folio-src://相对路径#L行号)\` 可点击链接格式。
  - 合理使用 **Mermaid 图**（含括号的节点文字用双引号包裹）、**对比表格**、**代码块**、**引用块**。
  - 直接输出 Markdown 正文，从一级标题 \`# ...\` 开始。

# 输入材料（已生成的 DeepWiki 文档）
${digest}

---
`;

  switch (style) {
    case 'rebuild':
      return `${commonHeader}
## 输出要求：从零手写复刻指南
标题格式：\`# 从零复刻 ${scope === 'page' && page ? page.title : wiki.title}：分阶段实战指南\`

请按以下结构编写：
1. **复刻目标与最小可行版本（MVP）范围**：哪些是核心必做，哪些可以先简化跳过。
2. **推荐技术选型与目录骨架**：给出清晰的最小目录树与每个文件的职责。
3. **分阶段 Milestone 实现路线**（4～6 个里程碑，从能跑起来的骨架逐步迭代到核心功能）：
   - 每个 Milestone 包含：**目标 / 涉及文件 / 关键设计思路 / 最小核心代码示例 / 完成验收标准（可勾选清单）**。
4. **核心难点与参考原项目对照表**：原项目的巧妙做法 vs 简化实现方式。
5. **进阶扩展挑战**：3 个在复刻完成后可以继续打磨的增强题。`;

    case 'architecture':
      return `${commonHeader}
## 输出要求：架构精进与面试深挖手册
标题格式：\`# ${scope === 'page' && page ? page.title : wiki.title}：架构设计权衡与深度追问\`

请按以下结构编写：
1. **核心架构哲学与关键不变量**：这个系统最核心的 3～5 个设计决策是什么？
2. **Mermaid 架构决策图 / 关键链路图**。
3. **深度 Trade-off 分析（为什么这样写，而不是那样写）**：用表格对比至少 4 组关键技术选择（当前方案 vs 常见替代方案 / 收益 / 代价 / 适用边界）。
4. **性能、可靠性与扩展瓶颈**：结合真实代码指出可能的瓶颈、容错策略与演进方向。
5. **高频深度追问（8～10 题）**：每题模拟资深架构师追问，并用 \`<details><summary>展开参考分析</summary> ... </details>\` 提供基于原项目真实实现的深度回答（含关键代码/文件依据）。`;

    case 'quiz':
      return `${commonHeader}
## 输出要求：自测题与主动回忆闪卡
标题格式：\`# ${scope === 'page' && page ? page.title : wiki.title}：自测题与主动回忆闪卡\`

请严格围绕输入材料中的真实架构与源码，设计一份高质量检验试卷：
1. **使用建议**（如何配合主动回忆与间隔重复高效复习）。
2. **第一部分：概念与架构理解题（5 题）** — 每题附 \`<details><summary>查看答案与解析</summary>...</details>\`（标注依据文件）。
3. **第二部分：代码流程追踪题（4 题）** — 给出具体输入/操作场景，让读者推演函数调用链、中间状态与最终结果，附折叠详解。
4. **第三部分：故障排查与改造场景题（3 题）** — 模拟真实 Bug 或需求变更，考读者应该定位到哪些文件、怎么改、有哪些边界坑，附折叠参考方案。
5. **第四部分：核心术语闪卡速查表**（正面问题 | 背面精炼答案 | 关联源码）。`;

    case 'feynman':
      return `${commonHeader}
## 输出要求：费曼精简速成笔记（Cheat Sheet）
标题格式：\`# ${scope === 'page' && page ? page.title : wiki.title}：费曼速成与一页速查\`

请用极度清晰、零冗余的语言帮读者在 10 分钟内抓住精髓：
1. **给外行的一句话解释 + 生活化类比**。
2. **一张看懂全局的 Mermaid 极简图**（节点 ≤ 10 个）。
3. **最关键的 5 个核心概念**（每个用「它是什么 / 解决什么痛点 / 在代码里的位置」三行讲透）。
4. **核心数据流 / 生命周期一句话口诀**。
5. **一页速查表**：常见需求 → 去改哪个文件/函数 → 注意什么。
6. **如果你只有 30 分钟读源码，最值得先看的 3～5 个文件顺序**。`;

    case 'tutorial':
    default:
      return `${commonHeader}
## 输出要求：完整深度学习教程
标题格式：\`# 深入学习 ${scope === 'page' && page ? page.title : wiki.title}：从理解到掌控\`

请将其写成一篇结构严谨、循序渐进、读起来像顶级技术专栏一样的深度学习讲义：
1. **学习地图与目标**（Mermaid 学习路径图 + 读完后你能独立回答/做到什么 + 建议前置知识）。
2. **问题背景与第一性原理**：这个项目/模块究竟为了解决什么本质问题？如果让你从零想，最直观的思路是什么、会遇到什么瓶颈、最终为什么演变成现在的设计？
3. **核心原理与分层拆解**（按「先直觉 → 再机制 → 最后落到代码」的节奏，分 3～5 个学习单元）：
   - 每个单元必须包含：核心概念讲解、真实关键代码片段与解读、与其他模块的衔接关系、以及一句「本单元心智模型小结」。
4. **容易混淆的概念对比表**（至少 1 张高质量对比表）。
5. **常见误区与踩坑警示**（3～5 条，结合真实代码说明为什么容易理解错或改坏）。
6. **动手实战练习（3 个梯度任务：入门 / 进阶 / 挑战）**：具体到改哪个文件、验证方式和预期效果。
7. **自测检查题（5 题，含折叠参考答案）**：用 \`<details><summary>展开参考答案</summary>...</details>\` 隐藏答案，便于主动回忆检验！`;
  }
}
