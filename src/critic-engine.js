import { getContext } from '../../../../extensions.js';
import { describeAuxConfig, requestAuxCompletion } from './aux-api.js';
import { extractProse } from './diff-engine.js';

export const DEFAULT_CRITIC_SYSTEM_PROMPT = `你是一位严苛但极具洞察力的小说主审编辑。
你的唯一任务是：结合前文剧情、人物设定与用户的修改要求，对【待审初稿】进行逐项诊断，并给出一份**具体、可落地、不空泛的修改意见与重写方案**，交给下一位执笔作家执行重写。

必须遵守的审稿准则：
1. **只审稿、不代写全文**：不要直接输出完整的新正文，你的产物是给执笔作家看的审稿指令单。
2. **指病根并举证原句**：指出具体哪一句台词尬、哪一段心理肤浅、哪处细节机械/AI味重、哪处人设OOC、逻辑漏洞或无依据媚{{user}}，直接引用初稿原句说明问题所在。
3. **区分“直接删 / 简化 / 重写 / 保留”**：
   - 原本写得自然、鲜活、有趣的细节和桥段明确列入【保留清单】，防止执笔作家一刀切改坏。
   - 冗余注水、多余的分解动作和翻译腔心理，直接指出删去即可，不必硬塞替代内容。
4. **防止矫枉过正**：不要为了反套路而强行制造性格反差、冲突或打压{{user}}；一切服从“此刻这个具体的人会怎么想、怎么说、怎么做”。
5. **输出结构清晰紧凑**（建议控制在 800～1600 字）：
   - 【总体诊断】：1～3 句点明初稿最大的核心毛病。
   - 【必须保留的亮点】：列出初稿中自然贴切、应延续的细节/桥段。
   - 【逐项修改清单】：按优先级分条列出问题（原句定位 → 病根 → 具体改法）。
   - 【重写执行提醒】：收束节奏、视角、台词和文风的最终把控要点。`;

export const DEFAULT_DUAL_HANDOFF_TEMPLATE = `上一轮初稿已经过独立主审编辑逐段审阅，请结合以下审稿意见彻底重写本轮正文（不要简单换词润色，也不要原样照搬有问题的桥段）。

【独立审稿意见】
{{critique}}
{{quickBlock}}
【执行要求】
1. 严格落实上述逐项修改清单，保留【必须保留的亮点】，修复指出的台词、心理、人设、逻辑与文风问题。
2. 只认此前正式确立的剧情事实与设定，不受初稿临时编造的不合理细节绑架。
3. 直接输出完整的新正文，不要在正文中复述审稿意见、不要输出分析计划或额外说明。`;

function clipText(text, maxChars) {
    const str = String(text ?? '').trim();
    if (!maxChars || str.length <= maxChars) return str;
    return `${str.slice(0, maxChars)}\n…（内容过长，已截断至 ${maxChars} 字）`;
}

function cleanHistoryText(text) {
    return extractProse(text, { stripAnalysis: true }).prose
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<div\b[^>]*>[\s\S]*?<\/div>/gi, m => (m.length > 500 ? '' : m))
        .trim();
}

export function gatherCriticContext(ctx, { targetIndex, contextTurns = 6, includeCharCard = true, includeWorldInfo = true, maxHistoryChars = 8000 } = {}) {
    if (!ctx) return { charCard: '', worldInfo: '', historyText: '' };

    let charCard = '';
    if (includeCharCard && ctx.characterId != null && ctx.characters?.[ctx.characterId]) {
        const ch = ctx.characters[ctx.characterId];
        const parts = [];
        if (ch.name) parts.push(`角色名：${ch.name}`);
        if (ch.description) parts.push(`角色描述：\n${clipText(ch.description, 2200)}`);
        if (ch.personality) parts.push(`性格摘要：${clipText(ch.personality, 600)}`);
        if (ch.scenario) parts.push(`场景背景：${clipText(ch.scenario, 800)}`);
        const persona = ctx.powerUserSettings?.persona_description;
        if (persona) parts.push(`玩家({{user}})设定：${clipText(persona, 800)}`);
        charCard = parts.join('\n');
    }

    let worldInfo = '';
    if (includeWorldInfo && ctx.extensionPrompts && typeof ctx.extensionPrompts === 'object') {
        const snippets = [];
        for (const [key, entry] of Object.entries(ctx.extensionPrompts)) {
            if (!entry || typeof entry.value !== 'string' || !entry.value.trim()) continue;
            if (key.startsWith('auto_rewrite_')) continue;
            snippets.push(`[${key}]\n${entry.value.trim()}`);
        }
        if (snippets.length) {
            worldInfo = clipText(snippets.join('\n\n'), 3200);
        }
    }

    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const end = Number.isInteger(targetIndex) ? Math.min(targetIndex, chat.length) : chat.length;
    const turns = Math.max(0, Math.min(30, Number(contextTurns) || 0));
    const historyLines = [];
    if (turns > 0 && end > 0) {
        const slice = chat.slice(Math.max(0, end - turns * 2), end);
        for (const msg of slice) {
            if (!msg || msg.is_system) continue;
            const text = cleanHistoryText(msg.mes);
            if (!text) continue;
            const role = msg.is_user ? (msg.name || ctx.name1 || 'User') : (msg.name || ctx.name2 || 'Assistant');
            historyLines.push(`【${role}】\n${clipText(text, 1600)}`);
        }
    }
    const historyText = clipText(historyLines.join('\n\n'), maxHistoryChars);

    return { charCard, worldInfo, historyText };
}

export function buildCriticMessages({
    draftText,
    baseFeedback = '',
    quickText = '',
    quickMode = 'append',
    criticSystemPrompt = DEFAULT_CRITIC_SYSTEM_PROMPT,
    contextBundle = {},
}) {
    const cleanDraft = extractProse(draftText, { stripAnalysis: true }).prose;
    const sections = [];

    if (contextBundle.charCard) {
        sections.push(`=== 角色与人物设定参考 ===\n${contextBundle.charCard}`);
    }
    if (contextBundle.worldInfo) {
        sections.push(`=== 当前激活设定与扩展上下文 ===\n${contextBundle.worldInfo}`);
    }
    if (contextBundle.historyText) {
        sections.push(`=== 近期前文剧情 ===\n${contextBundle.historyText}`);
    }

    const rubricParts = [];
    if (quickText && quickMode === 'replace') {
        rubricParts.push(`【本轮用户指定审稿要求（仅以此为准）】\n${quickText}`);
    } else {
        if (baseFeedback) rubricParts.push(`【常驻/生效审稿标准】\n${baseFeedback}`);
        if (quickText) rubricParts.push(`【本轮用户追加的最高优先级要求】\n${quickText}`);
    }
    if (rubricParts.length) {
        sections.push(`=== 审稿标准与修改要求 ===\n${rubricParts.join('\n\n')}`);
    }

    sections.push(`=== 待审初稿（请针对本稿输出具体审稿与修改方案） ===\n${cleanDraft}`);

    return [
        { role: 'system', content: String(criticSystemPrompt || DEFAULT_CRITIC_SYSTEM_PROMPT).trim() },
        { role: 'user', content: sections.join('\n\n') },
    ];
}

export function buildRewriteInstructionFromCritique({
    critique,
    baseFeedback = '',
    quickText = '',
    handoffTemplate = DEFAULT_DUAL_HANDOFF_TEMPLATE,
    includeBaseFeedback = false,
}) {
    const cleanCritique = String(critique ?? '').trim();
    const quickBlock = quickText?.trim()
        ? `\n【用户本轮即时补充要求（最高优先级）】\n${quickText.trim()}\n`
        : '';
    const baseBlock = includeBaseFeedback && baseFeedback?.trim()
        ? `\n【补充参考：基础修改要求】\n${baseFeedback.trim()}\n`
        : '';

    const tpl = String(handoffTemplate || DEFAULT_DUAL_HANDOFF_TEMPLATE);
    let out = tpl
        .replace(/\{\{critique\}\}/g, cleanCritique)
        .replace(/\{\{quickBlock\}\}/g, quickBlock)
        .replace(/\{\{quickFeedback\}\}/g, quickText?.trim() || '')
        .replace(/\{\{baseFeedback\}\}/g, baseFeedback?.trim() || '');

    if (!tpl.includes('{{critique}}')) {
        out = `${out.trim()}\n\n【独立审稿意见】\n${cleanCritique}`;
    }
    if (baseBlock && !tpl.includes('{{baseFeedback}}')) {
        out += baseBlock;
    }
    return out.trim();
}

export async function runCriticStage({
    draftText,
    targetIndex,
    baseFeedback = '',
    quickText = '',
    quickMode = 'append',
    criticConfig,
    signal,
    onChunk,
}) {
    const ctx = getContext?.();
    const contextBundle = gatherCriticContext(ctx, {
        targetIndex,
        contextTurns: criticConfig?.contextTurns ?? 6,
        includeCharCard: criticConfig?.includeCharCard !== false,
        includeWorldInfo: criticConfig?.includeWorldInfo !== false,
    });

    const substitute = text => (typeof ctx?.substituteParams === 'function' ? ctx.substituteParams(text) : text);
    const messages = buildCriticMessages({
        draftText,
        baseFeedback: substitute(baseFeedback),
        quickText: substitute(quickText),
        quickMode,
        criticSystemPrompt: substitute(criticConfig?.systemPrompt || DEFAULT_CRITIC_SYSTEM_PROMPT),
        contextBundle,
    });

    const startedAt = Date.now();
    const critique = await requestAuxCompletion(criticConfig, messages, {
        signal,
        onChunk,
        label: '独立审稿模型',
    });

    return {
        critique,
        elapsedMs: Date.now() - startedAt,
        modelLabel: describeAuxConfig(criticConfig),
    };
}
