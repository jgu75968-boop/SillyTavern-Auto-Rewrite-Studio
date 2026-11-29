import { requestAuxCompletion, describeAuxConfig } from './aux-api.js';
import { summarizeChangesForAI } from './diff-engine.js';

export const DEFAULT_COMPARE_SYSTEM_PROMPT = `你是一位精通网文叙事、人物塑造与文字质感的资深文学评鉴编辑。
你将收到同一楼层的【基准稿】与【新版改稿】、它们的精确字面变动摘录，以及当时使用的修改意见（如有）。
请客观、犀利地评估这次重写是否真正变好，不要说客套话，严格按以下 Markdown 结构输出：

## 综合评价
先给出一句明确结论（明显提升 / 小幅提升 / 功过相抵 / 反而不如基准稿）并给出 10 分制对照（如：基准稿 6.5/10 → 新版 8.0/10），用 2～3 句话概括核心变化。

## 改得好的地方
分点列出真正有效且显著提升质感的改动（引用具体词句说明为什么变好了：台词自然度、心理真实度、人设贴合度、去AI味、节奏等）。

## 仍存在的问题与遗漏
分点指出：
1. 修改意见/审稿建议中**没有落实到位**的地方；
2. 改写后**仍然残留的毛病**（AI味、机械细节、OOC、媚主角、套话、逻辑漏洞等）；
3. **改坏或矫枉过正**的地方（是否删掉了基准稿原本鲜活的细节，或为了反套路而变得生硬）。

## 提示词改进线索
用 2～4 条简明扼要的规则，指出“为什么模型在这轮仍然犯了这些错，今后重写提示词里应该补强什么约束或删除什么反作用指令”。

## 下轮即时修改建议
用一段可直接复制给下一轮重写使用的简明指令（100～250 字，直奔痛点，不要寒暄），包裹在 <next_advice>...</next_advice> 标签内。`;

export const DEFAULT_PROMPT_OPT_SYSTEM_PROMPT = `你是一位专门调试小说重写与审稿提示词（Prompt Engineering）的高级编辑架构师。
你会收到：
1. 当前正在使用的【目标提示词】原文；
2. 基于真实多版本正文对比得出的【问题诊断与对比报告】；
3. 用户的补充抱怨或调整方向（如有）；
4. 真实样本的改动对照摘录（如有）。

你的任务是**精准迭代这条提示词**，让它能直接解决对比中暴露出的漏洞（漏改、敷衍润色、矫枉过正、规则互相打架、表述太抽象导致模型不执行等），同时**保留原提示词中原本有效、优秀的规则与结构**，不要无故把整篇推倒重写成空洞的套话。

请严格按以下两个标签输出，不要在标签外输出多余废话：

<diagnosis>
用 3～6 条精炼要点说明：
- 原提示词为什么导致了对比中发现的不足；
- 本次具体做了哪些增补、删减、收紧或重排（让用户一眼看懂改了哪里、为什么这样改）。
</diagnosis>

<optimized_prompt>
输出完整、可直接替换保存的改进版提示词全文。
严禁使用“同上”“其余部分保持不变”“……”等任何省略写法！必须输出完整可用的全文。
</optimized_prompt>`;

function clip(text, maxChars) {
    const str = String(text ?? '').trim();
    if (!maxChars || str.length <= maxChars) return str;
    return `${str.slice(0, maxChars)}\n…（已截断）`;
}

export function resolveAnalyzerConfig(settings) {
    const analyzer = settings?.analyzer || {};
    if (!analyzer.apiMode || analyzer.apiMode === 'same_as_critic') {
        return settings?.critic || { apiMode: 'same_as_main' };
    }
    return analyzer;
}

export function buildComparisonMessages({
    baseLabel = '初稿',
    baseText = '',
    targetLabel = '改稿',
    targetText = '',
    diffResult = null,
    feedbackUsed = '',
    critiqueUsed = '',
    customFocus = '',
    systemPrompt = DEFAULT_COMPARE_SYSTEM_PROMPT,
}) {
    const diffSummary = diffResult ? summarizeChangesForAI(diffResult, 3000) : '';
    const sections = [
        `=== 对比对象 ===\n基准稿：${baseLabel}\n新版稿：${targetLabel}`,
    ];
    if (diffSummary) {
        sections.push(`=== 字面变动量化与摘录 ===\n${diffSummary}`);
    }
    if (feedbackUsed?.trim()) {
        sections.push(`=== 当时使用的修改意见 ===\n${clip(feedbackUsed, 2200)}`);
    }
    if (critiqueUsed?.trim()) {
        sections.push(`=== 独立审稿模型当时的批注 ===\n${clip(critiqueUsed, 2200)}`);
    }
    if (customFocus?.trim()) {
        sections.push(`=== 用户本次重点关注的评测维度 ===\n${customFocus.trim()}`);
    }
    sections.push(`=== 【${baseLabel}】正文 ===\n${clip(baseText, 5500)}`);
    sections.push(`=== 【${targetLabel}】正文 ===\n${clip(targetText, 5500)}`);

    return [
        { role: 'system', content: String(systemPrompt || DEFAULT_COMPARE_SYSTEM_PROMPT).trim() },
        { role: 'user', content: sections.join('\n\n') },
    ];
}

export function parseComparisonReport(rawText) {
    const raw = String(rawText ?? '').trim();
    const adviceMatch = raw.match(/<next_advice\b[^>]*>([\s\S]*?)<\/next_advice>/i);
    const nextAdvice = adviceMatch ? adviceMatch[1].trim() : '';
    const displayMarkdown = raw
        .replace(/<next_advice\b[^>]*>([\s\S]*?)<\/next_advice>/gi, (_, inner) => `\n> ${inner.trim().replace(/\n/g, '\n> ')}\n`)
        .trim();

    const clueMatch = raw.match(/##\s*提示词改进线索[\r\n]+([\s\S]*?)(?=\n##\s|$)/);
    const promptClues = clueMatch ? clueMatch[1].trim() : '';

    return {
        raw,
        displayMarkdown,
        nextAdvice,
        promptClues,
    };
}

export async function runAiVersionComparison({
    apiConfig,
    baseLabel,
    baseText,
    targetLabel,
    targetText,
    diffResult,
    feedbackUsed = '',
    critiqueUsed = '',
    customFocus = '',
    signal,
    onChunk,
}) {
    const messages = buildComparisonMessages({
        baseLabel,
        baseText,
        targetLabel,
        targetText,
        diffResult,
        feedbackUsed,
        critiqueUsed,
        customFocus,
    });
    const startedAt = Date.now();
    const raw = await requestAuxCompletion(apiConfig, messages, {
        signal,
        onChunk,
        label: 'AI 版本对比分析',
    });
    const parsed = parseComparisonReport(raw);
    return {
        ...parsed,
        elapsedMs: Date.now() - startedAt,
        modelLabel: describeAuxConfig(apiConfig),
    };
}

export function buildPromptOptimizeMessages({
    targetName = '修改意见条目',
    targetKind = 'feedback_entry',
    currentPrompt = '',
    comparisonReport = '',
    userComplaints = '',
    diffDigest = '',
    systemPrompt = DEFAULT_PROMPT_OPT_SYSTEM_PROMPT,
}) {
    const kindLabel = targetKind === 'critic_system'
        ? '独立审稿模型 · 系统提示词'
        : targetKind === 'dual_handoff'
            ? '双模型模式 · 审稿转重写交接模板（保留 {{critique}} 占位符）'
            : '修改意见仓库条目';

    const sections = [
        `=== 优化目标 ===\n目标类型：${kindLabel}\n目标名称：${targetName}`,
        `=== 当前【目标提示词】原文 ===\n${String(currentPrompt ?? '').trim()}`,
    ];
    if (comparisonReport?.trim()) {
        sections.push(`=== AI 版本对比报告（暴露出的问题与遗漏） ===\n${clip(comparisonReport, 4000)}`);
    }
    if (diffDigest?.trim()) {
        sections.push(`=== 对应版本改动摘要参考 ===\n${clip(diffDigest, 2000)}`);
    }
    if (userComplaints?.trim()) {
        sections.push(`=== 用户补充的痛点与优化要求 ===\n${userComplaints.trim()}`);
    }

    return [
        { role: 'system', content: String(systemPrompt || DEFAULT_PROMPT_OPT_SYSTEM_PROMPT).trim() },
        { role: 'user', content: sections.join('\n\n') },
    ];
}

export function parsePromptOptimization(rawText) {
    const raw = String(rawText ?? '').trim();
    const diagMatch = raw.match(/<diagnosis\b[^>]*>([\s\S]*?)<\/diagnosis>/i);
    const optMatch = raw.match(/<optimized_prompt\b[^>]*>([\s\S]*?)<\/optimized_prompt>/i);

    let diagnosis = diagMatch ? diagMatch[1].trim() : '';
    let optimizedPrompt = optMatch ? optMatch[1].trim() : '';

    if (!optimizedPrompt) {
        // Fallback: extract fenced block if model skipped XML tags
        const fence = raw.match(/```(?:\w+)?\n([\s\S]*?)```/);
        if (fence && fence[1].trim()) {
            optimizedPrompt = fence[1].trim();
            if (!diagnosis) diagnosis = raw.replace(fence[0], '').trim();
        } else {
            optimizedPrompt = raw;
        }
    }

    return { raw, diagnosis, optimizedPrompt };
}

export async function runAiPromptOptimization({
    apiConfig,
    targetName,
    targetKind,
    currentPrompt,
    comparisonReport = '',
    userComplaints = '',
    diffDigest = '',
    signal,
    onChunk,
}) {
    const messages = buildPromptOptimizeMessages({
        targetName,
        targetKind,
        currentPrompt,
        comparisonReport,
        userComplaints,
        diffDigest,
    });
    const startedAt = Date.now();
    const raw = await requestAuxCompletion(apiConfig, messages, {
        signal,
        onChunk,
        label: 'AI 提示词迭代优化',
    });
    const parsed = parsePromptOptimization(raw);
    return {
        ...parsed,
        elapsedMs: Date.now() - startedAt,
        modelLabel: describeAuxConfig(apiConfig),
    };
}
