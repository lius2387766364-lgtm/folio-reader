import type { AiActionType, SelectionSnapshot } from '../types';

export interface AiActionMeta {
  id: AiActionType;
  label: string;
  shortLabel: string;
  description: string;
  accent?: boolean;
}

export const AI_ACTIONS: AiActionMeta[] = [
  {
    id: 'explain',
    label: '解释选中内容',
    shortLabel: '解释',
    description: '通俗拆解概念、术语与核心含义',
    accent: true,
  },
  {
    id: 'code',
    label: '逐行解读代码',
    shortLabel: '解读代码',
    description: '分析逻辑流程、参数、复杂度与边界情况',
  },
  {
    id: 'doc-context',
    label: '结合文档解读 API',
    shortLabel: '文档上下文',
    description: '结合当前文档上下文说明作用与用法',
  },
  {
    id: 'translate-zh',
    label: '翻译为中文',
    shortLabel: '译中',
    description: '保留专业术语准确性的自然译文',
  },
  {
    id: 'translate-en',
    label: '翻译为英文',
    shortLabel: '译英',
    description: '地道准确的技术英文表达',
  },
  {
    id: 'summarize',
    label: '总结核心要点',
    shortLabel: '总结',
    description: '提炼关键结论与可执行信息',
  },
];

export function getActionLabel(action: AiActionType): string {
  if (action === 'custom') return '自由追问';
  return AI_ACTIONS.find((a) => a.id === action)?.label ?? '解释';
}

export function buildInitialPrompt(params: {
  action: AiActionType;
  selection: SelectionSnapshot;
  docName: string;
  docExt: string;
  customQuestion?: string;
}): string {
  const { action, selection, docName, docExt, customQuestion } = params;
  const pageHint = selection.page ? `（第 ${selection.page} 页）` : '';
  const surroundingBlock =
    selection.surrounding && selection.surrounding.trim() !== selection.text.trim()
      ? `\n\n【上下文片段】\n${selection.surrounding.slice(0, 2200)}\n`
      : '';

  const header = `你是一位资深技术作者与代码导师，正在辅助用户阅读本地文档《${docName}》（格式：${docExt || 'text'}）${pageHint}。请使用清晰、准确、简洁的简体中文回答，合理使用 Markdown 排版。\n\n【用户选中的内容】\n\`\`\`\n${selection.text.slice(0, 6000)}\n\`\`\`${surroundingBlock}`;

  switch (action) {
    case 'explain':
      return `${header}\n\n请完成以下解释：\n1. **一句话核心含义**：用最直白的话说明这段内容在讲什么。\n2. **关键概念拆解**：逐一解释其中的术语、机制或隐含前提。\n3. **示例/类比**（如有帮助）：给出简短例子加深理解。`;
    case 'code':
      return `${header}\n\n请作为资深工程师逐段解读这段代码：\n1. **整体作用**：它解决了什么问题。\n2. **核心逻辑拆解**：按执行顺序说明关键语句、数据流与输入输出。\n3. **注意点 / 潜在坑**：时间空间复杂度、边界条件、副作用或可读性建议。\n4. 若其中涉及特定库 API，请一并说明其用途。`;
    case 'doc-context':
      return `${header}\n\n请结合当前文档上下文解读这段内容/API/说明：\n1. **它在整份文档中的角色与定位**。\n2. **前置条件、参数/返回值或调用关系**（若适用）。\n3. **典型使用方式**：给出 1 个简洁的使用示例或阅读指引。\n4. **容易混淆或需要注意的地方**。`;
    case 'translate-zh':
      return `${header}\n\n请将【用户选中的内容】准确、自然地翻译成简体中文。保留必要的专有名词/代码标识符（必要时括注原文），不要擅自增删含义。只输出译文，若包含特别难译的技术术语可在文末附简短「术语注」。`;
    case 'translate-en':
      return `${header}\n\nPlease translate the selected text above into clear, idiomatic technical English. Preserve code identifiers and technical terms accurately. Output the translation directly.`;
    case 'summarize':
      return `${header}\n\n请提炼这段内容的核心要点：\n- 用 3～6 条精炼 bullet 概括核心结论\n- 若包含步骤、参数或决策点，单独标注\n- 最后给出一句「阅读建议 / 下一步关注」。`;
    case 'custom':
    default:
      return `${header}\n\n【用户问题】\n${customQuestion || '请解释这段内容。'}\n\n请紧扣选中内容与上下文给出清晰、具体的回答。`;
  }
}

export function buildFollowUpPrompt(params: {
  docName: string;
  quote: string;
  surrounding: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  question: string;
}): string {
  const { docName, quote, surrounding, history, question } = params;
  const recentHistory = history
    .slice(-6)
    .map((m) => `**${m.role === 'user' ? '用户' : 'Gemini'}**：\n${m.content.slice(0, 2000)}`)
    .join('\n\n---\n\n');

  const ctx =
    surrounding && surrounding.trim() !== quote.trim()
      ? `\n\n【文档上下文片段】\n${surrounding.slice(0, 1600)}`
      : '';

  return `你是一位资深技术作者与代码导师，正在围绕文档《${docName}》的以下引用片段回答用户的追问。请使用清晰简洁的简体中文和 Markdown 格式回答。\n\n【引用片段】\n\`\`\`\n${quote.slice(0, 3500)}\n\`\`\`${ctx}\n\n【此前对话】\n${recentHistory}\n\n【用户新问题】\n${question}`;
}
